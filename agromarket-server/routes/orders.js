import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { idParam } from '../middleware/idParam.js';
import { validate } from '../middleware/validate.js';

const router = Router();
const adminOnly = [requireAuth, requireRole('admin')];

export const orderSchema = z.object({
  items: z.array(z.object({
    productId: z.number().int().positive(),
    quantity: z.number().int().min(1).max(100),
  })).min(1).max(50),
  address: z.string().trim().min(5).max(200),
});

export function parseOrder(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { error: 'Тело заявки должно быть JSON-объектом' };
  }
  const rawQuantity = payload.quantity ?? payload.volume;
  const rawDeliveryDate = payload.date ?? payload.deliveryDate ?? payload['delivery-date'];
  const order = {
    name: typeof payload.name === 'string' ? payload.name.trim() : '',
    email: typeof payload.email === 'string' ? payload.email.trim() : '',
    phone: typeof payload.phone === 'string' ? payload.phone.trim() : '',
    quantity: Number(rawQuantity),
    deliveryDate: typeof rawDeliveryDate === 'string' ? rawDeliveryDate.trim() : '',
    comment: typeof payload.comment === 'string' ? payload.comment.trim() : '',
    productId: payload.product_id ?? payload.productId ?? null,
  };
  if (!order.name || !order.email || rawQuantity === undefined || rawQuantity === null || rawQuantity === '') {
    return { error: 'Поля name, email и quantity обязательны' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(order.email)) {
    return { error: 'Укажите корректный email' };
  }
  if (!Number.isInteger(order.quantity) || order.quantity < 10) {
    return { error: 'Минимальный объём заказа — 10 кг' };
  }
  return {
    order: {
      ...order,
      phone: order.phone || null,
      deliveryDate: order.deliveryDate || null,
      comment: order.comment || null,
      productId: order.productId === null ? null : Number(order.productId),
    },
  };
}

router.get('/', adminOnly, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT o.*, COALESCE(
      json_agg(json_build_object('product_id', oi.product_id, 'quantity', oi.quantity, 'price', oi.price))
      FILTER (WHERE oi.id IS NOT NULL), '[]'
    ) AS items
    FROM orders o
    LEFT JOIN order_items oi ON oi.order_id = o.id
    GROUP BY o.id
    ORDER BY o.created_at DESC
  `);
  res.json(rows);
});

router.get('/my', requireAuth, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT o.*, COALESCE(
      json_agg(json_build_object('product_id', oi.product_id, 'quantity', oi.quantity, 'price', oi.price))
      FILTER (WHERE oi.id IS NOT NULL), '[]'
    ) AS items
    FROM orders o
    LEFT JOIN order_items oi ON oi.order_id = o.id
    WHERE o.buyer_id = $1
    GROUP BY o.id
    ORDER BY o.created_at DESC
  `, [req.user.id]);
  res.json(rows);
});

router.get('/incoming', requireAuth, async (req, res, next) => {
  if (!['admin', 'farmer'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Недостаточно прав' });
  }
  const { rows } = await pool.query(`
    SELECT o.*, u.name AS buyer_name, u.email AS buyer_email,
      COALESCE(json_agg(json_build_object('product_id', oi.product_id, 'quantity', oi.quantity, 'price', oi.price))
      FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
    FROM orders o
    JOIN users u ON u.id = o.buyer_id
    LEFT JOIN order_items oi ON oi.order_id = o.id
    GROUP BY o.id, u.name, u.email
    ORDER BY o.created_at DESC
  `);
  res.json(rows);
});

router.post('/', async (req, res, next) => {
  if (!Object.prototype.hasOwnProperty.call(req.body ?? {}, 'items')) {
    const result = parseOrder(req.body);
    if (result.error) return res.status(400).json({ error: result.error });
    const { productId, name, email, phone, quantity, deliveryDate, comment } = result.order;
    const { rows } = await pool.query(
      `INSERT INTO orders (product_id, name, email, phone, quantity, delivery_date, comment)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [productId, name, email, phone, quantity, deliveryDate, comment],
    );
    return res.status(201).json(rows[0]);
  }

  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Ошибка валидации',
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  const authHeader = req.headers.authorization || '';
  const [type, token] = authHeader.split(' ');
  if (type !== 'Bearer' || !token) return res.status(401).json({ error: 'Требуется вход в систему' });

  // Проверяем JWT здесь через middleware-путь без дублирования при тестах
  return requireAuth(req, res, () => createOrder(req, res));
});

async function createOrder(req, res) {
  const wanted = new Map();
  for (const item of req.body.items) {
    wanted.set(item.productId, (wanted.get(item.productId) || 0) + item.quantity);
  }
  const ids = [...wanted.keys()];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: products } = await client.query(
      'SELECT id, name, price, stock FROM products WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE',
      [ids],
    );
    if (products.length !== ids.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Товар не найден' });
    }
    const shortage = products
      .filter((product) => product.stock < wanted.get(product.id))
      .map((product) => ({
        productId: product.id,
        name: product.name,
        available: product.stock,
      }));
    if (shortage.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Недостаточно товара', details: shortage });
    }
    const total = products.reduce((sum, product) => sum + product.price * wanted.get(product.id), 0);
    const { rows: [order] } = await client.query(
      'INSERT INTO orders (buyer_id, total, address) VALUES ($1, $2, $3) RETURNING id, status, total, created_at',
      [req.user.id, total, req.body.address],
    );
    for (const product of products) {
      const quantity = wanted.get(product.id);
      await client.query(
        'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES ($1, $2, $3, $4)',
        [order.id, product.id, quantity, product.price],
      );
      await client.query(
        'UPDATE products SET stock = stock - $1 WHERE id = $2',
        [quantity, product.id],
      );
    }
    await client.query('COMMIT');
    res.status(201).json({ ...order, items: req.body.items });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

router.post('/:id/cancel', idParam, requireAuth, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [order] } = await client.query(
      'SELECT * FROM orders WHERE id = $1 FOR UPDATE',
      [req.params.id],
    );
    if (!order || (order.buyer_id !== req.user.id && req.user.role !== 'admin')) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Заказ не найден' });
    }
    if (order.status === 'cancelled') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Заказ уже отменён' });
    }
    await client.query(
      'UPDATE orders SET status = $1 WHERE id = $2',
      ['cancelled', order.id],
    );
    const { rows: items } = await client.query(
      'SELECT product_id, quantity FROM order_items WHERE order_id = $1',
      [order.id],
    );
    for (const item of items) {
      await client.query(
        'UPDATE products SET stock = stock + $1 WHERE id = $2',
        [item.quantity, item.product_id],
      );
    }
    await client.query('COMMIT');
    res.json({ ...order, status: 'cancelled' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

router.patch('/:id', idParam, adminOnly, async (req, res) => {
  const { status } = req.body ?? {};
  if (status === undefined || status === null || status === '') {
    return res.status(400).json({ error: 'Поле status обязательно' });
  }
  const allowedStatuses = ['new', 'confirmed', 'processing', 'shipped', 'done', 'cancelled'];
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ error: 'Недопустимый статус заявки' });
  }
  const { rows } = await pool.query(
    'UPDATE orders SET status = $1 WHERE id = $2 RETURNING *',
    [status, req.params.id],
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Заявка не найдена' });
  res.json(rows[0]);
});

export { router as ordersRouter };
export default router;

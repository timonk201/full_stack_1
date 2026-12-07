import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { idParam } from '../middleware/idParam.js';
import { validate } from '../middleware/validate.js';
import { validateQuery } from '../middleware/validateQuery.js';
import {
  productListQuerySchema,
  productSchema,
  productUpdateSchema,
} from '../validation/schemas.js';

const router = Router();
const adminOnly = [requireAuth, requireRole('admin')];
const productSorts = {
  id_asc: 'id ASC',
  name: 'name ASC, id ASC',
  name_asc: 'name ASC, id ASC',
  name_desc: 'name DESC, id DESC',
  price: 'price ASC, id ASC',
  price_asc: 'price ASC, id ASC',
  price_desc: 'price DESC, id DESC',
  created_at: 'created_at DESC, id DESC',
  newest: 'created_at DESC, id DESC',
  oldest: 'created_at ASC, id ASC',
};

router.get('/', validateQuery(productListQuerySchema), async (req, res) => {
  const {
    q, category, page = 1, limit = 12, sort = 'id_asc', paginated,
  } = req.valid;
  const values = [`%${q}%`];
  const filters = ['name ILIKE $1'];
  if (category !== undefined) {
    values.push(category);
    filters.push(`LOWER(category) = LOWER($${values.length})`);
  }
  const whereClause = filters.join(' AND ');
  const orderBy = productSorts[sort];

  if (!paginated) {
    const { rows } = await pool.query(
      `SELECT * FROM products WHERE ${whereClause} ORDER BY id`,
      values,
    );
    return res.json(rows);
  }

  const countResult = await pool.query(
    `SELECT COUNT(*)::integer AS total FROM products WHERE ${whereClause}`,
    values,
  );
  const total = countResult.rows[0].total;
  const offset = (page - 1) * limit;
  const limitParameter = values.length + 1;
  const offsetParameter = values.length + 2;
  const { rows } = await pool.query(
    `SELECT * FROM products
     WHERE ${whereClause}
     ORDER BY ${orderBy}
     LIMIT $${limitParameter} OFFSET $${offsetParameter}`,
    [...values, limit, offset],
  );

  res.set({
    'X-Total-Count': String(total),
    'X-Page': String(page),
    'X-Limit': String(limit),
    'X-Total-Pages': String(Math.ceil(total / limit)),
  });
  res.json(rows);
});

router.get('/categories', async (req, res) => {
  const { rows } = await pool.query(`
    SELECT category
    FROM (
      SELECT DISTINCT BTRIM(category) AS category
      FROM products
      WHERE NULLIF(BTRIM(category), '') IS NOT NULL
    ) AS categories
    ORDER BY LOWER(category), category
  `);
  res.json(rows.map(({ category }) => category));
});

router.get('/:id', idParam, async (req, res) => {
  const { rows } = await pool.query(
    'SELECT * FROM products WHERE id = $1',
    [req.params.id],
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Товар не найден' });
  }

  res.json(rows[0]);
});

router.post('/', adminOnly, validate(productSchema), async (req, res) => {
  const body = req.body;
  const { name, category, price, stock = 0, unit, image } = body;
  const { rows } = await pool.query(
    `INSERT INTO products (name, category, price, stock, unit, image)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [name, category ?? null, price, stock, unit ?? 'кг', image ?? null],
  );
  res.status(201).json(rows[0]);
});

router.put('/:id', idParam, ...adminOnly, validate(productSchema), async (req, res) => {
  const body = req.body;
  const { name, category, price, stock = 0, unit, image } = body;
  const { rows } = await pool.query(
    `UPDATE products
     SET name = $1, category = $2, price = $3, stock = $4, unit = $5, image = $6
     WHERE id = $7
     RETURNING *`,
    [name, category ?? null, price, stock, unit ?? 'кг', image ?? null, req.params.id],
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Товар не найден' });
  }

  res.json(rows[0]);
});

router.patch('/:id', idParam, ...adminOnly, validate(productUpdateSchema), async (req, res) => {
  const columns = {
    name: 'name',
    category: 'category',
    price: 'price',
    stock: 'stock',
    unit: 'unit',
    image: 'image',
  };
  const updates = Object.entries(req.body);
  const values = updates.map(([, value]) => value);
  const setClause = updates
    .map(([field], index) => `${columns[field]} = $${index + 1}`)
    .join(', ');
  values.push(req.params.id);

  const { rows } = await pool.query(
    `UPDATE products SET ${setClause} WHERE id = $${values.length} RETURNING *`,
    values,
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Товар не найден' });
  }

  res.json(rows[0]);
});

router.delete('/:id', idParam, ...adminOnly, async (req, res) => {
  const { rowCount } = await pool.query(
    'DELETE FROM products WHERE id = $1',
    [req.params.id],
  );
  if (rowCount === 0) {
    return res.status(404).json({ error: 'Товар не найден' });
  }

  res.status(204).end();
});

export { router as productsRouter };
export default router;
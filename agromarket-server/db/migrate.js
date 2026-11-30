import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool } from './pool.js';

const statements = [
  `CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id         SERIAL PRIMARY KEY,
    name       TEXT NOT NULL,
    category   TEXT,
    price      INTEGER NOT NULL CHECK (price >= 0),
    stock      INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    unit       TEXT NOT NULL DEFAULT 'кг',
    image      TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id            SERIAL PRIMARY KEY,
    buyer_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,
    user_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    name          TEXT,
    email         TEXT,
    phone         TEXT,
    quantity      INTEGER CHECK (quantity >= 10),
    delivery_date DATE,
    comment       TEXT,
    address       TEXT,
    total         INTEGER CHECK (total IS NULL OR total > 0),
    status        TEXT NOT NULL DEFAULT 'new'
                  CHECK (status IN ('new', 'confirmed', 'processing', 'shipped', 'done', 'cancelled')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE products ADD COLUMN IF NOT EXISTS stock INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE products DROP CONSTRAINT IF EXISTS products_stock_check`,
  `ALTER TABLE products ADD CONSTRAINT products_stock_check CHECK (stock >= 0)`,
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_id INTEGER REFERENCES users(id) ON DELETE SET NULL`,
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS address TEXT`,
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS total INTEGER`,
  `ALTER TABLE orders ALTER COLUMN name DROP NOT NULL`,
  `ALTER TABLE orders ALTER COLUMN email DROP NOT NULL`,
  `ALTER TABLE orders ALTER COLUMN quantity DROP NOT NULL`,
  `ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check`,
  `ALTER TABLE orders ADD CONSTRAINT orders_status_check
    CHECK (status IN ('new', 'confirmed', 'processing', 'shipped', 'done', 'cancelled'))`,
  `ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_total_check`,
  `ALTER TABLE orders ADD CONSTRAINT orders_total_check CHECK (total IS NULL OR total > 0)`,
  `CREATE TABLE IF NOT EXISTS order_items (
    id         SERIAL PRIMARY KEY,
    order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity   INTEGER NOT NULL CHECK (quantity >= 1),
    price      INTEGER NOT NULL CHECK (price >= 0)
  )`,
];

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const statement of statements) {
      await client.query(statement);
    }

    const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
    if (ADMIN_EMAIL && ADMIN_PASSWORD) {
      const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
      await client.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ('Администратор', $1, $2, 'admin')
         ON CONFLICT (email) DO NOTHING`,
        [ADMIN_EMAIL.toLowerCase(), hash],
      );
    }

    await client.query('COMMIT');
    console.log(`Миграция выполнена (инструкций: ${statements.length})`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

migrate()
  .catch((error) => {
    console.error('Миграция не удалась:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

BEGIN;

CREATE INDEX IF NOT EXISTS products_name_id_idx ON products (name ASC, id ASC);
CREATE INDEX IF NOT EXISTS products_price_id_idx ON products (price ASC, id ASC);
CREATE INDEX IF NOT EXISTS products_created_at_id_idx ON products (created_at ASC, id ASC);

COMMIT;

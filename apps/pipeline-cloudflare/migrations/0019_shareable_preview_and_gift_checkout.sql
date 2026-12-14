PRAGMA foreign_keys = ON;

CREATE TABLE book_shares (
  share_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(book_id),
  owner_id TEXT NOT NULL,
  share_token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  revoked_at TEXT
) STRICT;

CREATE UNIQUE INDEX idx_book_shares_one_active
  ON book_shares(book_id) WHERE revoked_at IS NULL;

CREATE INDEX idx_book_shares_book_active
  ON book_shares(book_id, revoked_at);

ALTER TABLE orders ADD COLUMN checkout_token TEXT;
ALTER TABLE orders ADD COLUMN checkout_expires_at TEXT;
ALTER TABLE orders ADD COLUMN is_gift INTEGER NOT NULL DEFAULT 0 CHECK (is_gift IN (0, 1));
ALTER TABLE orders ADD COLUMN book_version_hash TEXT;
ALTER TABLE orders ADD COLUMN payer_name TEXT;
ALTER TABLE orders ADD COLUMN payer_email TEXT;
ALTER TABLE orders ADD COLUMN gift_message TEXT;

CREATE UNIQUE INDEX idx_orders_checkout_token
  ON orders(checkout_token) WHERE checkout_token IS NOT NULL;

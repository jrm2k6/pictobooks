PRAGMA foreign_keys = ON;

CREATE TABLE orders (
  order_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  book_id TEXT NOT NULL REFERENCES books(book_id),
  run_id TEXT NOT NULL REFERENCES book_runs(run_id),
  mode TEXT NOT NULL CHECK (mode IN ('preview_only', 'full_book')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
  paid_page_count INTEGER NOT NULL CHECK (paid_page_count >= 1 AND paid_page_count <= 30),
  base_included_pages INTEGER NOT NULL DEFAULT 5,
  base_cents INTEGER NOT NULL DEFAULT 499,
  extra_page_cents INTEGER NOT NULL DEFAULT 75,
  total_cents INTEGER NOT NULL CHECK (total_cents >= 499),
  currency TEXT NOT NULL DEFAULT 'usd',
  stripe_checkout_session_id TEXT UNIQUE,
  stripe_payment_intent_id TEXT,
  remainder_run_id TEXT REFERENCES book_runs(run_id),
  created_at TEXT NOT NULL,
  paid_at TEXT
) STRICT;

CREATE INDEX idx_orders_book_status ON orders(book_id, status);
CREATE INDEX idx_orders_user_created ON orders(user_id, created_at);

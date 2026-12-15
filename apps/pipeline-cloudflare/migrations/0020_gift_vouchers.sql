PRAGMA defer_foreign_keys = ON;

CREATE TABLE gift_vouchers (
  voucher_id TEXT PRIMARY KEY,
  buyer_user_id TEXT NOT NULL,
  voucher_token TEXT NOT NULL UNIQUE,
  voucher_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN (
    'pending_payment', 'active', 'claimed', 'redeemed', 'expired', 'refunded', 'disputed'
  )),
  page_count INTEGER NOT NULL CHECK (page_count >= 5 AND page_count <= 30),
  base_included_pages INTEGER NOT NULL DEFAULT 5,
  base_cents INTEGER NOT NULL DEFAULT 499,
  extra_page_cents INTEGER NOT NULL DEFAULT 75,
  total_cents INTEGER NOT NULL CHECK (total_cents >= 499),
  currency TEXT NOT NULL DEFAULT 'usd' CHECK (currency IN ('usd', 'eur')),
  locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'fr')),

  buyer_name TEXT,
  buyer_email TEXT,
  recipient_name TEXT,
  recipient_email TEXT,
  gift_message TEXT,

  stripe_checkout_session_id TEXT UNIQUE,
  stripe_payment_intent_id TEXT,
  paid_at TEXT,

  buyer_email_sent_at TEXT,
  recipient_email_sent_at TEXT,
  recipient_email_resend_count INTEGER NOT NULL DEFAULT 0,
  recipient_email_last_error TEXT,

  claimed_by_user_id TEXT,
  claimed_at TEXT,
  redeemed_book_id TEXT REFERENCES books(book_id),
  redeemed_order_id TEXT REFERENCES orders(order_id),
  redeemed_at TEXT,

  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE INDEX idx_gift_vouchers_buyer_created
  ON gift_vouchers(buyer_user_id, created_at);
CREATE INDEX idx_gift_vouchers_claimed_user
  ON gift_vouchers(claimed_by_user_id, status);
CREATE INDEX idx_gift_vouchers_payment_intent
  ON gift_vouchers(stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;
CREATE INDEX idx_gift_vouchers_status_created
  ON gift_vouchers(status, created_at);

CREATE TABLE orders_new (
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
  total_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  stripe_checkout_session_id TEXT UNIQUE,
  stripe_payment_intent_id TEXT,
  remainder_run_id TEXT REFERENCES book_runs(run_id),
  created_at TEXT NOT NULL,
  paid_at TEXT,
  checkout_token TEXT,
  checkout_expires_at TEXT,
  is_gift INTEGER NOT NULL DEFAULT 0 CHECK (is_gift IN (0, 1)),
  book_version_hash TEXT,
  payer_name TEXT,
  payer_email TEXT,
  gift_message TEXT,
  gift_voucher_id TEXT REFERENCES gift_vouchers(voucher_id),
  CHECK (
    (gift_voucher_id IS NOT NULL AND total_cents = 0)
    OR (gift_voucher_id IS NULL AND total_cents >= 499)
  )
) STRICT;

INSERT INTO orders_new (
  order_id, user_id, book_id, run_id, mode, status, paid_page_count,
  base_included_pages, base_cents, extra_page_cents, total_cents,
  currency, stripe_checkout_session_id, stripe_payment_intent_id,
  remainder_run_id, created_at, paid_at, checkout_token,
  checkout_expires_at, is_gift, book_version_hash, payer_name,
  payer_email, gift_message, gift_voucher_id
)
SELECT
  order_id, user_id, book_id, run_id, mode, status, paid_page_count,
  base_included_pages, base_cents, extra_page_cents, total_cents,
  currency, stripe_checkout_session_id, stripe_payment_intent_id,
  remainder_run_id, created_at, paid_at, checkout_token,
  checkout_expires_at, is_gift, book_version_hash, payer_name,
  payer_email, gift_message, NULL
FROM orders;

DROP TABLE orders;
ALTER TABLE orders_new RENAME TO orders;

CREATE INDEX idx_orders_book_status ON orders(book_id, status);
CREATE INDEX idx_orders_user_created ON orders(user_id, created_at);
CREATE UNIQUE INDEX idx_orders_book_paid
  ON orders(book_id) WHERE status = 'paid';
CREATE UNIQUE INDEX idx_orders_checkout_token
  ON orders(checkout_token) WHERE checkout_token IS NOT NULL;
CREATE UNIQUE INDEX idx_orders_gift_voucher
  ON orders(gift_voucher_id) WHERE gift_voucher_id IS NOT NULL;

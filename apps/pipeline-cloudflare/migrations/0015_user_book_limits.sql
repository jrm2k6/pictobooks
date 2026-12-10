CREATE TABLE IF NOT EXISTS user_book_limits (
  email TEXT PRIMARY KEY,
  max_books INTEGER NOT NULL CHECK (max_books >= 1),
  note TEXT,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alpha_invites (
  email TEXT PRIMARY KEY,
  note TEXT,
  invited_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

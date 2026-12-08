-- Add cover illustration selection and back-page dedication note columns to books (all nullable for backward compat)
ALTER TABLE books ADD COLUMN cover_page_id TEXT;
ALTER TABLE books ADD COLUMN dedication_note TEXT;
ALTER TABLE books ADD COLUMN dedication_from TEXT;

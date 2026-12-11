-- Add cover template and cover color mode columns to books (nullable for backward compatibility)
ALTER TABLE books ADD COLUMN cover_template TEXT;
ALTER TABLE books ADD COLUMN cover_color_mode TEXT;

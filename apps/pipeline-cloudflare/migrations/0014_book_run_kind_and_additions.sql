ALTER TABLE book_runs
  ADD COLUMN run_kind TEXT NOT NULL DEFAULT 'primary'
    CHECK (run_kind IN ('primary', 'page_addition', 'candidate_regeneration', 'photo_replacement'));

ALTER TABLE book_runs
  ADD COLUMN parent_run_id TEXT REFERENCES book_runs(run_id);

CREATE INDEX IF NOT EXISTS idx_book_runs_parent_run_id
  ON book_runs (parent_run_id)
  WHERE parent_run_id IS NOT NULL;

UPDATE book_runs
SET run_kind = (
      SELECT kind
      FROM book_run_regenerations
      WHERE new_run_id = book_runs.run_id
    ),
    parent_run_id = (
      SELECT source_run_id
      FROM book_run_regenerations
      WHERE new_run_id = book_runs.run_id
    )
WHERE EXISTS (
  SELECT 1
  FROM book_run_regenerations
  WHERE new_run_id = book_runs.run_id
);

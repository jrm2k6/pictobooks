PRAGMA defer_foreign_keys = ON;

CREATE TABLE artifact_relations_backup (
  artifact_id TEXT NOT NULL,
  source_artifact_id TEXT NOT NULL,
  relation_kind TEXT NOT NULL
) STRICT;
INSERT INTO artifact_relations_backup (artifact_id, source_artifact_id, relation_kind)
SELECT artifact_id, source_artifact_id, relation_kind FROM artifact_relations;
DELETE FROM artifact_relations;

CREATE TABLE qa_results_backup (
  qa_result_id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL,
  qa_kind TEXT NOT NULL,
  status TEXT NOT NULL,
  overall_score REAL,
  artifact_id TEXT,
  created_at TEXT NOT NULL
) STRICT;
INSERT INTO qa_results_backup (
  qa_result_id, candidate_id, qa_kind, status, overall_score, artifact_id, created_at
)
SELECT
  qa_result_id, candidate_id, qa_kind, status, overall_score, artifact_id, created_at
FROM qa_results;
DELETE FROM qa_results;

CREATE TABLE canonical_references_backup (
  canonical_reference_id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL,
  style_pack_version TEXT NOT NULL,
  style_pack_revision INTEGER NOT NULL,
  artifact_id TEXT NOT NULL,
  promoted_by TEXT NOT NULL,
  promoted_at TEXT NOT NULL,
  retired_at TEXT
) STRICT;
INSERT INTO canonical_references_backup (
  canonical_reference_id, review_id, candidate_id, style_pack_version,
  style_pack_revision, artifact_id, promoted_by, promoted_at, retired_at
)
SELECT
  canonical_reference_id, review_id, candidate_id, style_pack_version,
  style_pack_revision, artifact_id, promoted_by, promoted_at, retired_at
FROM canonical_references;
DELETE FROM canonical_references;

CREATE TABLE artifacts_new (
  artifact_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES book_runs(run_id),
  page_id TEXT REFERENCES pages(page_id),
  producing_operation_id TEXT REFERENCES operations(operation_id),
  object_key TEXT NOT NULL UNIQUE,
  artifact_kind TEXT NOT NULL CHECK (artifact_kind IN (
    'source_photo', 'normalized_photo', 'page_brief', 'candidate_raw',
    'candidate_clean', 'candidate_thumb', 'print_qa', 'style_qa', 'style_bible',
    'canonical_reference', 'book_export'
  )),
  schema_version TEXT NOT NULL,
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  mime_type TEXT NOT NULL,
  provider TEXT,
  model TEXT,
  retention_class TEXT NOT NULL CHECK (retention_class IN ('source', 'derived', 'canonical', 'export', 'audit')),
  deleted_at TEXT,
  created_at TEXT NOT NULL
) STRICT;

INSERT INTO artifacts_new (
  artifact_id, run_id, page_id, producing_operation_id, object_key,
  artifact_kind, schema_version, sha256, byte_size, mime_type,
  provider, model, retention_class, deleted_at, created_at
)
SELECT
  artifact_id, run_id, page_id, producing_operation_id, object_key,
  artifact_kind, schema_version, sha256, byte_size, mime_type,
  provider, model, retention_class, deleted_at, created_at
FROM artifacts;

DROP TABLE artifacts;
ALTER TABLE artifacts_new RENAME TO artifacts;
CREATE INDEX artifacts_run_page_idx ON artifacts(run_id, page_id);

INSERT INTO artifact_relations (artifact_id, source_artifact_id, relation_kind)
SELECT artifact_id, source_artifact_id, relation_kind FROM artifact_relations_backup;
DROP TABLE artifact_relations_backup;

INSERT INTO qa_results (
  qa_result_id, candidate_id, qa_kind, status, overall_score, artifact_id, created_at
)
SELECT
  qa_result_id, candidate_id, qa_kind, status, overall_score, artifact_id, created_at
FROM qa_results_backup;
DROP TABLE qa_results_backup;

INSERT INTO canonical_references (
  canonical_reference_id, review_id, candidate_id, style_pack_version,
  style_pack_revision, artifact_id, promoted_by, promoted_at, retired_at
)
SELECT
  canonical_reference_id, review_id, candidate_id, style_pack_version,
  style_pack_revision, artifact_id, promoted_by, promoted_at, retired_at
FROM canonical_references_backup;
DROP TABLE canonical_references_backup;

ALTER TABLE candidates ADD COLUMN thumb_artifact_id TEXT;

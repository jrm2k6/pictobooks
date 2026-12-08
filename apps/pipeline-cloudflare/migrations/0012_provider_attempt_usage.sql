-- Add nullable usage metadata, returned model version, resolution, usage-derived cost, and latency columns to provider_attempts.
-- Existing estimated_cost_micros and actual_cost_micros semantics and budget-ceiling triggers remain unchanged.
ALTER TABLE provider_attempts ADD COLUMN operation_kind TEXT;
ALTER TABLE provider_attempts ADD COLUMN returned_model TEXT;
ALTER TABLE provider_attempts ADD COLUMN resolution TEXT;
ALTER TABLE provider_attempts ADD COLUMN input_tokens INTEGER;
ALTER TABLE provider_attempts ADD COLUMN output_tokens INTEGER;
ALTER TABLE provider_attempts ADD COLUMN thinking_tokens INTEGER;
ALTER TABLE provider_attempts ADD COLUMN usage_cost_micros INTEGER;
ALTER TABLE provider_attempts ADD COLUMN latency_ms INTEGER;

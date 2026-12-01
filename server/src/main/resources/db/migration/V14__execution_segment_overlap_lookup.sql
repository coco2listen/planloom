-- 已结束的有效时段互不重叠。开始时刻早于待写入终点的时段中，
-- 最晚开始的一段也最晚结束，因此只需检查该时段。运行时段单独检查。
CREATE INDEX ix_execution_segment_active_start
  ON execution_segment (started_at, ended_at) WHERE voided_at IS NULL;

DROP TRIGGER trg_execution_segment_overlap_ins;
DROP TRIGGER trg_execution_segment_overlap_upd;

CREATE TRIGGER trg_execution_segment_overlap_ins BEFORE INSERT ON execution_segment
WHEN NEW.voided_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'SEGMENT_OVERLAP')
  WHERE NEW.started_at < (
    SELECT s.ended_at FROM execution_segment s INDEXED BY ix_execution_segment_active_start
    WHERE s.voided_at IS NULL AND s.ended_at IS NOT NULL
      AND s.started_at < COALESCE(NEW.ended_at, 9223372036854775807)
    ORDER BY s.started_at DESC LIMIT 1
  ) OR EXISTS (
    SELECT 1 FROM execution_segment s INDEXED BY uq_execution_segment_running
    WHERE s.voided_at IS NULL AND s.ended_at IS NULL
      AND s.started_at < COALESCE(NEW.ended_at, 9223372036854775807)
      AND NEW.started_at < 9223372036854775807
  );
END;
CREATE TRIGGER trg_execution_segment_overlap_upd BEFORE UPDATE OF started_at, ended_at, voided_at ON execution_segment
WHEN NEW.voided_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'SEGMENT_OVERLAP')
  WHERE NEW.started_at < (
    SELECT s.ended_at FROM execution_segment s INDEXED BY ix_execution_segment_active_start
    WHERE s.id <> NEW.id AND s.voided_at IS NULL AND s.ended_at IS NOT NULL
      AND s.started_at < COALESCE(NEW.ended_at, 9223372036854775807)
    ORDER BY s.started_at DESC LIMIT 1
  ) OR EXISTS (
    SELECT 1 FROM execution_segment s INDEXED BY uq_execution_segment_running
    WHERE s.id <> NEW.id AND s.voided_at IS NULL AND s.ended_at IS NULL
      AND s.started_at < COALESCE(NEW.ended_at, 9223372036854775807)
      AND NEW.started_at < 9223372036854775807
  );
END;

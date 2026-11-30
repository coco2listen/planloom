-- 作息记录复用活动的备注和计时，槽位按所属业务日期、标签及实际区间标识。
ALTER TABLE unplanned_activity ADD COLUMN schedule_start_at INTEGER;
ALTER TABLE unplanned_activity ADD COLUMN schedule_end_at INTEGER CHECK (
  (schedule_start_at IS NULL AND schedule_end_at IS NULL)
  OR (typeof(schedule_start_at) = 'integer' AND typeof(schedule_end_at) = 'integer'
    AND schedule_start_at < schedule_end_at AND task_id IS NULL)
);
CREATE UNIQUE INDEX uq_unplanned_activity_schedule_slot
  ON unplanned_activity (business_date, activity_tag_id, schedule_start_at, schedule_end_at)
  WHERE schedule_start_at IS NOT NULL;

-- 时段按实际开始归属业务日，计划项和作息记录可以在任意业务日执行。
CREATE TABLE execution_segment_replacement (
  id                    INTEGER PRIMARY KEY,
  plan_item_id          INTEGER REFERENCES plan_item (id) ON DELETE RESTRICT,
  unplanned_activity_id INTEGER REFERENCES unplanned_activity (id) ON DELETE RESTRICT,
  business_date         TEXT    NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,
  started_at            INTEGER NOT NULL,
  ended_at              INTEGER,
  voided_at             INTEGER,
  void_source           TEXT    CHECK (void_source IN ('SELF', 'ACTIVITY')),
  version               INTEGER NOT NULL DEFAULT 0,
  created_at            INTEGER NOT NULL,
  updated_at            INTEGER NOT NULL,
  CHECK ((voided_at IS NULL) = (void_source IS NULL)),
  CHECK (void_source IS NOT 'ACTIVITY' OR unplanned_activity_id IS NOT NULL),
  CHECK ((plan_item_id IS NULL) <> (unplanned_activity_id IS NULL)),
  CHECK (ended_at IS NULL OR ended_at > started_at)
);
INSERT INTO execution_segment_replacement (id, plan_item_id, unplanned_activity_id, business_date,
  started_at, ended_at, voided_at, void_source, version, created_at, updated_at)
SELECT id, plan_item_id, unplanned_activity_id, business_date, started_at, ended_at,
  voided_at, void_source, version, created_at, updated_at FROM execution_segment;

-- 先迁移时段与目标关联，再替换被引用的表，迁移期间保持外键开启。
CREATE TABLE execution_segment_goal_replacement (
  execution_segment_id INTEGER NOT NULL REFERENCES execution_segment_replacement (id) ON DELETE RESTRICT,
  goal_id              INTEGER NOT NULL REFERENCES goal (id) ON DELETE RESTRICT,
  PRIMARY KEY (execution_segment_id, goal_id)
);
INSERT INTO execution_segment_goal_replacement (execution_segment_id, goal_id)
SELECT execution_segment_id, goal_id FROM execution_segment_goal;

DROP TABLE execution_segment_goal;
DROP TABLE execution_segment;
ALTER TABLE execution_segment_replacement RENAME TO execution_segment;
ALTER TABLE execution_segment_goal_replacement RENAME TO execution_segment_goal;

CREATE INDEX ix_execution_segment_goal_goal ON execution_segment_goal (goal_id);
CREATE INDEX ix_execution_segment_plan_item ON execution_segment (plan_item_id);
CREATE INDEX ix_execution_segment_unplanned ON execution_segment (unplanned_activity_id);
CREATE INDEX ix_execution_segment_date ON execution_segment (business_date);
CREATE INDEX ix_execution_segment_started ON execution_segment (started_at);
CREATE UNIQUE INDEX uq_execution_segment_running ON execution_segment ((ended_at IS NULL))
  WHERE ended_at IS NULL AND voided_at IS NULL;

CREATE TRIGGER trg_execution_segment_overlap_ins BEFORE INSERT ON execution_segment
WHEN NEW.voided_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'SEGMENT_OVERLAP') WHERE EXISTS (
    SELECT 1 FROM execution_segment s
    WHERE s.voided_at IS NULL
      AND s.started_at < COALESCE(NEW.ended_at, 9223372036854775807)
      AND NEW.started_at < COALESCE(s.ended_at, 9223372036854775807));
END;
CREATE TRIGGER trg_execution_segment_overlap_upd BEFORE UPDATE OF started_at, ended_at, voided_at ON execution_segment
WHEN NEW.voided_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'SEGMENT_OVERLAP') WHERE EXISTS (
    SELECT 1 FROM execution_segment s
    WHERE s.id <> NEW.id AND s.voided_at IS NULL
      AND s.started_at < COALESCE(NEW.ended_at, 9223372036854775807)
      AND NEW.started_at < COALESCE(s.ended_at, 9223372036854775807));
END;

-- 所属计划外活动已作废时，时段不能单独恢复。
CREATE TRIGGER trg_execution_segment_activity_voided BEFORE UPDATE OF voided_at ON execution_segment
WHEN NEW.voided_at IS NULL AND NEW.unplanned_activity_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'ACTIVITY_VOIDED') WHERE EXISTS (
    SELECT 1 FROM unplanned_activity a WHERE a.id = NEW.unplanned_activity_id AND a.voided_at IS NOT NULL);
END;

CREATE TRIGGER trg_execution_segment_day_ins BEFORE INSERT ON execution_segment
BEGIN
  SELECT RAISE(ABORT, 'SEGMENT_OUTSIDE_BUSINESS_DAY') WHERE NOT EXISTS (
    SELECT 1 FROM business_day d
    WHERE d.business_date = NEW.business_date AND d.start_at <= NEW.started_at AND NEW.started_at < d.end_at);
END;
CREATE TRIGGER trg_execution_segment_day_upd BEFORE UPDATE OF started_at, business_date ON execution_segment
BEGIN
  SELECT RAISE(ABORT, 'SEGMENT_OUTSIDE_BUSINESS_DAY') WHERE NOT EXISTS (
    SELECT 1 FROM business_day d
    WHERE d.business_date = NEW.business_date AND d.start_at <= NEW.started_at AND NEW.started_at < d.end_at);
END;

-- 普通计划外活动的所属业务日期仍与时段的实际开始业务日期一致。
CREATE TRIGGER trg_execution_segment_activity_day_ins BEFORE INSERT ON execution_segment
BEGIN
  SELECT RAISE(ABORT, 'SEGMENT_OUTSIDE_ACTIVITY_DAY') WHERE EXISTS (
    SELECT 1 FROM unplanned_activity a
    WHERE a.id = NEW.unplanned_activity_id AND a.schedule_start_at IS NULL AND a.business_date <> NEW.business_date);
END;
CREATE TRIGGER trg_execution_segment_activity_day_upd BEFORE UPDATE OF unplanned_activity_id, business_date ON execution_segment
BEGIN
  SELECT RAISE(ABORT, 'SEGMENT_OUTSIDE_ACTIVITY_DAY') WHERE EXISTS (
    SELECT 1 FROM unplanned_activity a
    WHERE a.id = NEW.unplanned_activity_id AND a.schedule_start_at IS NULL AND a.business_date <> NEW.business_date);
END;
CREATE TRIGGER trg_unplanned_activity_segment_day_upd BEFORE UPDATE OF business_date, schedule_start_at ON unplanned_activity
WHEN NEW.schedule_start_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'SEGMENT_OUTSIDE_ACTIVITY_DAY') WHERE EXISTS (
    SELECT 1 FROM execution_segment s WHERE s.unplanned_activity_id = NEW.id AND s.business_date <> NEW.business_date);
END;

DROP TABLE week_template_slot;
DROP TABLE week_template_version;

CREATE TABLE schedule_template_version (
  id           INTEGER PRIMARY KEY,
  effective_at INTEGER NOT NULL,
  saved_at     INTEGER NOT NULL,
  superseded  INTEGER NOT NULL DEFAULT 0 CHECK (superseded IN (0, 1)),
  weekday_mask INTEGER NOT NULL CHECK (weekday_mask BETWEEN 0 AND 127),
  operation_id INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT
);
CREATE INDEX ix_schedule_template_effective ON schedule_template_version (effective_at, id);

CREATE TABLE schedule_template_slot (
  id                  INTEGER PRIMARY KEY,
  template_version_id INTEGER NOT NULL REFERENCES schedule_template_version (id) ON DELETE RESTRICT,
  weekday             INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 7), -- 0 为基础模板，1 至 7 为星期覆盖
  start_time          TEXT    NOT NULL CHECK (start_time GLOB '[0-2][0-9]:[0-5][0-9]' AND start_time < '24:00'),
  end_time            TEXT    NOT NULL CHECK (end_time GLOB '[0-2][0-9]:[0-5][0-9]' AND end_time < '24:00'),
  activity_tag_id     INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  activity_name       TEXT,
  fixed_occupied      INTEGER NOT NULL DEFAULT 0 CHECK (fixed_occupied IN (0, 1)),
  UNIQUE (template_version_id, weekday, start_time)
);
CREATE INDEX ix_schedule_template_slot_tag ON schedule_template_slot (activity_tag_id);

-- 例外保留各次编辑的时段。删除后可以为同一业务日建立新的例外。
ALTER TABLE schedule_exception_slot RENAME TO old_schedule_exception_slot;
ALTER TABLE schedule_exception RENAME TO old_schedule_exception;
DROP INDEX uq_schedule_exception_slot_start_anchor;
DROP INDEX uq_schedule_exception_slot_end_anchor;
DROP INDEX uq_schedule_exception_slot_start;
DROP INDEX ix_schedule_exception_slot_tag;

CREATE TABLE schedule_exception (
  id            INTEGER PRIMARY KEY,
  business_date TEXT    NOT NULL CHECK (date(business_date) IS business_date),
  version       INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  deleted       INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE UNIQUE INDEX uq_schedule_exception_active ON schedule_exception (business_date) WHERE deleted = 0;
CREATE INDEX ix_schedule_exception_date ON schedule_exception (business_date);

CREATE TABLE schedule_exception_revision (
  id                    INTEGER PRIMARY KEY,
  schedule_exception_id INTEGER NOT NULL REFERENCES schedule_exception (id) ON DELETE RESTRICT,
  exception_version     INTEGER NOT NULL,
  effective_at          INTEGER NOT NULL,
  deleted               INTEGER NOT NULL CHECK (deleted IN (0, 1)),
  UNIQUE (schedule_exception_id, exception_version)
);

CREATE TABLE schedule_exception_slot (
  id                    INTEGER PRIMARY KEY,
  schedule_exception_id INTEGER NOT NULL REFERENCES schedule_exception (id) ON DELETE RESTRICT,
  exception_version     INTEGER NOT NULL,
  start_local           TEXT    CHECK (start_local GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]'),  -- NULL：业务日起点
  end_local             TEXT    CHECK (end_local GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]'),    -- NULL：业务日终点
  start_offset_minutes  INTEGER,              -- 仅在夏令时重叠需取较晚偏移时填写；NULL 取较早偏移（ADR 0001）
  end_offset_minutes    INTEGER,
  activity_tag_id       INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  activity_name         TEXT,
  fixed_occupied        INTEGER NOT NULL DEFAULT 0 CHECK (fixed_occupied IN (0, 1)),
  CHECK (start_local IS NOT NULL OR start_offset_minutes IS NULL),
  CHECK (end_local IS NOT NULL OR end_offset_minutes IS NULL),
  CHECK (start_local IS NULL OR end_local IS NULL OR end_local > start_local
         OR start_offset_minutes IS NOT NULL OR end_offset_minutes IS NOT NULL)
);
-- 每份例外最多一个起点锚定时段、一个终点锚定时段（可为同一行：单时段覆盖全天）
CREATE UNIQUE INDEX uq_schedule_exception_slot_start_anchor ON schedule_exception_slot (schedule_exception_id, exception_version) WHERE start_local IS NULL;
CREATE UNIQUE INDEX uq_schedule_exception_slot_end_anchor ON schedule_exception_slot (schedule_exception_id, exception_version) WHERE end_local IS NULL;
-- 非锚定开始时刻唯一；偏移通常为 NULL，用表达式避免 NULL 互不相等导致复合唯一失效
CREATE UNIQUE INDEX uq_schedule_exception_slot_start ON schedule_exception_slot (schedule_exception_id, exception_version, start_local, IFNULL(start_offset_minutes, -100000)) WHERE start_local IS NOT NULL;
CREATE INDEX ix_schedule_exception_slot_tag ON schedule_exception_slot (activity_tag_id);

INSERT INTO schedule_exception (id, business_date, version, created_at, updated_at)
SELECT id, business_date, version, created_at, updated_at FROM old_schedule_exception;
-- 升级前的作息例外整日生效，保留原有的整日适用语义。
INSERT INTO schedule_exception_revision (schedule_exception_id, exception_version, effective_at, deleted)
SELECT id, version, -9223372036854775808, 0 FROM schedule_exception;
INSERT INTO schedule_exception_slot (
  id, schedule_exception_id, exception_version, start_local, end_local, start_offset_minutes, end_offset_minutes,
  activity_tag_id, activity_name, fixed_occupied
)
SELECT s.id, s.schedule_exception_id, e.version, s.start_local, s.end_local, s.start_offset_minutes, s.end_offset_minutes,
       s.activity_tag_id, s.activity_name, s.fixed_occupied
FROM old_schedule_exception_slot s JOIN schedule_exception e ON e.id = s.schedule_exception_id;
DROP TABLE old_schedule_exception_slot;
DROP TABLE old_schedule_exception;

DROP TRIGGER trg_day_boundary_setting_immutable;
CREATE TRIGGER trg_day_boundary_setting_immutable BEFORE UPDATE ON day_boundary_setting
WHEN EXISTS (SELECT 1 FROM business_day)
BEGIN SELECT RAISE(ABORT, 'HISTORY_IMMUTABLE'); END;

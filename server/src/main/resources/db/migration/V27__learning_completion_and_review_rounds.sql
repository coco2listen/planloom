-- 保留正式版本、计划外活动和达标的原引用与历史约束。
PRAGMA defer_foreign_keys = ON;

DROP TRIGGER trg_execution_segment_activity_voided;

DROP TRIGGER trg_execution_segment_activity_day_ins;

DROP TRIGGER trg_execution_segment_activity_day_upd;

CREATE TABLE review_sequence_next (
  id                 INTEGER PRIMARY KEY,
  task_id            INTEGER NOT NULL REFERENCES task (id) ON DELETE RESTRICT,
  status             TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'ENDED', 'VOIDED')),
  base_business_date TEXT    REFERENCES business_day (business_date) ON DELETE RESTRICT,
  learning_business_date TEXT,
  interval_days      TEXT    NOT NULL CHECK (json_valid(interval_days)
    AND json_type(interval_days) = 'array' AND json_array_length(interval_days) >= 5),
  learning_topic     TEXT,
  learning_content   TEXT,
  manually_ended     INTEGER NOT NULL DEFAULT 0 CHECK (manually_ended IN (0, 1)),
  version            INTEGER NOT NULL DEFAULT 0,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  UNIQUE (id, task_id),
  CHECK (base_business_date IS NOT NULL OR learning_business_date IS NOT NULL),
  CHECK ((learning_content IS NULL) = (learning_business_date IS NULL)),
  CHECK (learning_topic IS NULL OR learning_content IS NOT NULL),
  CHECK (manually_ended = 0 OR status = 'ENDED')
);

INSERT INTO review_sequence_next (id, task_id, status, base_business_date, version, created_at, updated_at, interval_days)
SELECT id, task_id, status, base_business_date, version, created_at, updated_at,
       json_array(interval_days_1, interval_days_2, interval_days_3, interval_days_4, interval_days_5)
FROM review_sequence;

CREATE TABLE plan_version_item_next (
  plan_version_id    INTEGER NOT NULL,
  plan_item_id       INTEGER NOT NULL,
  business_date      TEXT    NOT NULL,
  kind               TEXT    NOT NULL CHECK (kind IN ('TASK', 'REVIEW', 'LIFE')),
  task_id            INTEGER REFERENCES task (id) ON DELETE RESTRICT,
  review_sequence_id INTEGER,
  review_round       INTEGER CHECK (review_round IS NULL
    OR (typeof(review_round) = 'integer' AND review_round BETWEEN 1 AND 2147483647)),
  review_due_date    TEXT CHECK (review_due_date IS NULL OR kind = 'REVIEW'),
  activity_tag_id    INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  start_at           INTEGER NOT NULL,
  end_at             INTEGER NOT NULL,
  life_title         TEXT,
  ai_reason          TEXT,
  work_intent        TEXT CHECK (work_intent IS NULL OR (work_intent IN ('OUTCOME', 'PARTICIPATION') AND kind <> 'LIFE')),
  rest_delay_minutes INTEGER CHECK (rest_delay_minutes IS NULL OR (rest_delay_minutes > 0 AND kind <> 'LIFE')),
  delayed_rest_minutes INTEGER CHECK (
    (rest_delay_minutes IS NULL AND delayed_rest_minutes IS NULL) OR
    (rest_delay_minutes IS NOT NULL AND delayed_rest_minutes IS NOT NULL AND delayed_rest_minutes > 0)
  ),
  PRIMARY KEY (plan_version_id, plan_item_id),
  FOREIGN KEY (plan_version_id, business_date) REFERENCES plan_version (id, business_date) ON DELETE RESTRICT,
  FOREIGN KEY (plan_item_id, business_date) REFERENCES plan_item (id, business_date) ON DELETE RESTRICT,
  FOREIGN KEY (review_sequence_id, task_id) REFERENCES review_sequence (id, task_id) ON DELETE RESTRICT,
  CHECK (end_at > start_at),
  CHECK (
    (kind = 'TASK'   AND task_id IS NOT NULL AND review_sequence_id IS NULL AND review_round IS NULL) OR
    (kind = 'REVIEW' AND task_id IS NOT NULL AND review_sequence_id IS NOT NULL AND review_round IS NOT NULL) OR
    (kind = 'LIFE'   AND task_id IS NULL     AND review_sequence_id IS NULL AND review_round IS NULL)
  ),
  CHECK ((kind = 'LIFE' AND life_title IS NOT NULL AND trim(life_title, char(32, 9, 10, 11, 12, 13, 160, 12288)) <> '') OR (kind <> 'LIFE' AND life_title IS NULL))
);

-- 旧首轮以升级前读到的原序列基准和间隔作为到期日。后续旧轮没有独立快照，沿用历史读取规则。
INSERT INTO plan_version_item_next (
  plan_version_id, plan_item_id, business_date, kind, task_id, review_sequence_id, review_round,
  review_due_date, activity_tag_id, start_at, end_at, life_title, ai_reason, work_intent,
  rest_delay_minutes, delayed_rest_minutes
)
SELECT i.plan_version_id, i.plan_item_id, i.business_date, i.kind, i.task_id, i.review_sequence_id, i.review_round,
       CASE WHEN i.review_round = 1 THEN date(s.base_business_date, printf('+%d days', s.interval_days_1)) END,
       i.activity_tag_id, i.start_at, i.end_at, i.life_title, i.ai_reason, i.work_intent,
       i.rest_delay_minutes, i.delayed_rest_minutes
FROM plan_version_item i LEFT JOIN review_sequence s ON s.id = i.review_sequence_id;

CREATE TABLE unplanned_activity_next (
  id                 INTEGER PRIMARY KEY,
  business_date      TEXT    NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,
  name               TEXT    NOT NULL,
  activity_tag_id    INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  task_id            INTEGER REFERENCES task (id) ON DELETE RESTRICT,
  is_review          INTEGER NOT NULL DEFAULT 0 CHECK (is_review IN (0, 1)),
  review_sequence_id INTEGER,
  review_round       INTEGER CHECK (review_round IS NULL
    OR (typeof(review_round) = 'integer' AND review_round BETWEEN 1 AND 2147483647)),
  estimated_progress INTEGER CHECK (estimated_progress BETWEEN 0 AND 100),
  execution_position TEXT,
  issue              TEXT,
  note               TEXT,
  note_voided_at     INTEGER,
  voided_at          INTEGER,
  version            INTEGER NOT NULL DEFAULT 0,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  schedule_start_at  INTEGER,
  schedule_end_at    INTEGER CHECK (
    (schedule_start_at IS NULL AND schedule_end_at IS NULL)
    OR (typeof(schedule_start_at) = 'integer' AND typeof(schedule_end_at) = 'integer'
      AND schedule_start_at < schedule_end_at AND task_id IS NULL)
  ),
  execution_result   TEXT CHECK (execution_result IN ('COMPLETED', 'INCOMPLETE')),
  UNIQUE (id, business_date),
  FOREIGN KEY (review_sequence_id, task_id) REFERENCES review_sequence (id, task_id) ON DELETE RESTRICT,
  CHECK ((is_review = 1) = (review_sequence_id IS NOT NULL)),
  CHECK ((review_sequence_id IS NULL) = (review_round IS NULL)),
  CHECK (is_review = 0 OR task_id IS NOT NULL),
  CHECK (note_voided_at IS NULL OR note IS NOT NULL)
);

INSERT INTO unplanned_activity_next (
  id, business_date, name, activity_tag_id, task_id, is_review, review_sequence_id, review_round,
  estimated_progress, execution_position, issue, note, note_voided_at, voided_at, version, created_at, updated_at,
  schedule_start_at, schedule_end_at, execution_result
)
SELECT id, business_date, name, activity_tag_id, task_id, is_review, review_sequence_id, review_round,
       estimated_progress, execution_position, issue, note, note_voided_at, voided_at, version, created_at, updated_at,
       schedule_start_at, schedule_end_at, execution_result
FROM unplanned_activity;

CREATE TABLE review_pass_next (
  id                       INTEGER PRIMARY KEY,
  review_sequence_id       INTEGER NOT NULL REFERENCES review_sequence (id) ON DELETE RESTRICT,
  round_no                 INTEGER NOT NULL CHECK (typeof(round_no) = 'integer' AND round_no BETWEEN 1 AND 2147483647),
  plan_item_id             INTEGER,
  unplanned_activity_id    INTEGER,
  completion_business_date TEXT    NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,  -- 等于承载记录的业务日期
  confirmed_at             INTEGER NOT NULL,
  revoked_at               INTEGER,
  operation_id             INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,  -- 确认达标的操作
  revoked_operation_id     INTEGER REFERENCES operation_record (id) ON DELETE RESTRICT,           -- 撤销达标的操作（ticket 51 Q17）
  FOREIGN KEY (plan_item_id, completion_business_date) REFERENCES plan_item (id, business_date) ON DELETE RESTRICT,
  FOREIGN KEY (unplanned_activity_id, completion_business_date) REFERENCES unplanned_activity (id, business_date) ON DELETE RESTRICT,
  CHECK ((plan_item_id IS NULL) <> (unplanned_activity_id IS NULL)),
  CHECK (revoked_at IS NULL OR revoked_at >= confirmed_at),
  CHECK ((revoked_at IS NULL) = (revoked_operation_id IS NULL))
);

INSERT INTO review_pass_next (
  id, review_sequence_id, round_no, plan_item_id, unplanned_activity_id, completion_business_date,
  confirmed_at, revoked_at, operation_id, revoked_operation_id
)
SELECT id, review_sequence_id, round_no, plan_item_id, unplanned_activity_id, completion_business_date,
       confirmed_at, revoked_at, operation_id, revoked_operation_id
FROM review_pass;

DROP TABLE review_pass;

DROP TABLE unplanned_activity;

DROP TABLE plan_version_item;

DROP TABLE review_sequence;

ALTER TABLE review_sequence_next RENAME TO review_sequence;

ALTER TABLE plan_version_item_next RENAME TO plan_version_item;

ALTER TABLE unplanned_activity_next RENAME TO unplanned_activity;

ALTER TABLE review_pass_next RENAME TO review_pass;

CREATE UNIQUE INDEX uq_review_sequence_live ON review_sequence (task_id)
  WHERE learning_topic IS NULL AND status IN ('ACTIVE', 'PAUSED');

CREATE INDEX ix_plan_version_item_plan_item ON plan_version_item (plan_item_id);

CREATE INDEX ix_plan_version_item_task ON plan_version_item (task_id);

CREATE INDEX ix_plan_version_item_review ON plan_version_item (review_sequence_id);

CREATE TRIGGER trg_plan_version_item_no_delete BEFORE DELETE ON plan_version_item
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;

CREATE TRIGGER trg_plan_version_item_start_in_day BEFORE INSERT ON plan_version_item
BEGIN
  SELECT RAISE(ABORT, 'PLAN_ITEM_OUTSIDE_BUSINESS_DAY') WHERE NOT EXISTS (
    SELECT 1 FROM business_day d
    WHERE d.business_date = NEW.business_date AND d.start_at <= NEW.start_at AND NEW.start_at < d.end_at);
END;

CREATE INDEX ix_unplanned_activity_date ON unplanned_activity (business_date);

CREATE INDEX ix_unplanned_activity_task ON unplanned_activity (task_id);

CREATE INDEX ix_unplanned_activity_review ON unplanned_activity (review_sequence_id);

CREATE UNIQUE INDEX uq_review_pass_active ON review_pass (review_sequence_id, round_no) WHERE revoked_at IS NULL;

CREATE INDEX ix_review_pass_sequence ON review_pass (review_sequence_id);

CREATE INDEX ix_review_pass_plan_item ON review_pass (plan_item_id);

CREATE INDEX ix_review_pass_unplanned ON review_pass (unplanned_activity_id);

CREATE UNIQUE INDEX uq_unplanned_activity_schedule_slot
  ON unplanned_activity (business_date, activity_tag_id, schedule_start_at, schedule_end_at)
  WHERE schedule_start_at IS NOT NULL;

CREATE TRIGGER trg_execution_segment_activity_voided BEFORE UPDATE OF voided_at ON execution_segment
WHEN NEW.voided_at IS NULL AND NEW.unplanned_activity_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'ACTIVITY_VOIDED') WHERE EXISTS (
    SELECT 1 FROM unplanned_activity a WHERE a.id = NEW.unplanned_activity_id AND a.voided_at IS NOT NULL);
END;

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

CREATE TRIGGER trg_plan_version_item_immutable BEFORE UPDATE ON plan_version_item
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;

CREATE UNIQUE INDEX uq_review_sequence_topic ON review_sequence (task_id, learning_topic)
  WHERE learning_topic IS NOT NULL;
CREATE UNIQUE INDEX uq_review_sequence_learned_task ON review_sequence (task_id)
  WHERE learning_topic IS NULL AND learning_content IS NOT NULL;

-- 按最终结构核验外键，再释放重建期间积累的延迟检查计数。
CREATE TEMP TABLE review_scope_foreign_keys (violations INTEGER NOT NULL CHECK (violations = 0));
INSERT INTO review_scope_foreign_keys SELECT count(*) FROM pragma_foreign_key_check;
DROP TABLE review_scope_foreign_keys;
PRAGMA defer_foreign_keys = OFF;

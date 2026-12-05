CREATE TEMP TABLE v29_planning_space AS SELECT * FROM planning_space;
CREATE TEMP TABLE v29_schedule_setting AS SELECT * FROM schedule_setting;
CREATE TEMP TABLE v29_repetition_setting AS SELECT * FROM repetition_setting;
CREATE TEMP TABLE v29_day_boundary_setting AS SELECT * FROM day_boundary_setting;
CREATE TEMP TABLE v29_business_day AS SELECT * FROM business_day;
CREATE TEMP TABLE v29_day_plan AS SELECT * FROM day_plan;
CREATE TEMP TABLE v29_execution_segment AS SELECT * FROM execution_segment;
CREATE TEMP TABLE v29_review_pass AS SELECT * FROM review_pass;
CREATE TEMP TABLE v29_task AS SELECT * FROM task;
CREATE TEMP TABLE v29_plan_version_item AS SELECT * FROM plan_version_item;
CREATE TEMP TABLE v29_plan_version AS SELECT * FROM plan_version;
CREATE TEMP TABLE v29_schedule_template_slot AS SELECT * FROM schedule_template_slot;
CREATE TEMP TABLE v29_schedule_template_version AS SELECT * FROM schedule_template_version;
CREATE TEMP TABLE v29_schedule_exception AS SELECT * FROM schedule_exception;
CREATE TEMP TABLE v29_schedule_exception_slot AS SELECT * FROM schedule_exception_slot;
CREATE TEMP TABLE v29_activity_tag AS SELECT * FROM activity_tag;
CREATE TEMP TABLE v29_unplanned_activity AS SELECT * FROM unplanned_activity;
CREATE TEMP TABLE v29_goal AS SELECT * FROM goal;
CREATE TEMP TABLE v29_milestone AS SELECT * FROM milestone;
CREATE TEMP TABLE v29_phase AS SELECT * FROM phase;
CREATE TEMP TABLE v29_task_goal_link AS SELECT * FROM task_goal_link;
CREATE TEMP TABLE v29_phase_precedence AS SELECT * FROM phase_precedence;
CREATE TEMP TABLE v29_task_dependency AS SELECT * FROM task_dependency;
CREATE TEMP TABLE v29_task_note AS SELECT * FROM task_note;
CREATE TEMP TABLE v29_item_collection AS SELECT * FROM item_collection;
CREATE TEMP TABLE v29_collection_item AS SELECT * FROM collection_item;
CREATE TEMP TABLE v29_task_item_collection AS SELECT * FROM task_item_collection;
CREATE TEMP TABLE v29_item_processing_record AS SELECT * FROM item_processing_record;
CREATE TEMP TABLE v29_day_note AS SELECT * FROM day_note;
CREATE TEMP TABLE v29_rule_goal AS SELECT * FROM rule_goal;
CREATE TEMP TABLE v29_rule AS SELECT * FROM rule;
CREATE TEMP TABLE v29_decision AS SELECT * FROM decision;
CREATE TEMP TABLE v29_decision_link AS SELECT * FROM decision_link;
CREATE TEMP TABLE v29_decision_dependency AS SELECT * FROM decision_dependency;
CREATE TEMP TABLE v29_review_sequence AS SELECT * FROM review_sequence;
CREATE TEMP TABLE v29_quick_feedback AS SELECT * FROM quick_feedback;
CREATE TEMP TABLE v29_plan_item AS SELECT * FROM plan_item;
CREATE TEMP TABLE v29_plan_item_execution AS SELECT * FROM plan_item_execution;
CREATE TEMP TABLE v29_disposition AS SELECT * FROM disposition;
CREATE TEMP TABLE v29_execution_deadline_notice AS SELECT * FROM execution_deadline_notice;

DROP TRIGGER trg_operation_record_no_delete;
DROP TRIGGER trg_deletion_record_no_delete;
DROP TRIGGER trg_business_day_no_delete;
DROP TRIGGER trg_plan_version_no_delete;
DROP TRIGGER trg_day_review_confirmation_no_delete;
DROP TRIGGER trg_plan_version_item_no_delete;

UPDATE task SET parent_id = NULL WHERE parent_id IS NOT NULL;

DROP TABLE field_revision;
DROP TABLE deletion_record;
DROP TABLE planning_space;
DROP TABLE schedule_setting;
DROP TABLE phase_precedence;
DROP TABLE outcome_evidence;
DROP TABLE task_dependency;
DROP TABLE task_goal_link;
DROP TABLE task_goal_period;
DROP TABLE attribution_correction;
DROP TABLE repetition_setting;
DROP TABLE plan_item_execution;
DROP TABLE quick_feedback;
DROP TABLE disposition;
DROP TABLE day_review_confirmation;
DROP TABLE rule_goal;
DROP TABLE decision_link;
DROP TABLE decision_dependency;
DROP TABLE pending_change;
DROP TABLE schedule_template_slot;
DROP TABLE execution_segment_goal;
DROP TABLE schedule_exception_slot;
DROP TABLE execution_deletion_day;
DROP TABLE execution_deadline_notice;
DROP TABLE item_processing_record;
DROP TABLE task_note;
DROP TABLE day_note;
DROP TABLE plan_version_item;
DROP TABLE review_pass;
DROP TABLE day_boundary_revision;
DROP TABLE outcome_condition;
DROP TABLE plan_version;
DROP TABLE rule;
DROP TABLE decision;
DROP TABLE schedule_template_version;
DROP TABLE schedule_exception_revision;
DROP TABLE execution_segment;
DROP TABLE collection_item;
DROP TABLE task_item_collection;
DROP TABLE milestone;
DROP TABLE plan_item;
DROP TABLE schedule_exception;
DROP TABLE day_plan;
DROP TABLE item_collection;
DROP TABLE unplanned_activity;
DROP TABLE phase;
DROP TABLE review_sequence;
DROP TABLE goal;
DROP TABLE task;
DROP TABLE business_day;
DROP TABLE activity_tag;
DROP TABLE day_boundary_setting;
DROP TABLE operation_record;

CREATE TABLE global_setting (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  setup_completed_at INTEGER,
  focus_minutes INTEGER NOT NULL DEFAULT 50 CHECK (focus_minutes > 0),
  rest_minutes INTEGER NOT NULL DEFAULT 10 CHECK (rest_minutes >= 0),
  research_advice_enabled INTEGER NOT NULL DEFAULT 0 CHECK (research_advice_enabled IN (0, 1)),
  interval_days_1 INTEGER NOT NULL DEFAULT 1 CHECK (interval_days_1 > 0),
  interval_days_2 INTEGER NOT NULL DEFAULT 3 CHECK (interval_days_2 > 0),
  interval_days_3 INTEGER NOT NULL DEFAULT 7 CHECK (interval_days_3 > 0),
  interval_days_4 INTEGER NOT NULL DEFAULT 14 CHECK (interval_days_4 > 0),
  interval_days_5 INTEGER NOT NULL DEFAULT 30 CHECK (interval_days_5 > 0),
  updated_at INTEGER NOT NULL
);

CREATE TABLE day_boundary_setting (
  id                  INTEGER PRIMARY KEY,
  effective_from_date TEXT    NOT NULL UNIQUE CHECK (date(effective_from_date) IS effective_from_date),
  boundary_time       TEXT    NOT NULL CHECK (boundary_time GLOB '[0-2][0-9]:[0-5][0-9]' AND boundary_time < '24:00'),
  zone_id             TEXT    NOT NULL,
  created_at          INTEGER NOT NULL
);

CREATE TABLE business_day (
  business_date           TEXT    NOT NULL PRIMARY KEY CHECK (date(business_date) IS business_date),
  start_at                INTEGER NOT NULL UNIQUE,
  end_at                  INTEGER NOT NULL UNIQUE,
  zone_id                 TEXT    NOT NULL,
  boundary_time           TEXT    NOT NULL,
  day_boundary_setting_id INTEGER NOT NULL REFERENCES day_boundary_setting (id) ON DELETE RESTRICT,
  published_at            INTEGER,
  CHECK (end_at > start_at)
);

CREATE TABLE activity_tag (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('TASK', 'LIFE')),
  builtin_code TEXT UNIQUE CHECK (builtin_code IN ('STUDY', 'REVIEW', 'MEAL', 'EXERCISE', 'SLEEP', 'REST', 'FREE')),
  color_key TEXT CHECK (color_key IN ('study', 'review', 'practice', 'work', 'planning', 'meal', 'exercise',
    'sleep', 'rest', 'free')),
  include_in_plan INTEGER NOT NULL DEFAULT 0 CHECK (include_in_plan IN (0, 1)),
  disabled_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (include_in_plan = 0 OR category = 'LIFE'),
  CHECK ((builtin_code IS NULL) <> (color_key IS NULL))
);

CREATE TABLE schedule_template_slot (
  id                  INTEGER PRIMARY KEY,
  start_time          TEXT    NOT NULL CHECK (start_time GLOB '[0-2][0-9]:[0-5][0-9]' AND start_time < '24:00'),
  end_time            TEXT    NOT NULL CHECK (end_time GLOB '[0-2][0-9]:[0-5][0-9]' AND end_time < '24:00'),
  activity_tag_id     INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  fixed_occupied      INTEGER NOT NULL DEFAULT 0 CHECK (fixed_occupied IN (0, 1)),
  UNIQUE (start_time)
);

CREATE TABLE schedule_exception (
  id INTEGER PRIMARY KEY,
  business_date TEXT NOT NULL UNIQUE CHECK (date(business_date) IS business_date),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE schedule_exception_slot (
  id                    INTEGER PRIMARY KEY,
  schedule_exception_id INTEGER NOT NULL REFERENCES schedule_exception (id) ON DELETE CASCADE,
  start_local           TEXT CHECK (start_local GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]'),
  end_local             TEXT CHECK (end_local GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]'),
  start_offset_minutes  INTEGER,
  end_offset_minutes    INTEGER,
  activity_tag_id       INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  fixed_occupied        INTEGER NOT NULL DEFAULT 0 CHECK (fixed_occupied IN (0, 1)),
  CHECK (start_local IS NOT NULL OR start_offset_minutes IS NULL),
  CHECK (end_local IS NOT NULL OR end_offset_minutes IS NULL),
  CHECK (start_local IS NULL OR end_local IS NULL OR end_local > start_local
         OR start_offset_minutes IS NOT NULL OR end_offset_minutes IS NOT NULL)
);

CREATE TABLE goal (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  current_level TEXT,
  expected_outcome TEXT,
  completion_criteria TEXT,
  deadline_date TEXT CHECK (date(deadline_date) IS deadline_date),
  resource_limits TEXT,
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('HIGH', 'MEDIUM', 'LOW')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'CANCELLED')),
  archived_at INTEGER,
  nature TEXT CHECK (nature IN ('OUTCOME', 'ONGOING')),
  progress_note TEXT,
  recent_focus INTEGER NOT NULL DEFAULT 0 CHECK (recent_focus IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE phase (
  id INTEGER PRIMARY KEY,
  goal_id INTEGER NOT NULL REFERENCES goal (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  expected_date TEXT CHECK (date(expected_date) IS expected_date),
  status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'CANCELLED')),
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (id, goal_id)
);

CREATE TABLE phase_precedence (
  goal_id              INTEGER NOT NULL,
  predecessor_phase_id INTEGER NOT NULL,
  successor_phase_id   INTEGER NOT NULL,
  PRIMARY KEY (predecessor_phase_id, successor_phase_id),
  FOREIGN KEY (predecessor_phase_id, goal_id) REFERENCES phase (id, goal_id) ON DELETE CASCADE,
  FOREIGN KEY (successor_phase_id, goal_id) REFERENCES phase (id, goal_id) ON DELETE CASCADE,
  CHECK (predecessor_phase_id <> successor_phase_id)
);

CREATE TABLE task (
  id INTEGER PRIMARY KEY,
  parent_id INTEGER REFERENCES task (id) ON DELETE RESTRICT,
  phase_id INTEGER REFERENCES phase (id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  description TEXT,
  activity_tag_id INTEGER REFERENCES activity_tag (id) ON DELETE RESTRICT,
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('HIGH', 'MEDIUM', 'LOW')),
  due_date TEXT CHECK (date(due_date) IS due_date),
  estimated_minutes INTEGER CHECK (estimated_minutes > 0),
  completion_criteria TEXT,
  execution_scope TEXT,
  materials TEXT,
  steps TEXT,
  needs_review INTEGER NOT NULL DEFAULT 0 CHECK (needs_review IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO', 'PAUSED', 'COMPLETED', 'CANCELLED')),
  completed_business_date TEXT REFERENCES business_day (business_date) ON DELETE RESTRICT,
  archived_at INTEGER,
  waiting_for TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (parent_id IS NULL OR parent_id <> id),
  CHECK ((status = 'COMPLETED') = (completed_business_date IS NOT NULL)),
  CHECK (archived_at IS NULL OR status IN ('COMPLETED', 'CANCELLED'))
);

CREATE TABLE task_dependency (
  task_id            INTEGER NOT NULL REFERENCES task (id) ON DELETE CASCADE,
  depends_on_task_id INTEGER NOT NULL REFERENCES task (id) ON DELETE CASCADE,
  unmet_reason       TEXT,
  unmet_reason_at    INTEGER,
  created_at         INTEGER NOT NULL,
  PRIMARY KEY (task_id, depends_on_task_id),
  CHECK (task_id <> depends_on_task_id),
  CHECK ((unmet_reason IS NULL) = (unmet_reason_at IS NULL))
);

CREATE TABLE task_note (
    task_id INTEGER NOT NULL REFERENCES task(id) ON DELETE CASCADE,
    stage_name TEXT NOT NULL DEFAULT '' CHECK (length(stage_name) <= 200),
    kind TEXT NOT NULL CHECK (kind IN ('FACT', 'EXPERIENCE')),
    content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 4000),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (task_id, stage_name, kind)
);

CREATE TABLE item_collection (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    created_at INTEGER NOT NULL
);

CREATE TABLE collection_item (
    id INTEGER PRIMARY KEY,
    collection_id INTEGER NOT NULL REFERENCES item_collection(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
    content TEXT CHECK (length(content) <= 4000),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE task_item_collection (
    id INTEGER PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES task(id) ON DELETE CASCADE,
    collection_id INTEGER NOT NULL REFERENCES item_collection(id) ON DELETE CASCADE,
    UNIQUE (task_id, collection_id)
);

CREATE TABLE item_processing_record (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES collection_item (id) ON DELETE RESTRICT,
  task_id INTEGER REFERENCES task (id) ON DELETE SET NULL,
  task_name TEXT,
  business_date TEXT NOT NULL CHECK (date(business_date) IS business_date),
  result TEXT CHECK (length(result) <= 4000),
  recorded_at INTEGER NOT NULL,
  CHECK (task_id IS NOT NULL OR task_name IS NOT NULL)
);

CREATE TABLE day_note (
    business_date TEXT NOT NULL CHECK (date(business_date) IS business_date),
    kind TEXT NOT NULL CHECK (kind IN ('FACT', 'DATE_REQUIREMENT', 'EXPERIENCE')),
    content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 4000),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (business_date, kind)
);

CREATE TABLE rule (
  id              INTEGER PRIMARY KEY,
  body            TEXT    NOT NULL,
  date_from       TEXT CHECK (date(date_from) IS date_from),
  date_to         TEXT CHECK (date(date_to) IS date_to),
  status          TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
  disabled_reason TEXT    CHECK (disabled_reason IN ('USER', 'GOAL_SCOPE_EMPTIED')),
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  CHECK ((date_from IS NULL) = (date_to IS NULL)),
  CHECK (date_to IS NULL OR date_to >= date_from),
  CHECK ((status = 'DISABLED') = (disabled_reason IS NOT NULL))
);

CREATE TABLE rule_goal (
  rule_id INTEGER NOT NULL REFERENCES rule (id) ON DELETE CASCADE,
  goal_id INTEGER NOT NULL REFERENCES goal (id) ON DELETE CASCADE,
  PRIMARY KEY (rule_id, goal_id)
);

CREATE TABLE decision (
  id         INTEGER PRIMARY KEY,
  question   TEXT    NOT NULL,
  conclusion TEXT,
  status     TEXT    NOT NULL DEFAULT 'PENDING' CHECK (status IN ('CONFIRMED', 'SKIPPED', 'PENDING')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (status <> 'CONFIRMED' OR conclusion IS NOT NULL)
);

CREATE TABLE decision_link (
  decision_id INTEGER NOT NULL REFERENCES decision (id) ON DELETE CASCADE,
  target_type TEXT    NOT NULL CHECK (target_type IN ('GOAL', 'PHASE', 'TASK', 'RULE')),
  target_id   INTEGER NOT NULL,
  PRIMARY KEY (decision_id, target_type, target_id)
);

CREATE TABLE decision_dependency (
  decision_id            INTEGER NOT NULL REFERENCES decision (id) ON DELETE CASCADE,
  depends_on_decision_id INTEGER NOT NULL REFERENCES decision (id) ON DELETE CASCADE,
  PRIMARY KEY (decision_id, depends_on_decision_id),
  CHECK (decision_id <> depends_on_decision_id)
);

CREATE TABLE review_sequence (
  id INTEGER PRIMARY KEY,
  task_id INTEGER REFERENCES task (id) ON DELETE SET NULL,
  task_name TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'ENDED', 'VOIDED')),
  base_business_date TEXT NOT NULL CHECK (date(base_business_date) IS base_business_date),
  interval_days TEXT NOT NULL CHECK (json_valid(interval_days)
    AND json_type(interval_days) = 'array' AND json_array_length(interval_days) >= 5),
  learning_topic TEXT,
  learning_content TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (task_id IS NOT NULL OR task_name IS NOT NULL),
  CHECK (learning_topic IS NULL OR learning_content IS NOT NULL)
);

CREATE TABLE plan_item (
  id INTEGER PRIMARY KEY,
  business_date TEXT NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('TASK', 'REVIEW', 'LIFE')),
  task_id INTEGER REFERENCES task (id) ON DELETE SET NULL,
  task_name TEXT,
  review_sequence_id INTEGER REFERENCES review_sequence (id) ON DELETE RESTRICT,
  review_round INTEGER CHECK (typeof(review_round) = 'integer' AND review_round BETWEEN 1 AND 2147483647
    OR review_round IS NULL),
  activity_tag_id INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,
  life_title TEXT,
  ai_reason TEXT,
  work_intent TEXT CHECK (work_intent IS NULL OR (work_intent IN ('OUTCOME', 'PARTICIPATION') AND kind <> 'LIFE')),
  time_range_locked INTEGER NOT NULL DEFAULT 0 CHECK (time_range_locked IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'INCOMPLETE')),
  estimated_progress INTEGER CHECK (estimated_progress BETWEEN 0 AND 100),
  execution_position TEXT,
  issue TEXT,
  note TEXT,
  disposition_kind TEXT CHECK (disposition_kind IN ('CONTINUE', 'DEFER', 'PAUSE', 'CANCEL')),
  not_before_date TEXT CHECK (date(not_before_date) IS not_before_date),
  time_short INTEGER NOT NULL DEFAULT 0 CHECK (time_short IN (0, 1)),
  time_long INTEGER NOT NULL DEFAULT 0 CHECK (time_long IN (0, 1)),
  reasonable_minutes INTEGER CHECK (reasonable_minutes > 0),
  not_now INTEGER NOT NULL DEFAULT 0 CHECK (not_now IN (0, 1)),
  reconsider_date TEXT CHECK (date(reconsider_date) IS reconsider_date),
  notice_used INTEGER NOT NULL DEFAULT 0 CHECK (notice_used IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (end_at > start_at),
  CHECK ((kind = 'REVIEW') = (review_sequence_id IS NOT NULL)),
  CHECK ((review_round IS NULL) = (review_sequence_id IS NULL)),
  CHECK (kind <> 'LIFE' OR (task_id IS NULL AND task_name IS NULL)),
  CHECK (kind = 'LIFE' OR (task_id IS NOT NULL OR task_name IS NOT NULL)),
  CHECK ((kind = 'LIFE') = (life_title IS NOT NULL)),
  CHECK (life_title IS NULL OR trim(life_title, char(32, 9, 10, 11, 12, 13, 160, 12288)) <> ''),
  CHECK (not_before_date IS NULL OR disposition_kind IS 'DEFER'),
  CHECK (time_short + time_long <= 1),
  CHECK (reasonable_minutes IS NULL OR time_long = 1),
  CHECK (reconsider_date IS NULL OR not_now = 1)
);

CREATE TABLE unplanned_activity (
  id INTEGER PRIMARY KEY,
  business_date TEXT NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  activity_tag_id INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  task_id INTEGER REFERENCES task (id) ON DELETE SET NULL,
  task_name TEXT,
  review_sequence_id INTEGER REFERENCES review_sequence (id) ON DELETE RESTRICT,
  review_round INTEGER CHECK (typeof(review_round) = 'integer' AND review_round BETWEEN 1 AND 2147483647
    OR review_round IS NULL),
  estimated_progress INTEGER CHECK (estimated_progress BETWEEN 0 AND 100),
  execution_position TEXT,
  issue TEXT,
  note TEXT,
  schedule_start_at INTEGER,
  schedule_end_at INTEGER,
  execution_result TEXT CHECK (execution_result IN ('COMPLETED', 'INCOMPLETE')),
  voided_at INTEGER,
  disposition_kind TEXT CHECK (disposition_kind IN ('CONTINUE', 'DEFER', 'PAUSE', 'CANCEL')),
  not_before_date TEXT CHECK (date(not_before_date) IS not_before_date),
  time_short INTEGER NOT NULL DEFAULT 0 CHECK (time_short IN (0, 1)),
  time_long INTEGER NOT NULL DEFAULT 0 CHECK (time_long IN (0, 1)),
  reasonable_minutes INTEGER CHECK (reasonable_minutes > 0),
  not_now INTEGER NOT NULL DEFAULT 0 CHECK (not_now IN (0, 1)),
  reconsider_date TEXT CHECK (date(reconsider_date) IS reconsider_date),
  notice_used INTEGER NOT NULL DEFAULT 0 CHECK (notice_used IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK ((review_sequence_id IS NULL) = (review_round IS NULL)),
  CHECK (review_sequence_id IS NULL OR task_id IS NOT NULL OR task_name IS NOT NULL),
  CHECK (
    (schedule_start_at IS NULL AND schedule_end_at IS NULL)
    OR (typeof(schedule_start_at) = 'integer' AND typeof(schedule_end_at) = 'integer'
      AND schedule_start_at < schedule_end_at AND task_id IS NULL AND task_name IS NULL)
  ),
  CHECK (not_before_date IS NULL OR disposition_kind IS 'DEFER'),
  CHECK (time_short + time_long <= 1),
  CHECK (reasonable_minutes IS NULL OR time_long = 1),
  CHECK (reconsider_date IS NULL OR not_now = 1)
);

CREATE TABLE execution_segment (
  id INTEGER PRIMARY KEY,
  plan_item_id INTEGER REFERENCES plan_item (id) ON DELETE RESTRICT,
  unplanned_activity_id INTEGER REFERENCES unplanned_activity (id) ON DELETE RESTRICT,
  business_date TEXT NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  voided_at INTEGER,
  void_source TEXT CHECK (void_source IN ('SELF', 'ACTIVITY')),
  timer_paused INTEGER CHECK (timer_paused IN (0, 1)),
  timer_deadline_at INTEGER,
  timer_stopped_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK ((voided_at IS NULL) = (void_source IS NULL)),
  CHECK (void_source IS NOT 'ACTIVITY' OR unplanned_activity_id IS NOT NULL),
  CHECK ((plan_item_id IS NULL) <> (unplanned_activity_id IS NULL)),
  CHECK (ended_at IS NULL OR ended_at > started_at)
);

CREATE TABLE review_pass (
  id INTEGER PRIMARY KEY,
  sequence_id INTEGER NOT NULL REFERENCES review_sequence (id) ON DELETE RESTRICT,
  round_no INTEGER NOT NULL CHECK (typeof(round_no) = 'integer' AND round_no BETWEEN 1 AND 2147483647),
  plan_item_id INTEGER REFERENCES plan_item (id) ON DELETE RESTRICT,
  unplanned_activity_id INTEGER REFERENCES unplanned_activity (id) ON DELETE RESTRICT,
  actual_completion_business_date TEXT NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,
  batch_id INTEGER NOT NULL,
  confirmed_at INTEGER NOT NULL,
  UNIQUE (sequence_id, round_no),
  CHECK ((plan_item_id IS NULL) <> (unplanned_activity_id IS NULL))
);

INSERT INTO global_setting (
  id, setup_completed_at, focus_minutes, rest_minutes, research_advice_enabled, interval_days_1,
  interval_days_2, interval_days_3, interval_days_4, interval_days_5, updated_at
)
SELECT 1, space.setup_completed_at, COALESCE(schedule.focus_minutes, 50), COALESCE(schedule.rest_minutes, 10),
  COALESCE(schedule.research_advice_enabled, 0), COALESCE(repetition.interval_days_1, 1),
  COALESCE(repetition.interval_days_2, 3), COALESCE(repetition.interval_days_3, 7),
  COALESCE(repetition.interval_days_4, 14), COALESCE(repetition.interval_days_5, 30),
  max(COALESCE(space.updated_at, 0), COALESCE(schedule.updated_at, 0), COALESCE(repetition.updated_at, 0))
FROM (SELECT 1 AS id) AS singleton
LEFT JOIN v29_planning_space space USING (id)
LEFT JOIN v29_schedule_setting schedule USING (id)
LEFT JOIN v29_repetition_setting repetition USING (id)
WHERE space.id IS NOT NULL OR schedule.id IS NOT NULL OR repetition.id IS NOT NULL;

INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, created_at)
SELECT id, effective_from_date, boundary_time, zone_id, created_at FROM v29_day_boundary_setting;

INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id, published_at)
SELECT day.business_date, day.start_at, day.end_at, day.zone_id, day.boundary_time, day.day_boundary_setting_id,
  COALESCE(plan.published_at, day.published_at)
FROM v29_business_day day
LEFT JOIN v29_day_plan plan USING (business_date);

CREATE INDEX v30_old_execution_by_plan ON v29_execution_segment (plan_item_id) WHERE voided_at IS NULL;
CREATE INDEX v30_old_pass_by_plan ON v29_review_pass (plan_item_id) WHERE revoked_at IS NULL;
CREATE INDEX v30_old_task_parent ON v29_task (parent_id);

CREATE TEMP TABLE v30_plan_source AS
WITH ranked AS (
  SELECT item.*,
    row_number() OVER (
      PARTITION BY item.plan_item_id ORDER BY version.version_no DESC
    ) AS snapshot_rank
  FROM v29_plan_version_item item
  JOIN v29_plan_version version ON version.id = item.plan_version_id
  JOIN v29_day_plan plan ON plan.id = version.day_plan_id
  WHERE version.version_no = plan.current_version_no
    OR EXISTS (
      SELECT 1 FROM v29_execution_segment segment
      WHERE segment.plan_item_id = item.plan_item_id AND segment.voided_at IS NULL
    )
    OR EXISTS (
      SELECT 1 FROM v29_review_pass pass
      WHERE pass.plan_item_id = item.plan_item_id AND pass.revoked_at IS NULL
    )
)
SELECT * FROM ranked WHERE snapshot_rank = 1;

CREATE TEMP TABLE v30_template_source AS
SELECT slot.id, slot.start_time, slot.end_time, slot.activity_tag_id, slot.fixed_occupied
FROM v29_schedule_template_slot slot
WHERE slot.weekday = 0 AND slot.template_version_id = (
  SELECT id FROM v29_schedule_template_version
  WHERE superseded = 0 ORDER BY id DESC LIMIT 1
);

INSERT INTO schedule_exception (id, business_date, created_at, updated_at)
SELECT id, business_date, created_at, updated_at FROM v29_schedule_exception WHERE deleted = 0;

CREATE TEMP TABLE v30_exception_source AS
SELECT slot.id, slot.schedule_exception_id, slot.start_local, slot.end_local, slot.start_offset_minutes,
  slot.end_offset_minutes, slot.activity_tag_id, slot.fixed_occupied
FROM v29_schedule_exception_slot slot
JOIN v29_schedule_exception exception ON exception.id = slot.schedule_exception_id
WHERE exception.deleted = 0 AND slot.exception_version = exception.version;

INSERT INTO activity_tag (
  id, name, category, builtin_code, color_key, include_in_plan, disabled_at, created_at, updated_at
)
SELECT id, name, category,
  CASE WHEN builtin_code NOT IN ('PLANNING', 'WORK', 'PRACTICE') THEN builtin_code END,
  CASE WHEN builtin_code IN ('PLANNING', 'WORK', 'PRACTICE') THEN lower(builtin_code) ELSE color_key END,
  include_in_plan, disabled_at, created_at, updated_at
FROM v29_activity_tag
WHERE builtin_code IS NULL OR builtin_code NOT IN ('PLANNING', 'WORK', 'PRACTICE')
  OR id IN (SELECT activity_tag_id FROM v29_task WHERE deleted_at IS NULL)
  OR id IN (SELECT activity_tag_id FROM v30_plan_source)
  OR id IN (SELECT activity_tag_id FROM v29_unplanned_activity)
  OR id IN (SELECT activity_tag_id FROM v30_template_source)
  OR id IN (SELECT activity_tag_id FROM v30_exception_source);

INSERT INTO schedule_template_slot (id, start_time, end_time, activity_tag_id, fixed_occupied)
SELECT id, start_time, end_time, activity_tag_id, fixed_occupied FROM v30_template_source;

INSERT INTO schedule_exception_slot (
  id, schedule_exception_id, start_local, end_local, start_offset_minutes, end_offset_minutes, activity_tag_id,
  fixed_occupied
)
SELECT id, schedule_exception_id, start_local, end_local, start_offset_minutes, end_offset_minutes, activity_tag_id,
  fixed_occupied FROM v30_exception_source;

INSERT INTO goal (
  id, name, description, current_level, expected_outcome, completion_criteria, deadline_date, resource_limits,
  priority, status, archived_at, nature, progress_note, recent_focus, created_at, updated_at
)
SELECT id, name, description, current_level, expected_outcome, completion_criteria, deadline_date, resource_limits,
  priority, CASE status WHEN 'COMPLETED' THEN 'ACTIVE' ELSE status END, archived_at, nature, progress_note,
  recent_focus, created_at, updated_at
FROM v29_goal WHERE deleted_at IS NULL;

CREATE TEMP TABLE v30_milestone_content AS
SELECT goal_id, phase_id, max(expected_date) AS expected_date,
  group_concat(
    CASE WHEN NULLIF(trim(description), '') IS NOT NULL THEN name || '：' || description ELSE name END,
    char(10) ORDER BY id
  ) AS details
FROM v29_milestone
WHERE status <> 'CANCELLED'
GROUP BY goal_id, phase_id;

INSERT INTO phase (id, goal_id, name, description, expected_date, status, display_order, created_at, updated_at)
SELECT phase.id, phase.goal_id, phase.name,
  NULLIF(concat_ws(char(10), NULLIF(phase.description, ''), milestone.details), ''),
  milestone.expected_date,
  CASE phase.status WHEN 'COMPLETED' THEN 'IN_PROGRESS' ELSE phase.status END,
  phase.display_order, phase.created_at, phase.updated_at
FROM v29_phase phase
JOIN goal ON goal.id = phase.goal_id
LEFT JOIN v30_milestone_content milestone ON milestone.goal_id = phase.goal_id AND milestone.phase_id = phase.id;

CREATE TEMP TABLE v30_task_attribution (
  task_id INTEGER PRIMARY KEY,
  goal_id INTEGER NOT NULL,
  phase_id INTEGER
);
WITH RECURSIVE task_roots(task_id, root_id) AS (
  SELECT id, id FROM v29_task WHERE parent_id IS NULL
  UNION ALL
  SELECT child.id, task_roots.root_id FROM v29_task child JOIN task_roots ON child.parent_id = task_roots.task_id
),
candidates AS (
  SELECT link.id, link.task_id, link.goal_id, link.created_at, phase.id AS phase_id
  FROM v29_task_goal_link link
  JOIN goal ON goal.id = link.goal_id
  LEFT JOIN v29_milestone milestone ON milestone.id = link.milestone_id
  LEFT JOIN phase ON phase.id = COALESCE(link.phase_id, milestone.phase_id) AND phase.goal_id = link.goal_id
),
ranked AS (
  SELECT task_roots.task_id, candidates.goal_id, candidates.phase_id,
    row_number() OVER (
      PARTITION BY task_roots.task_id
      ORDER BY (candidates.task_id = task_roots.task_id) DESC, (candidates.phase_id IS NOT NULL) DESC,
        candidates.created_at DESC, candidates.id DESC
    ) AS attribution_rank
  FROM task_roots
  JOIN v29_task task ON task.id = task_roots.task_id
  JOIN candidates ON candidates.task_id IN (task_roots.task_id, task_roots.root_id)
  WHERE task.deleted_at IS NULL
)
INSERT INTO v30_task_attribution (task_id, goal_id, phase_id)
SELECT task_id, goal_id, phase_id FROM ranked WHERE attribution_rank = 1;

CREATE TEMP TABLE v30_fallback_phase (
  goal_id INTEGER PRIMARY KEY,
  phase_id INTEGER NOT NULL UNIQUE
);
WITH RECURSIVE required_goals AS (
  SELECT goal_id, row_number() OVER (ORDER BY goal_id) AS allocation_rank
  FROM (
    SELECT goal_id FROM v30_task_attribution WHERE phase_id IS NULL
    UNION
    SELECT milestone.goal_id FROM v30_milestone_content milestone
    JOIN goal ON goal.id = milestone.goal_id WHERE milestone.phase_id IS NULL
  )
),
candidates(id) AS (
  SELECT 1 WHERE EXISTS (SELECT 1 FROM required_goals)
  UNION ALL
  SELECT id + 1 FROM candidates
  WHERE id < (SELECT count(*) FROM v29_phase WHERE id > 0) + (SELECT count(*) FROM required_goals)
),
available_ids AS (
  SELECT id, row_number() OVER (ORDER BY id) AS allocation_rank
  FROM candidates WHERE id NOT IN (SELECT id FROM v29_phase)
)
INSERT INTO v30_fallback_phase (goal_id, phase_id)
SELECT required_goals.goal_id, available_ids.id
FROM required_goals JOIN available_ids USING (allocation_rank);

INSERT INTO phase (id, goal_id, name, description, expected_date, display_order, created_at, updated_at)
SELECT fallback.phase_id, fallback.goal_id, '未分阶段', milestone.details, milestone.expected_date,
  COALESCE((SELECT max(display_order) FROM phase WHERE goal_id = fallback.goal_id), -1) + 1,
  goal.updated_at, goal.updated_at
FROM v30_fallback_phase fallback
JOIN goal ON goal.id = fallback.goal_id
LEFT JOIN v30_milestone_content milestone ON milestone.goal_id = fallback.goal_id AND milestone.phase_id IS NULL;

INSERT INTO phase_precedence (goal_id, predecessor_phase_id, successor_phase_id)
SELECT old.goal_id, old.predecessor_phase_id, old.successor_phase_id
FROM v29_phase_precedence old JOIN goal ON goal.id = old.goal_id;

INSERT INTO task (
  id, parent_id, phase_id, name, description, activity_tag_id, priority, due_date, estimated_minutes,
  completion_criteria, execution_scope, materials, steps, needs_review, status, completed_business_date,
  archived_at, waiting_for, created_at, updated_at
)
SELECT old.id, parent.id, COALESCE(attribution.phase_id, fallback.phase_id), old.name, old.description,
  old.activity_tag_id, old.priority, old.due_date, old.estimated_minutes, old.completion_criteria, old.execution_scope,
  old.materials, old.steps, old.needs_review, old.status, old.completed_business_date, old.archived_at, old.waiting_for,
  old.created_at, old.updated_at
FROM v29_task old
LEFT JOIN v29_task parent ON parent.id = old.parent_id AND parent.deleted_at IS NULL
LEFT JOIN v30_task_attribution attribution ON attribution.task_id = old.id
LEFT JOIN v30_fallback_phase fallback ON fallback.goal_id = attribution.goal_id
WHERE old.deleted_at IS NULL;

INSERT INTO task_dependency (task_id, depends_on_task_id, unmet_reason, unmet_reason_at, created_at)
SELECT old.task_id, old.depends_on_task_id, old.unmet_reason, old.unmet_reason_at, old.created_at
FROM v29_task_dependency old JOIN task ON task.id = old.task_id
JOIN task prerequisite ON prerequisite.id = old.depends_on_task_id;

INSERT INTO task_note (task_id, stage_name, kind, content, updated_at)
SELECT old.task_id, old.stage_name, old.kind, old.content, old.updated_at
FROM v29_task_note old JOIN task ON task.id = old.task_id;

INSERT INTO item_collection (id, name, created_at)
SELECT id, name, created_at FROM v29_item_collection;

INSERT INTO collection_item (id, collection_id, title, content, created_at, updated_at)
SELECT id, collection_id, title, content, created_at, updated_at FROM v29_collection_item;

INSERT INTO task_item_collection (id, task_id, collection_id)
SELECT old.id, old.task_id, old.collection_id
FROM v29_task_item_collection old JOIN task ON task.id = old.task_id;

INSERT INTO item_processing_record (id, item_id, task_id, task_name, business_date, result, recorded_at)
SELECT old.id, old.item_id, task.id, old.task_name, old.business_date, old.result, old.recorded_at
FROM v29_item_processing_record old LEFT JOIN task ON task.id = old.task_id;

INSERT INTO day_note (business_date, kind, content, updated_at)
SELECT business_date, kind, content, updated_at FROM v29_day_note;

INSERT INTO rule (id, body, date_from, date_to, status, disabled_reason, created_at, updated_at)
WITH scope_emptied AS (
  SELECT rule_id FROM v29_rule_goal
  LEFT JOIN goal ON goal.id = v29_rule_goal.goal_id
  GROUP BY rule_id HAVING count(goal.id) = 0
)
SELECT old.id, old.body, old.date_from, old.date_to,
  CASE WHEN emptied.rule_id IS NOT NULL THEN 'DISABLED' ELSE old.status END,
  CASE WHEN emptied.rule_id IS NOT NULL THEN 'GOAL_SCOPE_EMPTIED' ELSE old.disabled_reason END,
  old.created_at, old.updated_at
FROM v29_rule old LEFT JOIN scope_emptied emptied ON emptied.rule_id = old.id;

INSERT INTO rule_goal (rule_id, goal_id)
SELECT old.rule_id, old.goal_id FROM v29_rule_goal old JOIN goal ON goal.id = old.goal_id;

INSERT INTO decision (id, question, conclusion, status, created_at, updated_at)
SELECT id, question, conclusion, status, created_at, updated_at FROM v29_decision;

INSERT INTO decision_link (decision_id, target_type, target_id)
SELECT decision_id, target_type, target_id
FROM v29_decision_link link
WHERE CASE target_type
  WHEN 'GOAL' THEN EXISTS (SELECT 1 FROM goal WHERE id = link.target_id)
  WHEN 'PHASE' THEN EXISTS (SELECT 1 FROM phase WHERE id = link.target_id)
  WHEN 'TASK' THEN EXISTS (SELECT 1 FROM task WHERE id = link.target_id)
  WHEN 'RULE' THEN EXISTS (SELECT 1 FROM rule WHERE id = link.target_id)
  ELSE 0
END;

INSERT INTO decision_dependency (decision_id, depends_on_decision_id)
SELECT decision_id, depends_on_decision_id FROM v29_decision_dependency;

INSERT INTO review_sequence (
  id, task_id, task_name, status, base_business_date, interval_days, learning_topic, learning_content,
  created_at, updated_at
)
SELECT seq.id, task.id, CASE WHEN task.id IS NULL THEN old_task.name END,
  CASE WHEN seq.status = 'ENDED' AND seq.manually_ended = 0 THEN 'ACTIVE' ELSE seq.status END,
  COALESCE(seq.learning_business_date, seq.base_business_date), seq.interval_days, seq.learning_topic,
  seq.learning_content, seq.created_at, seq.updated_at
FROM v29_review_sequence seq
JOIN v29_task old_task ON old_task.id = seq.task_id
LEFT JOIN task ON task.id = seq.task_id;

CREATE TEMP TABLE v30_plan_feedback AS
WITH timing_ranked AS (
  SELECT plan_item_id, kind, reasonable_minutes,
    row_number() OVER (
      PARTITION BY plan_item_id ORDER BY updated_at DESC, id DESC
    ) AS feedback_rank
  FROM v29_quick_feedback WHERE voided_at IS NULL AND kind IN ('TIME_SHORT', 'TIME_LONG')
)
SELECT plan_item_id, kind, reasonable_minutes FROM timing_ranked WHERE feedback_rank = 1;

INSERT INTO plan_item (
  id, business_date, kind, task_id, task_name, review_sequence_id, review_round, activity_tag_id, start_at,
  end_at, life_title, ai_reason, work_intent, time_range_locked, status, estimated_progress, execution_position,
  issue, note, disposition_kind, not_before_date, time_short, time_long, reasonable_minutes, not_now,
  reconsider_date, notice_used, created_at, updated_at
)
SELECT item.plan_item_id, item.business_date, item.kind, task.id,
  CASE WHEN task.id IS NULL THEN old_task.name END,
  item.review_sequence_id, item.review_round, item.activity_tag_id, item.start_at, item.end_at, item.life_title,
  item.ai_reason, item.work_intent, identity.time_range_locked, COALESCE(execution.status, 'NOT_STARTED'),
  execution.estimated_progress, execution.execution_position, execution.issue,
  CASE WHEN execution.note_voided_at IS NULL THEN execution.note END, disposition.kind, disposition.not_before_date,
  COALESCE(timing.kind = 'TIME_SHORT', 0), COALESCE(timing.kind = 'TIME_LONG', 0), timing.reasonable_minutes,
  deferred.id IS NOT NULL, deferred.reconsider_date, notice.carrier_key IS NOT NULL, identity.created_at,
  max(identity.created_at, version.created_at, COALESCE(execution.updated_at, 0),
    COALESCE(disposition.updated_at, 0), COALESCE(deferred.updated_at, 0))
FROM v30_plan_source item
JOIN v29_plan_version version ON version.id = item.plan_version_id
JOIN v29_plan_item identity ON identity.id = item.plan_item_id
LEFT JOIN v29_task old_task ON old_task.id = item.task_id
LEFT JOIN task ON task.id = item.task_id
LEFT JOIN v29_plan_item_execution execution ON execution.plan_item_id = item.plan_item_id
LEFT JOIN v29_disposition disposition
  ON disposition.plan_item_id = item.plan_item_id AND disposition.cleared_at IS NULL
LEFT JOIN v30_plan_feedback timing ON timing.plan_item_id = item.plan_item_id
LEFT JOIN v29_quick_feedback deferred
  ON deferred.plan_item_id = item.plan_item_id AND deferred.kind = 'NOT_NOW' AND deferred.voided_at IS NULL
LEFT JOIN v29_execution_deadline_notice notice ON notice.carrier_key = 'plan-' || item.plan_item_id;

INSERT INTO unplanned_activity (
  id, business_date, name, activity_tag_id, task_id, task_name, review_sequence_id, review_round,
  estimated_progress, execution_position, issue, note, schedule_start_at, schedule_end_at, execution_result,
  voided_at, disposition_kind, not_before_date, notice_used, created_at, updated_at
)
SELECT old.id, old.business_date, old.name, old.activity_tag_id, task.id, CASE WHEN task.id IS NULL THEN old_task.name END,
  old.review_sequence_id, old.review_round, old.estimated_progress, old.execution_position, old.issue,
  CASE WHEN old.note_voided_at IS NULL THEN old.note END, old.schedule_start_at, old.schedule_end_at,
  old.execution_result, old.voided_at, disposition.kind, disposition.not_before_date, notice.carrier_key IS NOT NULL,
  old.created_at, max(old.updated_at, COALESCE(disposition.updated_at, 0))
FROM v29_unplanned_activity old
LEFT JOIN v29_task old_task ON old_task.id = old.task_id
LEFT JOIN task ON task.id = old.task_id
LEFT JOIN v29_disposition disposition ON disposition.unplanned_activity_id = old.id AND disposition.cleared_at IS NULL
LEFT JOIN v29_execution_deadline_notice notice ON notice.carrier_key = 'schedule-' || old.id;

INSERT INTO execution_segment (
  id, plan_item_id, unplanned_activity_id, business_date, started_at, ended_at, voided_at, void_source,
  timer_paused, timer_deadline_at, timer_stopped_at, created_at, updated_at
)
SELECT old.id, old.plan_item_id, old.unplanned_activity_id, old.business_date, old.started_at, old.ended_at,
  old.voided_at, old.void_source, old.timer_paused, old.timer_deadline_at, old.timer_stopped_at, old.created_at,
  old.updated_at
FROM v29_execution_segment old
WHERE old.voided_at IS NULL OR old.plan_item_id IS NULL
  OR EXISTS (SELECT 1 FROM plan_item WHERE id = old.plan_item_id);

INSERT INTO review_pass (
  id, sequence_id, round_no, plan_item_id, unplanned_activity_id, actual_completion_business_date, batch_id,
  confirmed_at
)
SELECT id, review_sequence_id, round_no, plan_item_id, unplanned_activity_id,
  COALESCE(actual_completion_business_date, completion_business_date), operation_id, confirmed_at
FROM v29_review_pass WHERE revoked_at IS NULL;

CREATE TEMP TABLE v30_migration_checks (
  violations INTEGER NOT NULL CHECK (violations = 0)
);
INSERT INTO v30_migration_checks SELECT count(*) FROM pragma_foreign_key_check;
INSERT INTO v30_migration_checks
SELECT abs((SELECT count(*) FROM v29_business_day) - (SELECT count(*) FROM business_day));
INSERT INTO v30_migration_checks
SELECT abs((SELECT count(*) FROM v30_plan_source) - (SELECT count(*) FROM plan_item));
INSERT INTO v30_migration_checks
SELECT abs((SELECT count(*) FROM v29_day_note) - (SELECT count(*) FROM day_note));
INSERT INTO v30_migration_checks
SELECT abs((SELECT count(*) FROM v29_review_sequence) - (SELECT count(*) FROM review_sequence));
INSERT INTO v30_migration_checks
SELECT abs((SELECT count(*) FROM v29_unplanned_activity) - (SELECT count(*) FROM unplanned_activity));
INSERT INTO v30_migration_checks
SELECT abs((SELECT count(*) FROM v29_execution_segment WHERE voided_at IS NULL)
  - (SELECT count(*) FROM execution_segment WHERE voided_at IS NULL));
INSERT INTO v30_migration_checks
SELECT abs((SELECT count(*) FROM v29_review_pass WHERE revoked_at IS NULL) - (SELECT count(*) FROM review_pass));
INSERT INTO v30_migration_checks
SELECT abs((SELECT count(*) FROM v29_item_processing_record) - (SELECT count(*) FROM item_processing_record));
DROP TABLE v30_migration_checks;
DROP TABLE v30_plan_feedback;
DROP TABLE v30_fallback_phase;
DROP TABLE v30_milestone_content;
DROP TABLE v30_task_attribution;
DROP TABLE v30_plan_source;
DROP TABLE v30_template_source;
DROP TABLE v30_exception_source;

CREATE UNIQUE INDEX uq_activity_tag_name_active ON activity_tag (name) WHERE disabled_at IS NULL;
CREATE INDEX ix_business_day_published ON business_day (business_date) WHERE published_at IS NOT NULL;
CREATE INDEX ix_schedule_template_slot_tag ON schedule_template_slot (activity_tag_id);
CREATE INDEX ix_schedule_exception_slot_exception ON schedule_exception_slot (schedule_exception_id);
CREATE UNIQUE INDEX uq_schedule_exception_slot_start_anchor ON schedule_exception_slot (schedule_exception_id)
  WHERE start_local IS NULL;
CREATE UNIQUE INDEX uq_schedule_exception_slot_end_anchor ON schedule_exception_slot (schedule_exception_id)
  WHERE end_local IS NULL;
CREATE UNIQUE INDEX uq_schedule_exception_slot_start
  ON schedule_exception_slot (schedule_exception_id, start_local, IFNULL(start_offset_minutes, -100000))
  WHERE start_local IS NOT NULL;
CREATE INDEX ix_schedule_exception_slot_tag ON schedule_exception_slot (activity_tag_id);
CREATE INDEX ix_goal_status ON goal (status);
CREATE INDEX ix_phase_goal ON phase (goal_id);
CREATE INDEX ix_phase_precedence_successor ON phase_precedence (successor_phase_id);
CREATE INDEX ix_phase_precedence_goal ON phase_precedence (goal_id);
CREATE INDEX ix_task_parent ON task (parent_id);
CREATE INDEX ix_task_phase ON task (phase_id);
CREATE INDEX ix_task_status ON task (status);
CREATE INDEX ix_task_due ON task (due_date);
CREATE INDEX ix_task_tag ON task (activity_tag_id);
CREATE INDEX ix_task_completed_business_date ON task (completed_business_date) WHERE completed_business_date IS NOT NULL;
CREATE INDEX ix_task_dependency_depends_on ON task_dependency (depends_on_task_id);
CREATE INDEX ix_collection_item_collection ON collection_item (collection_id);
CREATE INDEX ix_task_item_collection_collection ON task_item_collection (collection_id);
CREATE INDEX ix_item_processing_record_item ON item_processing_record (item_id, recorded_at DESC, id DESC);
CREATE INDEX ix_item_processing_record_task ON item_processing_record (task_id);
CREATE INDEX ix_rule_dates ON rule (date_from, date_to);
CREATE INDEX ix_rule_goal_goal ON rule_goal (goal_id);
CREATE INDEX ix_decision_status ON decision (status);
CREATE INDEX ix_decision_link_target ON decision_link (target_type, target_id);
CREATE INDEX ix_decision_dependency_depends_on ON decision_dependency (depends_on_decision_id);
CREATE INDEX ix_review_sequence_task ON review_sequence (task_id);
CREATE UNIQUE INDEX uq_review_sequence_topic ON review_sequence (task_id, learning_topic)
  WHERE learning_topic IS NOT NULL;
CREATE UNIQUE INDEX uq_review_sequence_learned_task ON review_sequence (task_id)
  WHERE learning_topic IS NULL AND learning_content IS NOT NULL;
CREATE INDEX ix_plan_item_date_start ON plan_item (business_date, start_at);
CREATE INDEX ix_plan_item_task ON plan_item (task_id);
CREATE INDEX ix_plan_item_review_sequence ON plan_item (review_sequence_id);
CREATE INDEX ix_plan_item_tag ON plan_item (activity_tag_id);
CREATE INDEX ix_unplanned_activity_date ON unplanned_activity (business_date);
CREATE INDEX ix_unplanned_activity_task ON unplanned_activity (task_id);
CREATE INDEX ix_unplanned_activity_review ON unplanned_activity (review_sequence_id);
CREATE INDEX ix_unplanned_activity_tag ON unplanned_activity (activity_tag_id);
CREATE UNIQUE INDEX uq_unplanned_activity_schedule_slot
  ON unplanned_activity (business_date, activity_tag_id, schedule_start_at, schedule_end_at)
  WHERE schedule_start_at IS NOT NULL;
CREATE INDEX ix_execution_segment_plan_item ON execution_segment (plan_item_id);
CREATE INDEX ix_execution_segment_unplanned ON execution_segment (unplanned_activity_id);
CREATE INDEX ix_execution_segment_date ON execution_segment (business_date);
CREATE INDEX ix_execution_segment_active_start ON execution_segment (started_at, ended_at) WHERE voided_at IS NULL;
CREATE UNIQUE INDEX uq_execution_segment_running ON execution_segment ((ended_at IS NULL))
  WHERE ended_at IS NULL AND voided_at IS NULL;
CREATE INDEX ix_review_pass_plan_item ON review_pass (plan_item_id);
CREATE INDEX ix_review_pass_unplanned ON review_pass (unplanned_activity_id);
CREATE INDEX ix_review_pass_actual_completion_date ON review_pass (actual_completion_business_date);
CREATE INDEX ix_review_pass_batch ON review_pass (batch_id);

CREATE TRIGGER trg_business_day_contiguous BEFORE INSERT ON business_day
WHEN EXISTS (SELECT 1 FROM business_day)
BEGIN
  SELECT RAISE(ABORT, 'BUSINESS_DAY_NOT_CONTIGUOUS')
  WHERE NOT EXISTS (SELECT 1 FROM business_day p
                    WHERE p.business_date = date(NEW.business_date, '-1 day') AND p.end_at = NEW.start_at)
    AND NOT EXISTS (SELECT 1 FROM business_day n
                    WHERE n.business_date = date(NEW.business_date, '+1 day') AND n.start_at = NEW.end_at);
END;

CREATE TRIGGER trg_business_day_publish_once BEFORE UPDATE OF published_at ON business_day
WHEN OLD.published_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'PLAN_ALREADY_PUBLISHED');
END;

CREATE TRIGGER trg_activity_tag_builtin_name BEFORE UPDATE OF name ON activity_tag
WHEN OLD.builtin_code IS NOT NULL AND NEW.name IS NOT OLD.name
BEGIN SELECT RAISE(ABORT, 'BUILTIN_TAG_IMMUTABLE'); END;

CREATE TRIGGER trg_activity_tag_category BEFORE UPDATE OF category, builtin_code ON activity_tag
WHEN NEW.category IS NOT OLD.category OR NEW.builtin_code IS NOT OLD.builtin_code
BEGIN SELECT RAISE(ABORT, 'TAG_CATEGORY_IMMUTABLE'); END;

CREATE TRIGGER trg_activity_tag_builtin_delete BEFORE DELETE ON activity_tag
WHEN OLD.builtin_code IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'BUILTIN_TAG_IMMUTABLE'); END;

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

CREATE TRIGGER trg_plan_item_time_range_lock AFTER INSERT ON execution_segment
WHEN NEW.plan_item_id IS NOT NULL
BEGIN
  UPDATE plan_item SET time_range_locked = 1 WHERE id = NEW.plan_item_id AND time_range_locked = 0;
END;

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

DROP TABLE v29_execution_deadline_notice;
DROP TABLE v29_disposition;
DROP TABLE v29_plan_item_execution;
DROP TABLE v29_plan_item;
DROP TABLE v29_quick_feedback;
DROP TABLE v29_review_sequence;
DROP TABLE v29_decision_dependency;
DROP TABLE v29_decision_link;
DROP TABLE v29_decision;
DROP TABLE v29_rule;
DROP TABLE v29_rule_goal;
DROP TABLE v29_day_note;
DROP TABLE v29_item_processing_record;
DROP TABLE v29_task_item_collection;
DROP TABLE v29_collection_item;
DROP TABLE v29_item_collection;
DROP TABLE v29_task_note;
DROP TABLE v29_task_dependency;
DROP TABLE v29_phase_precedence;
DROP TABLE v29_task_goal_link;
DROP TABLE v29_phase;
DROP TABLE v29_milestone;
DROP TABLE v29_goal;
DROP TABLE v29_unplanned_activity;
DROP TABLE v29_activity_tag;
DROP TABLE v29_schedule_exception_slot;
DROP TABLE v29_schedule_exception;
DROP TABLE v29_schedule_template_version;
DROP TABLE v29_schedule_template_slot;
DROP TABLE v29_plan_version;
DROP TABLE v29_plan_version_item;
DROP TABLE v29_task;
DROP TABLE v29_review_pass;
DROP TABLE v29_execution_segment;
DROP TABLE v29_day_plan;
DROP TABLE v29_business_day;
DROP TABLE v29_day_boundary_setting;
DROP TABLE v29_repetition_setting;
DROP TABLE v29_schedule_setting;
DROP TABLE v29_planning_space;

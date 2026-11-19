-- Planloom 数据库结构草案（数据库设计 ticket 第三轮评审用，不是迁移文件）
-- 约定：代理主键为雪花 ID（INTEGER PRIMARY KEY，应用生成）；时刻为 UTC 毫秒 INTEGER（*_at）；
-- 业务日期为 TEXT YYYY-MM-DD；本地时刻为 TEXT HH:MM；枚举为大写 TEXT + CHECK；布尔为 INTEGER 0/1。
-- 所有外键显式 ON DELETE RESTRICT，不使用 CASCADE；合法删除范围由服务层在同一事务中显式执行。
-- 每个连接须 PRAGMA foreign_keys = ON。
-- 例外：单行配置表用固定主键 id = 1，不需要代理主键；所有 TEXT 日期列带 CHECK (date(col) IS col) 保证 YYYY-MM-DD。

------------------------------------------------------------------------
-- audit：操作记录、字段修订、删除记录、幂等记录（ADR 0011）
------------------------------------------------------------------------
CREATE TABLE operation_record (
  id             INTEGER PRIMARY KEY,
  channel        TEXT    NOT NULL CHECK (channel IN ('WEB', 'MCP', 'SYSTEM')),
  client_label   TEXT    CHECK (client_label IS NULL OR channel = 'MCP'),  -- MCP 自报名称，仅作标签
  operation_type TEXT    NOT NULL,                                         -- 封闭枚举，写入 operationId 的 UPPER_SNAKE，如 UPDATE_TASK、PUBLISH_DRAFT
  occurred_at    INTEGER NOT NULL
);
CREATE INDEX ix_operation_record_occurred ON operation_record (occurred_at);

CREATE TABLE field_revision (
  id             INTEGER PRIMARY KEY,
  operation_id   INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,
  entity_type    TEXT    NOT NULL,
  entity_id      INTEGER NOT NULL,              -- 多态引用，无外键（ADR 0011）
  entity_version INTEGER NOT NULL,              -- 本次变化后的实体版本；创建时为 0
  field_name     TEXT    NOT NULL,
  old_value      TEXT,                          -- JSON；创建时为 NULL
  new_value      TEXT                           -- JSON
);
CREATE INDEX ix_field_revision_entity ON field_revision (entity_type, entity_id, entity_version);
CREATE INDEX ix_field_revision_operation ON field_revision (operation_id);
-- 父任务变更历史按 parent 修订的前后值查找子任务移入、移出（ticket 51 Q22）；值为带引号的十进制 ID 字符串
CREATE INDEX ix_field_revision_parent_old ON field_revision (old_value) WHERE entity_type = 'TASK' AND field_name = 'parent';
CREATE INDEX ix_field_revision_parent_new ON field_revision (new_value) WHERE entity_type = 'TASK' AND field_name = 'parent';
-- 历史不可追溯覆盖：操作记录、字段修订、删除记录只追加；字段修订允许在永久删除时整行删除
CREATE TRIGGER trg_operation_record_append_only BEFORE UPDATE ON operation_record
BEGIN SELECT RAISE(ABORT, 'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER trg_operation_record_no_delete BEFORE DELETE ON operation_record
BEGIN SELECT RAISE(ABORT, 'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER trg_field_revision_append_only BEFORE UPDATE ON field_revision
BEGIN SELECT RAISE(ABORT, 'HISTORY_IMMUTABLE'); END;

CREATE TABLE deletion_record (
  id           INTEGER PRIMARY KEY,
  entity_type  TEXT    NOT NULL,
  entity_id    INTEGER NOT NULL,
  field_name   TEXT,                            -- NULL：整行永久删除；非 NULL：只清除该字段内容
  operation_id INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,
  deleted_at   INTEGER NOT NULL,
  owner_entity_type TEXT CHECK (owner_entity_type IN ('GOAL', 'TASK')),  -- 删除时的所属对象（ticket 51 Q15），多态引用、无外键
  owner_entity_id   INTEGER,
  CHECK ((owner_entity_type IS NULL) = (owner_entity_id IS NULL))
);
CREATE INDEX ix_deletion_record_owner ON deletion_record (owner_entity_type, owner_entity_id);
CREATE UNIQUE INDEX uq_deletion_record_entity ON deletion_record (entity_type, entity_id) WHERE field_name IS NULL;
CREATE INDEX ix_deletion_record_entity ON deletion_record (entity_type, entity_id);
CREATE TRIGGER trg_deletion_record_append_only BEFORE UPDATE ON deletion_record
BEGIN SELECT RAISE(ABORT, 'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER trg_deletion_record_no_delete BEFORE DELETE ON deletion_record
BEGIN SELECT RAISE(ABORT, 'HISTORY_IMMUTABLE'); END;

CREATE TABLE idempotency_record (
  idempotency_key     TEXT    PRIMARY KEY,
  channel             TEXT    NOT NULL CHECK (channel IN ('WEB', 'MCP')),
  request_fingerprint TEXT    NOT NULL,
  http_status         INTEGER NOT NULL,
  resource_type       TEXT,
  resource_id         INTEGER,
  operation_id        INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,
  created_at          INTEGER NOT NULL
);
CREATE INDEX ix_idempotency_record_created ON idempotency_record (created_at);

------------------------------------------------------------------------
-- setup：规划空间（单行）
------------------------------------------------------------------------
CREATE TABLE planning_space (
  id                 INTEGER PRIMARY KEY CHECK (id = 1),
  name               TEXT    NOT NULL,
  setup_completed_at INTEGER,                   -- NULL：初始化未完成，可接续
  version            INTEGER NOT NULL DEFAULT 0,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);

------------------------------------------------------------------------
-- settings：日界与业务时区生效历史、业务日固化（ADR 0001）
------------------------------------------------------------------------
CREATE TABLE day_boundary_setting (
  id                  INTEGER PRIMARY KEY,
  effective_from_date TEXT    NOT NULL UNIQUE CHECK (date(effective_from_date) IS effective_from_date),
  boundary_time       TEXT    NOT NULL CHECK (boundary_time GLOB '[0-2][0-9]:[0-5][0-9]' AND boundary_time < '24:00'),
  zone_id             TEXT    NOT NULL,         -- IANA 时区标识
  operation_id        INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,
  created_at          INTEGER NOT NULL
);

CREATE TABLE business_day (
  business_date           TEXT    PRIMARY KEY CHECK (date(business_date) IS business_date),
  start_at                INTEGER NOT NULL UNIQUE,
  end_at                  INTEGER NOT NULL UNIQUE,
  zone_id                 TEXT    NOT NULL,
  boundary_time           TEXT    NOT NULL,
  day_boundary_setting_id INTEGER NOT NULL REFERENCES day_boundary_setting (id) ON DELETE RESTRICT,
  published_at            INTEGER,              -- 历史唯一发布标记，写入后不可清除
  CHECK (end_at > start_at)
);
-- 兜底：连续、不可改区间、不可删除、发布标记只写一次
-- 只能紧接已有区间向后或向前扩展（向前用于补录初始化之前的日期，见第三轮 Q）
CREATE TRIGGER trg_business_day_contiguous BEFORE INSERT ON business_day
WHEN EXISTS (SELECT 1 FROM business_day)
BEGIN
  SELECT RAISE(ABORT, 'BUSINESS_DAY_NOT_CONTIGUOUS')
  WHERE NOT EXISTS (SELECT 1 FROM business_day p
                    WHERE p.business_date = date(NEW.business_date, '-1 day') AND p.end_at = NEW.start_at)
    AND NOT EXISTS (SELECT 1 FROM business_day n
                    WHERE n.business_date = date(NEW.business_date, '+1 day') AND n.start_at = NEW.end_at);
END;
CREATE TRIGGER trg_business_day_immutable BEFORE UPDATE OF business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id ON business_day
BEGIN
  SELECT RAISE(ABORT, 'BUSINESS_DAY_IMMUTABLE');
END;
CREATE TRIGGER trg_business_day_publish_once BEFORE UPDATE OF published_at ON business_day
WHEN OLD.published_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'PLAN_ALREADY_PUBLISHED');
END;
CREATE TRIGGER trg_business_day_no_delete BEFORE DELETE ON business_day
BEGIN
  SELECT RAISE(ABORT, 'BUSINESS_DAY_IMMUTABLE');
END;

CREATE TRIGGER trg_day_boundary_setting_immutable BEFORE UPDATE ON day_boundary_setting
BEGIN SELECT RAISE(ABORT, 'HISTORY_IMMUTABLE'); END;

------------------------------------------------------------------------
-- schedule：活动标签、作息全局配置、周模板版本、作息例外
------------------------------------------------------------------------
CREATE TABLE activity_tag (
  id               INTEGER PRIMARY KEY,
  name             TEXT    NOT NULL,
  category         TEXT    NOT NULL CHECK (category IN ('TASK', 'LIFE')),
  builtin_code     TEXT    UNIQUE,              -- 默认十类的稳定代码；自定义标签为 NULL
  color_key        TEXT    CHECK (color_key IN ('study','review','practice','work','planning','meal','exercise','sleep','rest','free')),  -- 自定义标签的颜色令牌键；默认十类为 NULL
  include_in_plan  INTEGER NOT NULL DEFAULT 0 CHECK (include_in_plan IN (0, 1)),
  disabled_at      INTEGER,
  version          INTEGER NOT NULL DEFAULT 0,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL,
  CHECK (include_in_plan = 0 OR category = 'LIFE'),
  CHECK ((builtin_code IS NOT NULL AND color_key IS NULL) OR (builtin_code IS NULL AND color_key IS NOT NULL AND color_key IN ('study','review','practice','work','planning','meal','exercise','sleep','rest','free')))
);
CREATE UNIQUE INDEX uq_activity_tag_name_active ON activity_tag (name) WHERE disabled_at IS NULL;
-- 默认十类不可改名、不可删除（06 Q26.5）；任何标签的分类与内置代码不随改名变化（06 Q26.4）。停用不在此限制
CREATE TRIGGER trg_activity_tag_builtin_name BEFORE UPDATE OF name ON activity_tag
WHEN OLD.builtin_code IS NOT NULL AND NEW.name IS NOT OLD.name
BEGIN SELECT RAISE(ABORT, 'BUILTIN_TAG_IMMUTABLE'); END;
CREATE TRIGGER trg_activity_tag_category BEFORE UPDATE OF category, builtin_code ON activity_tag
WHEN NEW.category IS NOT OLD.category OR NEW.builtin_code IS NOT OLD.builtin_code
BEGIN SELECT RAISE(ABORT, 'TAG_CATEGORY_IMMUTABLE'); END;
CREATE TRIGGER trg_activity_tag_builtin_delete BEFORE DELETE ON activity_tag
WHEN OLD.builtin_code IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'BUILTIN_TAG_IMMUTABLE'); END;

CREATE TABLE schedule_setting (
  id                      INTEGER PRIMARY KEY CHECK (id = 1),
  focus_minutes           INTEGER NOT NULL CHECK (focus_minutes > 0),
  rest_minutes            INTEGER NOT NULL CHECK (rest_minutes >= 0),
  research_advice_enabled INTEGER NOT NULL DEFAULT 0 CHECK (research_advice_enabled IN (0, 1)),
  version                 INTEGER NOT NULL DEFAULT 0,
  updated_at              INTEGER NOT NULL
);

-- 业务日 D 作息未配置 = 不存在 effective_from_date <= D 的 week_template_version
CREATE TABLE week_template_version (
  id                  INTEGER PRIMARY KEY,
  effective_from_date TEXT    NOT NULL UNIQUE CHECK (date(effective_from_date) IS effective_from_date),
  version             INTEGER NOT NULL DEFAULT 0,  -- 只在生效前可改
  operation_id        INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,
  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL
);

CREATE TABLE week_template_slot (
  id                  INTEGER PRIMARY KEY,
  template_version_id INTEGER NOT NULL REFERENCES week_template_version (id) ON DELETE RESTRICT,
  weekday             INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),   -- ISO：1 = 星期一；时段开始所在的本地日
  start_time          TEXT    NOT NULL CHECK (start_time GLOB '[0-2][0-9]:[0-5][0-9]' AND start_time < '24:00'),
  end_time            TEXT    NOT NULL CHECK (end_time GLOB '[0-2][0-9]:[0-5][0-9]' AND end_time < '24:00'),
  -- end_time <= start_time 表示跨过本地午夜，结束于次日
  activity_tag_id     INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  activity_name       TEXT,
  fixed_occupied      INTEGER NOT NULL DEFAULT 0 CHECK (fixed_occupied IN (0, 1)),
  UNIQUE (template_version_id, weekday, start_time)
);
CREATE INDEX ix_week_template_slot_tag ON week_template_slot (activity_tag_id);

-- 作息例外不固化业务日：时段按本地日期时刻保存，读取或校验时用该业务日的区间与时区解析。
-- 首段开始、末段结束可锚定为业务日起点 / 终点（NULL），日界或时区变更时随之伸缩，内部时段保留原本地日期时刻。
-- 变更预览对生效日期及之后的例外按新配置重新解析；出现无效、重叠、缺口或不能恰好覆盖时列出具体例外与原因，拒绝保存。
CREATE TABLE schedule_exception (
  id            INTEGER PRIMARY KEY,
  business_date TEXT    NOT NULL UNIQUE CHECK (date(business_date) IS business_date),
  version       INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);

CREATE TABLE schedule_exception_slot (
  id                    INTEGER PRIMARY KEY,
  schedule_exception_id INTEGER NOT NULL REFERENCES schedule_exception (id) ON DELETE RESTRICT,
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
CREATE UNIQUE INDEX uq_schedule_exception_slot_start_anchor ON schedule_exception_slot (schedule_exception_id) WHERE start_local IS NULL;
CREATE UNIQUE INDEX uq_schedule_exception_slot_end_anchor ON schedule_exception_slot (schedule_exception_id) WHERE end_local IS NULL;
-- 非锚定开始时刻唯一；偏移通常为 NULL，用表达式避免 NULL 互不相等导致复合唯一失效
CREATE UNIQUE INDEX uq_schedule_exception_slot_start ON schedule_exception_slot (schedule_exception_id, start_local, IFNULL(start_offset_minutes, -100000)) WHERE start_local IS NOT NULL;
CREATE INDEX ix_schedule_exception_slot_tag ON schedule_exception_slot (activity_tag_id);

------------------------------------------------------------------------
-- goal：目标、阶段、阶段先后、里程碑、成果条件、成果证明
------------------------------------------------------------------------
CREATE TABLE goal (
  id                  INTEGER PRIMARY KEY,
  name                TEXT    NOT NULL,
  description         TEXT,
  current_level       TEXT,
  expected_outcome    TEXT,
  completion_criteria TEXT,
  deadline_date       TEXT CHECK (date(deadline_date) IS deadline_date),
  resource_limits     TEXT,
  priority            TEXT    NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('HIGH', 'MEDIUM', 'LOW')),
  status              TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED')),
  archived_at         INTEGER,
  version             INTEGER NOT NULL DEFAULT 0,
  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL,
  CHECK (archived_at IS NULL OR status IN ('COMPLETED', 'CANCELLED'))
);
CREATE INDEX ix_goal_status ON goal (status);

CREATE TABLE phase (
  id                INTEGER PRIMARY KEY,
  goal_id           INTEGER NOT NULL REFERENCES goal (id) ON DELETE RESTRICT,
  name              TEXT    NOT NULL,
  description       TEXT,
  status            TEXT    NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  completed_at      INTEGER,
  skip_confirmed_at INTEGER,                    -- 取消并经确认跳过后，不再阻挡后继
  display_order     INTEGER NOT NULL DEFAULT 0,
  version           INTEGER NOT NULL DEFAULT 0,
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  UNIQUE (id, goal_id),
  CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL)),
  CHECK (skip_confirmed_at IS NULL OR status = 'CANCELLED')
);
CREATE INDEX ix_phase_goal ON phase (goal_id);

CREATE TABLE phase_precedence (
  goal_id              INTEGER NOT NULL,
  predecessor_phase_id INTEGER NOT NULL,
  successor_phase_id   INTEGER NOT NULL,
  PRIMARY KEY (predecessor_phase_id, successor_phase_id),
  FOREIGN KEY (predecessor_phase_id, goal_id) REFERENCES phase (id, goal_id) ON DELETE RESTRICT,
  FOREIGN KEY (successor_phase_id, goal_id) REFERENCES phase (id, goal_id) ON DELETE RESTRICT,
  CHECK (predecessor_phase_id <> successor_phase_id)
);
CREATE INDEX ix_phase_precedence_successor ON phase_precedence (successor_phase_id);
CREATE INDEX ix_phase_precedence_goal ON phase_precedence (goal_id);

CREATE TABLE milestone (
  id            INTEGER PRIMARY KEY,
  goal_id       INTEGER NOT NULL REFERENCES goal (id) ON DELETE RESTRICT,
  phase_id      INTEGER,
  name          TEXT    NOT NULL,
  description   TEXT,
  expected_date TEXT CHECK (date(expected_date) IS expected_date),
  status        TEXT    NOT NULL DEFAULT 'NOT_ACHIEVED' CHECK (status IN ('NOT_ACHIEVED', 'PAUSED', 'ACHIEVED', 'CANCELLED')),
  achieved_at   INTEGER,
  version       INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  UNIQUE (id, goal_id),
  UNIQUE (id, phase_id),
  FOREIGN KEY (phase_id, goal_id) REFERENCES phase (id, goal_id) ON DELETE RESTRICT,
  CHECK ((status = 'ACHIEVED') = (achieved_at IS NOT NULL))
);
CREATE INDEX ix_milestone_goal ON milestone (goal_id);
CREATE INDEX ix_milestone_phase ON milestone (phase_id);

CREATE TABLE outcome_condition (
  id                      INTEGER PRIMARY KEY,
  milestone_id            INTEGER REFERENCES milestone (id) ON DELETE RESTRICT,
  phase_id                INTEGER REFERENCES phase (id) ON DELETE RESTRICT,     -- 阶段退出条件
  content                 TEXT    NOT NULL,
  referenced_milestone_id INTEGER,                           -- 退出条件引用本阶段里程碑的达成情况
  display_order           INTEGER NOT NULL DEFAULT 0,
  retired_at              INTEGER,                           -- 经重大路线变更移除；保留以追溯历史验收
  version                 INTEGER NOT NULL DEFAULT 0,
  created_at              INTEGER NOT NULL,
  updated_at              INTEGER NOT NULL,
  FOREIGN KEY (referenced_milestone_id, phase_id) REFERENCES milestone (id, phase_id) ON DELETE RESTRICT,
  CHECK ((milestone_id IS NULL) <> (phase_id IS NULL)),
  CHECK (referenced_milestone_id IS NULL OR phase_id IS NOT NULL)
);
CREATE INDEX ix_outcome_condition_milestone ON outcome_condition (milestone_id);
CREATE INDEX ix_outcome_condition_phase ON outcome_condition (phase_id);
CREATE INDEX ix_outcome_condition_ref_milestone ON outcome_condition (referenced_milestone_id);

CREATE TABLE outcome_evidence (
  id                   INTEGER PRIMARY KEY,
  outcome_condition_id INTEGER NOT NULL REFERENCES outcome_condition (id) ON DELETE RESTRICT,
  content              TEXT    NOT NULL,
  link_url             TEXT,
  local_path           TEXT,
  task_id              INTEGER REFERENCES task (id) ON DELETE RESTRICT,  -- 引用已完成任务；有效性按任务当前状态派生
  withdrawn_at         INTEGER,                       -- 用户撤回，留痕
  version              INTEGER NOT NULL DEFAULT 0,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);
CREATE INDEX ix_outcome_evidence_condition ON outcome_evidence (outcome_condition_id);
CREATE INDEX ix_outcome_evidence_task ON outcome_evidence (task_id);
-- 每条成果条件最多一条未撤回的成果证明；重新记录在同一事务内先撤回旧证明（ticket 49 Q13）
CREATE UNIQUE INDEX uq_outcome_evidence_current ON outcome_evidence (outcome_condition_id) WHERE withdrawn_at IS NULL;

------------------------------------------------------------------------
-- task：任务、依赖、当前归属、归属历史、时段归属物化、历史归属更正（ADR 0002）
------------------------------------------------------------------------
CREATE TABLE task (
  id                       INTEGER PRIMARY KEY,
  parent_id                INTEGER REFERENCES task (id) ON DELETE RESTRICT,
  name                     TEXT    NOT NULL,
  description              TEXT,
  activity_tag_id          INTEGER REFERENCES activity_tag (id) ON DELETE RESTRICT,  -- 任务类型 = 任务类活动标签
  priority                 TEXT    NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('HIGH', 'MEDIUM', 'LOW')),
  due_date                 TEXT CHECK (date(due_date) IS due_date),
  estimated_minutes        INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes > 0),
  completion_criteria      TEXT,
  execution_scope          TEXT,                -- 执行详情：范围（复习须完整覆盖）
  materials                TEXT,                -- 执行详情：资料与出处
  steps                    TEXT,                -- 执行详情：步骤
  needs_review             INTEGER NOT NULL DEFAULT 0 CHECK (needs_review IN (0, 1)),
  status                   TEXT    NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO', 'PAUSED', 'COMPLETED', 'CANCELLED')),
  completed_at             INTEGER,
  completed_business_date  TEXT REFERENCES business_day (business_date) ON DELETE RESTRICT,
  archived_at              INTEGER,
  version                  INTEGER NOT NULL DEFAULT 0,
  created_at               INTEGER NOT NULL,
  updated_at               INTEGER NOT NULL,
  CHECK (parent_id IS NULL OR parent_id <> id),
  CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL)),
  CHECK ((completed_at IS NULL) = (completed_business_date IS NULL)),
  CHECK (archived_at IS NULL OR status IN ('COMPLETED', 'CANCELLED'))
);
CREATE INDEX ix_task_parent ON task (parent_id);
CREATE INDEX ix_task_status ON task (status);
CREATE INDEX ix_task_due ON task (due_date);
CREATE INDEX ix_task_tag ON task (activity_tag_id);

CREATE TABLE task_dependency (
  task_id            INTEGER NOT NULL REFERENCES task (id) ON DELETE RESTRICT,
  depends_on_task_id INTEGER NOT NULL REFERENCES task (id) ON DELETE RESTRICT,
  unmet_reason       TEXT,                           -- Goal Planning 记录的未满足原因（只由 MCP 写入）
  unmet_reason_at    INTEGER,                        -- 记录时刻，由服务端生成
  created_at         INTEGER NOT NULL,
  PRIMARY KEY (task_id, depends_on_task_id),
  CHECK (task_id <> depends_on_task_id),
  CHECK ((unmet_reason IS NULL) = (unmet_reason_at IS NULL))
);
CREATE INDEX ix_task_dependency_depends_on ON task_dependency (depends_on_task_id);

-- 当前归属：只允许根任务；子任务沿用根任务归属（服务层校验）
CREATE TABLE task_goal_link (
  id           INTEGER PRIMARY KEY,
  task_id      INTEGER NOT NULL REFERENCES task (id) ON DELETE RESTRICT,
  goal_id      INTEGER NOT NULL REFERENCES goal (id) ON DELETE RESTRICT,
  phase_id     INTEGER,
  milestone_id INTEGER,
  version      INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  UNIQUE (task_id, goal_id),
  FOREIGN KEY (phase_id, goal_id) REFERENCES phase (id, goal_id) ON DELETE RESTRICT,
  FOREIGN KEY (milestone_id, goal_id) REFERENCES milestone (id, goal_id) ON DELETE RESTRICT
);
CREATE INDEX ix_task_goal_link_goal ON task_goal_link (goal_id);
CREATE INDEX ix_task_goal_link_phase ON task_goal_link (phase_id);
CREATE INDEX ix_task_goal_link_milestone ON task_goal_link (milestone_id);

-- 已解析继承后的有效归属历史，前闭后开
CREATE TABLE task_goal_period (
  id            INTEGER PRIMARY KEY,
  task_id       INTEGER NOT NULL REFERENCES task (id) ON DELETE RESTRICT,
  goal_id       INTEGER NOT NULL REFERENCES goal (id) ON DELETE RESTRICT,
  valid_from_at INTEGER NOT NULL,
  valid_to_at   INTEGER,
  CHECK (valid_to_at IS NULL OR valid_to_at > valid_from_at)
);
CREATE UNIQUE INDEX uq_task_goal_period_open ON task_goal_period (task_id, goal_id) WHERE valid_to_at IS NULL;
-- 同一任务与目标的区间互不重叠，保证任一时刻最多匹配一个区间
CREATE TRIGGER trg_task_goal_period_overlap_ins BEFORE INSERT ON task_goal_period
BEGIN
  SELECT RAISE(ABORT, 'ATTRIBUTION_PERIOD_OVERLAP') WHERE EXISTS (
    SELECT 1 FROM task_goal_period p
    WHERE p.task_id = NEW.task_id AND p.goal_id = NEW.goal_id
      AND p.valid_from_at < COALESCE(NEW.valid_to_at, 9223372036854775807)
      AND NEW.valid_from_at < COALESCE(p.valid_to_at, 9223372036854775807));
END;
CREATE TRIGGER trg_task_goal_period_overlap_upd BEFORE UPDATE OF task_id, goal_id, valid_from_at, valid_to_at ON task_goal_period
BEGIN
  SELECT RAISE(ABORT, 'ATTRIBUTION_PERIOD_OVERLAP') WHERE EXISTS (
    SELECT 1 FROM task_goal_period p
    WHERE p.id <> NEW.id AND p.task_id = NEW.task_id AND p.goal_id = NEW.goal_id
      AND p.valid_from_at < COALESCE(NEW.valid_to_at, 9223372036854775807)
      AND NEW.valid_from_at < COALESCE(p.valid_to_at, 9223372036854775807));
END;
CREATE INDEX ix_task_goal_period_lookup ON task_goal_period (task_id, valid_from_at);
CREATE INDEX ix_task_goal_period_goal ON task_goal_period (goal_id);

CREATE TABLE attribution_correction (
  id           INTEGER PRIMARY KEY,
  task_id      INTEGER NOT NULL REFERENCES task (id) ON DELETE RESTRICT,
  date_from    TEXT    NOT NULL CHECK (date(date_from) IS date_from),
  date_to      TEXT    NOT NULL CHECK (date(date_to) IS date_to),
  from_goal_id INTEGER NOT NULL REFERENCES goal (id) ON DELETE RESTRICT,
  to_goal_id   INTEGER REFERENCES goal (id) ON DELETE RESTRICT,    -- NULL：不归属任何目标
  operation_id INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,
  confirmed_at INTEGER NOT NULL,                -- 应用顺序依据
  CHECK (date_to >= date_from),
  CHECK (to_goal_id IS NULL OR to_goal_id <> from_goal_id)
);
CREATE INDEX ix_attribution_correction_task ON attribution_correction (task_id, confirmed_at);
CREATE TRIGGER trg_attribution_correction_immutable BEFORE UPDATE ON attribution_correction
BEGIN SELECT RAISE(ABORT, 'HISTORY_IMMUTABLE'); END;
CREATE INDEX ix_attribution_correction_from ON attribution_correction (from_goal_id);
CREATE INDEX ix_attribution_correction_to ON attribution_correction (to_goal_id);

------------------------------------------------------------------------
-- repetition：复习默认间隔、复习序列、复习达标
------------------------------------------------------------------------
CREATE TABLE repetition_setting (
  id              INTEGER PRIMARY KEY CHECK (id = 1),
  interval_days_1 INTEGER NOT NULL DEFAULT 1  CHECK (interval_days_1 > 0),
  interval_days_2 INTEGER NOT NULL DEFAULT 3  CHECK (interval_days_2 > 0),
  interval_days_3 INTEGER NOT NULL DEFAULT 7  CHECK (interval_days_3 > 0),
  interval_days_4 INTEGER NOT NULL DEFAULT 14 CHECK (interval_days_4 > 0),
  interval_days_5 INTEGER NOT NULL DEFAULT 30 CHECK (interval_days_5 > 0),
  version         INTEGER NOT NULL DEFAULT 0,
  updated_at      INTEGER NOT NULL
);

CREATE TABLE review_sequence (
  id                 INTEGER PRIMARY KEY,
  task_id            INTEGER NOT NULL REFERENCES task (id) ON DELETE RESTRICT,
  status             TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'ENDED', 'VOIDED')),
  base_business_date TEXT    NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,  -- 任务完成确认所属业务日期
  interval_days_1    INTEGER NOT NULL CHECK (interval_days_1 > 0),            -- 开启时的默认间隔快照，未完成轮次可调
  interval_days_2    INTEGER NOT NULL CHECK (interval_days_2 > 0),
  interval_days_3    INTEGER NOT NULL CHECK (interval_days_3 > 0),
  interval_days_4    INTEGER NOT NULL CHECK (interval_days_4 > 0),
  interval_days_5    INTEGER NOT NULL CHECK (interval_days_5 > 0),
  version            INTEGER NOT NULL DEFAULT 0,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  UNIQUE (id, task_id)
);
CREATE UNIQUE INDEX uq_review_sequence_live ON review_sequence (task_id) WHERE status IN ('ACTIVE', 'PAUSED');

------------------------------------------------------------------------
-- dayplan：计划项身份、草稿、草稿修订快照、正式计划、计划版本快照
------------------------------------------------------------------------
CREATE TABLE plan_item (
  id            INTEGER PRIMARY KEY,
  business_date TEXT    NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,
  created_at    INTEGER NOT NULL,
  UNIQUE (id, business_date)
);
CREATE INDEX ix_plan_item_date ON plan_item (business_date);

CREATE TABLE draft (
  id              INTEGER PRIMARY KEY,
  business_date   TEXT    NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,
  status          TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PUBLISHED', 'REJECTED')),
  rejected_reason TEXT,
  resolved_at     INTEGER,                      -- 发布或拒绝时刻
  version         INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  UNIQUE (id, business_date),
  CHECK ((status = 'ACTIVE') = (resolved_at IS NULL)),
  CHECK (rejected_reason IS NULL OR status = 'REJECTED')
);
CREATE UNIQUE INDEX uq_draft_active ON draft (business_date) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX uq_draft_published ON draft (business_date) WHERE status = 'PUBLISHED';

CREATE TABLE draft_revision (
  id            INTEGER PRIMARY KEY,
  draft_id      INTEGER NOT NULL,
  business_date TEXT    NOT NULL,
  revision_no   INTEGER NOT NULL CHECK (revision_no >= 1),
  ai_summary    TEXT,                           -- AI 文字说明，无则为 NULL；容量数字见 capacity_* 列
  -- 容量快照：只在 AI 修订上由后端在写入事务中计算（不接受 AI 自报）；Web 修订为 NULL，读取时沿用来源 AI 修订
  capacity_status              TEXT    CHECK (capacity_status IN ('CONFIGURED', 'SCHEDULE_NOT_CONFIGURED')),
  capacity_allocatable_minutes INTEGER CHECK (capacity_allocatable_minutes >= 0),  -- 任务类可分配；作息未配置时为 NULL
  capacity_scheduled_minutes   INTEGER CHECK (capacity_scheduled_minutes >= 0),    -- 已安排；剩余 = 可分配 - 已安排，读取时派生，可为负
  operation_id  INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,
  created_at    INTEGER NOT NULL,
  UNIQUE (draft_id, revision_no),
  UNIQUE (id, business_date),
  FOREIGN KEY (draft_id, business_date) REFERENCES draft (id, business_date) ON DELETE RESTRICT,
  -- 快照缺失（三列皆 NULL）、作息未配置（可分配为 NULL）与已配置三种状态互斥；用 IS 比较，避免 NULL 使 CHECK 放行
  CHECK ((capacity_status IS NULL AND capacity_allocatable_minutes IS NULL AND capacity_scheduled_minutes IS NULL)
      OR (capacity_status IS 'SCHEDULE_NOT_CONFIGURED' AND capacity_allocatable_minutes IS NULL AND capacity_scheduled_minutes IS NOT NULL)
      OR (capacity_status IS 'CONFIGURED' AND capacity_allocatable_minutes IS NOT NULL AND capacity_scheduled_minutes IS NOT NULL))
);

CREATE TRIGGER trg_draft_revision_immutable BEFORE UPDATE ON draft_revision
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;
CREATE TRIGGER trg_draft_revision_no_delete BEFORE DELETE ON draft_revision
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;

-- 计划项快照列（草稿修订与计划版本相同）：kind 与关联的合法组合由 CHECK 与复合外键约束
CREATE TABLE draft_revision_item (
  draft_revision_id  INTEGER NOT NULL,
  plan_item_id       INTEGER NOT NULL,
  business_date      TEXT    NOT NULL,
  kind               TEXT    NOT NULL CHECK (kind IN ('TASK', 'REVIEW', 'LIFE')),
  task_id            INTEGER REFERENCES task (id) ON DELETE RESTRICT,
  review_sequence_id INTEGER,
  review_round       INTEGER CHECK (review_round BETWEEN 1 AND 5),
  activity_tag_id    INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  start_at           INTEGER NOT NULL,
  end_at             INTEGER NOT NULL,
  ai_reason          TEXT,
  life_title         TEXT,
  PRIMARY KEY (draft_revision_id, plan_item_id),
  FOREIGN KEY (draft_revision_id, business_date) REFERENCES draft_revision (id, business_date) ON DELETE RESTRICT,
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
CREATE INDEX ix_draft_revision_item_plan_item ON draft_revision_item (plan_item_id);
CREATE INDEX ix_draft_revision_item_task ON draft_revision_item (task_id);
CREATE INDEX ix_draft_revision_item_review ON draft_revision_item (review_sequence_id);

CREATE TABLE draft_revision_unscheduled (
  draft_revision_id INTEGER NOT NULL REFERENCES draft_revision (id) ON DELETE RESTRICT,
  task_id           INTEGER NOT NULL REFERENCES task (id) ON DELETE RESTRICT,
  reason            TEXT    NOT NULL,
  PRIMARY KEY (draft_revision_id, task_id)
);
CREATE INDEX ix_draft_revision_unscheduled_task ON draft_revision_unscheduled (task_id);

CREATE TABLE day_plan (
  id                          INTEGER PRIMARY KEY,
  business_date               TEXT    NOT NULL UNIQUE REFERENCES business_day (business_date) ON DELETE RESTRICT,
  published_draft_revision_id INTEGER NOT NULL UNIQUE,
  current_version_no          INTEGER NOT NULL CHECK (current_version_no >= 1),
  version                     INTEGER NOT NULL DEFAULT 0,
  published_at                INTEGER NOT NULL,
  updated_at                  INTEGER NOT NULL,
  UNIQUE (id, business_date),
  FOREIGN KEY (published_draft_revision_id, business_date) REFERENCES draft_revision (id, business_date) ON DELETE RESTRICT
);

CREATE TABLE plan_version (
  id            INTEGER PRIMARY KEY,
  day_plan_id   INTEGER NOT NULL,
  business_date TEXT    NOT NULL,
  version_no    INTEGER NOT NULL CHECK (version_no >= 1),
  operation_id  INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,
  created_at    INTEGER NOT NULL,
  UNIQUE (day_plan_id, version_no),
  UNIQUE (id, business_date),
  FOREIGN KEY (day_plan_id, business_date) REFERENCES day_plan (id, business_date) ON DELETE RESTRICT
);

CREATE TRIGGER trg_plan_version_immutable BEFORE UPDATE ON plan_version
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;
CREATE TRIGGER trg_plan_version_no_delete BEFORE DELETE ON plan_version
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;

CREATE TABLE plan_version_item (
  plan_version_id    INTEGER NOT NULL,
  plan_item_id       INTEGER NOT NULL,
  business_date      TEXT    NOT NULL,
  kind               TEXT    NOT NULL CHECK (kind IN ('TASK', 'REVIEW', 'LIFE')),
  task_id            INTEGER REFERENCES task (id) ON DELETE RESTRICT,
  review_sequence_id INTEGER,
  review_round       INTEGER CHECK (review_round BETWEEN 1 AND 5),
  activity_tag_id    INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  start_at           INTEGER NOT NULL,
  end_at             INTEGER NOT NULL,
  life_title         TEXT,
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
CREATE INDEX ix_plan_version_item_plan_item ON plan_version_item (plan_item_id);
CREATE INDEX ix_plan_version_item_task ON plan_version_item (task_id);
CREATE INDEX ix_plan_version_item_review ON plan_version_item (review_sequence_id);
-- 快照不可改、不可删（兜底）
CREATE TRIGGER trg_plan_version_item_immutable BEFORE UPDATE ON plan_version_item
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;
CREATE TRIGGER trg_plan_version_item_no_delete BEFORE DELETE ON plan_version_item
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;
-- 跨午夜计划项按开始时刻归属：开始时刻须落在快照所属业务日区间内（结束时刻可越过日界）
CREATE TRIGGER trg_draft_revision_item_start_in_day BEFORE INSERT ON draft_revision_item
BEGIN
  SELECT RAISE(ABORT, 'PLAN_ITEM_OUTSIDE_BUSINESS_DAY') WHERE NOT EXISTS (
    SELECT 1 FROM business_day d
    WHERE d.business_date = NEW.business_date AND d.start_at <= NEW.start_at AND NEW.start_at < d.end_at);
END;
CREATE TRIGGER trg_plan_version_item_start_in_day BEFORE INSERT ON plan_version_item
BEGIN
  SELECT RAISE(ABORT, 'PLAN_ITEM_OUTSIDE_BUSINESS_DAY') WHERE NOT EXISTS (
    SELECT 1 FROM business_day d
    WHERE d.business_date = NEW.business_date AND d.start_at <= NEW.start_at AND NEW.start_at < d.end_at);
END;
CREATE TRIGGER trg_draft_revision_item_immutable BEFORE UPDATE ON draft_revision_item
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;
CREATE TRIGGER trg_draft_revision_item_no_delete BEFORE DELETE ON draft_revision_item
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;

------------------------------------------------------------------------
-- execution：计划项执行层、计划外活动、执行时段、快捷反馈、处置意愿
------------------------------------------------------------------------
CREATE TABLE plan_item_execution (
  plan_item_id       INTEGER PRIMARY KEY REFERENCES plan_item (id) ON DELETE RESTRICT,
  status             TEXT    NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'INCOMPLETE')),
  estimated_progress INTEGER CHECK (estimated_progress BETWEEN 0 AND 100),
  execution_position TEXT,
  issue              TEXT,
  note               TEXT,
  note_voided_at     INTEGER,
  version            INTEGER NOT NULL DEFAULT 0,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  CHECK (note_voided_at IS NULL OR note IS NOT NULL)
);

CREATE TABLE unplanned_activity (
  id                 INTEGER PRIMARY KEY,
  business_date      TEXT    NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,
  name               TEXT    NOT NULL,
  activity_tag_id    INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  task_id            INTEGER REFERENCES task (id) ON DELETE RESTRICT,
  is_review          INTEGER NOT NULL DEFAULT 0 CHECK (is_review IN (0, 1)),
  review_sequence_id INTEGER,
  review_round       INTEGER CHECK (review_round BETWEEN 1 AND 5),
  estimated_progress INTEGER CHECK (estimated_progress BETWEEN 0 AND 100),
  execution_position TEXT,
  issue              TEXT,
  note               TEXT,
  note_voided_at     INTEGER,
  voided_at          INTEGER,
  version            INTEGER NOT NULL DEFAULT 0,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  UNIQUE (id, business_date),
  FOREIGN KEY (review_sequence_id, task_id) REFERENCES review_sequence (id, task_id) ON DELETE RESTRICT,
  CHECK ((is_review = 1) = (review_sequence_id IS NOT NULL)),
  CHECK ((review_sequence_id IS NULL) = (review_round IS NULL)),
  CHECK (is_review = 0 OR task_id IS NOT NULL),
  CHECK (note_voided_at IS NULL OR note IS NOT NULL)
);
CREATE INDEX ix_unplanned_activity_date ON unplanned_activity (business_date);
CREATE INDEX ix_unplanned_activity_task ON unplanned_activity (task_id);
CREATE INDEX ix_unplanned_activity_review ON unplanned_activity (review_sequence_id);

CREATE TABLE execution_segment (
  id                    INTEGER PRIMARY KEY,
  plan_item_id          INTEGER,
  unplanned_activity_id INTEGER,
  business_date         TEXT    NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,  -- 开始时刻所属业务日期，等于承载记录的业务日期
  started_at            INTEGER NOT NULL,
  ended_at              INTEGER,
  voided_at             INTEGER,
  void_source           TEXT    CHECK (void_source IN ('SELF', 'ACTIVITY')),  -- ACTIVITY：随计划外活动作废，恢复活动时一并恢复
  version               INTEGER NOT NULL DEFAULT 0,
  created_at            INTEGER NOT NULL,
  updated_at            INTEGER NOT NULL,
  CHECK ((voided_at IS NULL) = (void_source IS NULL)),
  CHECK (void_source IS NOT 'ACTIVITY' OR unplanned_activity_id IS NOT NULL),
  FOREIGN KEY (plan_item_id, business_date) REFERENCES plan_item (id, business_date) ON DELETE RESTRICT,
  FOREIGN KEY (unplanned_activity_id, business_date) REFERENCES unplanned_activity (id, business_date) ON DELETE RESTRICT,
  CHECK ((plan_item_id IS NULL) <> (unplanned_activity_id IS NULL)),
  CHECK (ended_at IS NULL OR ended_at > started_at)
);
CREATE INDEX ix_execution_segment_plan_item ON execution_segment (plan_item_id);
CREATE INDEX ix_execution_segment_unplanned ON execution_segment (unplanned_activity_id);
CREATE INDEX ix_execution_segment_date ON execution_segment (business_date);
CREATE INDEX ix_execution_segment_started ON execution_segment (started_at);
CREATE UNIQUE INDEX uq_execution_segment_running ON execution_segment ((ended_at IS NULL)) WHERE ended_at IS NULL AND voided_at IS NULL;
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
-- 所属计划外活动已作废时，时段不能单独恢复（兜底）
CREATE TRIGGER trg_execution_segment_activity_voided BEFORE UPDATE OF voided_at ON execution_segment
WHEN NEW.voided_at IS NULL AND NEW.unplanned_activity_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'ACTIVITY_VOIDED') WHERE EXISTS (
    SELECT 1 FROM unplanned_activity a WHERE a.id = NEW.unplanned_activity_id AND a.voided_at IS NOT NULL);
END;
-- 开始时刻须属于记录的业务日期（兜底）；承载记录的业务日期一致由上面的复合外键保证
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

-- 物化归属（task 模块维护，统计读取）
CREATE TABLE execution_segment_goal (
  execution_segment_id INTEGER NOT NULL REFERENCES execution_segment (id) ON DELETE RESTRICT,
  goal_id              INTEGER NOT NULL REFERENCES goal (id) ON DELETE RESTRICT,
  PRIMARY KEY (execution_segment_id, goal_id)
);
CREATE INDEX ix_execution_segment_goal_goal ON execution_segment_goal (goal_id);

CREATE TABLE quick_feedback (
  id                 INTEGER PRIMARY KEY,
  plan_item_id       INTEGER NOT NULL REFERENCES plan_item (id) ON DELETE RESTRICT,
  kind               TEXT    NOT NULL CHECK (kind IN ('TIME_SHORT', 'TIME_LONG', 'NOT_NOW')),
  reasonable_minutes INTEGER CHECK (reasonable_minutes IS NULL OR reasonable_minutes > 0),
  reconsider_date    TEXT CHECK (date(reconsider_date) IS reconsider_date),
  voided_at          INTEGER,
  version            INTEGER NOT NULL DEFAULT 0,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  CHECK (reasonable_minutes IS NULL OR kind = 'TIME_LONG'),
  CHECK (reconsider_date IS NULL OR kind = 'NOT_NOW')
);
CREATE UNIQUE INDEX uq_quick_feedback_active ON quick_feedback (plan_item_id, kind) WHERE voided_at IS NULL;

CREATE TABLE disposition (
  id                    INTEGER PRIMARY KEY,
  plan_item_id          INTEGER,
  unplanned_activity_id INTEGER,
  business_date         TEXT    NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,  -- 承载记录的业务日期，「最近一次」依据
  kind                  TEXT    NOT NULL CHECK (kind IN ('CONTINUE', 'DEFER', 'PAUSE', 'CANCEL')),
  not_before_date       TEXT CHECK (date(not_before_date) IS not_before_date),
  cleared_at            INTEGER,              -- 普通清除：保留行与修订历史，不参与「最近一次有效处置意愿」
  -- 本行版本只用于历次记录；并发冲突按承载对象（计划项执行层或计划外活动）的版本与其 field_revision(field_name = 'disposition') 检测
  version               INTEGER NOT NULL DEFAULT 0,
  created_at            INTEGER NOT NULL,
  updated_at            INTEGER NOT NULL,
  FOREIGN KEY (plan_item_id, business_date) REFERENCES plan_item (id, business_date) ON DELETE RESTRICT,
  FOREIGN KEY (unplanned_activity_id, business_date) REFERENCES unplanned_activity (id, business_date) ON DELETE RESTRICT,
  CHECK ((plan_item_id IS NULL) <> (unplanned_activity_id IS NULL)),
  CHECK (not_before_date IS NULL OR kind = 'DEFER')
);
CREATE UNIQUE INDEX uq_disposition_plan_item_active ON disposition (plan_item_id) WHERE plan_item_id IS NOT NULL AND cleared_at IS NULL;
CREATE UNIQUE INDEX uq_disposition_unplanned_active ON disposition (unplanned_activity_id) WHERE unplanned_activity_id IS NOT NULL AND cleared_at IS NULL;
CREATE INDEX ix_disposition_plan_item ON disposition (plan_item_id);
CREATE INDEX ix_disposition_unplanned ON disposition (unplanned_activity_id);
CREATE INDEX ix_disposition_date ON disposition (business_date);

------------------------------------------------------------------------
-- repetition（续）：复习达标（引用 execution 的承载记录）
------------------------------------------------------------------------
CREATE TABLE review_pass (
  id                       INTEGER PRIMARY KEY,
  review_sequence_id       INTEGER NOT NULL REFERENCES review_sequence (id) ON DELETE RESTRICT,
  round_no                 INTEGER NOT NULL CHECK (round_no BETWEEN 1 AND 5),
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
CREATE UNIQUE INDEX uq_review_pass_active ON review_pass (review_sequence_id, round_no) WHERE revoked_at IS NULL;
CREATE INDEX ix_review_pass_sequence ON review_pass (review_sequence_id);  -- 复习序列变更历史按序列读取全部达标（ticket 51 第三轮）
CREATE INDEX ix_review_pass_plan_item ON review_pass (plan_item_id);
CREATE INDEX ix_review_pass_unplanned ON review_pass (unplanned_activity_id);

------------------------------------------------------------------------
-- dayreview：复盘确认（一次性、不可撤销）
------------------------------------------------------------------------
CREATE TABLE day_review_confirmation (
  business_date TEXT    PRIMARY KEY REFERENCES business_day (business_date) ON DELETE RESTRICT,
  confirmed_at  INTEGER NOT NULL,
  operation_id  INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT
);
CREATE TRIGGER trg_day_review_confirmation_immutable BEFORE UPDATE ON day_review_confirmation
BEGIN SELECT RAISE(ABORT, 'DAY_REVIEW_ALREADY_CONFIRMED'); END;
CREATE TRIGGER trg_day_review_confirmation_no_delete BEFORE DELETE ON day_review_confirmation
BEGIN SELECT RAISE(ABORT, 'DAY_REVIEW_ALREADY_CONFIRMED'); END;

------------------------------------------------------------------------
-- rule：规则与适用范围
------------------------------------------------------------------------
CREATE TABLE rule (
  id              INTEGER PRIMARY KEY,
  body            TEXT    NOT NULL,
  date_from       TEXT CHECK (date(date_from) IS date_from),
  date_to         TEXT CHECK (date(date_to) IS date_to),
  status          TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
  disabled_reason TEXT    CHECK (disabled_reason IN ('USER', 'GOAL_SCOPE_EMPTIED')),
  version         INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  CHECK ((date_from IS NULL) = (date_to IS NULL)),
  CHECK (date_to IS NULL OR date_to >= date_from),
  CHECK ((status = 'DISABLED') = (disabled_reason IS NOT NULL))
);
CREATE INDEX ix_rule_dates ON rule (date_from, date_to);

CREATE TABLE rule_goal (
  rule_id INTEGER NOT NULL REFERENCES rule (id) ON DELETE RESTRICT,
  goal_id INTEGER NOT NULL REFERENCES goal (id) ON DELETE RESTRICT,
  PRIMARY KEY (rule_id, goal_id)
);
CREATE INDEX ix_rule_goal_goal ON rule_goal (goal_id);

------------------------------------------------------------------------
-- decision：决策、关联、依赖
------------------------------------------------------------------------
CREATE TABLE decision (
  id         INTEGER PRIMARY KEY,
  question   TEXT    NOT NULL,
  conclusion TEXT,
  status     TEXT    NOT NULL DEFAULT 'PENDING' CHECK (status IN ('CONFIRMED', 'SKIPPED', 'PENDING')),
  version    INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (status <> 'CONFIRMED' OR conclusion IS NOT NULL)
);
CREATE INDEX ix_decision_status ON decision (status);

CREATE TABLE decision_link (
  decision_id INTEGER NOT NULL REFERENCES decision (id) ON DELETE RESTRICT,
  target_type TEXT    NOT NULL CHECK (target_type IN ('GOAL', 'PHASE', 'MILESTONE', 'TASK', 'RULE')),
  target_id   INTEGER NOT NULL,                 -- 多态引用，服务层校验
  PRIMARY KEY (decision_id, target_type, target_id)
);
CREATE INDEX ix_decision_link_target ON decision_link (target_type, target_id);

CREATE TABLE decision_dependency (
  decision_id            INTEGER NOT NULL REFERENCES decision (id) ON DELETE RESTRICT,
  depends_on_decision_id INTEGER NOT NULL REFERENCES decision (id) ON DELETE RESTRICT,
  PRIMARY KEY (decision_id, depends_on_decision_id),
  CHECK (decision_id <> depends_on_decision_id)
);
CREATE INDEX ix_decision_dependency_depends_on ON decision_dependency (depends_on_decision_id);

------------------------------------------------------------------------
-- pendingchange：待确认变更
------------------------------------------------------------------------
CREATE TABLE pending_change (
  id                    INTEGER PRIMARY KEY,
  target_type           TEXT    NOT NULL CHECK (target_type IN ('GOAL', 'MILESTONE', 'TASK', 'RULE')),
  target_id             INTEGER,                -- 多态引用，服务层校验；只有尚未确认的 RULE_CREATE 为 NULL，确认时写入新规则 ID
  change_type           TEXT    NOT NULL,       -- 每种对应一个 Java record
  payload               TEXT    NOT NULL,       -- 拟执行的结构化变更（JSON）
  preview               TEXT    NOT NULL,       -- 服务端生成的前后值与关联影响（JSON）
  bound_versions        TEXT    NOT NULL,       -- {"TYPE:id": version}（JSON）
  ai_note               TEXT,
  status                TEXT    NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPLIED', 'REJECTED', 'INVALIDATED', 'SUPERSEDED')),
  invalid_reason        TEXT,
  reject_reason         TEXT,
  supersedes_id         INTEGER UNIQUE REFERENCES pending_change (id) ON DELETE RESTRICT,
  proposed_operation_id INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,
  resolved_operation_id INTEGER REFERENCES operation_record (id) ON DELETE RESTRICT,
  resolved_at           INTEGER,
  created_at            INTEGER NOT NULL,
  CHECK ((status = 'PENDING') = (resolved_at IS NULL)),
  CHECK ((status = 'PENDING') = (resolved_operation_id IS NULL)),
  CHECK (invalid_reason IS NULL OR status = 'INVALIDATED'),
  CHECK (reject_reason IS NULL OR status = 'REJECTED'),
  CHECK (status <> 'INVALIDATED' OR invalid_reason IS NOT NULL),
  CHECK (target_id IS NOT NULL OR (change_type = 'RULE_CREATE' AND target_type = 'RULE' AND status <> 'APPLIED'))
);
CREATE UNIQUE INDEX uq_pending_change_pending ON pending_change (target_type, target_id) WHERE status = 'PENDING';
CREATE INDEX ix_pending_change_target ON pending_change (target_type, target_id, created_at);

------------------------------------------------------------------------
-- snapshot：快照设置与最近结果（单行）
------------------------------------------------------------------------
CREATE TABLE snapshot_state (
  id                      INTEGER PRIMARY KEY CHECK (id = 1),
  include_notes           INTEGER NOT NULL DEFAULT 1 CHECK (include_notes IN (0, 1)),
  last_success_at         INTEGER,
  last_failure_at         INTEGER,
  last_failure_code       TEXT CHECK (last_failure_code IN ('DISK_FULL', 'PERMISSION_DENIED', 'ATOMIC_REPLACE_UNSUPPORTED', 'TIMEOUT', 'IO_ERROR', 'DATA_READ_FAILED')),
  last_failure_detail     TEXT,
  stale_since_at          INTEGER,
  stale_by_deletion       INTEGER NOT NULL DEFAULT 0 CHECK (stale_by_deletion IN (0, 1)),
  stale_by_notes_excluded INTEGER NOT NULL DEFAULT 0 CHECK (stale_by_notes_excluded IN (0, 1)),
  invalidation_seq        INTEGER NOT NULL DEFAULT 0 CHECK (invalidation_seq >= 0),
  old_file_removed_at     INTEGER,
  residue_at              INTEGER,
  version                 INTEGER NOT NULL DEFAULT 0,
  updated_at              INTEGER NOT NULL,
  CHECK ((last_failure_at IS NULL) = (last_failure_code IS NULL)),
  CHECK (last_failure_detail IS NULL OR last_failure_code IS NOT NULL),
  CHECK ((stale_since_at IS NULL) = (stale_by_deletion = 0 AND stale_by_notes_excluded = 0)),
  CHECK (old_file_removed_at IS NULL OR stale_since_at IS NOT NULL),
  CHECK (residue_at IS NULL OR stale_since_at IS NOT NULL),
  CHECK (old_file_removed_at IS NULL OR residue_at IS NULL)
);

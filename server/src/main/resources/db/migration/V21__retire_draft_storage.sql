-- 在 Flyway 事务中重建父表，保留 plan_version 对计划标识和业务日期的复合外键。
PRAGMA defer_foreign_keys = ON;

CREATE TABLE day_plan_next (
  id                              INTEGER PRIMARY KEY,
  business_date                   TEXT    NOT NULL UNIQUE REFERENCES business_day (business_date) ON DELETE RESTRICT,
  current_version_no              INTEGER NOT NULL CHECK (current_version_no >= 1),
  version                         INTEGER NOT NULL DEFAULT 0,
  published_at                    INTEGER NOT NULL,
  updated_at                      INTEGER NOT NULL,
  draft_ai_generated              INTEGER CHECK (draft_ai_generated IN (0, 1)),
  draft_web_edited_before_publish INTEGER CHECK (draft_web_edited_before_publish IN (0, 1)
    AND ((draft_ai_generated IS NULL) = (draft_web_edited_before_publish IS NULL))),
  UNIQUE (id, business_date)
);
INSERT INTO day_plan_next (
  id, business_date, current_version_no, version, published_at, updated_at,
  draft_ai_generated, draft_web_edited_before_publish
)
SELECT id, business_date, current_version_no, version, published_at, updated_at,
       draft_ai_generated, draft_web_edited_before_publish
FROM day_plan;

DROP TABLE day_plan;
ALTER TABLE day_plan_next RENAME TO day_plan;

CREATE TEMP TABLE draft_plan_item_candidates (id INTEGER PRIMARY KEY);
INSERT INTO draft_plan_item_candidates
SELECT DISTINCT plan_item_id FROM draft_revision_item;

DROP TABLE draft_revision_unscheduled;
DROP TABLE draft_revision_item;
DROP TABLE draft_revision;
DROP TABLE draft;

DELETE FROM idempotency_record WHERE resource_type = 'DRAFT';

DELETE FROM plan_item
WHERE id IN (SELECT id FROM draft_plan_item_candidates)
  AND NOT EXISTS (SELECT 1 FROM plan_version_item WHERE plan_item_id = plan_item.id)
  AND NOT EXISTS (SELECT 1 FROM plan_item_execution WHERE plan_item_id = plan_item.id)
  AND NOT EXISTS (SELECT 1 FROM execution_segment WHERE plan_item_id = plan_item.id)
  AND NOT EXISTS (SELECT 1 FROM disposition WHERE plan_item_id = plan_item.id)
  AND NOT EXISTS (SELECT 1 FROM quick_feedback WHERE plan_item_id = plan_item.id)
  AND NOT EXISTS (SELECT 1 FROM review_pass WHERE plan_item_id = plan_item.id);
DROP TABLE draft_plan_item_candidates;

-- 重建父表留下延迟检查计数。先强制校验最终外键，再释放计数让 Flyway 提交。
CREATE TEMP TABLE draft_retirement_foreign_keys (violations INTEGER NOT NULL CHECK (violations = 0));
INSERT INTO draft_retirement_foreign_keys SELECT count(*) FROM pragma_foreign_key_check;
DROP TABLE draft_retirement_foreign_keys;
PRAGMA defer_foreign_keys = OFF;

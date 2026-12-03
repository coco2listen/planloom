-- 保留旧发布引用的唯一性和日期外键，同时允许直接创建正式计划。
ALTER TABLE day_plan ALTER COLUMN published_draft_revision_id DROP NOT NULL;
ALTER TABLE day_plan ADD COLUMN draft_ai_generated INTEGER CHECK (draft_ai_generated IN (0, 1));
ALTER TABLE day_plan ADD COLUMN draft_web_edited_before_publish INTEGER
  CHECK (draft_web_edited_before_publish IN (0, 1)
    AND ((draft_ai_generated IS NULL) = (draft_web_edited_before_publish IS NULL)));

WITH origins AS (
  SELECT published.id,
         max(operation.channel = 'MCP') AS ai_generated,
         max(operation.channel = 'WEB') AS web_edited
  FROM draft_revision published
  JOIN draft_revision revision
    ON revision.draft_id = published.draft_id AND revision.revision_no <= published.revision_no
  JOIN operation_record operation ON operation.id = revision.operation_id
  GROUP BY published.id
)
UPDATE day_plan AS plan
SET draft_ai_generated = origins.ai_generated,
    draft_web_edited_before_publish = origins.web_edited
FROM origins
WHERE origins.id = plan.published_draft_revision_id;

ALTER TABLE plan_version_item ADD COLUMN ai_reason TEXT;
DROP TRIGGER trg_plan_version_item_immutable;

-- 按稳定身份回填每个历史版本，包含后续已移出当前计划的项。
UPDATE plan_version_item AS item
SET ai_reason = published_item.ai_reason
FROM plan_version version
JOIN day_plan plan ON plan.id = version.day_plan_id
JOIN draft_revision_item published_item ON published_item.draft_revision_id = plan.published_draft_revision_id
WHERE item.plan_version_id = version.id AND item.plan_item_id = published_item.plan_item_id
  AND published_item.ai_reason IS NOT NULL;

CREATE TRIGGER trg_plan_version_item_immutable BEFORE UPDATE ON plan_version_item
BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;

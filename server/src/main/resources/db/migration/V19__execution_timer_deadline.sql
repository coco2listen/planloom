-- 原定截止与真实停表时刻用于判断通知资格。编辑实际时段不改这些字段。
ALTER TABLE execution_segment ADD COLUMN timer_deadline_at INTEGER;
ALTER TABLE execution_segment ADD COLUMN timer_stopped_at INTEGER;

-- 升级时只接续仍运行的计时。服务未运行期间跨过的截止不会补发。
UPDATE execution_segment AS segment SET timer_deadline_at = (
  SELECT item.end_at
  FROM plan_version_item item
  JOIN plan_version version ON version.id = item.plan_version_id
  JOIN day_plan plan ON plan.id = version.day_plan_id AND plan.current_version_no = version.version_no
  WHERE item.plan_item_id = segment.plan_item_id
)
WHERE ended_at IS NULL AND voided_at IS NULL AND plan_item_id IS NOT NULL;

UPDATE execution_segment AS segment SET timer_deadline_at = (
  SELECT activity.schedule_end_at FROM unplanned_activity activity
  WHERE activity.id = segment.unplanned_activity_id
)
WHERE ended_at IS NULL AND voided_at IS NULL AND unplanned_activity_id IS NOT NULL;

UPDATE execution_segment SET timer_deadline_at = NULL WHERE timer_deadline_at < created_at;

CREATE INDEX ix_execution_segment_timer_deadline ON execution_segment (timer_deadline_at)
WHERE timer_deadline_at IS NOT NULL;

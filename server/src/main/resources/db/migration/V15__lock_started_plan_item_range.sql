-- 锁定属于计划项身份，实际时段修正、作废或删除不会改变首次开始的事实。
ALTER TABLE plan_item ADD COLUMN time_range_locked INTEGER NOT NULL DEFAULT 0 CHECK (time_range_locked IN (0, 1));

UPDATE plan_item SET time_range_locked = 1
WHERE id IN (SELECT plan_item_id FROM execution_segment WHERE plan_item_id IS NOT NULL);

CREATE TRIGGER trg_plan_item_time_range_lock AFTER INSERT ON execution_segment
WHEN NEW.plan_item_id IS NOT NULL
BEGIN
  UPDATE plan_item SET time_range_locked = 1 WHERE id = NEW.plan_item_id AND time_range_locked = 0;
END;

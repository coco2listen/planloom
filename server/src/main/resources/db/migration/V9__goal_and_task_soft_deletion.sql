-- 空值表示仍可在当前工作中使用。既有记录按原规则继续可见。
ALTER TABLE goal ADD COLUMN deleted_at INTEGER;
ALTER TABLE task ADD COLUMN deleted_at INTEGER;

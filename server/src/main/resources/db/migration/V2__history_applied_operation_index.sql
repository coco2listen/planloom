-- 历史每页按已执行操作反查待确认来源；部分索引排除不产生执行条目的状态。
CREATE INDEX ix_pending_change_applied_operation ON pending_change (resolved_operation_id) WHERE status = 'APPLIED';

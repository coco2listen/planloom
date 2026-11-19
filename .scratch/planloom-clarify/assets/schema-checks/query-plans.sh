#!/bin/bash
# 在真实 DDL 上对统计与变更历史的主查询做 EXPLAIN QUERY PLAN（ticket 51 第二轮补充二、补充三）。
# 只证明 SQLite 选用的访问路径与 SQL 可执行；不是 Mapper XML，也不代表 Service 行为。用法：bash query-plans.sh
cd "$(dirname "$0")"; D="${TMPDIR:-/tmp}/planloom-query-plans.db"; rm -f "$D"
sqlite3 $D < ../schema-draft.sql || exit 1
p(){ printf -- "-- %s\n" "$1"; sqlite3 $D "EXPLAIN QUERY PLAN $2" 2>&1 | sed 's/^/   /'; }

SEG="WITH seg AS (SELECT id, plan_item_id, unplanned_activity_id, business_date, started_at, ended_at - started_at AS ms
  FROM execution_segment WHERE business_date BETWEEN '2026-11-01' AND '2026-11-16' AND voided_at IS NULL AND ended_at IS NOT NULL)"
PV="WITH pv AS (SELECT p.business_date, v.id AS vid FROM day_plan p
  JOIN plan_version v ON v.day_plan_id = p.id AND v.version_no = p.current_version_no
  WHERE p.business_date BETWEEN '2026-11-01' AND '2026-11-16')"

echo "== 统计"
p "四项口径（每条时段一行，SUM 不去重也不会重复）" "$SEG SELECT SUM(ms), SUM(CASE WHEN plan_item_id IS NOT NULL THEN ms END), SUM(CASE WHEN unplanned_activity_id IS NOT NULL THEN ms END), COUNT(*), COUNT(DISTINCT business_date) FROM seg;"
p "按目标分类（无归属行即未归属）" "$SEG SELECT g.goal_id, SUM(s.ms) FROM seg s LEFT JOIN execution_segment_goal g ON g.execution_segment_id = s.id GROUP BY g.goal_id;"
p "按目标筛选的四项口径（EXISTS，时段只计一次）" "$SEG SELECT SUM(ms) FROM seg s WHERE EXISTS (SELECT 1 FROM execution_segment_goal g WHERE g.execution_segment_id = s.id AND g.goal_id = 100);"
p "日视图四小时分桶（边界由 Java 计算后以 VALUES 传入）" "$SEG, b(n, s, e) AS (VALUES (0, 1763236800000, 1763251200000), (1, 1763251200000, 1763265600000)) SELECT b.n, SUM(seg.ms) FROM b LEFT JOIN seg ON seg.started_at >= b.s AND seg.started_at < b.e GROUP BY b.n;"
p "计划预计时长（每个业务日只取当前版本）" "$PV SELECT pv.business_date, SUM(i.end_at - i.start_at) FROM pv JOIN plan_version_item i ON i.plan_version_id = pv.vid GROUP BY pv.business_date;"
p "按目标筛选的计划预计时长（开始时刻所在归属区间，不应用更正）" "$PV SELECT SUM(i.end_at - i.start_at) FROM pv JOIN plan_version_item i ON i.plan_version_id = pv.vid WHERE EXISTS (SELECT 1 FROM task_goal_period tp WHERE tp.task_id = i.task_id AND tp.goal_id = 100 AND tp.valid_from_at <= i.start_at AND (tp.valid_to_at IS NULL OR tp.valid_to_at > i.start_at));"
p "计划内时段的活动标签（当前版本，缺失时取包含它的最近版本）" "$SEG SELECT s.id, COALESCE(
  (SELECT i.activity_tag_id FROM day_plan p JOIN plan_version v ON v.day_plan_id = p.id AND v.version_no = p.current_version_no JOIN plan_version_item i ON i.plan_version_id = v.id AND i.plan_item_id = s.plan_item_id WHERE p.business_date = s.business_date),
  (SELECT i.activity_tag_id FROM plan_version_item i JOIN plan_version v ON v.id = i.plan_version_id WHERE i.plan_item_id = s.plan_item_id ORDER BY v.version_no DESC LIMIT 1),
  (SELECT u.activity_tag_id FROM unplanned_activity u WHERE u.id = s.unplanned_activity_id)) FROM seg s;"
p "运行中计时" "SELECT started_at, business_date FROM execution_segment WHERE ended_at IS NULL AND voided_at IS NULL;"

echo "== 变更历史（以目标 100 为例；任务流把范围换成任务本身并加入 parent 前后值与归属更正）"
SCOPE="WITH scope(t, id) AS (SELECT 'GOAL', 100
  UNION ALL SELECT 'PHASE', id FROM phase WHERE goal_id = 100
  UNION ALL SELECT 'MILESTONE', id FROM milestone WHERE goal_id = 100
  UNION ALL SELECT 'OUTCOME_CONDITION', c.id FROM outcome_condition c JOIN phase ph ON ph.id = c.phase_id WHERE ph.goal_id = 100
  UNION ALL SELECT 'OUTCOME_CONDITION', c.id FROM outcome_condition c JOIN milestone m ON m.id = c.milestone_id WHERE m.goal_id = 100),
ops(id) AS (
  SELECT f.operation_id FROM field_revision f JOIN scope ON f.entity_type = scope.t AND f.entity_id = scope.id
  UNION SELECT pc.proposed_operation_id FROM pending_change pc JOIN scope ON pc.target_type = scope.t AND pc.target_id = scope.id WHERE scope.t IN ('GOAL', 'MILESTONE')
  UNION SELECT operation_id FROM attribution_correction WHERE from_goal_id = 100 OR to_goal_id = 100
  UNION SELECT operation_id FROM deletion_record WHERE owner_entity_type = 'GOAL' AND owner_entity_id = 100)"
p "目标复合流的一页（游标 occurred_at, id 降序）" "$SCOPE SELECT o.id, o.occurred_at, o.channel, o.client_label, o.operation_type FROM ops JOIN operation_record o ON o.id = ops.id WHERE (o.occurred_at, o.id) < (1763300000000, 999999) ORDER BY o.occurred_at DESC, o.id DESC LIMIT 51;"
p "目标复合流的 total" "$SCOPE SELECT COUNT(*) FROM ops;"
p "当前页的 changes" "SELECT operation_id, entity_type, entity_id, field_name, old_value, new_value FROM field_revision WHERE operation_id IN (1, 2, 3) ORDER BY operation_id, entity_type, entity_id, id;"
p "当前页的 viaPendingChange（pending_change 表小，不加索引）" "SELECT id, change_type, proposed_operation_id, resolved_operation_id, status FROM pending_change WHERE resolved_operation_id IN (1, 2, 3) AND status = 'APPLIED';"
p "复习序列流：达标确认与撤销" "SELECT operation_id FROM review_pass WHERE review_sequence_id = 500 UNION SELECT revoked_operation_id FROM review_pass WHERE review_sequence_id = 500 AND revoked_operation_id IS NOT NULL;"
p "任务流：归属更正" "SELECT operation_id FROM attribution_correction WHERE task_id = 300;"
p "RULE 内容版本：完整流中最近一次改变 body 或 scope 的已生效操作" "SELECT f.operation_id FROM field_revision f JOIN operation_record o ON o.id = f.operation_id WHERE f.entity_type = 'RULE' AND f.entity_id = 1 AND f.field_name IN ('body', 'scope') ORDER BY o.occurred_at DESC, o.id DESC LIMIT 1;"

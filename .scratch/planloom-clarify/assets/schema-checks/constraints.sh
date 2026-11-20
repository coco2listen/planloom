#!/bin/bash
# 在 sqlite3 CLI 上执行 schema-draft.sql 并跑约束、递归 CTE 与回归用例（数据库设计 ticket 第三轮）。用法：bash constraints.sh
cd "$(dirname "$0")"; D="${TMPDIR:-/tmp}/planloom-schema-check.db"; rm -f "$D"
sqlite3 $D < ../schema-draft.sql || exit 1
echo "DDL: $(sqlite3 $D "select count(*) from sqlite_master where type='table'") tables, $(sqlite3 $D "select count(*) from sqlite_master where type='index' and name not like 'sqlite_autoindex%'") indexes, $(sqlite3 $D "select count(*) from sqlite_master where type='trigger'") triggers"
q(){ sqlite3 $D "PRAGMA foreign_keys=ON; $1"; }
t(){ printf -- "-- %s\n" "$1"; sqlite3 $D "PRAGMA foreign_keys=ON; $2" 2>&1 | sed 's/^/   /' | cut -c1-150; }
q "INSERT INTO operation_record VALUES (1,'WEB',NULL,'SETUP',0);
INSERT INTO day_boundary_setting VALUES (10,'2026-11-14','04:00','Asia/Shanghai',1,0);
INSERT INTO business_day VALUES ('2026-11-14',1763064000000,1763150400000,'Asia/Shanghai','04:00',10,NULL);
INSERT INTO business_day VALUES ('2026-11-15',1763150400000,1763236800000,'Asia/Shanghai','04:00',10,NULL);
INSERT INTO activity_tag(id,name,category,builtin_code,color_key,created_at,updated_at) VALUES (600,'学习','TASK','STUDY',NULL,0,0),(601,'睡眠','LIFE','SLEEP',NULL,0,0),(602,'读书会','LIFE',NULL,'planning',0,0);
INSERT INTO goal(id,name,created_at,updated_at) VALUES (100,'Java',0,0),(101,'DB',0,0);
INSERT INTO phase(id,goal_id,name,created_at,updated_at) VALUES (200,100,'基础',0,0),(201,101,'X',0,0),(202,100,'实践',0,0);
INSERT INTO milestone(id,goal_id,phase_id,name,created_at,updated_at) VALUES (210,100,202,'订单服务',0,0);
INSERT INTO task(id,name,activity_tag_id,status,completed_at,completed_business_date,created_at,updated_at) VALUES (300,'MVCC',600,'COMPLETED',1,'2026-11-14',0,0);
INSERT INTO task(id,name,created_at,updated_at) VALUES (301,'Other',0,0);
INSERT INTO review_sequence(id,task_id,base_business_date,interval_days_1,interval_days_2,interval_days_3,interval_days_4,interval_days_5,created_at,updated_at) VALUES (500,300,'2026-11-14',1,3,7,14,30,0,0);
INSERT INTO plan_item VALUES (700,'2026-11-15',0),(701,'2026-11-15',0);
INSERT INTO draft(id,business_date,created_at,updated_at) VALUES (800,'2026-11-15',0,0);
INSERT INTO draft_revision VALUES (900,800,'2026-11-15',1,NULL,NULL,NULL,NULL,1,0);
INSERT INTO unplanned_activity(id,business_date,name,activity_tag_id,task_id,created_at,updated_at) VALUES (750,'2026-11-14','读书',600,301,0,0);" || exit 1
echo "== 作息例外与业务日"
t "far-future exception without business_day ok" "INSERT INTO schedule_exception(id,business_date,created_at,updated_at) VALUES (1500,'2027-06-01',0,0); INSERT INTO schedule_exception_slot(id,schedule_exception_id,start_local,end_local,activity_tag_id) VALUES (1,1500,'2027-06-01T04:00','2027-06-02T04:00',601); SELECT 'ok';" 
t "  (no business_day rows created beyond 11-15)" "SELECT max(business_date) FROM business_day;"
t "exception slot bad local format rejected" "INSERT INTO schedule_exception_slot(id,schedule_exception_id,start_local,end_local,activity_tag_id) VALUES (2,1500,'2027-06-01 04:00','2027-06-01T05:00',601);"
t "exception slot reversed without offset rejected" "INSERT INTO schedule_exception_slot(id,schedule_exception_id,start_local,end_local,activity_tag_id) VALUES (3,1500,'2027-06-01T05:00','2027-06-01T04:30',601);"
t "backward pin ok" "INSERT INTO business_day VALUES ('2026-11-13',1762977600000,1763064000000,'Asia/Shanghai','04:00',10,NULL); SELECT 'ok';"
t "backward pin with gap rejected" "INSERT INTO business_day VALUES ('2026-11-11',1762804800000,1762891200000,'Asia/Shanghai','04:00',10,NULL);"
t "publish once" "UPDATE business_day SET published_at=5 WHERE business_date='2026-11-15'; UPDATE business_day SET published_at=6 WHERE business_date='2026-11-15';"
t "interval immutable" "UPDATE business_day SET end_at=end_at+1 WHERE business_date='2026-11-14';"
echo "== 活动标签"
t "builtin rename rejected" "UPDATE activity_tag SET name='学习2' WHERE id=600;"
t "builtin disable allowed" "UPDATE activity_tag SET disabled_at=1 WHERE id=600; UPDATE activity_tag SET disabled_at=NULL WHERE id=600; SELECT 'ok';"
t "category change rejected" "UPDATE activity_tag SET category='TASK' WHERE id=602;"
t "custom rename allowed" "UPDATE activity_tag SET name='读书' WHERE id=602; SELECT 'ok';"
t "builtin delete rejected" "DELETE FROM activity_tag WHERE id=601;"
t "custom tag referenced by task rejected" "INSERT INTO activity_tag(id,name,category,color_key,created_at,updated_at) VALUES (603,'刷题','TASK','study',0,0); UPDATE task SET activity_tag_id=603 WHERE id=301; DELETE FROM activity_tag WHERE id=603;"
t "custom tag without color key rejected" "INSERT INTO activity_tag(id,name,category,created_at,updated_at) VALUES (604,'夜读','LIFE',0,0);"
t "builtin tag with color key rejected" "UPDATE activity_tag SET color_key='study' WHERE id=600;"
t "invalid custom color key rejected" "INSERT INTO activity_tag(id,name,category,color_key,created_at,updated_at) VALUES (605,'通勤','LIFE','red',0,0);"
t "custom color change allowed" "UPDATE activity_tag SET color_key='rest' WHERE id=602; SELECT color_key FROM activity_tag WHERE id=602;"
t "task tag FK enforced" "UPDATE task SET activity_tag_id=9999 WHERE id=301;"
echo "== 目标与任务"
t "precedence across goals rejected" "INSERT INTO phase_precedence VALUES (100,200,201);"
t "link phase of other goal rejected" "INSERT INTO task_goal_link(id,task_id,goal_id,phase_id,created_at,updated_at) VALUES (400,300,100,201,0,0);"
t "exit condition referencing milestone of other phase rejected" "INSERT INTO outcome_condition(id,phase_id,content,referenced_milestone_id,created_at,updated_at) VALUES (220,200,'x',210,0,0);"
t "attribution periods: closed then open ok" "INSERT INTO task_goal_period VALUES (1,301,100,1000,2000),(2,301,100,2000,NULL); SELECT 'ok';"
t "attribution period overlapping closed one rejected" "INSERT INTO task_goal_period VALUES (3,301,100,500,1500);"
t "attribution period overlap via update rejected" "UPDATE task_goal_period SET valid_from_at=1500 WHERE id=2;"
t "same task other goal not affected" "INSERT INTO task_goal_period VALUES (4,301,101,500,1500); SELECT 'ok';"
t "dependency unmet reason with time ok" "INSERT INTO task_dependency(task_id,depends_on_task_id,unmet_reason,unmet_reason_at,created_at) VALUES (301,300,'已并入另一任务',5,0); SELECT 'ok';"
t "dependency unmet reason without time rejected" "UPDATE task_dependency SET unmet_reason_at=NULL WHERE task_id=301 AND depends_on_task_id=300;"
t "dependency time without reason rejected" "UPDATE task_dependency SET unmet_reason=NULL WHERE task_id=301 AND depends_on_task_id=300;"
t "dependency reason cleared together ok" "UPDATE task_dependency SET unmet_reason=NULL, unmet_reason_at=NULL WHERE task_id=301; DELETE FROM task_dependency WHERE task_id=301; SELECT 'ok';"
t "second current evidence on one condition rejected" "INSERT INTO outcome_condition(id,milestone_id,content,created_at,updated_at) VALUES (230,210,'c',0,0); INSERT INTO outcome_evidence(id,outcome_condition_id,content,created_at,updated_at) VALUES (240,230,'e1',0,0); INSERT INTO outcome_evidence(id,outcome_condition_id,content,created_at,updated_at) VALUES (241,230,'e2',0,0);"
t "re-record after withdrawal ok" "UPDATE outcome_evidence SET withdrawn_at=1 WHERE id=240; INSERT INTO outcome_evidence(id,outcome_condition_id,content,created_at,updated_at) VALUES (241,230,'e2',0,0); SELECT count(*) FROM outcome_evidence WHERE outcome_condition_id=230 AND withdrawn_at IS NULL;"
t "  (evidence fixtures removed)" "DELETE FROM outcome_evidence WHERE outcome_condition_id=230; DELETE FROM outcome_condition WHERE id=230; SELECT 'ok';"
echo "== 日计划"
t "second active draft rejected" "INSERT INTO draft(id,business_date,created_at,updated_at) VALUES (801,'2026-11-15',0,0);"
t "review item with mismatched task rejected" "INSERT INTO draft_revision_item VALUES (900,700,'2026-11-15','REVIEW',301,500,1,600,1763200000000,1763203600000,NULL,NULL);"
t "LIFE item with task rejected" "INSERT INTO draft_revision_item VALUES (900,701,'2026-11-15','LIFE',300,NULL,NULL,601,1763200000000,1763203600000,NULL,'用餐');"
t "review item ok; snapshot delete rejected" "INSERT INTO draft_revision_item VALUES (900,700,'2026-11-15','REVIEW',300,500,1,600,1763200000000,1763203600000,'到期',NULL); DELETE FROM draft_revision_item;"
t "LIFE item without life_title rejected" "INSERT INTO draft_revision_item VALUES (900,701,'2026-11-15','LIFE',NULL,NULL,NULL,601,1763210000000,1763211800000,NULL,NULL);"
t "LIFE item with blank life_title rejected" "INSERT INTO draft_revision_item VALUES (900,701,'2026-11-15','LIFE',NULL,NULL,NULL,601,1763210000000,1763211800000,NULL,'  ');"
t "LIFE item with tab/newline-only life_title rejected" "INSERT INTO draft_revision_item VALUES (900,701,'2026-11-15','LIFE',NULL,NULL,NULL,601,1763210000000,1763211800000,NULL,char(9,10,13));"
t "LIFE item with full-width-space-only life_title rejected" "INSERT INTO draft_revision_item VALUES (900,701,'2026-11-15','LIFE',NULL,NULL,NULL,601,1763210000000,1763211800000,NULL,char(12288,160));"
t "TASK item with life_title rejected" "INSERT INTO draft_revision_item VALUES (900,701,'2026-11-15','TASK',301,NULL,NULL,600,1763210000000,1763211800000,NULL,'用餐');"
t "LIFE item with life_title ok (inner spaces kept)" "INSERT INTO draft_revision_item VALUES (900,701,'2026-11-15','LIFE',NULL,NULL,NULL,601,1763210000000,1763211800000,NULL,' 午餐 '); SELECT life_title FROM draft_revision_item WHERE plan_item_id=701;"
t "capacity snapshot CONFIGURED ok; remaining derived, may be negative" "INSERT INTO draft_revision(id,draft_id,business_date,revision_no,capacity_status,capacity_allocatable_minutes,capacity_scheduled_minutes,operation_id,created_at) VALUES (903,800,'2026-11-15',2,'CONFIGURED',120,180,1,0); SELECT capacity_allocatable_minutes - capacity_scheduled_minutes FROM draft_revision WHERE id=903;"
t "capacity snapshot SCHEDULE_NOT_CONFIGURED with null allocatable ok" "INSERT INTO draft_revision(id,draft_id,business_date,revision_no,capacity_status,capacity_allocatable_minutes,capacity_scheduled_minutes,operation_id,created_at) VALUES (904,800,'2026-11-15',3,'SCHEDULE_NOT_CONFIGURED',NULL,0,1,0); SELECT 'ok';"
t "SCHEDULE_NOT_CONFIGURED with allocatable rejected" "INSERT INTO draft_revision(id,draft_id,business_date,revision_no,capacity_status,capacity_allocatable_minutes,capacity_scheduled_minutes,operation_id,created_at) VALUES (905,800,'2026-11-15',4,'SCHEDULE_NOT_CONFIGURED',0,0,1,0);"
t "CONFIGURED without allocatable rejected" "INSERT INTO draft_revision(id,draft_id,business_date,revision_no,capacity_status,capacity_allocatable_minutes,capacity_scheduled_minutes,operation_id,created_at) VALUES (905,800,'2026-11-15',4,'CONFIGURED',NULL,60,1,0);"
t "capacity minutes without status rejected" "INSERT INTO draft_revision(id,draft_id,business_date,revision_no,capacity_status,capacity_allocatable_minutes,capacity_scheduled_minutes,operation_id,created_at) VALUES (905,800,'2026-11-15',4,NULL,0,0,1,0);"
t "negative capacity minutes rejected" "INSERT INTO draft_revision(id,draft_id,business_date,revision_no,capacity_status,capacity_allocatable_minutes,capacity_scheduled_minutes,operation_id,created_at) VALUES (905,800,'2026-11-15',4,'CONFIGURED',-10,0,1,0);"
t "unknown capacity status rejected" "INSERT INTO draft_revision(id,draft_id,business_date,revision_no,capacity_status,capacity_allocatable_minutes,capacity_scheduled_minutes,operation_id,created_at) VALUES (905,800,'2026-11-15',4,'UNKNOWN',60,0,1,0);"
t "capacity snapshot overwrite rejected" "UPDATE draft_revision SET capacity_scheduled_minutes=0 WHERE id=903;"
echo "== 执行"
t "segment date mismatch rejected" "INSERT INTO execution_segment(id,plan_item_id,business_date,started_at,ended_at,created_at,updated_at) VALUES (1000,700,'2026-11-14',1763100000000,1763100600000,0,0);"
t "segment ok" "INSERT INTO execution_segment(id,plan_item_id,business_date,started_at,ended_at,created_at,updated_at) VALUES (1001,700,'2026-11-15',1763200000000,1763203600000,0,0); SELECT 'ok';"
t "void without source rejected" "UPDATE execution_segment SET voided_at=1 WHERE id=1001;"
q "INSERT INTO execution_segment(id,unplanned_activity_id,business_date,started_at,ended_at,voided_at,void_source,created_at,updated_at) VALUES (1010,750,'2026-11-14',1763100000000,1763100600000,5,'SELF',0,0),(1011,750,'2026-11-14',1763110000000,1763110600000,NULL,NULL,0,0);"
q "UPDATE unplanned_activity SET voided_at=7 WHERE id=750; UPDATE execution_segment SET voided_at=7, void_source='ACTIVITY' WHERE unplanned_activity_id=750 AND voided_at IS NULL;"
t "unvoid segment while activity voided rejected" "UPDATE execution_segment SET voided_at=NULL, void_source=NULL WHERE id=1011;"
t "restore activity restores only ACTIVITY-sourced" "UPDATE unplanned_activity SET voided_at=NULL WHERE id=750; UPDATE execution_segment SET voided_at=NULL, void_source=NULL WHERE unplanned_activity_id=750 AND void_source='ACTIVITY'; SELECT id, voided_at IS NULL AS active, void_source FROM execution_segment WHERE unplanned_activity_id=750 ORDER BY id;"
t "disposition: second active rejected" "INSERT INTO disposition(id,plan_item_id,business_date,kind,created_at,updated_at) VALUES (1300,700,'2026-11-15','CONTINUE',0,0),(1301,700,'2026-11-15','DEFER',0,0);"
t "disposition: clear then new ok" "INSERT INTO disposition(id,plan_item_id,business_date,kind,created_at,updated_at) VALUES (1300,700,'2026-11-15','CONTINUE',0,0); UPDATE disposition SET cleared_at=9 WHERE id=1300; INSERT INTO disposition(id,plan_item_id,business_date,kind,not_before_date,created_at,updated_at) VALUES (1302,700,'2026-11-15','DEFER','2026-11-20',0,0); SELECT count(*) FROM disposition WHERE plan_item_id=700;"
t "disposition date mismatch rejected" "INSERT INTO disposition(id,unplanned_activity_id,business_date,kind,created_at,updated_at) VALUES (1303,750,'2026-11-15','CONTINUE',0,0);"
echo "== 复习、提议、复盘"
t "review pass twice rejected" "INSERT INTO review_pass VALUES (1100,500,1,700,NULL,'2026-11-15',1,NULL,1,NULL); INSERT INTO review_pass VALUES (1101,500,1,700,NULL,'2026-11-15',2,NULL,1,NULL);"
t "review pass date != carrier rejected" "INSERT INTO review_pass VALUES (1102,500,2,700,NULL,'2026-11-14',1,NULL,1,NULL);"
t "pending twice rejected" "INSERT INTO pending_change(id,target_type,target_id,change_type,payload,preview,bound_versions,proposed_operation_id,created_at) VALUES (1200,'GOAL',100,'PAUSE','{}','{}','{}',1,0),(1201,'GOAL',100,'CANCEL','{}','{}','{}',1,0);"
t "RULE_CREATE without target ok; two such proposals coexist" "INSERT INTO pending_change(id,target_type,target_id,change_type,payload,preview,bound_versions,proposed_operation_id,created_at) VALUES (1210,'RULE',NULL,'RULE_CREATE','{}','{}','{}',1,0),(1211,'RULE',NULL,'RULE_CREATE','{}','{}','{}',1,0); SELECT count(*) FROM pending_change WHERE change_type='RULE_CREATE' AND status='PENDING';"
t "other change type without target rejected" "INSERT INTO pending_change(id,target_type,target_id,change_type,payload,preview,bound_versions,proposed_operation_id,created_at) VALUES (1212,'RULE',NULL,'RULE_SCOPE_CHANGE','{}','{}','{}',1,0);"
t "applied RULE_CREATE without target rejected" "UPDATE pending_change SET status='APPLIED', resolved_at=1, resolved_operation_id=1 WHERE id=1210;"
t "applied RULE_CREATE with new rule id ok" "INSERT INTO rule(id,body,created_at,updated_at) VALUES (1300,'新规则',0,0); UPDATE pending_change SET status='APPLIED', resolved_at=1, resolved_operation_id=1, target_id=1300 WHERE id=1210; SELECT target_id FROM pending_change WHERE id=1210;"
t "day review confirm immutable" "INSERT INTO day_review_confirmation VALUES ('2026-11-14',1,1); DELETE FROM day_review_confirmation;"
echo "== 删除阻断与统计"
q "INSERT INTO execution_segment_goal VALUES (1001,100),(1001,101); UPDATE execution_segment SET voided_at=8, void_source='SELF' WHERE id=1001;"
t "goal delete blocked by voided segment attribution" "DELETE FROM task_goal_period WHERE goal_id=101; DELETE FROM phase WHERE id=201; DELETE FROM goal WHERE id=101; SELECT 'deleted?';"
q "UPDATE execution_segment SET voided_at=NULL, void_source=NULL WHERE id=1001;"
t "stats: total vs per goal" "SELECT 'total', SUM((ended_at-started_at)/60000) FROM execution_segment WHERE voided_at IS NULL AND ended_at IS NOT NULL AND plan_item_id IS NOT NULL; SELECT 'goal', g.goal_id, SUM((s.ended_at-s.started_at)/60000) FROM execution_segment s JOIN execution_segment_goal g ON g.execution_segment_id=s.id WHERE s.voided_at IS NULL AND s.ended_at IS NOT NULL GROUP BY g.goal_id;"
q "UPDATE draft SET status='PUBLISHED', resolved_at=1 WHERE id=800;
INSERT INTO day_plan VALUES (950,'2026-11-15',900,2,1,1,1);
INSERT INTO plan_version VALUES (960,950,'2026-11-15',1,1,0),(961,950,'2026-11-15',2,1,0);
INSERT INTO plan_version_item VALUES (960,700,'2026-11-15','TASK',301,NULL,NULL,600,1763200000000,1763203600000,NULL);
INSERT INTO plan_version_item VALUES (961,700,'2026-11-15','TASK',301,NULL,NULL,600,1763200000000,1763203600000,NULL),(961,701,'2026-11-15','LIFE',NULL,NULL,NULL,601,1763210000000,1763211800000,'用餐');"
t "planned minutes current version (90) vs all versions (150)" "SELECT SUM((i.end_at-i.start_at)/60000) FROM day_plan p JOIN plan_version v ON v.day_plan_id=p.id AND v.version_no=p.current_version_no JOIN plan_version_item i ON i.plan_version_id=v.id; SELECT SUM((i.end_at-i.start_at)/60000) FROM day_plan p JOIN plan_version v ON v.day_plan_id=p.id JOIN plan_version_item i ON i.plan_version_id=v.id;"
t "plan version LIFE item without life_title rejected" "INSERT INTO plan_version_item VALUES (960,701,'2026-11-15','LIFE',NULL,NULL,NULL,601,1763210000000,1763211800000,NULL);"
t "task referenced by plan version: delete rejected" "DELETE FROM task WHERE id=301;"
t "foreign_key_check" "PRAGMA foreign_key_check; SELECT 'clean';"
echo "== 第三轮补充兜底"
t "duplicate NULL-offset exception slot rejected" "INSERT INTO schedule_exception_slot(id,schedule_exception_id,start_local,end_local,activity_tag_id) VALUES (9,1500,'2027-06-01T04:00','2027-06-01T05:00',601);"
t "same start with explicit later offset allowed" "INSERT INTO schedule_exception_slot(id,schedule_exception_id,start_local,end_local,start_offset_minutes,activity_tag_id) VALUES (10,1500,'2027-06-01T04:00','2027-06-01T05:00',-300,601); SELECT 'ok';"
q "INSERT INTO field_revision VALUES (1,1,'TASK',301,0,'name',NULL,'\"Other\"');"
t "field_revision update rejected" "UPDATE field_revision SET new_value='\"x\"' WHERE id=1;"
t "field_revision delete (purge) allowed" "DELETE FROM field_revision WHERE id=1; SELECT 'ok';"
t "operation_record update rejected" "UPDATE operation_record SET channel='MCP' WHERE id=1;"
t "plan_version header update rejected" "UPDATE plan_version SET operation_id=1 WHERE id=960;"
t "draft_revision header update rejected" "UPDATE draft_revision SET ai_summary='x' WHERE id=900;"
t "draft item starting outside its business day rejected" "INSERT INTO plan_item VALUES (702,'2026-11-15',0); INSERT INTO draft(id,business_date,status,resolved_at,created_at,updated_at) VALUES (802,'2026-11-15','REJECTED',1,0,0); INSERT INTO draft_revision VALUES (902,802,'2026-11-15',1,NULL,NULL,NULL,NULL,1,0); INSERT INTO draft_revision_item VALUES (902,702,'2026-11-15','TASK',301,NULL,NULL,600,1763236800000,1763240400000,NULL,NULL);"
t "cross-midnight item starting inside day, ending after day end ok" "INSERT INTO draft_revision_item VALUES (902,702,'2026-11-15','TASK',301,NULL,NULL,600,1763233200000,1763240400000,NULL,NULL); SELECT 'ok';"
t "attribution_correction update rejected" "INSERT INTO attribution_correction VALUES (1,301,'2026-11-01','2026-11-14',100,NULL,1,1); UPDATE attribution_correction SET to_goal_id=101 WHERE id=1;"
t "day_boundary_setting update rejected" "UPDATE day_boundary_setting SET boundary_time='02:00' WHERE id=10;"
t "foreign_key_check (final)" "PRAGMA foreign_key_check; SELECT 'clean';"
echo "== Q24 锚定约束"
q "INSERT INTO schedule_exception(id,business_date,created_at,updated_at) VALUES (1600,'2027-07-01',0,0),(1601,'2027-07-02',0,0);"
t "first anchored slot + last anchored slot ok" "INSERT INTO schedule_exception_slot(id,schedule_exception_id,start_local,end_local,activity_tag_id) VALUES (20,1600,NULL,'2027-07-01T07:00',601),(21,1600,'2027-07-01T07:00','2027-07-01T23:00',600),(22,1600,'2027-07-01T23:00',NULL,601); SELECT 'ok';"
t "second start anchor rejected" "INSERT INTO schedule_exception_slot(id,schedule_exception_id,start_local,end_local,activity_tag_id) VALUES (23,1600,NULL,'2027-07-01T05:00',601);"
t "second end anchor rejected" "INSERT INTO schedule_exception_slot(id,schedule_exception_id,start_local,end_local,activity_tag_id) VALUES (24,1600,'2027-07-01T23:30',NULL,601);"
t "single full-day slot (both anchored) ok" "INSERT INTO schedule_exception_slot(id,schedule_exception_id,start_local,end_local,activity_tag_id) VALUES (25,1601,NULL,NULL,601); SELECT 'ok';"
t "offset on anchored start rejected" "INSERT INTO schedule_exception_slot(id,schedule_exception_id,start_local,end_local,start_offset_minutes,activity_tag_id) VALUES (26,1600,NULL,'2027-07-01T05:00',-240,601);"
t "anchors do not consume business_day" "SELECT count(*) FROM business_day WHERE business_date >= '2027-01-01';"
echo "== 递归 CTE（SQL 语义）"
q "INSERT INTO task(id,name,created_at,updated_at) VALUES (3001,'A',0,0),(3002,'B',0,0),(3003,'C',0,0),(3004,'D',0,0);
INSERT INTO task(id,parent_id,name,created_at,updated_at) VALUES (3011,3001,'A1',0,0),(3012,3011,'A1a',0,0);
INSERT INTO task_dependency(task_id,depends_on_task_id,created_at) VALUES (3001,3002,0),(3002,3003,0);"
# 单条新边 X 依赖 Y：Y 能否沿依赖到达 X
dep_cycle(){ q "WITH RECURSIVE r(id) AS (SELECT $2 UNION SELECT d.depends_on_task_id FROM task_dependency d JOIN r ON d.task_id = r.id) SELECT CASE WHEN EXISTS (SELECT 1 FROM r WHERE id = $1) THEN 'CYCLE' ELSE 'NO_CYCLE' END;"; }
echo "-- C 依赖 A（A→B→C 已存在）:   $(dep_cycle 3003 3001)"
echo "-- D 依赖 A:                   $(dep_cycle 3004 3001)"
echo "-- A 依赖 A（自环由 CHECK 拒绝）: $(sqlite3 $D 'PRAGMA foreign_keys=ON; INSERT INTO task_dependency(task_id,depends_on_task_id,created_at) VALUES (3001,3001,0);' 2>&1 | cut -c1-80)"
# 依赖不得指向祖先或后代
rel(){ q "WITH RECURSIVE anc(id) AS (SELECT parent_id FROM task WHERE id = $1 AND parent_id IS NOT NULL UNION SELECT t.parent_id FROM task t JOIN anc ON t.id = anc.id WHERE t.parent_id IS NOT NULL),
 des(id) AS (SELECT id FROM task WHERE parent_id = $1 UNION SELECT t.id FROM task t JOIN des ON t.parent_id = des.id)
 SELECT CASE WHEN $2 IN (SELECT id FROM anc) THEN 'ANCESTOR' WHEN $2 IN (SELECT id FROM des) THEN 'DESCENDANT' ELSE 'UNRELATED' END;"; }
echo "-- A1a 依赖 A:   $(rel 3012 3001)"
echo "-- A 依赖 A1a:   $(rel 3001 3012)"
echo "-- A1a 依赖 B:   $(rel 3012 3002)"
# 父子：把 A 的父任务设为 A1a 会成环（A1a 是 A 的后代）
par(){ q "WITH RECURSIVE des(id) AS (SELECT $1 UNION SELECT t.id FROM task t JOIN des ON t.parent_id = des.id) SELECT CASE WHEN $2 IN (SELECT id FROM des) THEN 'CYCLE' ELSE 'NO_CYCLE' END;"; }
echo "-- A.parent = A1a: $(par 3001 3012)"
echo "-- D.parent = A1a: $(par 3004 3012)"
# 批量：D→A、C→D 逐条对旧图检查都无环，但合起来 A→B→C→D→A 成环；写入后对完整关系检查
whole_dep='WITH RECURSIVE reach(src, dst) AS (SELECT task_id, depends_on_task_id FROM task_dependency UNION SELECT r.src, d.depends_on_task_id FROM reach r JOIN task_dependency d ON d.task_id = r.dst) SELECT CASE WHEN EXISTS (SELECT 1 FROM reach WHERE src = dst) THEN '"'"'CYCLE'"'"' ELSE '"'"'NO_CYCLE'"'"' END;'
echo "-- 批量前逐条（旧图）: D 依赖 A -> $(dep_cycle 3004 3001)；C 依赖 D -> $(dep_cycle 3003 3004)"
echo "-- 批量写入后整图:     $(sqlite3 $D "PRAGMA foreign_keys=ON; BEGIN IMMEDIATE; INSERT INTO task_dependency(task_id,depends_on_task_id,created_at) VALUES (3004,3001,0),(3003,3004,0); $whole_dep ROLLBACK;")"
echo "-- 回滚后边数:         $(q 'SELECT count(*) FROM task_dependency;')"
# 跨目标依赖允许，但仍检测环
q "INSERT INTO task_goal_link(id,task_id,goal_id,created_at,updated_at) VALUES (4001,3001,100,0,0),(4003,3003,101,0,0);"
echo "-- 跨目标：A(目标100) 依赖链至 C(目标101)，C 再依赖 A: $(dep_cycle 3003 3001)"
# 阶段先后
q "INSERT INTO phase(id,goal_id,name,created_at,updated_at) VALUES (2101,100,'P1',0,0),(2102,100,'P2',0,0),(2103,100,'P3',0,0); INSERT INTO phase_precedence VALUES (100,2101,2102),(100,2102,2103);"
ph(){ q "WITH RECURSIVE r(id) AS (SELECT $2 UNION SELECT p.successor_phase_id FROM phase_precedence p JOIN r ON p.predecessor_phase_id = r.id) SELECT CASE WHEN EXISTS (SELECT 1 FROM r WHERE id = $1) THEN 'CYCLE' ELSE 'NO_CYCLE' END;"; }
echo "-- 新边 P3→P1（P1 之后可达 P3）: $(ph 2103 2101)"
echo "-- 新边 P1→P3（并行捷径）:       $(ph 2101 2103)"
echo "-- 依赖满足只看直接前置：B 的直接前置 = $(q 'SELECT group_concat(depends_on_task_id) FROM task_dependency WHERE task_id = 3002;')"
t "foreign_key_check (final)" "PRAGMA foreign_key_check; SELECT 'clean';"
q "INSERT INTO decision(id,question,created_at,updated_at) VALUES (5001,'Q1',0,0),(5002,'Q2',0,0),(5003,'Q3',0,0); INSERT INTO decision_dependency VALUES (5001,5002),(5002,5003);"
echo "-- 决策依赖：Q3 依赖 Q1: $(q "WITH RECURSIVE r(id) AS (SELECT 5001 UNION SELECT d.depends_on_decision_id FROM decision_dependency d JOIN r ON d.decision_id = r.id) SELECT CASE WHEN EXISTS (SELECT 1 FROM r WHERE id = 5003) THEN 'CYCLE' ELSE 'NO_CYCLE' END;")"
echo "== 变更历史数据源（ticket 51 第二轮）"
t "review pass revoke without operation rejected" "UPDATE review_pass SET revoked_at=5 WHERE id=1100;"
t "review pass revoke with operation ok" "UPDATE review_pass SET revoked_at=5, revoked_operation_id=1 WHERE id=1100; SELECT revoked_operation_id FROM review_pass WHERE id=1100;"
t "review pass operation without revoked_at rejected" "INSERT INTO review_pass VALUES (1103,500,1,700,NULL,'2026-11-15',6,NULL,1,1);"
t "deletion_record owner half null rejected" "INSERT INTO deletion_record(id,entity_type,entity_id,operation_id,deleted_at,owner_entity_type) VALUES (9800,'MILESTONE',9210,1,0,'GOAL');"
t "deletion_record owner type outside GOAL/TASK rejected" "INSERT INTO deletion_record(id,entity_type,entity_id,operation_id,deleted_at,owner_entity_type,owner_entity_id) VALUES (9801,'MILESTONE',9210,1,0,'RULE',1);"
t "deletion_record owner ok; owner may be deleted later (no FK)" "INSERT INTO deletion_record(id,entity_type,entity_id,operation_id,deleted_at,owner_entity_type,owner_entity_id) VALUES (9802,'MILESTONE',9210,1,0,'GOAL',99999); SELECT operation_id FROM deletion_record WHERE owner_entity_type='GOAL' AND owner_entity_id=99999;"
q "INSERT INTO operation_record VALUES (9902,'MCP','Codex','CREATE_TASK',10),(9903,'WEB',NULL,'UPDATE_TASK',20),(9904,'WEB',NULL,'DELETE_TASK',30);
INSERT INTO field_revision(id,operation_id,entity_type,entity_id,entity_version,field_name,old_value,new_value) VALUES
 (9950,9902,'TASK',9001,0,'name',NULL,'\"SQL 优化\"'),(9951,9902,'TASK',9001,0,'parent',NULL,'\"3001\"'),
 (9952,9903,'TASK',9001,1,'parent','\"3001\"','\"3002\"'),(9953,9903,'DECISION',9001,1,'parent','\"3001\"',NULL);"
par="SELECT operation_id FROM field_revision WHERE entity_type = 'TASK' AND field_name = 'parent' AND old_value = :v UNION SELECT operation_id FROM field_revision WHERE entity_type = 'TASK' AND field_name = 'parent' AND new_value = :v"
t "parent history plan uses both partial indexes" "EXPLAIN QUERY PLAN ${par//:v/'\"3001\"'};"
t "child created under A then moved to B: A sees both ops" "${par//:v/'\"3001\"'} ORDER BY 1;"
t "  B sees only the move" "${par//:v/'\"3002\"'} ORDER BY 1;"
t "child permanently deleted: revisions removed, A sees nothing, B keeps owner deletion" "DELETE FROM field_revision WHERE entity_type='TASK' AND entity_id=9001; INSERT INTO deletion_record(id,entity_type,entity_id,operation_id,deleted_at,owner_entity_type,owner_entity_id) VALUES (9803,'TASK',9001,9904,30,'TASK',3002); SELECT 'A:' || count(*) FROM (${par//:v/'\"3001\"'}); SELECT 'B owner:' || group_concat(operation_id) FROM deletion_record WHERE owner_entity_type='TASK' AND owner_entity_id=3002;"
t "owner lookup plan" "EXPLAIN QUERY PLAN SELECT operation_id FROM deletion_record WHERE owner_entity_type='TASK' AND owner_entity_id=3002;"
echo "== 快照失效与残留（ticket 52 第一轮）"
t "snapshot initial row ok" "INSERT INTO snapshot_state(id,updated_at) VALUES (1,0); SELECT 'ok';"
t "stale flag without stale_since_at rejected" "UPDATE snapshot_state SET stale_by_deletion=1 WHERE id=1;"
t "two stale causes kept together ok" "UPDATE snapshot_state SET stale_since_at=10,stale_by_deletion=1,invalidation_seq=1 WHERE id=1; UPDATE snapshot_state SET stale_by_notes_excluded=1,invalidation_seq=2 WHERE id=1; SELECT stale_since_at||','||stale_by_deletion||','||stale_by_notes_excluded FROM snapshot_state;"
t "residue and removed together rejected" "UPDATE snapshot_state SET residue_at=20,old_file_removed_at=20 WHERE id=1;"
t "failure code without time rejected" "UPDATE snapshot_state SET last_failure_code='DISK_FULL' WHERE id=1;"
t "unknown failure code rejected" "UPDATE snapshot_state SET last_failure_at=20,last_failure_code='OTHER' WHERE id=1;"
t "clearing causes while residue kept rejected" "UPDATE snapshot_state SET residue_at=20,last_failure_at=20,last_failure_code='DISK_FULL' WHERE id=1; UPDATE snapshot_state SET stale_since_at=NULL,stale_by_deletion=0,stale_by_notes_excluded=0 WHERE id=1;"

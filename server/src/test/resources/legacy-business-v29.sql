INSERT INTO operation_record (id, channel, operation_type, occurred_at) VALUES (1, 'WEB', 'FIXTURE', 1);
INSERT INTO planning_space (id, setup_completed_at, created_at, updated_at) VALUES (1, 44, 1, 44);
INSERT INTO schedule_setting (id, focus_minutes, rest_minutes, updated_at) VALUES (1, 45, 12, 2);
INSERT INTO repetition_setting (id, interval_days_5, updated_at) VALUES (1, 32, 3);
INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, operation_id, created_at)
  VALUES (1, '2026-11-20', '00:00', 'UTC', 1, 1);
INSERT INTO business_day (
  business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id, published_at
) VALUES
  ('2026-11-20', 100, 200, 'UTC', '00:00', 1, 110),
  ('2026-11-21', 200, 300, 'UTC', '00:00', 1, 215);
INSERT INTO activity_tag (id, name, category, builtin_code, created_at, updated_at) VALUES
  (1, '工作', 'TASK', 'WORK', 1, 1), (2, '学习', 'TASK', 'STUDY', 1, 1),
  (3, '实践', 'TASK', 'PRACTICE', 1, 1), (4, '休息', 'LIFE', 'REST', 1, 1);
INSERT INTO schedule_template_version (id, effective_at, saved_at, weekday_mask, operation_id)
  VALUES (1, 1, 1, 0, 1), (2, 2, 2, 1, 1);
INSERT INTO schedule_template_slot (id, template_version_id, weekday, start_time, end_time, activity_tag_id)
  VALUES (1, 1, 0, '06:00', '07:00', 4), (2, 2, 0, '08:00', '09:00', 4),
  (3, 2, 1, '09:00', '10:00', 4);
INSERT INTO schedule_exception (id, business_date, version, created_at, updated_at)
  VALUES (1, '2026-11-21', 1, 1, 2);
INSERT INTO schedule_exception_revision (id, schedule_exception_id, exception_version, effective_at, deleted)
  VALUES (1, 1, 0, 1, 0), (2, 1, 1, 2, 0);
INSERT INTO schedule_exception_slot (
  id, schedule_exception_id, exception_version, start_local, end_local, activity_tag_id
) VALUES
  (1, 1, 0, '2026-11-21T09:00', '2026-11-21T10:00', 4),
  (2, 1, 1, '2026-11-21T10:00', '2026-11-21T11:00', 4);
INSERT INTO goal (id, name, deleted_at, created_at, updated_at) VALUES
  (1, '旧目标', NULL, 1, 1), (2, '新目标', NULL, 1, 1), (3, '仅有目标', NULL, 1, 1),
  (4, '已删除目标', 5, 1, 1), (5, '无任务目标', NULL, 1, 1),
  (6, '仅有取消里程碑', NULL, 1, 1);
INSERT INTO phase (id, goal_id, name, created_at, updated_at) VALUES
  (1, 1, '旧阶段', 1, 1), (102, 2, '新阶段', 1, 1);
INSERT INTO milestone (id, goal_id, phase_id, name, description, expected_date, created_at, updated_at)
VALUES (1, 2, 102, '里程碑', '里程碑说明', '2026-11-21', 1, 1),
  (2, 3, NULL, '目标里程碑', '与任务共用阶段', '2026-11-23', 1, 1),
  (3, 3, NULL, '第二个目标里程碑', NULL, '2026-11-22', 1, 1),
  (4, 5, NULL, '无任务里程碑', '单独生成阶段', '2026-11-24', 1, 1);
INSERT INTO milestone (id, goal_id, name, description, expected_date, status, created_at, updated_at)
VALUES (5, 6, '取消的里程碑', '不应迁入阶段', '2026-11-25', 'CANCELLED', 1, 1),
  (6, 3, '更晚但取消的里程碑', NULL, '2026-11-26', 'CANCELLED', 1, 1);
INSERT INTO task (id, parent_id, name, activity_tag_id, deleted_at, created_at, updated_at) VALUES
  (10, NULL, '父任务', 1, NULL, 1, 1), (11, 10, '子任务', 1, NULL, 1, 1),
  (12, NULL, '仅有目标的任务', 2, NULL, 1, 1), (13, NULL, '已删除任务', 2, 5, 1, 1);
INSERT INTO task_goal_link (id, task_id, goal_id, phase_id, milestone_id, created_at, updated_at) VALUES
  (1, 10, 1, 1, NULL, 1, 3), (2, 10, 2, NULL, 1, 2, 2), (3, 10, 3, NULL, NULL, 3, 3),
  (4, 12, 3, NULL, NULL, 1, 1);
INSERT INTO task_note (task_id, kind, content, updated_at) VALUES (10, 'FACT', '任务备注', 1);
INSERT INTO day_note (business_date, kind, content, updated_at)
  VALUES ('2026-11-20', 'EXPERIENCE', '复盘备注', 1);
INSERT INTO day_plan (id, business_date, current_version_no, published_at, updated_at) VALUES
  (60, '2026-11-20', 2, 110, 120), (61, '2026-11-21', 1, 215, 215);
INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at) VALUES
  (70, 60, '2026-11-20', 1, 1, 110), (71, 60, '2026-11-20', 2, 1, 120),
  (72, 61, '2026-11-21', 1, 1, 215);
INSERT INTO plan_item (id, business_date, created_at) VALUES
  (20, '2026-11-20', 110), (21, '2026-11-20', 110);
INSERT INTO review_sequence (
  id, task_id, status, base_business_date, learning_business_date, learning_content, interval_days,
  created_at, updated_at
) VALUES
  (30, 10, 'ENDED', '2026-11-20', NULL, NULL, '[1,3,7,14,30]', 1, 1),
  (31, 13, 'ACTIVE', NULL, '2026-11-21', '学习详情', '[1,3,7,14,30]', 1, 1);
INSERT INTO plan_version_item (
  plan_version_id, plan_item_id, business_date, kind, task_id, review_sequence_id, review_round,
  activity_tag_id, start_at, end_at, life_title
) VALUES
  (70, 20, '2026-11-20', 'LIFE', NULL, NULL, NULL, 4, 110, 120, '旧计划移除'),
  (70, 21, '2026-11-20', 'REVIEW', 10, 30, 1, 1, 125, 145, NULL),
  (71, 21, '2026-11-20', 'REVIEW', 10, 30, 1, 1, 130, 150, NULL);
INSERT INTO plan_item_execution (plan_item_id, status, estimated_progress, issue, note, created_at,
  updated_at) VALUES (21, 'COMPLETED', 100, '原因', '执行备注', 110, 150);
INSERT INTO unplanned_activity (
  id, business_date, name, activity_tag_id, task_id, is_review, review_sequence_id, review_round,
  execution_result, created_at, updated_at
) VALUES (41, '2026-11-21', '计划外复习', 2, 13, 1, 31, 1, 'INCOMPLETE', 221, 230);
INSERT INTO execution_segment (
  id, plan_item_id, unplanned_activity_id, business_date, started_at, ended_at, created_at, updated_at
) VALUES
  (50, 21, NULL, '2026-11-20', 130, 150, 130, 150),
  (51, 21, NULL, '2026-11-21', 210, 220, 210, 220),
  (52, NULL, 41, '2026-11-21', 221, 230, 221, 230);
INSERT INTO execution_deadline_notice (carrier_key) VALUES ('plan-21'), ('schedule-41');
INSERT INTO disposition (
  id, plan_item_id, unplanned_activity_id, business_date, kind, not_before_date, created_at, updated_at
) VALUES
  (1, 21, NULL, '2026-11-20', 'DEFER', '2026-11-21', 1, 1),
  (2, NULL, 41, '2026-11-21', 'PAUSE', NULL, 2, 2);
INSERT INTO quick_feedback (id, plan_item_id, kind, reasonable_minutes, reconsider_date, created_at,
  updated_at) VALUES
  (1, 21, 'TIME_SHORT', NULL, NULL, 1, 1),
  (2, 21, 'TIME_LONG', 15, NULL, 2, 2),
  (3, 21, 'NOT_NOW', NULL, '2026-11-21', 3, 3);
INSERT INTO review_pass (
  id, review_sequence_id, round_no, plan_item_id, unplanned_activity_id, completion_business_date,
  actual_completion_business_date, confirmed_at, revoked_at, operation_id, revoked_operation_id
) VALUES
  (90, 30, 1, 21, NULL, '2026-11-20', NULL, 150, NULL, 1, NULL),
  (91, 31, 1, NULL, 41, '2026-11-21', '2026-11-20', 230, NULL, 1, NULL),
  (92, 30, 2, 21, NULL, '2026-11-20', '2026-11-21', 230, 240, 1, 1);
INSERT INTO item_collection (id, name, created_at) VALUES (80, '资料', 1);
INSERT INTO collection_item (id, collection_id, title, created_at, updated_at)
  VALUES (81, 80, '条目', 1, 1);
INSERT INTO task_item_collection (id, task_id, collection_id) VALUES (82, 13, 80);
INSERT INTO item_processing_record (id, collection_id, item_id, task_id, task_name, business_date,
  result, recorded_at) VALUES (83, 80, 81, 13, '原始记录名', '2026-11-21', '处理结果', 225);
INSERT INTO rule (id, body, created_at, updated_at) VALUES (1, '旧目标范围的规则', 1, 1);
INSERT INTO rule_goal (rule_id, goal_id) VALUES (1, 4);

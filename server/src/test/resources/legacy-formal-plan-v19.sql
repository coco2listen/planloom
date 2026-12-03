INSERT INTO operation_record (id, channel, operation_type, occurred_at)
VALUES (1, 'SYSTEM', 'PROVISION_PLANNING_SPACE', 1), (2, 'MCP', 'REPLACE_DRAFT', 2),
       (3, 'WEB', 'UPDATE_DRAFT_ITEM', 3), (4, 'WEB', 'PUBLISH_DRAFT', 1795168800000),
       (5, 'WEB', 'DELETE_PLAN_ITEM', 1795172400000),
       (6, 'WEB', 'CONFIRM_REVIEW_PASS', 1795179600000);
INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, operation_id,
    created_at) VALUES (7, '2026-11-20', '00:00', 'UTC', 1, 1);
INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time,
    day_boundary_setting_id, published_at)
VALUES ('2026-11-20', 1795132800000, 1795219200000, 'UTC', '00:00', 7, 1795168800000),
       ('2026-11-21', 1795219200000, 1795305600000, 'UTC', '00:00', 7, NULL),
       ('2026-11-22', 1795305600000, 1795392000000, 'UTC', '00:00', 7, NULL);
INSERT INTO activity_tag (id, name, category, color_key, created_at, updated_at)
VALUES (8, '旧休闲标签', 'LIFE', 'rest', 1, 1), (9, '旧学习标签', 'TASK', 'study', 1, 1);
INSERT INTO task (id, name, created_at, updated_at) VALUES (10, '旧复习任务', 1, 1);
INSERT INTO review_sequence (id, task_id, base_business_date, interval_days_1,
    interval_days_2, interval_days_3, interval_days_4, interval_days_5, created_at, updated_at)
VALUES (11, 10, '2026-11-20', 1, 3, 7, 14, 30, 1, 1);
INSERT INTO plan_item (id, business_date, created_at)
VALUES (20, '2026-11-20', 2), (21, '2026-11-20', 2), (22, '2026-11-20', 2),
       (23, '2026-11-21', 2), (24, '2026-11-22', 2), (25, '2026-11-20', 2);
INSERT INTO draft (id, business_date, status, resolved_at, version, created_at, updated_at)
VALUES (30, '2026-11-20', 'PUBLISHED', 1795168800000, 1, 2, 1795168800000),
       (31, '2026-11-20', 'REJECTED', 1795168800001, 1, 2, 1795168800001),
       (32, '2026-11-21', 'ACTIVE', NULL, 0, 2, 2),
       (33, '2026-11-22', 'ACTIVE', NULL, 0, 2, 2);
INSERT INTO draft_revision (id, draft_id, business_date, revision_no, operation_id, created_at)
VALUES (40, 30, '2026-11-20', 1, 2, 2), (41, 30, '2026-11-20', 2, 3, 3),
       (42, 31, '2026-11-20', 1, 2, 2), (43, 32, '2026-11-21', 1, 2, 2),
       (44, 33, '2026-11-22', 1, 2, 2);
INSERT INTO draft_revision_item (draft_revision_id, plan_item_id, business_date, kind,
    task_id, review_sequence_id, review_round, activity_tag_id, start_at, end_at, ai_reason, life_title)
VALUES (40, 20, '2026-11-20', 'LIFE', NULL, NULL, NULL, 8, 1795172400000, 1795176000000,
        '先做准备', '准备'),
       (40, 21, '2026-11-20', 'REVIEW', 10, 11, 1, 9, 1795176000000, 1795179600000, NULL, NULL),
       (41, 20, '2026-11-20', 'LIFE', NULL, NULL, NULL, 8, 1795173300000, 1795176000000,
        '先做准备', '准备'),
       (41, 21, '2026-11-20', 'REVIEW', 10, 11, 1, 9, 1795176000000, 1795179600000, NULL, NULL),
       (42, 22, '2026-11-20', 'LIFE', NULL, NULL, NULL, 8, 1795176000000, 1795179600000,
        NULL, '拒绝安排'),
       (42, 25, '2026-11-20', 'LIFE', NULL, NULL, NULL, 8, 1795176000000, 1795179600000,
        NULL, '已有正式执行的身份'),
       (43, 23, '2026-11-21', 'LIFE', NULL, NULL, NULL, 8, 1795222800000, 1795226400000,
        NULL, '已过期安排'),
       (44, 24, '2026-11-22', 'LIFE', NULL, NULL, NULL, 8, 1795309200000, 1795312800000,
        NULL, '仍有效安排');
INSERT INTO draft_revision_unscheduled (draft_revision_id, task_id, reason)
VALUES (44, 10, '未安排原因');
INSERT INTO idempotency_record (idempotency_key, channel, request_fingerprint, http_status,
    resource_type, resource_id, operation_id, created_at)
VALUES ('draft-write', 'MCP', 'draft', 200, 'DRAFT', 33, 2, 2),
       ('publish', 'WEB', 'publish', 200, 'PLAN', 60, 4, 1795168800000);
INSERT INTO day_plan (id, business_date, published_draft_revision_id, current_version_no,
    version, published_at, updated_at)
VALUES (60, '2026-11-20', 41, 2, 1, 1795168800000, 1795172400000);
INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at)
VALUES (70, 60, '2026-11-20', 1, 4, 1795168800000), (71, 60, '2026-11-20', 2, 5, 1795172400000);
INSERT INTO plan_version_item (plan_version_id, plan_item_id, business_date, kind, task_id,
    review_sequence_id, review_round, activity_tag_id, start_at, end_at, life_title)
SELECT 70, plan_item_id, business_date, kind, task_id, review_sequence_id, review_round,
    activity_tag_id, start_at, end_at, life_title FROM draft_revision_item WHERE draft_revision_id = 41
UNION ALL
SELECT 71, plan_item_id, business_date, kind, task_id, review_sequence_id, review_round,
    activity_tag_id, start_at, end_at, life_title FROM draft_revision_item WHERE draft_revision_id = 41
    AND plan_item_id = 21;
INSERT INTO plan_item_execution (plan_item_id, status, created_at, updated_at)
VALUES (20, 'NOT_STARTED', 1795168800000, 1795168800000),
       (21, 'COMPLETED', 1795168800000, 1795179600000),
       (25, 'NOT_STARTED', 1795168800000, 1795168800000);
INSERT INTO execution_segment (id, plan_item_id, business_date, started_at, ended_at, created_at, updated_at)
VALUES (81, 21, '2026-11-20', 1795176000000, 1795179600000, 1795176000000, 1795179600000);
INSERT INTO review_pass (id, review_sequence_id, round_no, plan_item_id, completion_business_date,
    confirmed_at, operation_id) VALUES (80, 11, 1, 21, '2026-11-20', 1795179600000, 6);

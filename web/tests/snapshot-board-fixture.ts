import { DatabaseSync } from 'node:sqlite';

const firstDay = '2026-11-12';
const at = (date: string, time: string, next = false) =>
  Date.parse(date + 'T' + time + ':00+08:00') + (next ? 86_400_000 : 0);

type PlanItem = {
  title: string; start: string; end: string; status?: string; actualEnd?: string; progress?: number;
  note?: string; place?: string; issue?: string; feedback?: boolean;
};
const firstPlan: PlanItem[] = [
  { title: 'MySQL 索引原理', start: '08:30', end: '09:20', status: 'COMPLETED',
    actualEnd: '09:20', progress: 100, note: '先看了 B+ 树页结构，覆盖索引留到下一轮' },
  { title: '实现订单接口', start: '09:30', end: '11:00', status: 'COMPLETED',
    actualEnd: '10:55', progress: 90, place: '公司工位', issue: '取消订单的幂等键还没想清楚' },
  { title: '刷 MySQL 面试题', start: '11:10', end: '12:00', status: 'INCOMPLETE',
    actualEnd: '11:55', progress: 40, note: '只做完 12 道，锁相关的题目留到明天', feedback: true },
  { title: '整理面试笔记', start: '23:30', end: '00:15', status: 'COMPLETED',
    actualEnd: '00:15', progress: 60, note: '把索引与事务的要点合并成一页' },
];
const plans = [
  { date: firstDay, version: 2, items: firstPlan, confirmed: ['2026-11-13', '03:40'] as const },
  { date: '2026-11-13', version: 1, items: [
    { title: '复习 JVM 内存模型', start: '08:30', end: '09:20', status: 'COMPLETED',
      actualEnd: '09:20', progress: 80, place: '图书馆' },
    { title: '完善订单查询接口', start: '09:30', end: '11:00', status: 'COMPLETED',
      actualEnd: '10:50', progress: 100 },
    { title: '阅读《高性能 MySQL》第 5 章', start: '14:00', end: '15:00', status: 'INCOMPLETE',
      actualEnd: '14:40', progress: 30, note: '只读到索引选择性一节' },
  ] satisfies PlanItem[], confirmed: ['2026-11-14', '09:20'] as const },
  { date: '2026-11-19', version: 1, items: [
    { title: '复习 MySQL 锁机制', start: '08:30', end: '09:20' },
    { title: '实现订单取消接口', start: '09:30', end: '11:00' },
    { title: '整理面试笔记', start: '15:00', end: '15:50' },
  ] satisfies PlanItem[] },
];

// 使用定稿画板在两个首屏出现的完整事实，以及用于第八个索引格的未来计划。
export function seedSnapshotBoard(path: string, draftText: string, taskDetails: string) {
  const database = new DatabaseSync(path);
  try {
    database.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE');
    const tag = database.prepare("SELECT CAST(id AS TEXT) AS id FROM activity_tag WHERE builtin_code = 'PRACTICE'").get()!.id;
    const fix = database.prepare(`INSERT OR IGNORE INTO business_day
      (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
      SELECT ?, ?, ?, zone_id, boundary_time, id FROM day_boundary_setting ORDER BY effective_from_date DESC LIMIT 1`);
    const start = at(firstDay, '04:00');
    // 初始化先固定 11 月 18 日。从相邻日期补齐区间，再继续向前固定。
    const exists = database.prepare('SELECT 1 FROM business_day WHERE business_date = ?');
    for (const day of [18, 17, 16, 15, 14, 13, 12, 19, 20]) {
      const date = '2026-11-' + day;
      const from = at(date, '04:00');
      if (!exists.get(date)) fix.run(date, from, from + 86_400_000);
    }
    database.prepare('INSERT INTO goal (id, name, created_at, updated_at) VALUES (1, ?, ?, ?)')
      .run('Java 后端', start, start);
    let nextItem = 0;
    for (const [index, plan] of plans.entries()) {
      const planId = index + 1;
      const day = at(plan.date, '04:00');
      database.prepare('UPDATE business_day SET published_at = ? WHERE business_date = ?').run(day, plan.date);
      database.prepare("INSERT INTO operation_record VALUES (?, 'WEB', NULL, 'PUBLISH_DRAFT', ?)").run(planId, day);
      database.prepare(`INSERT INTO draft (id, business_date, status, resolved_at, created_at, updated_at)
        VALUES (?, ?, 'PUBLISHED', ?, ?, ?)`).run(planId, plan.date, day, day, day);
      database.prepare(`INSERT INTO draft_revision (id, draft_id, business_date, revision_no, operation_id, created_at)
        VALUES (?, ?, ?, 1, ?, ?)`).run(planId, planId, plan.date, planId, day);
      database.prepare(`INSERT INTO day_plan (id, business_date, published_draft_revision_id, current_version_no,
        version, published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(planId, plan.date, planId, plan.version, plan.version - 1, day, day);
      const versionId = planId * 10 + plan.version;
      database.prepare(`INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`).run(versionId, planId, plan.date, plan.version, planId, day);
      for (const item of plan.items) {
        const id = ++nextItem;
        database.prepare('INSERT INTO task (id, name, description, activity_tag_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
          .run(id, item.title, taskDetails, tag!, day, day);
        database.prepare('INSERT INTO task_goal_link (task_id, goal_id, created_at, updated_at) VALUES (?, 1, ?, ?)')
          .run(id, day, day);
        database.prepare('INSERT INTO plan_item VALUES (?, ?, ?)').run(id, plan.date, day);
        database.prepare(`INSERT INTO plan_version_item
          (plan_version_id, plan_item_id, business_date, kind, task_id, activity_tag_id, start_at, end_at)
          VALUES (?, ?, ?, 'TASK', ?, ?, ?, ?)`)
          .run(versionId, id, plan.date, id, tag!, at(plan.date, item.start), at(plan.date, item.end, item.end < item.start));
        database.prepare(`INSERT INTO plan_item_execution
          (plan_item_id, status, estimated_progress, execution_position, issue, note, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(id, item.status ?? 'NOT_STARTED', item.progress ?? null, item.place ?? null, item.issue ?? null,
            item.note ?? null, day, day);
        if (item.actualEnd) {
          database.prepare(`INSERT INTO execution_segment
            (id, plan_item_id, business_date, started_at, ended_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
            .run(id, id, plan.date, at(plan.date, item.start), at(plan.date, item.actualEnd, item.actualEnd < item.start), day, day);
        }
        if (item.feedback) {
          database.prepare(`INSERT INTO quick_feedback (id, plan_item_id, kind, created_at, updated_at)
            VALUES (?, ?, 'TIME_SHORT', ?, ?)`).run(id, id, day, day);
        }
      }
      if (plan.confirmed) {
        const confirmed = at(...plan.confirmed);
        database.prepare("INSERT INTO operation_record VALUES (?, 'WEB', NULL, 'CONFIRM_DAY_REVIEW', ?)")
          .run(10 + planId, confirmed);
        database.prepare('INSERT INTO day_review_confirmation VALUES (?, ?, ?)').run(plan.date, confirmed, 10 + planId);
      }
    }
    database.prepare(`INSERT INTO unplanned_activity (id, business_date, name, activity_tag_id, task_id, note, created_at, updated_at)
      VALUES (101, ?, '排查本地 MySQL 连接问题', ?, 2, '连接池参数与文档不一致', ?, ?)`).run(firstDay, tag!, start, start);
    database.prepare(`INSERT INTO execution_segment (id, unplanned_activity_id, business_date, started_at, ended_at, created_at, updated_at)
      VALUES (101, 101, ?, ?, ?, ?, ?)`).run(firstDay, at(firstDay, '12:40'), at(firstDay, '13:10'), start, start);
    const tomorrow = '2026-11-20';
    const day = at(tomorrow, '04:00');
    database.prepare("INSERT INTO operation_record VALUES (99, 'MCP', 'snapshot-test', 'REPLACE_DRAFT', ?)").run(day);
    database.prepare('INSERT INTO draft (id, business_date, created_at, updated_at) VALUES (99, ?, ?, ?)').run(tomorrow, day, day);
    database.prepare(`INSERT INTO draft_revision (id, draft_id, business_date, revision_no, ai_summary, operation_id, created_at)
      VALUES (99, 99, ?, 1, ?, 99, ?)`).run(tomorrow, draftText, day);
    database.exec('COMMIT');
  } finally {
    database.close();
  }
}

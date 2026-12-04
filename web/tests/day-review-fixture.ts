import { DatabaseSync } from 'node:sqlite';

const names = ['MySQL 索引原理', '实现订单接口', '刷 MySQL 面试题', 'Docker 入门：镜像与容器',
  '编写订单服务单元测试', '整理面试笔记', '算法练习：二叉树遍历', '回看 JVM 内存模型笔记', '回看 Redis 持久化笔记'];
const tags = ['REVIEW', 'PRACTICE', 'STUDY', 'PRACTICE', 'PRACTICE', 'STUDY', 'STUDY', 'REVIEW', 'REVIEW'];
const plan = [['08:30', '09:20'], ['09:30', '11:00'], ['11:10', '12:00'], ['13:30', '14:10'],
  ['14:20', '15:10'], ['16:30', '17:10'], ['19:00', '20:30']];
const current = [
  ['COMPLETED', '08:30', '09:20'], ['COMPLETED', '09:30', '10:55'], ['INCOMPLETE', '11:10', '11:55'],
  ['IN_PROGRESS', '13:30', '14:15'], ['COMPLETED', '14:20', '15:15'], ['NOT_STARTED'],
  ['IN_PROGRESS', '19:05'],
];
const past = [
  ['COMPLETED', '08:30', '09:20'], ['COMPLETED', '09:30', '11:00'], ['INCOMPLETE', '11:10', '11:55'],
  ['COMPLETED', '13:30', '14:10'], ['NOT_STARTED'], ['IN_PROGRESS', '23:50', '00:40'],
  ['INCOMPLETE', '19:00', '20:00'],
];

function at(date: string, time: string) {
  const local = Date.parse(`${date}T${time}:00+08:00`);
  return time < '04:00' ? local + 86_400_000 : local;
}

function seedReviewSequence(db: DatabaseSync, taskId: number, date: string, version: number, now: number) {
  const flexible = db.prepare("SELECT 1 FROM pragma_table_info('review_sequence') WHERE name = 'interval_days'").get();
  const intervals = flexible ? { columns: 'interval_days', values: 'json_array(1,3,7,14,30)' }
    : { columns: 'interval_days_1, interval_days_2, interval_days_3, interval_days_4, interval_days_5', values: '1,3,7,14,30' };
  db.prepare(`INSERT INTO review_sequence (id, task_id, status, base_business_date, ${intervals.columns},
    version, created_at, updated_at) VALUES (?, ?, 'ACTIVE', ?, ${intervals.values}, ?, ?, ?)`)
    .run(taskId, taskId, date, version, now, now);
}

// 正式画板跨三个计划版本和复习切片，直接用真实约束准备定稿夹具。
export function seedReviewBoards(database: string) {
  const db = new DatabaseSync(database);
  try {
    db.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;');
    const code = db.prepare('SELECT CAST(id AS TEXT) AS id FROM activity_tag WHERE builtin_code = ?');
    const tag = (builtin: string) => String(code.get(builtin)?.id);
    for (const date of ['2026-11-16', '2026-11-15', '2026-11-14', '2026-11-13', '2026-11-12']) {
      if (db.prepare('SELECT 1 FROM business_day WHERE business_date = ?').get(date)) continue;
      const start = at(date, '04:00');
      db.prepare(`INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
        SELECT ?, ?, ?, zone_id, boundary_time, id FROM day_boundary_setting ORDER BY effective_from_date DESC LIMIT 1`)
        .run(date, start, start + 86_400_000);
    }
    const base = at('2026-11-12', '06:00');
    for (const name of ['Java 后端', 'DevOps']) db.prepare('INSERT INTO goal (name, created_at, updated_at) VALUES (?, ?, ?)')
      .run(name, base, base);
    for (const name of ['项目实践', '面试准备']) db.prepare(`INSERT INTO phase (goal_id, name, status, created_at, updated_at)
      VALUES (1, ?, 'IN_PROGRESS', ?, ?)`).run(name, base, base);
    for (const [index, name] of names.entries()) {
      const task = index + 1;
      db.prepare(`INSERT INTO task (id, name, activity_tag_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`)
        .run(task, name, tag(tags[index]), base, base);
      if (task > 1 && task < 8) {
        db.prepare(`INSERT INTO task_goal_link (task_id, goal_id, phase_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`)
          .run(task, task === 4 ? 2 : 1, task === 4 ? null : task === 2 || task === 5 ? 1 : 2, base, base);
      }
    }
    db.prepare(`UPDATE task SET status = 'COMPLETED', completed_at = ?, completed_business_date = '2026-11-12',
      needs_review = 1, completion_criteria = '独立讲清原理', execution_scope = '索引与 B+ 树' WHERE id = 1`).run(base);
    seedReviewSequence(db, 1, '2026-11-12', 2, base);

    for (const [date, history, version, variant] of [
      ['2026-11-15', past, 2, 1], ['2026-11-16', current, 3, 2],
    ] as const) {
      const day = at(date, '04:00');
      db.prepare('UPDATE business_day SET published_at = ? WHERE business_date = ?').run(day, date);
      db.prepare("INSERT INTO operation_record VALUES (?, 'MCP', NULL, 'CREATE_DAY_PLAN', ?)").run(variant, day);
      db.prepare(`INSERT INTO day_plan (id, business_date, current_version_no, version,
        published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`).run(variant, date, version, version - 1, day, day);
      for (const [index, [start, end]] of plan.entries()) {
        const id = variant * 10 + index + 1;
        const [status, from, to] = history[index];
        db.prepare('INSERT INTO plan_item (id, business_date, created_at) VALUES (?, ?, ?)').run(id, date, day);
        db.prepare(`INSERT INTO plan_item_execution
          (plan_item_id, status, estimated_progress, execution_position, issue, note, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, status, index === 2 ? 40 : null, index === 2 ? '讲到 MVCC' : null,
            index === 2 ? '间隙锁的加锁范围还不清楚' : null, index === 2 ? '明天先做两道锁相关的题' : null, day, day);
        if (from) db.prepare(`INSERT INTO execution_segment
          (id, plan_item_id, business_date, started_at, ended_at, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, id, date, at(date, from), to ? at(date, to) : null, day, day);
        if (index === 2) db.prepare(`INSERT INTO quick_feedback
          (id, plan_item_id, kind, created_at, updated_at) VALUES (?, ?, 'TIME_SHORT', ?, ?)`).run(id, id, day, day);
        if (index === 0) {
          const passed = at(date, '09:20');
          db.prepare("INSERT INTO operation_record VALUES (?, 'WEB', NULL, 'CONFIRM_REVIEW_PASS', ?)").run(40 + variant, passed);
          db.prepare(`INSERT INTO review_pass
            (id, review_sequence_id, round_no, plan_item_id, completion_business_date, confirmed_at, operation_id)
            VALUES (?, 1, ?, ?, ?, ?, ?)`).run(variant, variant, id, date, passed, 40 + variant);
        }
      }
      for (let versionNo = 1; versionNo <= version; versionNo++) {
        const versionId = variant * 10 + versionNo;
        db.prepare(`INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`).run(versionId, variant, date, versionNo, variant, day);
        const rows = versionNo === 1 ? plan.slice(0, 5) : plan;
        for (const [index, [start, end]] of rows.entries()) {
          db.prepare(`INSERT INTO plan_version_item
            (plan_version_id, plan_item_id, business_date, kind, task_id, review_sequence_id, review_round,
             activity_tag_id, start_at, end_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(versionId,
              variant * 10 + index + 1, date, index === 0 ? 'REVIEW' : 'TASK', index + 1, index === 0 ? 1 : null,
              index === 0 ? variant : null, tag(tags[index]), at(date, start), at(date, end));
        }
      }
      const entries = variant === 1 ? [[9, '21:00', '21:30', names[8], 'REVIEW']] as const : [
        [2, '12:40', '13:10', '排查本地 MySQL 连接问题', 'PRACTICE'],
        [8, '17:20', '17:50', names[7], 'REVIEW'],
      ] as const;
      for (const [taskId, start, end, name, category] of entries) {
        const id = 100 + variant * 10 + taskId;
        db.prepare(`INSERT INTO unplanned_activity (id, business_date, name, activity_tag_id, task_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, date, name, tag(category), taskId, day, day);
        db.prepare(`INSERT INTO execution_segment (id, unplanned_activity_id, business_date, started_at, ended_at, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, id, date, at(date, start), at(date, end), day, day);
      }
    }
    db.exec('COMMIT;');
  } finally {
    db.close();
  }
}

export function seedConfirmableReviewActivity(database: string) {
  const db = new DatabaseSync(database);
  try {
    const completed = at('2026-11-15', '17:00');
    db.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;');
    db.prepare(`UPDATE task SET name='JVM 内存模型', status='COMPLETED', completed_at=?, completed_business_date='2026-11-15',
      needs_review=1, execution_scope=?, completion_criteria=? WHERE id=8`).run(completed,
        '运行时数据区（堆、栈、方法区）、对象分配与 TLAB、happens–before 规则',
        '不看笔记画出运行时数据区，并讲清 volatile 的可见性与有序性保证');
    seedReviewSequence(db, 8, '2026-11-15', 0, completed);
    db.prepare(`UPDATE unplanned_activity SET is_review=1, review_sequence_id=8, review_round=1,
      execution_position='讲到 happens–before' WHERE id=128`).run();
    db.exec('COMMIT;');
  } finally {
    db.close();
  }
}

export function seedHistoricalReviewConfirmation(database: string, date: string) {
  const db = new DatabaseSync(database);
  try {
    db.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;');
    const confirmedAt = at(date, '21:00');
    const operationId = 300;
    db.prepare(`INSERT INTO operation_record (id, channel, operation_type, occurred_at)
      VALUES (?, 'WEB', 'confirmDayReview', ?)`).run(operationId, confirmedAt);
    db.prepare(`INSERT INTO day_review_confirmation (business_date, confirmed_at, operation_id)
      VALUES (?, ?, ?)`).run(date, confirmedAt, operationId);
    db.exec('COMMIT;');
  } finally {
    db.close();
  }
}

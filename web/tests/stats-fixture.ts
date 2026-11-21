import { DatabaseSync } from 'node:sqlite';

const minute = 60_000;
const day = 24 * 60 * minute;
const dateOf = (dayOfMonth: number) => `2026-11-${String(dayOfMonth).padStart(2, '0')}`;
const businessStart = (date: string) => Date.parse(date + 'T04:00:00+08:00');

function prepare(db: DatabaseSync) {
  const getStudy = db.prepare("SELECT CAST(id AS TEXT) AS id FROM activity_tag WHERE builtin_code = 'STUDY'");
  const tag = String(getStudy.get()?.id);
  const prepareDay = db.prepare(`INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time,
    day_boundary_setting_id) SELECT ?, ?, ?, zone_id, boundary_time, id FROM day_boundary_setting
    ORDER BY effective_from_date LIMIT 1`);
  for (const number of [16, 17, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]) {
    const date = dateOf(number);
    if (!db.prepare('SELECT 1 FROM business_day WHERE business_date = ?').get(date)) {
      const start = businessStart(date);
      prepareDay.run(date, start, start + day);
    }
  }
  const now = businessStart(dateOf(1));
  for (const [id, name] of [[10, 'Java 后端'], [20, 'DevOps'], [30, '数据库专项'], [40, '空目标']] as const) {
    db.prepare('INSERT INTO goal (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)').run(id, name, now, now);
  }
  db.prepare('INSERT INTO task (id, name, activity_tag_id, created_at, updated_at) VALUES (1, ?, ?, ?, ?)')
    .run('编写接口', tag, now, now);
  db.prepare('INSERT INTO task_goal_link (task_id, goal_id, created_at, updated_at) VALUES (1,10,?,?)').run(now, now);
  db.prepare('INSERT INTO task_goal_period (task_id, goal_id, valid_from_at) VALUES (1,10,?)').run(now);
  return tag;
}

function plan(db: DatabaseSync, number: number, tag: string, oldMinutes: number, newMinutes?: number) {
  const date = dateOf(number);
  const start = businessStart(date);
  db.prepare('UPDATE business_day SET published_at = ? WHERE business_date = ?').run(start, date);
  db.prepare("INSERT INTO operation_record VALUES (?, 'WEB', NULL, 'PUBLISH_DRAFT', ?)").run(number, start);
  db.prepare(`INSERT INTO draft (id, business_date, status, resolved_at, created_at, updated_at)
    VALUES (?, ?, 'PUBLISHED', ?, ?, ?)`).run(number, date, start, start, start);
  db.prepare(`INSERT INTO draft_revision (id, draft_id, business_date, revision_no, operation_id, created_at)
    VALUES (?, ?, ?, 1, ?, ?)`).run(number, number, date, number, start);
  const latest = newMinutes == null ? 1 : 2;
  db.prepare(`INSERT INTO day_plan (id, business_date, published_draft_revision_id, current_version_no, version,
    published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(number, date, number, latest, latest - 1, start, start);
  db.prepare('INSERT INTO plan_item VALUES (?, ?, ?)').run(number, date, start);
  db.prepare(`INSERT INTO plan_item_execution (plan_item_id, status, created_at, updated_at)
    VALUES (?, 'IN_PROGRESS', ?, ?)`).run(number, start, start);
  const from = start + 5 * 60 * minute;
  for (let index = 1; index <= latest; index++) {
    const version = number * 10 + index;
    const duration = index === 1 ? oldMinutes : newMinutes!;
    db.prepare(`INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run(version, number, date, index, number, start);
    db.prepare(`INSERT INTO plan_version_item
      (plan_version_id, plan_item_id, business_date, kind, task_id, activity_tag_id, start_at, end_at)
      VALUES (?, ?, ?, 'TASK', 1, ?, ?, ?)`).run(version, number, date, tag, from, from + duration * minute);
  }
}

function execution(db: DatabaseSync, number: number, id: number, tag: string, localMinute: number,
  duration: number | null, planned: boolean, goals: number[]) {
  const date = dateOf(number);
  const start = businessStart(date) + localMinute * minute;
  if (!planned) {
    db.prepare(`INSERT INTO unplanned_activity (id, business_date, name, activity_tag_id, created_at, updated_at)
      VALUES (?, ?, '补录活动', ?, ?, ?)`).run(id, date, tag, start, start);
  }
  db.prepare(`INSERT INTO execution_segment
    (id, plan_item_id, unplanned_activity_id, business_date, started_at, ended_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, planned ? number : null, planned ? null : id, date, start,
      duration == null ? null : start + duration * minute, start, start);
  for (const goal of goals) {
    db.prepare('INSERT INTO execution_segment_goal (execution_segment_id, goal_id) VALUES (?, ?)').run(id, goal);
  }
}

function withStatsSeed(database: string, seed: (db: DatabaseSync, tag: string) => void) {
  const db = new DatabaseSync(database);
  try {
    db.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;');
    seed(db, prepare(db));
    db.exec('COMMIT;');
  } finally {
    db.close();
  }
}

/** 准备多目标共享、重复时长、更正和作废的观察场景。 */
export function seedStatsFacts(database: string) {
  withStatsSeed(database, (db, tag) => {
    plan(db, 16, tag, 30, 60);
    plan(db, 17, tag, 120);
    execution(db, 16, 101, tag, 300, 30, true, [10, 20, 30]);
    execution(db, 16, 102, tag, 360, 30, true, [10]);
    execution(db, 16, 103, tag, 420, 20, false, []);
    execution(db, 16, 104, tag, 570, null, false, []);
    db.prepare("UPDATE goal SET status = 'COMPLETED', archived_at = updated_at WHERE id = 20").run();
  });
}

/** 正式画板的 11 月曲线，未结束计时与不同统计状态来自同一隔离库。 */
export function seedStatsBoard(database: string) {
  withStatsSeed(database, (db, tag) => {
    const november = [
      [60, 30, 120], [90, 0, 120], [120, 20, 150], [60, 0, 120], [80, 40, 120], [60, 0, 120], [30, 30, 60],
      [0, 0, 0], [80, 20, 120], [60, 0, 90], [50, 0, 120], [40, 0, 90], [30, 20, 60], [60, 0, 60], [0, 60, 0], [180, 40, 240],
    ];
    for (const [index, [inside, outside, estimate]] of november.entries()) {
      const number = index + 1;
      if (estimate) plan(db, number, tag, estimate);
      if (inside) execution(db, number, number * 100 + 1, tag, 30, inside, true, [number % 2 ? 10 : 20]);
      if (outside) execution(db, number, number * 100 + 2, tag, 420, outside, false, []);
    }
    execution(db, 16, 1900, tag, 570, null, false, []);
  });
}

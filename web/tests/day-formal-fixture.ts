import type { Page } from '@playwright/test';
import type { DayPlanItemVO, DayPlanVO } from '../src/features/dayplan/types/dayplan';
import type { ActivityTagVO, ColorKey } from '../src/features/schedule/types/schedule';

export const formalDate = '2026-11-28';
export const completedDate = '2026-11-25';
const today = '2026-11-27';
const zoneId = 'Asia/Shanghai';

const tag = (colorKey: ColorKey, name: string, category: ActivityTagVO['category']): ActivityTagVO => ({
  name, colorKey, category, version: 1, disabledAt: null,
  activityTagId: colorKey, builtinCode: colorKey.toUpperCase(), includeInPlan: category === 'LIFE', allowedActions: [],
});
const study = tag('study', '学习', 'TASK');
const review = tag('review', '复习', 'TASK');
const meal = tag('meal', '用餐', 'LIFE');
const exercise = tag('exercise', '运动', 'LIFE');
const sleep = tag('sleep', '睡眠', 'LIFE');
const free = tag('free', '自由', 'LIFE');
const tags = [study, review, meal, exercise, sleep, free];

// 对应正式 HTML 的初始工作区及随页面提供的 11 月 25 日已完成样例。
const samples = [
  { id: 'quality', start: '08:30', end: '09:15', tag: study, title: '检查工单缺失值与重复记录',
    goal: '整理客服工单数据', reason: '先找出缺失字段与重复工单，确定后续清洗规则。这个时段上下相邻的任务都能独立处理，检查超时也方便另排。' },
  { id: 'categorize', start: '09:35', end: '10:15', tag: study, title: '统一渠道与主题分类',
    goal: '整理客服工单数据', reason: '先统一渠道与主题口径，方便比较不同来源的工单。' },
  { id: 'chart', start: '10:40', end: '11:25', tag: study, title: '制作工单量周趋势图',
    goal: '制作客服趋势仪表板', reason: '分类完成后可以按周汇总工单数量，便于发现趋势变化。' },
  { id: 'lunch', start: '12:00', end: '13:00', tag: meal, title: '吃午餐并收拾餐具', fixed: true },
  { id: 'fitness', start: '13:00', end: '14:00', tag: exercise, title: '健身',
    goal: '完成一次力量训练', reason: '把训练安排在午餐后、下午学习前，留出一小时完成热身和训练。' },
  { id: 'filter', start: '14:00', end: '14:40', tag: study, title: '制作渠道筛选与明细表',
    goal: '制作客服趋势仪表板', reason: '先搭建渠道筛选和工单明细，再核对指标是否能追溯到原始记录。' },
  { id: 'draft', start: '15:00', end: '15:45', tag: study, title: '撰写复盘演示初稿',
    goal: '准备客服数据复盘演示', reason: '集中起草演示结构，以已经整理好的趋势图作为证据。' },
  { id: 'faq', start: '16:05', end: '16:40', tag: study, title: '整理团队常见问题',
    goal: '准备客服数据复盘演示', reason: '收集重复出现的问题，为演示和后续团队讨论准备例子。' },
  { id: 'leisure', start: '19:30', end: '20:30', tag: free, title: '自由活动',
    reason: '晚间留出一小时，由你决定怎么安排。' },
  { id: 'evening', start: '21:00', end: '00:30', tag: free, title: '整理次日待办、阅读与洗漱', fixed: true },
];

export const firstTitle = samples[0].title;
export const secondTitle = samples[1].title;

function nextDay(date: string) {
  return new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10);
}

const local = (date: string, time: string) => `${date}T${time}:00+08:00`;
const range = (date: string, start: string, end: string) => ({
  startAt: local(date, start), endAt: local(end > start ? date : nextDay(date), end),
});

function makeDay(date: string): DayPlanVO {
  const completed = date === completedDate;
  const items: DayPlanItemVO[] = (completed ? samples.slice(0, 1) : samples).map(sample => {
    const timeRange = range(date, sample.start, sample.end);
    const { id, title, goal, reason, fixed } = sample;
    return {
      title, timeRange, planItemId: id, planVersion: 1, activityTag: sample.tag,
      kind: sample.tag.category,
      ...(goal && { task: { taskId: 'task-' + id, name: title, goalPath: [goal] } }),
      aiReason: reason ?? null,
      plannedMinutes: (Date.parse(timeRange.endAt) - Date.parse(timeRange.startAt)) / 60_000,
      schedulingConflicts: [], hints: { reachedPlannedTime: false, overPlannedDuration: false },
      allowedActions: fixed ? ['EDIT_NOTE', 'START_TIMER', 'CHANGE_STATUS']
        : ['EDIT_NOTE', 'EDIT_TIME_RANGE', 'DELETE', 'START_TIMER', 'CHANGE_STATUS'],
      blockedActions: completed ? [{ action: 'START_TIMER', reason: 'EXECUTION_NOT_RESUMED' }] : [],
      execution: {
        status: completed ? 'COMPLETED' : 'NOT_STARTED', actualSeconds: completed ? 2_220 : null,
        version: 1, estimatedProgress: null, executionPosition: null, issue: null, quickFeedback: [], segments: completed ? [{
          segmentId: 'quality-execution', version: 1, ownerType: 'PLAN_ITEM', ownerId: id, ownerName: title,
          businessDate: date, startedAt: local(date, '08:30'), endedAt: local(date, '09:07'), state: 'ENDED',
          voided: false, voidSource: null,
        }] : [],
      },
    };
  });
  const schedule = (start: string, end: string, activityTag: ActivityTagVO, fixedOccupation = false) => ({
    timeRange: range(date, start, end), activityTag, fixedOccupation, continuedFrom: null, continuesUntil: null,
  });
  const fixedSleep = [
    ...Array.from({ length: 7 }, (_, hour) => schedule(`0${hour}:00`, `0${hour + 1}:00`, sleep)),
    schedule('07:00', '07:30', sleep),
  ];
  const scheduleTrack = [
    ...fixedSleep, schedule('07:30', '08:00', review), schedule('08:00', '12:00', study),
    ...(completed ? [schedule('12:00', '14:00', meal, true)] : [
      schedule('12:00', '13:00', meal, true), schedule('13:00', '14:00', exercise),
    ]),
    schedule('14:00', '16:00', study), schedule('16:00', '17:00', study), schedule('17:00', '18:00', study),
    schedule('21:00', '00:30', free, true),
  ];
  const slot = (start: string, end: string, activityTag = study) => ({ ...range(date, start, end), activityTag });
  const sharedSlots = [slot('07:30', '08:00', review), slot('08:00', '08:30'), slot('17:00', '18:00')];
  const freeSlots = completed ? [...sharedSlots, slot('09:15', '12:00'), slot('14:00', '16:00'), slot('16:00', '17:00')] : [
    ...sharedSlots, slot('09:15', '09:35'), slot('10:15', '10:40'), slot('11:25', '12:00'),
    slot('14:40', '15:00'), slot('15:45', '16:00'), slot('16:00', '16:05'), slot('16:40', '17:00'),
    slot('19:00', '19:30', free), slot('20:30', '21:00', free),
  ];
  const lifeItemCount = items.filter(item => item.kind === 'LIFE').length;
  return {
    day: {
      businessDate: date, zoneId, ...range(date, '00:00', '00:00'), relation: completed ? 'PAST' : 'FUTURE',
      scheduleConfigured: true, planLayerFrozen: false,
      allowedActions: completed ? ['CREATE_PLAN_ITEM', 'CREATE_UNPLANNED_ACTIVITY', 'CONFIRM_REVIEW'] : ['CREATE_PLAN_ITEM', 'ADJUST_SCHEDULE'],
      blockedActions: completed ? [] : [{ action: 'CREATE_UNPLANNED_ACTIVITY', reason: 'FUTURE_DATE' }],
    },
    formalPlan: { businessDate: date, planVersion: 1, publishedAt: local('2026-11-24', '20:00'), versionNo: 1,
      versionCount: 1, itemCount: items.length, lifeItemCount },
    items, scheduleTrack, freeSlots, unplannedActivities: [],
    statusCounts: { notStarted: completed ? 0 : items.length, completed: completed ? 1 : 0, incomplete: 0,
      inProgress: 0, lifeItemCount, total: items.length },
  };
}

export async function mockFormalDay(page: Page) {
  const template = { boundaryTime: '00:00', zoneId, zoneDisplayName: 'UTC+08:00 · 上海', effectiveFromDate: '2026-11-24' };
  const interval = (date: string) => ({ businessDate: date, ...range(date, '00:00', '00:00'), durationMinutes: 1440 });
  const path = { path: '/fixture', displayPath: '/fixture' };
  const responses = new Map<string, unknown>([
    ['/api/health', { pid: 1, service: 'planloom', status: 'UP' }],
    ['/api/settings/planning-space', { directory: path.path, status: 'AVAILABLE', location: path, database: path,
      appDirectory: path, logDirectory: path, cloudSync: { state: 'NONE' } }],
    ['/api/app-shell', { currentBusinessDate: today, pendingGoalChangeCount: 0, pendingRuleChangeCount: 0, pendingTaskChangeCount: 0 }],
    ['/api/settings/business-day', { current: template, lastSaved: template, currentBusinessDay: interval(today),
      nextBusinessDay: interval(formalDate), version: 1, allowedActions: [], blockedActions: [] }],
    ['/api/activity-tags', { items: tags, total: tags.length }],
    ['/api/review-rounds/due', { items: [], total: 0 }],
    ['/api/days/' + formalDate, makeDay(formalDate)],
    ['/api/days/' + completedDate, makeDay(completedDate)],
  ]);
  const unexpected: string[] = [];
  await page.route(url => url.pathname.startsWith('/api/'), async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (request.method() === 'GET' && responses.has(pathname)) {
      await route.fulfill({ json: { code: 'SUCCESS', message: '成功', data: responses.get(pathname) } });
      return;
    }
    unexpected.push(`${request.method()} ${pathname}`);
    await route.abort();
  });
  return unexpected;
}

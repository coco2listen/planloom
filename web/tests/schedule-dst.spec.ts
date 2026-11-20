import { expect } from '@playwright/test'
import type { ScheduleExceptionVO } from '../src/api/generated/model'
import { test } from './isolated-server'

test.use({ initialClock: '2026-10-30T16:00:00Z' });

test('作息例外编辑保留 DST 重复时刻偏移，并可明确切换到第一次出现', async ({ page, service }) => {
  await page.goto(service.url + '/setup');
  await page.getByLabel('位置', { exact: true }).fill(service.workspace);
  await page.getByLabel('业务时区', { exact: true }).fill('America/New_York');
  await page.getByLabel('日界', { exact: true }).selectOption('00:00');
  await page.getByRole('button', { name: '确认创建', exact: true }).click();
  await page.waitForURL(/\/day\/2026-10-30$/);

  const created = await page.evaluate(async () => {
    const setup = await fetch('/api/schedule').then(response => response.json());
    const csrf = document.cookie.split('; ').find(entry => entry.startsWith('XSRF-TOKEN='))?.slice(11) ?? '';
    async function write(path: string, method: string, body: unknown) {
      const response = await fetch(path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-XSRF-TOKEN': decodeURIComponent(csrf),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(path + ' ' + response.status + ' ' + await response.text());
      return response.json();
    }
    const template = {
      baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
      effectiveFromDate: '2026-10-31',
      slots: setup.data.exampleTemplate.slots.map(({ weekday, start, end, activityTag, activityName, fixedOccupied }: {
        weekday: number; start: string; end: string; activityTag: { activityTagId: string }; activityName: string | null; fixedOccupied: boolean;
      }) => ({ weekday, start, end, activityTagId: activityTag.activityTagId, activityName, fixedOccupied })),
    };
    const preview = await write('/api/schedule/week-template/preview', 'POST', template);
    await write('/api/schedule/week-template', 'PUT', { ...template, previewBasis: preview.data.previewBasis });
    const choice = setup.data.activityTags.find(({ name }: { name: string }) => name === '自由');
    const repeated = { local: '2026-11-01T01:30', offsetMinutes: -300 };
    const context = { activityTagId: choice.activityTagId, fixedOccupied: false };
    const exception = await write('/api/schedule/exceptions', 'POST', {
      businessDate: '2026-11-01',
      slots: [
        { start: null, end: repeated, ...context },
        { start: repeated, end: null, ...context },
      ],
    });
    return exception.data as ScheduleExceptionVO;
  });

  async function edit() {
    await page.goto(service.url + '/schedule?date=2026-11-01&editException=true');
    const form = page.getByRole('dialog', { name: '编辑作息例外' });
    await form.waitFor();
    return form;
  }
  async function save() {
    const responsePending = page.waitForResponse(response => response.request().method() === 'PUT'
      && new URL(response.url()).pathname === '/api/schedule/exceptions/' + created.exceptionId, { timeout: 10_000 });
    await page.getByRole('button', { name: '保存例外', exact: true }).click();
    const response = await responsePending;
    if (!response.ok()) throw new Error('保存例外返回 ' + response.status() + ' ' + await response.text());
    return (await response.json()).data as ScheduleExceptionVO;
  }

  let form = await edit();
  const laterOffsetWhenEditing = await form.getByLabel('例外时段 1 结束偏移', { exact: true }).inputValue();
  await form.getByLabel('例外时段 1 具体名称', { exact: true }).fill('只修改名称');
  const renamed = await save();
  form = await edit();
  await form.getByLabel('例外时段 1 结束偏移', { exact: true }).selectOption('-240');
  await form.getByLabel('例外时段 2 开始偏移', { exact: true }).selectOption('-240');
  const earlier = await save();

  await service.setClock('2026-11-02T12:00:00Z');
  await page.goto(service.url + '/schedule?date=2026-11-01');
  await page.getByText('过去的作息例外', { exact: true }).click();
  await page.getByRole('button', { name: '查看有效作息', exact: true }).waitFor();
  const current = await page.evaluate(async () => {
    const dates = ['2026-11-01', '2026-11-02'];
    const results = await Promise.all(dates.map(date => fetch('/api/schedule?date=' + date).then(response => response.json())));
    return results.map(result => ({
      source: result.data.selectedDay.source,
      elapsedMinutes: (Date.parse(result.data.selectedDay.endAt) - Date.parse(result.data.selectedDay.startAt)) / 60_000,
      expiredIds: result.data.exceptions.expired.map(({ exceptionId }: { exceptionId: string }) => exceptionId),
    }));
  });
  const utc = (instant: string) => new Date(instant).toISOString();
  expect(JSON.stringify({
    laterOffsetWhenEditing,
    renamed: [renamed.slots[0].activityName, utc(renamed.slots[0].timeRange.endAt), utc(renamed.slots[1].timeRange.startAt)],
    earlier: [utc(earlier.slots[0].timeRange.endAt), utc(earlier.slots[1].timeRange.startAt)],
    afterBoundary: [current[0].source, current[0].elapsedMinutes, current[0].expiredIds.includes(created.exceptionId)],
    neighbor: [current[1].source, current[1].elapsedMinutes],
    editOldDay: await page.getByRole('button', { name: '编辑作息例外', exact: true }).count(),
  }, null, 2) + '\n').toMatchSnapshot('schedule-dst.json');
});

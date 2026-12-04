import { expect } from '@playwright/test'
import type { ScheduleExceptionVO } from '../src/features/schedule/types/schedule'
import { prepareWorkspace, test } from './isolated-server'

test.use({ initialClock: '2026-10-30T16:00:00Z' });

test('作息例外编辑保留 DST 重复时刻偏移，并可明确切换到第一次出现', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'America/New_York', '00:00')

  const created = await page.evaluate(async () => {
    const setup = await fetch('/api/schedule').then(response => response.json());
    const csrf = document.cookie.split('; ').find(entry => entry.startsWith('XSRF-TOKEN='))?.slice(11) ?? '';
    async function write(path: string, method: string, body: unknown) {
      const response = await fetch(path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(path === '/api/schedule/template' ? { 'X-Planloom-Template-Version': setup.data.template?.version.versionId ?? 'unconfigured' } : {}),
          'X-XSRF-TOKEN': decodeURIComponent(csrf),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(path + ' ' + response.status + ' ' + await response.text());
      return response.json();
    }
    const choice = setup.data.activityTags.find(({ name }: { name: string }) => name === '自由');
    const repeated = { local: '2026-11-01T01:30', offsetMinutes: -300 };
    const context = { activityTagId: choice.activityTagId, fixedOccupied: false };
    await write('/api/schedule/template', 'PUT', {
      baseSlots: [{ startTime: '09:00', endTime: '17:00', ...context }],
      weekdayOverrides: [],
    });
    const exception = await write('/api/schedule/exceptions', 'POST', {
      businessDate: '2026-11-01',
      slots: [
        { start: null, end: repeated, ...context },
        { start: repeated, end: null, ...context },
      ],
    });
    return exception.data as ScheduleExceptionVO;
  });

  const editButton = page.getByRole('button', { name: '调整当日作息', exact: true });
  async function edit() {
    await editButton.click();
    const form = page.getByRole('dialog', { name: '调整当日作息' });
    await form.waitFor();
    return form;
  }
  async function save() {
    const responsePending = page.waitForResponse(response => response.request().method() === 'PUT'
      && new URL(response.url()).pathname === '/api/schedule/exceptions/' + created.exceptionId, { timeout: 10_000 });
    await page.getByRole('button', { name: '保存例外', exact: true }).click();
    const response = await responsePending;
    if (!response.ok()) throw new Error('保存例外返回 ' + response.status() + ' ' + await response.text());
    await page.getByRole('dialog', { name: '调整当日作息' }).waitFor({ state: 'hidden' });
    return (await response.json()).data as ScheduleExceptionVO;
  }

  await page.goto(service.url + '/day/2026-11-01');
  let form = await edit();
  const laterOffsetWhenEditing = await form.getByLabel('例外时段 1 结束偏移', { exact: true }).inputValue();
  const anchors = await form.getByText(/业务日(起点|终点)/).allTextContents();
  await form.getByRole('combobox', { name: '例外时段 1 活动标签', exact: true }).selectOption({ label: '休息' });
  const retagged = await save();
  form = await edit();
  await form.getByLabel('例外时段 1 结束偏移', { exact: true }).selectOption('-240');
  await form.getByLabel('例外时段 2 开始偏移', { exact: true }).selectOption('-240');
  const earlier = await save();

  await service.setClock('2026-11-02T12:00:00Z');
  await page.reload();
  await page.getByRole('complementary', { name: '业务日期时间轴' }).getByText('休息', { exact: true }).waitFor();
  const current = await page.evaluate(async () => {
    const { data } = await fetch('/api/schedule/effective?from=2026-11-01&to=2026-11-02').then(response => response.json());
    return data.days.map((day: { source: string; endAt: string; startAt: string; exceptionId: string | null }) => ({
      source: day.source,
      elapsedMinutes: (Date.parse(day.endAt) - Date.parse(day.startAt)) / 60_000,
      exceptionId: day.exceptionId,
    }));
  });
  const utc = (instant: string) => new Date(instant).toISOString();
  expect(JSON.stringify({
    laterOffsetWhenEditing,
    anchors,
    retagged: [retagged.slots[0].activityTag?.name, utc(retagged.slots[0].timeRange.endAt), utc(retagged.slots[1].timeRange.startAt)],
    earlier: [utc(earlier.slots[0].timeRange.endAt), utc(earlier.slots[1].timeRange.startAt)],
    afterBoundary: [current[0].source, current[0].elapsedMinutes, current[0].exceptionId === created.exceptionId],
    neighbor: [current[1].source, current[1].elapsedMinutes],
    editOldDay: await editButton.count(),
  }, null, 2) + '\n').toMatchSnapshot('schedule-dst.json');
});

import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { completedDate, firstTitle, formalDate, mockFormalDay, secondTitle } from './day-formal-fixture';
import { variantEvidence } from './visual-evidence';

const defaultFormalPath = new URL('../../../frontend-lab/previews/planloom-day-options/planloom-day.html', import.meta.url);
const formalPath = process.env.PLANLOOM_FORMAL_DAY_HTML
  ? pathToFileURL(resolve(process.env.PLANLOOM_FORMAL_DAY_HTML)) : defaultFormalPath;
const businessOrigin = process.env.PLANLOOM_DAY_VISUAL_WEB_URL ?? 'http://127.0.0.1:5173';
const formalApprovedControls = '.live-day-shell-inner > button';
const businessApprovedControls = [
  '.topbar > .topbar-actions > button.connection',
  '.topbar > .topbar-actions > a[href^="/settings"]',
  '.day-plan-header-controls > button',
].join(', ');
const executionTimerControls = '.day-timer-control > button';
const strictPixelmatch = { threshold: 0, includeAA: true };
const deterministicRasterArgs = ['--disable-gpu-rasterization'];
const viewports = [
  { width: 1440, height: 900 }, { width: 900, height: 700 },
  { width: 390, height: 844 }, { width: 320, height: 400 },
];
const displaySettings = { deviceScaleFactor: 2, reducedMotion: 'reduce', colorScheme: 'light', serviceWorkers: 'block',
  locale: 'zh-CN', timezoneId: 'Asia/Shanghai' } as const;

// Playwright 录屏会改变 Chrome 在模糊蒙版边缘的合成路径。
test.use({ ...displaySettings, channel: 'chrome', trace: 'off', launchOptions: { args: deterministicRasterArgs } });
test.skip(process.env.PLANLOOM_ENFORCE_FORMAL_DAY_VISUAL !== '1' && !process.env.PLANLOOM_FORMAL_DAY_HTML,
  '正式 HTML 在独立项目中，设置 PLANLOOM_ENFORCE_FORMAL_DAY_VISUAL=1 运行整页对照');

async function openPages(context: BrowserContext, date = formalDate) {
  const [formal, business] = await Promise.all([context.newPage(), context.newPage()]);
  await formal.addInitScript((value) => {
    sessionStorage.setItem('frontend-lab:planloom-day:view', JSON.stringify({ date: value }));
  }, date);
  const unexpected = await mockFormalDay(business);
  await Promise.all([
    formal.goto(formalPath.href),
    business.goto(new URL('/day/' + date, businessOrigin).href),
  ]);
  const pages = [formal, business];
  await Promise.all(pages.map(async page => {
    await planTitle(page, firstTitle).waitFor();
    await page.getByRole('button', { name: '新增计划项', exact: true }).and(page.locator(':enabled')).waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
  }));
  return { formal, business, pages, unexpected };
}

function planTitle(page: Page, name: string) {
  return page.getByRole('region', { name: '计划项', exact: true }).getByRole('button', { name, exact: true });
}

async function approvedControlAreas(page: Page, selector: string, padding = 0) {
  const timelineRight = await page.getByRole('dialog', { name: '时间轴', exact: true })
    .evaluateAll(elements => elements[0]?.getBoundingClientRect().right ?? 0);
  return page.locator(selector).evaluateAll((elements, { timelineRight, padding }) => elements.flatMap(element => {
    const rect = element.getBoundingClientRect();
    const left = Math.floor(Math.max(0, rect.left - padding, timelineRight) * devicePixelRatio);
    const right = Math.ceil(Math.min(innerWidth, rect.right + padding) * devicePixelRatio);
    const top = Math.floor(Math.max(0, rect.top - padding) * devicePixelRatio);
    const bottom = Math.ceil(Math.min(innerHeight, rect.bottom + padding) * devicePixelRatio);
    return left < right && top < bottom ? [{ left, right, top, bottom }] : [];
  }), { timelineRight, padding });
}

async function screenshot(page: Page) {
  return page.screenshot({ animations: 'disabled', caret: 'hide' });
}

async function pageEnd(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
}

async function openTimeline(page: Page) {
  await page.getByRole('button', { name: '打开时间轴', exact: true }).click();
  await page.getByRole('dialog', { name: '时间轴', exact: true }).waitFor();
  await page.mouse.move(0, 0);
}

async function scrollShortDrawer(page: Page) {
  const note = page.getByRole('dialog').getByRole('textbox', { name: '备注', exact: true });
  const rect = await note.boundingBox();
  if (!rect) throw new Error('未找到短屏抽屉的备注输入区');
  const x = rect.x + rect.width - 3;
  const y = rect.y + rect.height - 3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 112, { steps: 8 });
  await page.mouse.up();
  await page.mouse.move(0, 0);
  return note.evaluate(element => {
    const dialog = element.closest('[role="dialog"]');
    const containers = [dialog, ...(dialog?.querySelectorAll('*') ?? [])];
    const scrollable = containers.find(container => container?.contains(element) && container.scrollHeight > container.clientHeight
      && ['auto', 'scroll'].includes(getComputedStyle(container).overflowY));
    if (!scrollable) return false;
    scrollable.scrollTop = scrollable.scrollHeight;
    return scrollable.scrollTop > 0;
  });
}

async function closeStillUsable(page: Page) {
  const dialog = page.getByRole('dialog');
  const close = dialog.getByRole('button', { name: /^(关闭|收起)详情$/ });
  const closeHit = await close.evaluate(button => {
    const { x, y, width, height } = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  await close.click();
  await dialog.waitFor({ state: 'hidden' });
  return closeHit;
}

for (const viewport of viewports) {
  test.describe(`${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });
    test('正式 HTML 与真实日视图入口的同数据截图一致', async ({ context, browser }, info) => {
      const formalHtmlSHA256 = createHash('sha256').update(await readFile(fileURLToPath(formalPath))).digest('hex');
      const opened: Awaited<ReturnType<typeof openPages>>[] = [];
      const open = async (date?: string, isolated = context) => {
        const pair = await openPages(isolated, date);
        opened.push(pair);
        return pair;
      };
      async function normalizedTimeline(date?: string): Promise<[Buffer, Buffer]> {
        const isolated = await browser.newContext({ ...displaySettings, viewport });
        try {
          const { formal, business } = await open(date, isolated);
          for (const [page, selector] of [[formal, formalApprovedControls], [business, businessApprovedControls]] as const) {
            await openTimeline(page);
            await page.addStyleTag({ content: `${selector} { visibility: hidden !important }` });
          }
          return await Promise.all([screenshot(formal), screenshot(business)]);
        } finally {
          await isolated.close();
        }
      }
      const future = await open();
      const surfaces = await Promise.all(future.pages.map(async page => ({
        url: page.url(),
        ...await planTitle(page, firstTitle).evaluate(button => ({
          dpr: devicePixelRatio,
          zoom: visualViewport?.scale,
          titleFont: getComputedStyle(button).fontFamily,
        })),
      })));
      const environment = info.outputPath('render-environment.json');
      await writeFile(environment, JSON.stringify({ chrome: browser.version(), viewport, chromeArgs: deterministicRasterArgs,
        formalHtmlSHA256, surfaces }, null, 2) + '\n');
      await info.attach('渲染环境', { path: environment, contentType: 'application/json' });
      const screenshots: Record<string, number> = {};
      const overflow: Record<string, number[]> = {};
      const capture = async (state: string, { formal, business, pages }: Awaited<ReturnType<typeof openPages>>,
        { details = false, normalized, region }: {
          details?: boolean; normalized?: [Buffer, Buffer]; region?: { bottom?: number; right?: number };
        } = {}) => {
        await test.step(state, async () => {
          overflow[state] = await Promise.all(pages.map(page => page.evaluate(() =>
            document.documentElement.scrollWidth - document.documentElement.clientWidth)));
          const excludedRegions = details ? [] : (await Promise.all([
            approvedControlAreas(formal, formalApprovedControls),
            approvedControlAreas(business, businessApprovedControls),
            approvedControlAreas(business, executionTimerControls),
          ])).flat();
          const [reference, actual] = await Promise.all(pages.map(screenshot));
          const diff = await variantEvidence(info, state, actual, reference, undefined, {
            pixelmatch: strictPixelmatch, excludedRegions, measureRgb: true,
          });
          screenshots[state] = diff.differingPixelsOutsideExcluded ?? diff.differingPixels;
          if (region) {
            const { bottom } = region;
            const retainedControls = bottom === undefined ? [] : excludedRegions
              .filter(rect => rect.top < bottom)
              .map(rect => ({ ...rect, bottom: Math.min(rect.bottom, bottom) }));
            const retained = await variantEvidence(info, `${state}（对照区域）`, actual, reference, region, {
              pixelmatch: strictPixelmatch, excludedRegions: retainedControls, measureRgb: true,
            });
            screenshots[state] = retained.differingPixelsOutsideExcluded ?? retained.differingPixels;
          } else if (normalized) {
            // 计时按钮在抽屉的模糊蒙版下会影响自身矩形外的颜色。
            const [referenceWithoutControls, actualWithoutControls] = normalized;
            const blurredTimers = await approvedControlAreas(business, executionTimerControls, 16);
            const normalizedDiff = await variantEvidence(info, `${state}（隐藏已批准顶部控件）`, actualWithoutControls,
              referenceWithoutControls, undefined,
              { pixelmatch: strictPixelmatch, measureRgb: true, excludedRegions: blurredTimers });
            screenshots[state] = normalizedDiff.differingPixelsOutsideExcluded ?? normalizedDiff.differingPixels;
          }
        });
      };
      const both = (action: (page: Page) => Promise<unknown>) => Promise.all(future.pages.map(action));

      await capture('默认', future);
      let shortDrawerScrolled: boolean[] | undefined;
      let shortDrawerClose: boolean[] | undefined;
      if (viewport.width >= 720) {
        await both(page => planTitle(page, secondTitle).hover());
        await capture('标题悬停', future);
        await both(async page => {
          await planTitle(page, secondTitle).click();
          await page.mouse.move(0, 0);
        });
        await capture('切换选中', future);
        await both(async page => {
          await page.getByRole('button', { name: '收起详情', exact: true }).click();
          await page.mouse.move(0, 0);
        });
        await capture('收起详情', future);
        await both(pageEnd);
        await capture('计划末尾及跨午夜', future);
      } else if (viewport.width === 390) {
        const normalized = await normalizedTimeline();
        const timeline = await open();
        for (const page of timeline.pages) await openTimeline(page);
        await capture('打开时间轴抽屉', timeline, { normalized });

        const details = await open();
        for (const page of details.pages) {
          await openTimeline(page);
          await page.getByRole('dialog', { name: '时间轴', exact: true }).getByRole('button', { name: new RegExp(secondTitle) }).click();
          await page.getByRole('dialog').getByRole('textbox', { name: '备注', exact: true }).waitFor();
          await page.mouse.move(0, 0);
        }
        await capture('从时间轴选中并打开详情', details, { details: true });
      } else {
        await both(async page => {
          await planTitle(page, firstTitle).click();
          await page.getByRole('dialog').getByRole('textbox', { name: '备注', exact: true }).waitFor();
          await page.mouse.move(0, 0);
        });
        await capture('打开短屏详情', future, { details: true });
        shortDrawerScrolled = await Promise.all(future.pages.map(scrollShortDrawer));
        await capture('短屏滚到备注', future, { details: true });
        shortDrawerClose = await Promise.all(future.pages.map(closeStillUsable));
      }

      if (viewport.width === 1440 || viewport.width === 390) {
        const completed = await open(completedDate);
        // 原定稿仍用于核对完成态。新增作息卡片改变桌面下方及窄屏抽屉背后的列表，完整原图继续存档。
        if (viewport.width === 390) {
          for (const page of completed.pages) await openTimeline(page);
          const right = await completed.business.getByRole('dialog', { name: '时间轴', exact: true }).evaluate(element =>
            Math.floor(element.getBoundingClientRect().right * devicePixelRatio));
          await capture('已完成（时间轴抽屉）', completed, { region: { right } });
        } else {
          const bottom = await completed.business.locator('.day-schedule-card').first().evaluate(element =>
            Math.floor(element.getBoundingClientRect().top * devicePixelRatio));
          await capture('已完成（首个作息卡片上方）', completed, { region: { bottom } });
        }
      }
      const unexpectedRequests = [...new Set(opened.flatMap(({ unexpected }) => unexpected))].sort();
      const result = { screenshots, overflow, ...(shortDrawerScrolled && { shortDrawerScrolled, shortDrawerClose }), unexpectedRequests };
      expect(JSON.stringify(result, null, 2) + '\n').toMatchSnapshot(`day-formal-parity-${viewport.width}.json`);
    });
  });
}

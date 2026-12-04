import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { goalTestSession, withGoalMcp, withGoalMcpClient } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialClock: '2026-11-16T04:00:00Z' })

test('已学完的完整主题从真实业务日起进入复习，原任务继续推进', async ({ page, service }) => {
  const { createTask, data, request, mcp } = await goalTestSession(page, service, '2026-11-16')
  const taskId = await createTask({ name: 'Redis 学习', estimatedMinutes: 90,
    executionScope: '持久化与集群' })
  const path = '/tasks/' + taskId
  const submitted = { taskId, topic: '持久化', content: '学完 RDB 与 AOF，能解释恢复流程。',
    businessDate: '2026-11-16' }
  const incomplete = await request('PUT', path + '/learning-completion', {
    topic: '集群', businessDate: '2026-11-16', actualMinutes: 30,
  }, mcp)
  const future = await request('PUT', path + '/learning-completion', {
    topic: '未来主题', content: '已完成', businessDate: '2026-11-17',
  }, mcp)

  const { items: tags } = await data('GET', '/activity-tags')
  const studyTag = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId
  const activity = await data('POST', '/days/2026-11-16/unplanned-activities', {
    taskId, activityTagId: studyTag, name: '阅读集群资料',
  })
  const segment = await data('POST', '/unplanned-activities/' + activity.unplannedActivityId + '/timer', {
    baseVersion: activity.version,
  })
  await service.setClock('2026-11-16T04:30:00Z')
  await data('POST', '/execution-segments/' + segment.segmentId + '/stop', { baseVersion: segment.version })

  const observed = await withGoalMcp(service.home, async call => {
    const dueBefore = await call('list_due_review_rounds', { date: '2026-11-17' })
    const saved = await call('record_task_learning_completion', submitted)
    const repeated = await call('record_task_learning_completion', submitted)
    const detail = await call('get_task_detail', { taskId })
    const monday = await call('list_due_review_rounds', { date: '2026-11-16' })
    const tuesday = await call('list_due_review_rounds', { date: '2026-11-17' })
    return {
      before: dueBefore.total,
      written: saved.outcome,
      sameSequence: saved.data.reviewSequenceId === repeated.data.reviewSequenceId,
      task: [detail.task.status, detail.started.started, detail.investment.ownActualSeconds],
      readBack: detail.review.sequences.map((sequence: Record<string, unknown>) =>
        [sequence.baseBusinessDate, sequence.learningCompletion]),
      monday: monday.total,
      tuesday: tuesday.items.map((round: Record<string, any>) => [round.task.id === taskId, round.topic,
        round.lockedScope, round.round, round.dueDate, round.reviewSchedulable.result]),
    }
  })

  const webDetail = await data('GET', path)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + path)
  await page.locator('summary').filter({ has: page.getByText('复习', { exact: true }) }).click()
  await page.getByText(submitted.content, { exact: true }).waitFor()
  const webRead = [await page.getByRole('heading', { name: '持久化', exact: true }).textContent(),
    await page.getByText(submitted.content, { exact: true }).textContent()]
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

  expect(JSON.stringify({
    incomplete: [incomplete.status, incomplete.body.code],
    future: [future.status, future.body.code],
    ...observed,
    passDates: webDetail.review.sequences[0].rounds.map((round: { passBusinessDate: string | null }) => round.passBusinessDate),
    webRead, overflow,
  }, null, 2) + '\n').toMatchSnapshot('task-learning-completion.json')
})

test('提前和延期后按实际完成日期继续，并将追加轮次保存到正式计划', async ({ page, service }, info) => {
  const { createTask, data, preview, complete } = await goalTestSession(page, service, '2026-11-16')
  const taskId = await createTask({ name: 'Redis 学习', needsReview: true })
  const taskPath = '/tasks/' + taskId
  const { items: tags } = await data('GET', '/activity-tags')
  const reviewTag = tags.find((tag: { name: string }) => tag.name === '复习').activityTagId as string
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId: reviewTag, fixedOccupied: false }],
    weekdayOverrides: [],
  })
  const learned = await withGoalMcp(service.home, call => call('record_task_learning_completion', {
    taskId, topic: '持久化', content: '完整学习持久化', businessDate: '2026-11-16',
  }))
  const reviewSequenceId = learned.data.reviewSequenceId as string
  const sequencePath = '/review-sequences/' + reviewSequenceId
  const adjusted = await data('PATCH', sequencePath + '/intervals', {
    baseVersion: 0, intervals: [0, 1, 0, 0, 0].map((days, index) => ({ round: index + 1, days })),
  })
  const monday = await withGoalMcp(service.home, call => call('list_due_review_rounds', { date: '2026-11-16' }))
  const delayed = await data('PATCH', sequencePath + '/intervals', {
    baseVersion: adjusted.version, intervals: [{ round: 1, days: 3 }],
  })
  const afterDelay = await withGoalMcp(service.home, call => call('list_due_review_rounds', { date: '2026-11-16' }))

  async function finish(round: number, businessDate: string, baseVersion: number) {
    const activity = await data('POST', '/days/' + businessDate + '/unplanned-activities', {
      taskId, activityTagId: reviewTag, name: '复习持久化', review: { reviewSequenceId, round },
    })
    return data('POST', sequencePath + '/rounds/' + round + '/pass', {
      baseVersion, carrier: { unplannedActivityId: activity.unplannedActivityId },
    })
  }

  await service.setClock('2026-11-20T05:00:00Z')
  const passed = await finish(1, '2026-11-20', delayed.version)
  await withGoalMcp(service.home, call => call('record_task_learning_completion', {
    taskId, content: '完整学习持久化与集群', businessDate: '2026-11-20',
  }))
  const completion = await preview(taskPath, 0)
  const completed = (await complete(taskPath, 0, completion.previewBasis)).body.data
  const afterComplete = (await data('GET', taskPath)).review.sequences.map((sequence: Record<string, any>) =>
    [sequence.learningCompletion?.topic ?? '整项', sequence.baseBusinessDate, sequence.rounds[0].passBusinessDate])

  await service.setClock('2026-11-21T05:00:00Z')
  let progress = passed
  for (const round of [2, 3, 4, 5]) {
    progress = await finish(round, '2026-11-21', progress.version)
  }
  const whole = (await data('GET', taskPath)).review.sequences.find((row: Record<string, any>) =>
    row.learningCompletion?.topic === undefined)
  await data('POST', '/review-sequences/' + whole.reviewSequenceId + '/pause', { baseVersion: whole.version })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + taskPath)
  await page.locator('summary').filter({ has: page.getByText('复习', { exact: true }) }).click()
  const topic = page.locator('section.task-review-sequence').filter({ has: page.getByRole('heading', { name: '持久化' }) })
  await topic.getByRole('button', { name: '追加一轮', exact: true }).click()
  await page.getByRole('spinbutton', { name: '新增轮次间隔（天）' }).fill('2')
  const attempts: unknown[][] = []
  async function dropReply(command: 'append-round' | 'end') {
    await page.route('**/api' + sequencePath + '/' + command, async route => {
      const saved = await route.fetch()
      attempts.push([command, saved.status(), route.request().postDataJSON()])
      await route.abort('connectionreset')
    }, { times: 1 })
  }
  await dropReply('append-round')
  await page.getByRole('button', { name: '保存轮次', exact: true }).click()
  await topic.getByText('第 6 轮', { exact: true }).waitFor()
  const appendRecovery = await topic.getByText(/已读回第 6 轮/).textContent()
  await topic.getByRole('button', { name: '完成核实', exact: true }).click()
  await topic.getByRole('button', { name: '调整剩余间隔', exact: true }).click()
  await page.getByRole('spinbutton', { name: '第 6 轮（天）' }).fill('3')
  await page.getByRole('button', { name: '保存间隔', exact: true }).click()
  await topic.getByText('到期 11月24日 · 间隔 3 天').waitFor()
  await topic.getByText('复习变更历史', { exact: true }).click()
  const historyWeb = await Promise.all(['第 6 轮间隔 — → 2', '第 6 轮间隔 2 → 3'].map(label =>
    topic.getByText(label, { exact: true }).textContent()))
  const history = (await withGoalMcp(service.home, call =>
    call('list_entity_history', { entityType: 'REVIEW_SEQUENCE', entityId: reviewSequenceId }))).items
    .filter((entry: Record<string, any>) => ['APPEND_REVIEW_ROUND', 'UPDATE_REVIEW_SEQUENCE_INTERVALS'].includes(entry.operationType))
    .flatMap((entry: Record<string, any>) => entry.changes.filter((change: Record<string, any>) => change.round === 6)
      .map((change: Record<string, any>) => [entry.operationType, change.field, change.round, change.oldValue, change.newValue]))
  await data('PATCH', sequencePath + '/intervals', {
    baseVersion: progress.version + 2, intervals: [{ round: 6, days: 2 }],
  })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await page.screenshot({ path: info.outputPath('learning-review-390.png'), fullPage: true })

  const businessDate = '2026-11-23'
  await service.setClock('2026-11-22T05:00:00Z')
  const formalMcp = await withGoalMcp(service.home, async call => {
    const due = await call('list_due_review_rounds', { date: businessDate })
    const response = await call('create_day_plan', { businessDate, items: [{
      kind: 'REVIEW', taskId, activityTagId: reviewTag, aiReason: null, review: { reviewSequenceId, round: 6 },
      timeRange: { start: { local: businessDate + 'T09:00' }, end: { local: businessDate + 'T09:20' } },
    }] })
    return { due: due.items.map((row: Record<string, any>) => [row.topic, row.round, row.dueDate]),
      saved: response.outcome }
  })
  const dayPath = '/days/' + businessDate
  const formal = (await data('GET', dayPath)).items[0]
  const planned = (await data('GET', dayPath + '/plan-versions')).items[0].items[0]
  await service.setClock('2026-11-23T05:00:00Z')
  const finished = await finish(6, businessDate, progress.version + 3)

  await page.reload()
  await page.locator('summary').filter({ has: page.getByText('复习', { exact: true }) }).click()
  await topic.getByRole('button', { name: '追加一轮', exact: true }).click()
  await page.getByRole('spinbutton', { name: '新增轮次间隔（天）' }).fill('1')
  await page.getByRole('button', { name: '保存轮次', exact: true }).click()
  await topic.getByText('第 7 轮', { exact: true }).waitFor()
  await topic.getByRole('button', { name: '调整剩余间隔', exact: true }).click()
  await page.getByRole('spinbutton', { name: '第 7 轮（天）' }).fill('4')
  await dropReply('end')
  await page.getByRole('button', { name: '结束复习', exact: true }).click()
  await topic.getByText(/已结束$/).waitFor()
  const endRecovery = await topic.getByText(/已读回复习已结束/).textContent()
  const unsavedInterval = await page.getByRole('spinbutton', { name: '第 7 轮（天）' }).inputValue()
  await topic.getByRole('button', { name: '完成核实', exact: true }).click()

  const afterEnd = (await data('GET', taskPath)).review.sequences.find((sequence: Record<string, any>) =>
    sequence.reviewSequenceId === reviewSequenceId)
  const undone = await data('POST', sequencePath + '/rounds/6/pass/undo', { baseVersion: afterEnd.version })
  const future = await withGoalMcp(service.home, call => call('list_due_review_rounds', { date: '2026-12-01' }))

  expect(JSON.stringify({
    moved: [adjusted.rounds[0].dueDate, monday.total, delayed.rounds[0].dueDate, afterDelay.total],
    actual: [passed.rounds[0].passBusinessDate, passed.rounds[1].dueDate],
    completion: [completion.reviewSequenceWillStart, completed.task.status, completed.reviewSequenceStarted],
    afterComplete: afterComplete.sort(),
    naturallyEnded: progress.status, formalMcp, attempts, appendRecovery, endRecovery, historyWeb, history,
    separateInterval: [unsavedInterval, afterEnd.rounds[6].intervalDays],
    formalWeb: [formal.title, formal.review.topic, formal.review.round, formal.review.dueDate],
    versionHistory: [planned.title, planned.review.topic, planned.review.round, planned.review.dueDate],
    appendedPass: [finished.status, finished.rounds[5].passBusinessDate],
    ended: [afterEnd.status, afterEnd.rounds.length, undone.status, undone.rounds[4].passBusinessDate, future.total],
    overflow,
  }, null, 2) + '\n').toMatchSnapshot('task-learning-rounds.json')
})

test('核对当前复习轮次后保留输入，由用户另行保存', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service, '2026-11-16')
  const taskId = await createTask({ name: 'Redis 学习' })
  const taskPath = '/tasks/' + taskId
  const learned = await data('PUT', taskPath + '/learning-completion', { topic: '持久化',
    content: '学完持久化', businessDate: '2026-11-16' })
  const attempts: unknown[] = []
  let loseCommitted = false;
  await page.route('**/api/review-sequences/' + learned.reviewSequenceId + '/append-round', async route => {
    attempts.push(route.request().postDataJSON())
    if (loseCommitted) {
      await route.fetch();
      await route.abort('connectionreset');
    } else if (attempts.length === 1) await route.abort('connectionreset')
    else await route.continue()
  })
  await page.goto(service.url + taskPath)
  await page.locator('summary').filter({ has: page.getByText('复习', { exact: true }) }).click()
  const topic = page.locator('section.task-review-sequence').filter({ has: page.getByRole('heading', { name: '持久化' }) })
  await topic.getByRole('button', { name: '调整剩余间隔', exact: true }).click()
  const firstInterval = page.getByRole('spinbutton', { name: '第 1 轮（天）', exact: true });
  await firstInterval.fill('8');
  await page.getByRole('link', { name: '任务', exact: true }).click();
  await page.getByRole('link', { name: 'Redis 学习', exact: true }).click();
  const intervalDraft = await firstInterval.inputValue();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await topic.getByRole('button', { name: '调整剩余间隔', exact: true }).click();
  await page.getByRole('button', { name: '追加一轮', exact: true }).click()
  const input = page.getByRole('spinbutton', { name: '新增轮次间隔（天）' })
  const reviewSummary = page.locator('summary').filter({ has: page.getByText('复习', { exact: true }) });
  const returnToTask = async () => {
    await page.goto(service.url + '/');
    await page.goto(service.url + taskPath);
    if (await page.locator('.task-review-panel').getAttribute('open') === null) await reviewSummary.click();
  };
  await input.fill('9')
  await returnToTask();
  const beforeSend = await input.inputValue();
  await page.getByRole('button', { name: '保存轮次', exact: true }).click()
  const observed = await topic.getByText('当前序列仍为提交时的版本。').textContent()
  const retained = await input.inputValue()
  await returnToTask();
  const reopenedUnknown = await input.inputValue();
  const beforeRetry = attempts.length
  await topic.getByRole('button', { name: '保留输入，继续编辑', exact: true }).click();
  loseCommitted = true;
  await page.getByRole('button', { name: '保存轮次', exact: true }).click()
  await topic.getByText(/已读回第 6 轮，间隔 9 天/).waitFor();
  await returnToTask();
  const reopenedMatching = await input.inputValue();
  await topic.getByRole('button', { name: '完成核实', exact: true }).click();
  await returnToTask();
  const cleared = await input.count() === 0;
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const { review } = await data('GET', taskPath)
  const sequence = review.sequences[0]
  expect(JSON.stringify({
    observed, intervalDraft, beforeSend, retained, reopenedUnknown, beforeRetry, reopenedMatching, cleared, overflow, attempts, saved: [sequence.version, sequence.rounds.length, sequence.rounds[5].intervalDays],
  }, null, 2) + '\n').toMatchSnapshot('task-learning-round-retry.json')
})

test('已取消的任务仍能读回相同学习事实', async ({ page, service }) => {
  const { createTask, request, data, mcp } = await goalTestSession(page, service, '2026-11-16')
  const taskId = await createTask({ name: 'Redis 学习' })
  const path = '/tasks/' + taskId
  const submitted = { topic: '持久化', content: '完成持久化主题', businessDate: '2026-11-16' }
  const original = await request('PUT', path + '/learning-completion', submitted, mcp)
  await data('POST', path + '/cancel', { baseVersion: 0 })
  const repeated = await request('PUT', path + '/learning-completion', submitted, mcp)
  const newTopic = await request('PUT', path + '/learning-completion', { ...submitted, topic: '集群' }, mcp)
  const { review } = await data('GET', path)
  expect(JSON.stringify({
    original: original.status, repeated: repeated.status,
    sameSequence: repeated.body.data?.reviewSequenceId === original.body.data?.reviewSequenceId,
    newTopic: [newTopic.status, newTopic.body.code], sequences: review.sequences.length,
  }, null, 2) + '\n').toMatchSnapshot('task-learning-cancelled-readback.json')
})

test.describe('既有整项序列与正式计划升级', () => {
  const previousJar = process.env.PLANLOOM_TEST_PRE_LEARNING_REVIEW_JAR
  test.use({ initialJar: previousJar })
  test.skip(!previousJar, '需要包含 V25 的升级前打包服务')

  test('升级保留历史达标、执行投入及正式计划专注字段', async ({ page, service }) => {
    const { createTask, data, mcp, preview, complete } = await goalTestSession(page, service, '2026-11-16')
    const taskId = await createTask({ name: '旧版数据库课程', needsReview: true })
    const path = '/tasks/' + taskId
    const taskPreview = await preview(path, 0)
    const { reviewSequenceId } = (await complete(path, 0, taskPreview.previewBasis)).body.data
    const review = { reviewSequenceId, round: 1 }
    const { items: tags } = await data('GET', '/activity-tags')
    const activityTagId = tags.find((tag: { name: string }) => tag.name === '复习').activityTagId
    await data('PUT', '/schedule/template', {
      baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
    })

    const businessDate = '2026-11-17'
    const dayPath = '/days/' + businessDate
    await data('POST', dayPath + '/plan', { items: [{
      taskId, activityTagId, review, kind: 'REVIEW', aiReason: '旧版复习安排', workIntent: 'PARTICIPATION',
      timeRange: { start: { local: businessDate + 'T09:00' }, end: { local: businessDate + 'T10:10' } },
      confirmedDelayedRest: { delayMinutes: 20, restMinutes: 10 },
    }] }, mcp)
    await service.setClock('2026-11-17T05:00:00Z')
    const activity = await data('POST', dayPath + '/unplanned-activities', {
      taskId, activityTagId, review, name: '补记旧版复习',
    })
    const activityId = activity.unplannedActivityId
    const segment = await data('POST', '/unplanned-activities/' + activityId + '/timer', { baseVersion: activity.version })
    await service.setClock('2026-11-17T05:20:00Z')
    await data('POST', '/execution-segments/' + segment.segmentId + '/stop', { baseVersion: segment.version })
    await data('POST', '/review-sequences/' + reviewSequenceId + '/rounds/1/pass', {
      baseVersion: 0, carrier: { unplannedActivityId: activityId },
    })

    async function readback() {
      const { review, investment } = await data('GET', path)
      const sequence = review.sequences[0]
      const history = (await data('GET', dayPath + '/plan-versions')).items[0].items[0]
      const { unplannedActivities } = await data('GET', dayPath)
      const recorded = unplannedActivities.find((row: Record<string, unknown>) => row.unplannedActivityId === activityId)
      return {
        sameSequence: sequence.reviewSequenceId === reviewSequenceId,
        roundDates: sequence.rounds.slice(0, 2).map((round: Record<string, unknown>) =>
          [round.intervalDays, round.dueDate, round.passBusinessDate]),
        formal: [history.review.reviewSequenceId === reviewSequenceId, history.review.dueDate, history.workIntent, history.delayedRest.delayMinutes,
          history.delayedRest.restMinutes, history.aiReason],
        unplanned: [recorded.review.reviewSequenceId === reviewSequenceId, recorded.review.round,
          recorded.actualSeconds, investment.ownActualSeconds],
      }
    }

    const before = await readback()
    await service.restartInitialized()
    const after = await readback()
    const learned = await withGoalMcp(service.home, call => call('record_task_learning_completion', {
      taskId, businessDate: '2026-11-15', content: '完整学习旧版数据库课程',
    }))
    const undoPreview = await data('POST', path + '/undo-completion/preview', { baseVersion: 1 })
    await data('POST', path + '/undo-completion', { baseVersion: 1, previewBasis: undoPreview.previewBasis })
    const restored = await data('GET', path)
    const retained = restored.review.sequences[0]

    expect(JSON.stringify({
      beforeEqualsAfter: JSON.stringify(before) === JSON.stringify(after),
      after,
      attached: [learned.data.reviewSequenceId === reviewSequenceId, learned.data.baseBusinessDate,
        learned.data.rounds[0].dueDate, learned.data.rounds[0].passBusinessDate, learned.data.rounds[1].dueDate],
      formalAfterBackfill: (await data('GET', dayPath + '/plan-versions')).items[0].items[0].review.dueDate,
      undo: [undoPreview.reviewSequenceToVoid, restored.task.status,
        restored.review.sequences.length, retained.status, retained.rounds[0].passBusinessDate],
    }, null, 2) + '\n').toMatchSnapshot('task-learning-review-upgrade.json')
  })

  test('未达标的旧首轮补录实际学习日后仍保留正式版本的到期日', async ({ page, service }) => {
    const { createTask, data, mcp, preview, complete } = await goalTestSession(page, service, '2026-11-16')
    const taskId = await createTask({ name: '旧版未达标课程', needsReview: true })
    const taskPath = '/tasks/' + taskId
    const taskPreview = await preview(taskPath, 0)
    const { reviewSequenceId } = (await complete(taskPath, 0, taskPreview.previewBasis)).body.data
    const unchangedId = await createTask({ name: '同日补录的课程', needsReview: true })
    const unchangedPath = '/tasks/' + unchangedId
    const extraTaskId = await createTask({ name: '同一版本中的其他任务' })
    const unchangedPreview = await preview(unchangedPath, 0)
    const unchangedSequence = (await complete(unchangedPath, 0, unchangedPreview.previewBasis)).body.data.reviewSequenceId
    const { items: tags } = await data('GET', '/activity-tags')
    const activityTagId = tags.find((tag: { name: string }) => tag.name === '复习').activityTagId
    await data('PUT', '/schedule/template', {
      baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
    })
    const date = '2026-11-17'
    const dayPath = '/days/' + date
    await data('POST', dayPath + '/plan', { items: [{
      taskId, activityTagId, review: { reviewSequenceId, round: 1 }, kind: 'REVIEW', aiReason: null,
      timeRange: { start: { local: date + 'T09:00' }, end: { local: date + 'T09:20' } },
    }] }, mcp)
    const formalDue = async () => (await data('GET', dayPath + '/plan-versions')).items[0].items[0].review.dueDate
    const before = await formalDue()
    await service.restartInitialized()
    const afterUpgrade = await formalDue()
    await withGoalMcp(service.home, async call => {
      await call('record_task_learning_completion', { taskId, businessDate: '2026-11-15', content: '学完旧课程' })
      await call('record_task_learning_completion', { taskId: unchangedId, businessDate: '2026-11-16', content: '同日学完课程' })
    })
    const afterBackfill = await formalDue()
    const day = await data('GET', dayPath)
    const planItemId = day.items[0].planItemId
    const added = await data('POST', dayPath + '/plan-items', {
      basePlanVersion: day.items[0].planVersion, kind: 'TASK', taskId: extraTaskId, activityTagId,
      timeRange: { start: { local: date + 'T10:00' }, end: { local: date + 'T10:20' } },
    })
    await data('PATCH', '/plan-items/' + planItemId, {
      basePlanVersion: added.planVersion,
      timeRange: { start: { local: date + 'T09:10' }, end: { local: date + 'T09:30' } },
    })
    const subsequentVersions = (await data('GET', dayPath + '/plan-versions')).items
      .map((version: Record<string, any>) => [
        version.versionNo, version.items.find((item: Record<string, any>) => item.planItemId === planItemId).review.dueDate,
        version.changes.map((change: Record<string, any>) => change.kind),
      ])
    const due = await withGoalMcp(service.home, call => call('list_due_review_rounds', { date: '2026-11-16' }))
    const history = (await data('GET', '/history/REVIEW_SEQUENCE/' + unchangedSequence)).items
      .find((entry: Record<string, any>) => entry.operationType === 'RECORD_TASK_LEARNING_COMPLETION')
    expect(JSON.stringify({
      formalDates: [before, afterUpgrade, afterBackfill], subsequentVersions,
      candidate: due.items.map((entry: Record<string, any>) => [entry.reviewSequenceId === reviewSequenceId, entry.dueDate]),
      unchangedBaseHistory: history.changes.map((change: Record<string, any>) => change.field),
    }, null, 2) + '\n').toMatchSnapshot('task-learning-unpassed-upgrade.json')
  })
})

test('学习写入提交后断线时按原任务和主题核实，保持单条事实', async ({ page, service }) => {
  const { createTask } = await goalTestSession(page, service, '2026-11-16')
  const taskId = await createTask({ name: 'Redis 学习' })
  const submitted = { taskId, topic: '  持久化  ', content: '完成持久化主题', businessDate: '2026-11-16' }
  const calls: unknown[][] = []
  const proxy = createServer(async (incoming, outgoing) => {
    try {
      const method = incoming.method
      const body = [Buffer.alloc(0)]
      for await (const chunk of incoming) body.push(chunk)
      const response = await fetch(service.url + incoming.url, {
        method, headers: { Authorization: incoming.headers.authorization!, 'Content-Type': 'application/json' },
        body: method === 'PUT' ? Buffer.concat(body) : undefined,
      })
      const text = await response.text()
      calls.push([method, incoming.url?.replace(taskId, '<原任务>'), response.status])
      if (method === 'PUT') {
        incoming.socket.destroy()
        return
      }
      outgoing.writeHead(response.status, { 'Content-Type': response.headers.get('content-type')! })
      outgoing.end(text)
    } catch {
      outgoing.destroy()
    }
  }).listen(0, '127.0.0.1')
  try {
    await once(proxy, 'listening')
    const home = join(service.userHome, 'review-learning-mcp-fault')
    await mkdir(home)
    await writeFile(join(home, 'config.json'), JSON.stringify({ port: (proxy.address() as AddressInfo).port }))
    await writeFile(join(home, 'mcp-token'), await service.mcpToken(), { mode: 0o600 })
    const fault = await withGoalMcpClient(home, async client => {
      const result = await client.callTool({ name: 'record_task_learning_completion', arguments: submitted })
      const { code, readBack } = result.structuredContent ?? {}
      return { code, readBack }
    })
    const observed = await withGoalMcp(service.home, async call =>
      (await call('get_task_detail', { taskId })).review.sequences.length)
    expect(JSON.stringify({ fault, calls, observed }, null, 2) + '\n').toMatchSnapshot('task-learning-unverified.json')
  } finally {
    await new Promise<void>((resolve, reject) => proxy.close(error => error ? reject(error) : resolve()))
  }
})

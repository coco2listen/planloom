import { DatabaseSync } from 'node:sqlite'
import { openDayExecution } from './day-plan-interactions'
import { expect } from '@playwright/test'
import { goalTestSession, withGoalMcp } from './goal-detail-fixture'
import { test } from './isolated-server'
import type { ReviewSequence } from '../src/features/repetition/types/repetition'
import type { StatsVO } from '../src/features/stats/types/stats'

test.use({ initialClock: '2026-11-16T04:00:00Z' })

test('确认多个实际覆盖范围共用一次投入，失败和撤销保持整组一致', async ({ page, service }, info) => {
  const { createGoal, createTask, data, mcp, request, web } = await goalTestSession(page, service, '2026-11-16')
  const persistence = (await createGoal({ name: '掌握 Redis 持久化' })).goal.goal.goalId as string
  const clustering = (await createGoal({ name: '掌握 Redis 集群' })).goal.goal.goalId as string
  const taskId = await createTask({
    name: 'Redis 学习', executionScope: '持久化和集群',
    attributions: [{ goalId: persistence }, { goalId: clustering }],
  })
  const path = '/tasks/' + taskId
  const learning = { businessDate: '2026-11-16', content: '已学完' }
  const whole = await data('PUT', path + '/learning-completion', learning, mcp)
  const topic = await data('PUT', path + '/learning-completion', { ...learning, topic: '持久化' }, mcp)
  const wholePath = '/review-sequences/' + whole.reviewSequenceId + '/rounds/1/pass'
  const topicPath = '/review-sequences/' + topic.reviewSequenceId + '/rounds/1/pass'
  const { items: tags } = await data('GET', '/activity-tags')
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'REVIEW').activityTagId
  await service.setClock('2026-11-17T05:00:00Z')
  await data('PUT', path + '/learning-completion', { ...learning, businessDate: '2026-11-17', topic: '尚未到期的集群' }, mcp)
  const carrier = await data('POST', '/days/2026-11-17/unplanned-activities', {
    taskId, activityTagId, name: '主动回忆持久化与集群',
    review: { reviewSequenceId: whole.reviewSequenceId, round: 1 },
    timeRange: { start: { local: '2026-11-17T11:00' }, end: { local: '2026-11-17T11:40' } },
  })
  const activityPath = '/unplanned-activities/' + carrier.unplannedActivityId
  const additional = { reviewSequenceId: topic.reviewSequenceId, round: 1, baseVersion: topic.version }
  const body = { carrier: { unplannedActivityId: carrier.unplannedActivityId }, baseVersion: whole.version }
  const coverage = { ...body, additionalCoverage: [additional] }
  const outcomes = async () => (await data('GET', path)).review.sequences.map((sequence: ReviewSequence) => [
    sequence.learningCompletion?.topic ?? '整项', sequence.rounds[0].passBusinessDate, sequence.rounds[1].dueDate,
  ]).sort()
  const denied = await request('POST', wholePath, coverage, mcp)
  const invalid = await request('POST', wholePath, { ...body, additionalCoverage: [{ ...additional, baseVersion: 1 }] })
  const afterInvalid = await outcomes()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/day/2026-11-17')
  await page.getByRole('button', { name: '主动回忆持久化与集群', exact: true }).click()
  await openDayExecution(page)
  await page.getByRole('button', { name: '确认复习达标', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认复习达标' })
  const selector = dialog.getByRole('checkbox', { name: /持久化/ })
  await selector.waitFor()
  const defaultChecked = await selector.isChecked()
  const futureOptions = await dialog.getByRole('checkbox', { name: /尚未到期的集群/ }).count()
  await selector.check()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await dialog.screenshot({ path: info.outputPath('review-coverage-390.png') })
  const confirmationWrites: [number, boolean][] = [];
  await page.route('**/api' + wholePath, async route => {
    const upstream = await route.fetch();
    confirmationWrites.push([upstream.status(), !!route.request().headers()['idempotency-key']]);
    await route.abort('connectionreset');
  }, { times: 1 });
  await dialog.getByRole('button', { name: '确认达标', exact: true }).click();
  const confirmationRead = await dialog.getByText(/当前业务状态已达到本次操作的目的/).textContent();
  await dialog.getByRole('button', { name: '完成核实' }).click();
  await dialog.waitFor({ state: 'hidden' });
  const afterConfirmation = await outcomes()
  const statsQuery = { period: 'DAY', anchor: '2026-11-17' }
  const measure = ({ filter, measures }: Pick<StatsVO, 'filter' | 'measures'>) => ({
    goal: filter.ref?.name ?? null,
    seconds: measures.totalActualSeconds,
    segments: measures.recordedSegmentCount,
  })
  const { statistics, due, history, detail } = await withGoalMcp(service.home, async call => ({
    statistics: {
      global: measure(await call('get_stats', statsQuery) as StatsVO),
      persistence: measure(await call('get_stats', { ...statsQuery, dimension: 'GOAL', filter: persistence }) as StatsVO),
      clustering: measure(await call('get_stats', { ...statsQuery, dimension: 'GOAL', filter: clustering }) as StatsVO),
    },
    due: await call('list_due_review_rounds', { date: '2026-11-17' }),
    history: await call('list_entity_history', { entityType: 'TASK', entityId: taskId }),
    detail: await call('get_task_detail', { taskId }),
  }))
  const confirmation = history.items.find((entry: { operationType: string }) => entry.operationType === 'CONFIRM_REVIEW_PASS')
  const covered = confirmation?.changes.filter((change: { field: string }) => change.field === 'REVIEW_PASS')
  const investments = detail.review.sequences.flatMap((source: ReviewSequence) => source.rounds[0].investments ?? [])
  const deletePreview = await data('POST', activityPath + '/deletion-preview')
  const blocked = await request('POST', activityPath + '/void', { baseVersion: carrier.version })
  const outcome = (result: Awaited<ReturnType<typeof request>>) => [result.status, result.body.code]
  const deleteCarrier = (baseVersion: number, previewBasis: string) =>
    request('DELETE', `${activityPath}?baseVersion=${baseVersion}&previewBasis=${encodeURIComponent(previewBasis)}`)
  const blockedDelete = await deleteCarrier(carrier.version, deletePreview.previewBasis)

  await service.setClock('2026-11-20T05:00:00Z')
  const topicSecond = await data('POST', '/days/2026-11-20/unplanned-activities', {
    taskId, activityTagId, name: '持久化第二轮', review: { reviewSequenceId: topic.reviewSequenceId, round: 2 },
  })
  const secondPath = '/review-sequences/' + topic.reviewSequenceId + '/rounds/2/pass'
  const secondPass = await data('POST', secondPath, {
    baseVersion: topic.version + 1, carrier: { unplannedActivityId: topicSecond.unplannedActivityId },
  })
  const blockedUndo = await request('POST', wholePath + '/undo', { baseVersion: whole.version + 1 })
  const afterBlockedUndo = await outcomes()
  const continuedPass = (await data('GET', path)).review.sequences
    .find((sequence: ReviewSequence) => sequence.reviewSequenceId === topic.reviewSequenceId).rounds[1].passBusinessDate
  await data('POST', secondPath + '/undo', { baseVersion: secondPass.version })

  await page.goto(service.url + '/day/2026-11-17')
  await page.getByRole('button', { name: '主动回忆持久化与集群', exact: true }).click()
  await openDayExecution(page)
  await page.getByRole('button', { name: '撤销达标', exact: true }).click()
  const undoDialog = page.getByRole('dialog', { name: '撤销复习达标' })
  const undoWrites: [number, boolean][] = [];
  await page.route('**/api' + wholePath + '/undo', async route => {
    const upstream = await route.fetch();
    undoWrites.push([upstream.status(), !!route.request().headers()['idempotency-key']]);
    await route.abort('connectionreset');
  }, { times: 1 });
  await undoDialog.getByRole('button', { name: '确认撤销', exact: true }).click();
  const undoRead = await undoDialog.getByText(/当前业务状态已达到本次操作的目的/).textContent();
  await undoDialog.getByRole('button', { name: '完成核实' }).click();
  await undoDialog.waitFor({ state: 'hidden' });
  const afterUndo = await outcomes()
  const otherTopic = await data('PUT', path + '/learning-completion', { ...learning, topic: '集群' }, mcp);
  const detailAfterUndo = await data('GET', path);
  const versionOf = (detail: { review: { sequences: ReviewSequence[] } }, id: string) =>
    detail.review.sequences.find(sequence => sequence.reviewSequenceId === id)!.version;
  await data('POST', wholePath, { ...body, baseVersion: versionOf(detailAfterUndo, whole.reviewSequenceId),
    additionalCoverage: [{ reviewSequenceId: otherTopic.reviewSequenceId, round: 1, baseVersion: otherTopic.version }] });
  const otherCarrier = await data('POST', '/days/2026-11-17/unplanned-activities', {
    taskId, activityTagId, name: '重做集群题', review: { reviewSequenceId: otherTopic.reviewSequenceId, round: 1 },
  });
  await page.reload();
  await page.getByRole('button', { name: '主动回忆持久化与集群', exact: true }).click();
  await openDayExecution(page);
  await page.getByRole('button', { name: '撤销达标', exact: true }).click();
  const replacementWrites: number[] = [];
  const subsequentUndoPages: boolean[] = [];
  await page.route(url => url.pathname === '/api/history/TASK/' + taskId, async route => {
    const url = new URL(route.request().url());
    subsequentUndoPages.push(url.searchParams.has('before'));
    url.searchParams.set('limit', '1');
    await route.fulfill({ response: await page.request.get(url.toString(), { headers: web }) });
  });
  await page.route('**/api' + wholePath + '/undo', async route => {
    replacementWrites.push((await route.fetch()).status());
    await service.setClock('2026-11-20T05:10:00Z');
    const current = await data('GET', path);
    await data('POST', '/review-sequences/' + otherTopic.reviewSequenceId + '/rounds/1/pass', {
      baseVersion: versionOf(current, otherTopic.reviewSequenceId),
      carrier: { unplannedActivityId: otherCarrier.unplannedActivityId },
    });
    await route.abort('connectionreset');
  }, { times: 1 });
  await undoDialog.getByRole('button', { name: '确认撤销', exact: true }).click();
  const replacementRead = await undoDialog.getByText(/当前业务状态已达到|原确认组的撤销记录/).textContent();
  await undoDialog.getByRole('button', { name: '保留输入，继续编辑' }).click();
  await undoDialog.getByRole('button', { name: '取消', exact: true }).click();
  await undoDialog.waitFor({ state: 'hidden' });
  const afterReplacement = await outcomes();
  const unlocked = await data('POST', activityPath + '/deletion-preview')
  const beforeDelete = await data('POST', activityPath + '/void', { baseVersion: carrier.version })
  const deleteReady = await data('POST', activityPath + '/deletion-preview')
  const deleted = await deleteCarrier(beforeDelete.version, deleteReady.previewBasis)
  const relatedSurvives = (await data('GET', '/days/2026-11-20')).unplannedActivities
    .some((activity: { unplannedActivityId: string }) => activity.unplannedActivityId === topicSecond.unplannedActivityId)

  const topicCarrier = await data('POST', '/days/2026-11-17/unplanned-activities', {
    taskId, activityTagId, name: '仅回忆持久化', review: { reviewSequenceId: topic.reviewSequenceId, round: 1 },
  })
  await data('POST', topicPath, { baseVersion: topic.version + 4, carrier: { unplannedActivityId: topicCarrier.unplannedActivityId } })
  const afterTopicOnly = await outcomes()

  expect(JSON.stringify({
    denied: [denied.status, denied.body.code], invalid: [invalid.status, invalid.body.code], afterInvalid,
    confirmed: { writes: confirmationWrites, observation: confirmationRead }, browser: { defaultChecked, futureOptions, overflow },
    afterConfirmation,
    due: due.total, history: covered?.length ?? 0,
    sameCarrier: covered?.every((change: { newValue: { reviewPass: { carrier: { id: string } } } }) =>
      change.newValue.reviewPass.carrier.id === carrier.unplannedActivityId) ?? false,
    statistics,
    sharedInvestments: [investments.length, new Set(investments.map(fact => fact.segmentId)).size],
    deletion: [deletePreview.blockedReasons, unlocked.blockedReasons, unlocked.revokedReviewPassCount],
    blocked: [outcome(blocked), outcome(blockedDelete)],
    laterPass: { blockedUndo: outcome(blockedUndo), afterBlockedUndo, continuedPass, relatedSurvives },
    undone: { writes: undoWrites, observation: undoRead }, afterUndo,
    replacement: { writes: replacementWrites, observation: replacementRead, rounds: afterReplacement, subsequentUndoPages },
    deleted: [deleteReady.deletable, outcome(deleted)], afterTopicOnly,
  }, null, 2) + '\n').toMatchSnapshot('review-coverage.json')
})

test('同一确认中首轮写入后第二轮失败，回滚时段、轮次和历史', async ({ page, service }) => {
  const { createTask, data, mcp, request } = await goalTestSession(page, service, '2026-11-16')
  const taskId = await createTask({ name: '事务日志学习' })
  const path = '/tasks/' + taskId
  const learning = { businessDate: '2026-11-16', content: '已学完' }
  const whole = await data('PUT', path + '/learning-completion', learning, mcp)
  const topic = await data('PUT', path + '/learning-completion', { ...learning, topic: '事务日志' }, mcp)
  const { items: tags } = await data('GET', '/activity-tags')
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'REVIEW').activityTagId
  await service.setClock('2026-11-17T05:00:00Z')
  const date = '2026-11-17'
  const carrier = await data('POST', '/days/' + date + '/unplanned-activities', {
    taskId, activityTagId, name: '主动复习事务日志', review: { reviewSequenceId: whole.reviewSequenceId, round: 1 },
  })
  const activityPath = '/unplanned-activities/' + carrier.unplannedActivityId
  const timer = await data('POST', activityPath + '/timer', { baseVersion: carrier.version })
  await service.setClock('2026-11-17T05:40:00Z')
  const { database } = await service.readWorkspace()
  const installFault = (sql: string) => {
    const sqlite = new DatabaseSync(database.path)
    try { sqlite.exec(sql) } finally { sqlite.close() }
  }
  installFault(`CREATE TRIGGER reject_second_review_pass BEFORE INSERT ON review_pass
    WHEN NEW.review_sequence_id = ${BigInt(topic.reviewSequenceId)} AND EXISTS (
      SELECT 1 FROM review_pass WHERE operation_id = NEW.operation_id AND review_sequence_id = ${BigInt(whole.reviewSequenceId)}
    ) BEGIN SELECT RAISE(ABORT, 'second pass fails after first pass was written'); END;`)
  const passPath = '/review-sequences/' + whole.reviewSequenceId + '/rounds/1/pass'
  const body = {
    baseVersion: whole.version, carrier: { unplannedActivityId: carrier.unplannedActivityId },
    additionalCoverage: [{ reviewSequenceId: topic.reviewSequenceId, round: 1, baseVersion: topic.version }],
    execution: { baseVersion: (await data('GET', '/days/' + date)).unplannedActivities[0].version, stopRunningSegmentId: timer.segmentId },
  }
  const facts = async () => {
    const day = await data('GET', '/days/' + date)
    const activity = day.unplannedActivities[0]
    const { rounds, history } = await withGoalMcp(service.home, async call => ({
      rounds: (await call('get_task_detail', { taskId })).review.sequences.map((sequence: ReviewSequence) =>
        [sequence.learningCompletion?.topic ?? '整项', sequence.version, sequence.rounds[0].passBusinessDate]).sort(),
      history: (await call('list_entity_history', { entityType: 'TASK', entityId: taskId })).items
        .filter((entry: { operationType: string }) => ['CONFIRM_REVIEW_PASS', 'UNDO_REVIEW_PASS'].includes(entry.operationType))
        .map((entry: { operationType: string; changes: { field: string }[] }) =>
          [entry.operationType, entry.changes.filter(change => change.field === 'REVIEW_PASS').length]),
    }))
    return { execution: activity.executionResult ?? null, running: day.runningTimer?.segmentId === timer.segmentId,
      segments: activity.segments.map((segment: { state: string; endedAt: string | null }) => [segment.state, segment.endedAt]),
      rounds, history }
  }
  const before = await facts()
  const failed = await request('POST', passPath, body)
  const afterFailure = await facts()
  installFault('DROP TRIGGER reject_second_review_pass')
  const retried = await request('POST', passPath, body)
  const afterRetry = await facts()
  expect(JSON.stringify({ before, failed: [failed.status, failed.body.code], afterFailure,
    retried: [retried.status, retried.body.code], afterRetry,
  }, null, 2) + '\n').toMatchSnapshot('review-partial-write-rollback.json')
})

test('次日受限可暂缓或排一段，分段轮次按末段实际结束的业务日推进', async ({ page, service }) => {
  const { createTask, data, mcp, request } = await goalTestSession(page, service, '2026-11-16', '04:00')
  const taskId = await createTask({ name: 'Redis 学习', executionScope: '持久化和集群' })
  const path = '/tasks/' + taskId
  const learning = { businessDate: '2026-11-16', content: '已学完' }
  const sequence = await data('PUT', path + '/learning-completion', learning, mcp)
  const deferred = await data('PUT', path + '/learning-completion', { ...learning, topic: '持久化' }, mcp)
  const review = { reviewSequenceId: sequence.reviewSequenceId, round: 1 }
  const confirmPath = '/review-sequences/' + sequence.reviewSequenceId + '/rounds/1/pass'
  const { items: tags } = await data('GET', '/activity-tags')
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'REVIEW').activityTagId
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  })
  const projectPlacement = ({ reviewSequenceId: _, ...placement }: Record<string, any>) => placement
  const preview = (call: Parameters<Parameters<typeof withGoalMcp>[1]>[0], planned: typeof review, required: number, available: number) =>
    call('preview_review_round_placement', {
      ...planned, estimatedRemainingMinutes: required, availableMinutes: available,
    }).then(projectPlacement)
  const place = (call: Parameters<Parameters<typeof withGoalMcp>[1]>[0], businessDate: string, minutes: number) =>
    call('create_day_plan', { businessDate, items: [{
      kind: 'REVIEW', taskId, activityTagId, aiReason: null, review,
      timeRange: { start: { local: businessDate + 'T09:00' }, end: { local: businessDate + 'T09:' + minutes } },
    }] })
  const choices = await withGoalMcp(service.home, async call => {
    const split = await preview(call, review, 70, 40)
    const defer = await preview(call, { reviewSequenceId: deferred.reviewSequenceId, round: 1 }, 70, 40)
    const selected = split.choices.find((choice: { kind: string }) => choice.kind === 'SPLIT')
    return { split, defer: defer.choices.find((choice: { kind: string }) => choice.kind === 'DEFER'),
      applied: (await place(call, split.businessDate, selected.plannedMinutes)).outcome }
  })
  const first = (await data('GET', '/days/2026-11-17')).items[0]
  await service.setClock('2026-11-17T05:00:00Z')
  const firstSegment = await data('POST', '/plan-items/' + first.planItemId + '/execution-segments', {
    baseVersion: 0, timeRange: { start: { local: '2026-11-17T09:00' }, end: { local: '2026-11-17T09:40' } },
  })
  type Investment = { segmentId: string; businessDate: string; startedAt: string; endedAt: string }
  const project = ({ businessDate, startedAt, endedAt }: Investment) => [businessDate, startedAt, endedAt]
  const afterFirst = await withGoalMcp(service.home, async call => {
    const next = await preview(call, review, 30, 40)
    const due = await call('list_due_review_rounds', { date: next.businessDate })
    return {
      next, pending: due.items.map((entry: Record<string, any>) =>
        [entry.topic ?? '整项', entry.round, (entry.investments ?? []).map(project)]).sort(),
      firstSegmentFound: due.items.some((entry: Record<string, any>) =>
        entry.investments?.some((segment: Investment) => segment.segmentId === firstSegment.segmentId)),
      applied: (await place(call, next.businessDate, 30)).outcome,
    }
  })
  const second = (await data('GET', '/days/2026-11-18')).items[0]
  await service.setClock('2026-11-19T19:50:00Z')
  const timer = await data('POST', '/plan-items/' + second.planItemId + '/timer', { baseVersion: 0 })
  await data('PUT', path + '/learning-completion', { ...learning, businessDate: '2026-11-19', topic: '接续日到期' }, mcp)
  await service.setClock('2026-11-19T20:20:00Z')
  const segmentPath = '/execution-segments/' + timer.segmentId
  const stopped = await data('POST', segmentPath + '/stop', { baseVersion: timer.version })
  const early = await request('POST', confirmPath, { baseVersion: sequence.version, carrier: { planItemId: first.planItemId } })
  await page.goto(service.url + '/day/2026-11-18')
  await openDayExecution(page)
  await page.getByText('实际投入（2 段）', { exact: true }).click()
  const history = await page.getByText('实际投入（2 段）', { exact: true }).locator('..').getByRole('listitem').allTextContents()
  await page.getByRole('button', { name: '确认复习达标', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认复习达标' })
  const laterScope = dialog.getByRole('checkbox', { name: /接续日到期/ })
  await laterScope.check()
  const optionsCount = await dialog.getByRole('checkbox').count()
  const correction = (baseVersion: number, endTime: string) => ({
    baseVersion, timeRange: { start: { local: '2026-11-20T03:50' }, end: { local: '2026-11-20T' + endTime } },
  })
  const correctEnd = (baseVersion: number, endTime: string) => data('PATCH', segmentPath, correction(baseVersion, endTime))
  const corrected = await correctEnd(stopped.version, '03:55')
  const confirmAtBrowser = async () => {
    const result = page.waitForResponse(response => response.url().endsWith(confirmPath) && response.request().method() === 'POST')
    await dialog.getByRole('button', { name: '确认达标', exact: true }).click()
    return result
  }
  const rejected = await confirmAtBrowser()
  const warning = await dialog.getByRole('alert').innerText()
  const conflict = { status: rejected.status(), reason: (await rejected.json()).code, warning,
    selectionRetained: await laterScope.isChecked() }
  const restoredEnd = await correctEnd(corrected.version, '04:20')
  await laterScope.uncheck()
  const saved = (await (await confirmAtBrowser()).json()).data
  await dialog.waitFor({ state: 'hidden' })
  const readPlan = async (businessDate: string) => (await data('GET', '/days/' + businessDate + '/plan-versions')).items[0].items
    .map((item: Record<string, any>) => [item.review.reviewSequenceId === sequence.reviewSequenceId, item.review.round, item.review.dueDate])
  const final = await withGoalMcp(service.home, async call => {
    const current = await call('list_due_review_rounds', { date: '2026-11-20' })
    const task = await call('get_task_detail', { taskId })
    const rounds = task.review.sequences.find((row: Record<string, any>) => row.reviewSequenceId === sequence.reviewSequenceId).rounds
    return {
      current: current.items.map((entry: Record<string, any>) => [entry.topic, entry.round]),
      complete: [rounds[0].passBusinessDate, rounds[1].dueDate],
      investments: rounds[0].investments.map(project),
    }
  })
  const reviewDates = await Promise.all(['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'].map(async date => {
    const day = await data('GET', '/days/' + date + '/review')
    return [date, day.summary.totalActualSeconds]
  }))
  const readDates = async () => {
    const task = await data('GET', path)
    const rounds = task.review.sequences.find((row: Record<string, any>) => row.reviewSequenceId === sequence.reviewSequenceId).rounds
    return [rounds[0].passBusinessDate, rounds[1].dueDate]
  }
  const sameDay = await correctEnd(restoredEnd.version, '04:19')
  const crossDay = await request('PATCH', segmentPath, correction(sameDay.version, '03:59'))
  const datesAfterEdit = await readDates()
  const undone = await data('POST', confirmPath + '/undo', { baseVersion: saved.version })
  const afterUndo = await request('PATCH', segmentPath, correction(crossDay.body.data?.version ?? sameDay.version, '03:59'))
  await data('POST', confirmPath, { baseVersion: undone.version, carrier: { planItemId: second.planItemId } })
  const datesAfterReconfirm = await readDates()
  expect(JSON.stringify({
    choices, afterFirst, early: [early.status, early.body.code], history,
    browser: { optionsCount, conflict }, result: saved.rounds[0].passBusinessDate, final, reviewDates,
    formal: [await readPlan('2026-11-17'), await readPlan('2026-11-18')],
    confirmedCorrection: { sameDay: sameDay.endedAt, crossDay: [crossDay.status, crossDay.body.code], datesAfterEdit,
      editAfterUndo: [afterUndo.status, afterUndo.body.data?.endedAt], datesAfterReconfirm },
  }, null, 2) + '\n').toMatchSnapshot('review-split.json')
})

test('达标保护确认前同轮的其他投入，保留确认后新增投入', async ({ page, service }) => {
  const { createTask, data, mcp, request } = await goalTestSession(page, service, '2026-11-16', '04:00')
  const taskId = await createTask({ name: '整理课程' })
  const taskPath = '/tasks/' + taskId
  const sequence = await data('PUT', taskPath + '/learning-completion', { businessDate: '2026-11-16', content: '已学完' }, mcp)
  const review = { reviewSequenceId: sequence.reviewSequenceId, round: 1 }
  const { items: tags } = await data('GET', '/activity-tags')
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'REVIEW').activityTagId
  await service.setClock('2026-11-19T20:30:00Z')
  const range = (start: string, end: string) => ({
    start: { local: '2026-11-20T' + start }, end: { local: '2026-11-20T' + end },
  })
  const dayPath = '/days/2026-11-19'
  const carrier = (name: string, start: string, end: string) => data('POST', dayPath + '/unplanned-activities', {
    name, taskId, activityTagId, review, timeRange: range(start, end),
  })
  const first = await carrier('第一次投入', '03:30', '03:40')
  const second = await carrier('第二次投入', '03:45', '03:55')
  const confirmPath = '/review-sequences/' + sequence.reviewSequenceId + '/rounds/1/pass'
  const confirm = (baseVersion: number, unplannedActivityId: string) => data('POST', confirmPath, {
    baseVersion, carrier: { unplannedActivityId },
  })
  const passed = await confirm(sequence.version, first.unplannedActivityId)
  const day = await data('GET', dayPath)
  const secondSegment = day.unplannedActivities.find((item: { unplannedActivityId: string }) =>
    item.unplannedActivityId === second.unplannedActivityId).segments[0]
  const segmentPath = '/execution-segments/' + secondSegment.segmentId
  const sameDay = await data('PATCH', segmentPath, { baseVersion: secondSegment.version, timeRange: range('03:45', '03:56') })
  const across = await request('PATCH', segmentPath, { baseVersion: sameDay.version, timeRange: range('03:45', '04:05') })
  const dates = ({ rounds }: ReviewSequence) => [rounds[0].passBusinessDate, rounds[1].dueDate]
  const current = (await data('GET', taskPath)).review.sequences[0]
  await service.setClock('2026-11-19T20:31:00Z')
  const newlyRecorded = await request('POST', '/unplanned-activities/' + first.unplannedActivityId + '/execution-segments', {
    timeRange: range('03:57', '04:10'),
  })
  const undone = await data('POST', confirmPath + '/undo', { baseVersion: passed.version })
  const reconfirmed = await confirm(undone.version, first.unplannedActivityId)
  expect(JSON.stringify({ sameDay: sameDay.endedAt, across: [across.status, across.body.code],
    keptDates: dates(current), newlyRecorded: [newlyRecorded.status, newlyRecorded.body.code], reconfirmed: dates(reconfirmed),
  }, null, 2) + '\n').toMatchSnapshot('review-confirmed-other-investment.json')
})

test('两个短主题可以共用一个专注周期', async ({ page, service }) => {
  const { createTask, data, mcp } = await goalTestSession(page, service, '2026-11-16')
  const taskId = await createTask({ name: 'Redis 学习' })
  const { items: tags } = await data('GET', '/activity-tags')
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'REVIEW').activityTagId
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '09:50', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  })
  const businessDate = '2026-11-17'
  const result = await withGoalMcp(service.home, async call => {
    const items = []
    for (const [topic, start, end] of [['持久化', '09:00', '09:30'], ['集群', '09:30', '09:50']]) {
      const saved = await call('record_task_learning_completion', {
        taskId, businessDate: '2026-11-16', topic, content: '已学完',
      })
      items.push({
        kind: 'REVIEW', taskId, activityTagId, aiReason: null,
        review: { reviewSequenceId: saved.data.reviewSequenceId, round: 1 },
        timeRange: { start: { local: businessDate + 'T' + start }, end: { local: businessDate + 'T' + end } },
      })
    }
    return call('create_day_plan', { businessDate, items })
  })
  const plan = await data('GET', '/days/' + businessDate)
  expect(JSON.stringify({
    saved: result.outcome,
    minutes: plan.items.map((item: { plannedMinutes: number }) => item.plannedMinutes),
    topics: plan.items.map((item: { review: { topic: string } }) => item.review.topic),
  }, null, 2) + '\n').toMatchSnapshot('review-focus.json')
})

test.describe('V27 复习升级', () => {
  const previousJar = process.env.PLANLOOM_TEST_PRE_REVIEW_ACTUAL_DATE_JAR
  test.use({ initialJar: previousJar })

  test('保留旧达标的完成日期、正式到期快照及 UTC 时段', async ({ page, service }) => {
    test.skip(!previousJar, '需提供 V27 发布包')
    const { createTask, data, mcp, request } = await goalTestSession(page, service, '2026-11-16', '04:00')
    const taskId = await createTask({ name: '原有课程', executionScope: '材料与练习' })
    const path = '/tasks/' + taskId
    const sequence = await data('PUT', path + '/learning-completion', { businessDate: '2026-11-16', content: '已学完' }, mcp)
    const review = { reviewSequenceId: sequence.reviewSequenceId, round: 1 }
    const { items: tags } = await data('GET', '/activity-tags')
    const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'REVIEW').activityTagId
    await data('PUT', '/schedule/template', {
      baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
    })
    const dayPath = '/days/2026-11-17'
    await data('POST', dayPath + '/plan', { items: [{
      kind: 'REVIEW', taskId, activityTagId, aiReason: null, review,
      timeRange: { start: { local: '2026-11-17T09:00' }, end: { local: '2026-11-17T09:20' } },
    }] }, mcp)
    const { planItemId } = (await data('GET', dayPath)).items[0]
    await service.setClock('2026-11-17T05:00:00Z')
    await data('POST', '/plan-items/' + planItemId + '/execution-segments', {
      baseVersion: 0, timeRange: { start: { local: '2026-11-17T09:00' }, end: { local: '2026-11-17T09:20' } },
    })
    const passPath = '/review-sequences/' + sequence.reviewSequenceId + '/rounds/1/pass'
    const body = { baseVersion: sequence.version, carrier: { planItemId } }
    const key = 'v27-pass'
    await data('POST', passPath, body, undefined, key)
    async function facts() {
      const rounds = (await data('GET', path)).review.sequences[0].rounds
      const { review, timeRange } = (await data('GET', dayPath + '/plan-versions')).items[0].items[0]
      const { actualSegments } = await data('GET', dayPath + '/review')
      return {
        complete: [rounds[0].passBusinessDate, rounds[1].dueDate],
        formal: [review.dueDate, timeRange.startAt, timeRange.endAt],
        actual: actualSegments.map((segment: Record<string, any>) =>
          [segment.businessDate, segment.startedAt, segment.endedAt]),
      }
    }
    const before = await facts()
    await service.restartInitialized()
    const after = await facts()
      const variants = await Promise.all([null, []].map(async additionalCoverage => {
      const repeated = await request('POST', passPath, { ...body, additionalCoverage })
      return [additionalCoverage, [repeated.status, repeated.body.code]]
    }))
    expect(JSON.stringify({ before, after, variants }, null, 2) + '\n').toMatchSnapshot('review-v27-upgrade.json')
  })
})

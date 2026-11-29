import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const isolation = new URL('file:///Users/silas/workspace/frontend-lab/previews/planloom-task-detail/fixture/isolated-service.mjs');
const { isolatedSession } = await import(isolation);
const {read, mcp, web, pid} = await isolatedSession(process.argv[2]);
const require = createRequire(new URL('../app/package.json', isolation));
const {chromium, expect} = require('@playwright/test');
const frontend = process.argv[3];
assert(new URL(frontend).hostname === '127.0.0.1');
assert.equal((await (await fetch(frontend + '/api/health')).json()).data.pid, pid);
const browser = await chromium.launch();
try {
  const name = '隔离验收分步确认 ' + '核对工单及客服渠道和查询条件'.repeat(4);
  const task = await mcp('POST','/tasks',{ name, completionCriteria: '完成标准样本：读回状态', needsReview: true });
  const child = await mcp('POST','/tasks',{ name:'这些子任务保持原状。', parentTaskId:task.taskId });
  const successor = await mcp('POST','/tasks',{ name:'确认影响的后续任务', dependencies:[{dependsOnTaskId:task.taskId}] });
  const state = async id => (await read('/tasks/'+id));
  for(const width of [390,768,1280]) {
    const page = await browser.newPage({viewport:{width,height:780}});
    await page.goto(frontend+'/tasks/'+task.taskId);
    const trigger = page.getByRole('button',{name:'确认任务完成'});
    await trigger.click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByText('完成标准样本：读回状态')).toBeVisible();
    const next = dlg.getByRole('button',{name:'查看影响',exact:true});
    await expect(dlg.getByRole('button',{name:'确认完成',exact:true})).toHaveCount(0);
    await next.click();
    await expect(dlg.getByRole('heading',{name:'本次操作的影响'})).toBeFocused();
    await expect(dlg.getByRole('list',{name:'未完成的子任务'}).getByText('这些子任务保持原状。')).toBeVisible();
    await expect(dlg.getByText(/第 1 轮于/)).toBeVisible();
    assert.equal((await state(task.taskId)).task.status,'TODO');
    assert(await dlg.evaluate(d => d.scrollWidth <= d.clientWidth + 1));
    await dlg.getByRole('button',{name:'上一步'}).click();
    await expect(next).toBeFocused();
    await page.mouse.click(4,4);
    await expect(dlg).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.click();
    await next.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);
    await expect(trigger).toBeFocused();
    if (width === 1280) {
      await trigger.click();
      await next.click();
      const complete = dlg.getByRole('button',{name:'确认完成',exact:true});
      await complete.dblclick({noWaitAfter:true});
      await expect(dlg).toHaveCount(0);
      await expect(page.getByRole('button',{name:'撤销完成'})).toBeFocused({timeout:1800});
      assert.equal((await state(task.taskId)).task.status,'COMPLETED');
      assert.equal((await state(child.taskId)).task.status,'TODO');
      assert.equal((await state(successor.taskId)).predecessors[0].satisfied,true);
      await page.reload();
      await page.getByRole('button',{name:'撤销完成'}).click();
      await next.click();
      await expect(dlg.getByText(/当前序列将作废/)).toBeVisible();
      await expect(dlg.getByText(/依赖重新变为不满足/)).toBeVisible();
      await dlg.getByRole('button',{name:'撤销完成'}).click();
      await expect(dlg).toHaveCount(0);
      await expect(trigger).toBeFocused({timeout:1800});
      assert.equal((await state(task.taskId)).task.status,'TODO');
      assert.equal((await state(successor.taskId)).predecessors[0].satisfied,false);
    }
    await page.close();
    console.log(width+'px 正向步骤、返回、焦点、外点及 Esc 通过');
  }
  console.log('正式隔离后端读回完成、撤销、子任务原状态与后续依赖通过');
  const page = await browser.newPage();
  const next = page.getByRole('dialog').getByRole('button',{name:'查看影响',exact:true});
  const reviewTask = async id => {
    await page.goto(frontend+'/tasks/'+id);
    await page.getByRole('button',{name:'确认任务完成'}).click();
    await next.click();
    return page.getByRole('dialog');
  };
  const confirm = dlg => dlg.getByRole('button',{name:'确认完成',exact:true});
  const stale = await mcp('POST','/tasks',{name:'隔离分步确认冲突'});
  const staleDialog = await reviewTask(stale.taskId);
  await web('POST','/tasks/'+stale.taskId+'/pause',{baseVersion:0});
  await confirm(staleDialog).click();
  await expect(confirm(staleDialog)).toBeDisabled();
  await staleDialog.getByRole('button',{name:'重新读取'}).click();
  await expect(staleDialog).toHaveCount(0);
  assert.equal((await state(stale.taskId)).task.status,'PAUSED');

  const uncertain = await mcp('POST','/tasks',{name:'隔离分步确认读回及重试'});
  const unsureDialog = await reviewTask(uncertain.taskId);
  const sent = [];
  const routeName = '**/api/tasks/'+uncertain.taskId+'/complete';
  await page.route(routeName, async route => {
    sent.push([route.request().headers()['idempotency-key'],route.request().postData()]);
    if (sent.length === 1) {
      const res = await route.fetch();
      assert(res.ok());
      await route.abort();
    } else await route.continue();
  });
  await confirm(unsureDialog).click();
  const retry = unsureDialog.getByRole('button',{name:'按原请求重试'});
  await expect(retry).toBeDisabled();
  await unsureDialog.getByRole('button',{name:'重新读取'}).click();
  await retry.click();
  await expect(unsureDialog).toHaveCount(0);
  assert.equal(sent.length,2);
  assert(sent[0][0]);
  assert.deepEqual(sent[0],sent[1]);
  assert.equal((await state(uncertain.taskId)).task.status,'COMPLETED');
  assert.equal((await state(uncertain.taskId)).task.version,1);
  await page.close();
  console.log('真实 409 读回、在服务器提交后丢失响应、读回启用重试及原请求幂等性通过');

} finally {
  await browser.close();
}

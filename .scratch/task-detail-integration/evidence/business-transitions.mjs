import { chromium } from '../../../web/node_modules/@playwright/test/index.mjs';
import { isolatedSession } from '/Users/silas/workspace/frontend-lab/previews/planloom-task-detail/fixture/isolated-service.mjs';
const api = await isolatedSession(process.argv[2]);
const task = await api.mcp('POST', '/tasks', {name:'隔离验收任务状态切换'});
const path = '/tasks/' + task.taskId;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:390,height:880}});
  await page.goto(api.url + path);
  for (const [label, action] of [['暂停任务','pause'], ['恢复任务','resume'], ['取消任务','cancel'], ['恢复任务','restore'], ['取消任务','cancel'], ['归档任务','archive'], ['取消归档','unarchive']]) {
    const button = page.getByRole('button',{name:label,exact:true});
    await page.getByRole('heading',{name:'隔离验收任务状态切换'}).waitFor();
    if (!await button.isVisible()) await page.getByRole('button',{name:'更多操作',exact:true}).click();
    const [response] = await Promise.all([page.waitForResponse(res=>res.request().method()==='POST' && res.url().endsWith(path+'/'+action)),button.click()]);
    const {task:readback} = await api.read(path);
    await page.reload();
    await page.locator('.task-detail-meta').waitFor();
    console.log(JSON.stringify({action,http:response.status(),status:readback.status,archived:Boolean(readback.archivedAt),ui:await page.locator('.task-detail-meta').innerText()}));
  }
} finally { await browser.close(); }

import { readFile } from 'node:fs/promises';
import { chromium } from '../../../web/node_modules/@playwright/test/index.mjs';
import { isolatedSession } from '/Users/silas/workspace/frontend-lab/previews/planloom-task-detail/fixture/isolated-service.mjs';
const api = await isolatedSession(process.argv[2]);
const {taskId} = JSON.parse(await readFile(new URL('./business-ancillary/results.json',import.meta.url)));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:390,height:880}});
  await page.goto(api.url+'/tasks/'+taskId);
  const history = page.locator('.task-history-panel');
  await history.locator('summary').click();
  const link = history.getByRole('link',{name:'查看当日'});
  console.log(JSON.stringify({text:await history.innerText(), dateLink:await link.getAttribute('href')}));
  await page.screenshot({path:new URL('./business-execution-390.png',import.meta.url).pathname,animations:'disabled'});
  await link.click();
  console.log(new URL(page.url()).pathname);
  await page.goBack();
  await link.waitFor();
  console.log(await page.evaluate(()=>document.activeElement?.textContent));
} finally { await browser.close(); }

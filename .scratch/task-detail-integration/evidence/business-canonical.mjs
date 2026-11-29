import assert from 'node:assert/strict';
import { chromium, expect } from '../../../web/node_modules/@playwright/test/index.mjs';
import { isolatedSession } from '/Users/silas/workspace/frontend-lab/previews/planloom-task-detail/fixture/isolated-service.mjs';

const api = await isolatedSession(process.argv[2]);
const base = process.argv[3] ?? api.url;
assert.deepEqual((await (await fetch(base + '/api/health')).json()).data, await api.read('/health'));
const group = '验收导航 ' + Date.now();
const title = suffix => group + ' ' + suffix;
const goalId = (await api.mcp('POST', '/goals', {name: group})).goal.goal.goalId;
const main = await api.mcp('POST', '/tasks', {name:title('中间任务'), attributions:[{goalId}]});
const sibling = await api.mcp('POST', '/tasks', {name:title('关联任务'), dependencies:[{dependsOnTaskId:main.taskId}], attributions:[{goalId}]});
const removed = await api.mcp('POST', '/tasks', {name:title('删除任务'), attributions:[{goalId}]});
const evidence = {};
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:390,height:720}, reducedMotion:'reduce'});
  const getPath = () => new URL(page.url()).pathname + new URL(page.url()).search;
  const create = async name => {
    const trigger = page.getByText('新建独立任务', {exact:true}).first();
    await trigger.click();
    const dialog = page.getByRole('dialog', {name:'新建独立任务'});
    await dialog.getByRole('textbox',{name:'名称（必填）'}).fill(name);
    await dialog.getByRole('button',{name:'新建',exact:true}).click();
    await dialog.waitFor({state:'hidden'});
    const {items} = await api.read('/tasks?status=ALL&includeArchived=true&includeUnmetPredecessors=true');
    expect(items.map(item=>item.name)).toContain(name);
    return getPath();
  };
  await page.goto(base+'/tasks');
  await expect(page.getByRole('heading',{name:'任务比较表',exact:true})).toBeVisible();
  evidence.defaultCreateReturn = await create(title('比较创建'));
  await page.getByRole('link',{name:'任务管理',exact:true}).last().click();
  await expect.poll(() => new URL(page.url()).searchParams.get('view')).toBe('manage');
  evidence.managementCreateReturn = await create(title('管理创建'));
  await page.getByRole('searchbox',{name:'搜索名称'}).fill(group);
  await page.getByRole('button',{name:'清除筛选',exact:true}).first().click();
  await expect(page.getByRole('heading',{name:'任务管理',exact:true})).toBeVisible();
  assert.equal(new URL(page.url()).searchParams.get('view'),'manage');
  evidence.managementClear = getPath();
  await page.getByRole('link',{name:'任务比较表',exact:true}).click();
  await expect(page.getByRole('heading',{name:'任务比较表',exact:true})).toBeVisible();
  assert.equal(new URL(page.url()).pathname,'/tasks');
  assert.equal(new URL(page.url()).searchParams.has('view'),false);

  const search = page.getByRole('searchbox',{name:'搜索名称'});
  await search.fill(group);
  await page.getByRole('button',{name:'筛选',exact:true}).click();
  const filter = page.getByRole('dialog',{name:'筛选任务'});
  await filter.getByRole('combobox',{name:'目标',exact:true}).selectOption({label:group});
  await filter.getByRole('button',{name:'应用',exact:true}).click();
  await page.getByRole('button',{name:'排序字段：期限'}).click();
  await page.getByRole('menuitemradio',{name:'名称',exact:true}).press('Enter');
  await page.getByRole('button',{name:'排序方向：升序'}).press('Enter');
  const scroller = page.getByRole('region',{name:'任务比较表，可横向滚动'});
  await scroller.evaluate(node => {node.scrollLeft=70});
  const open = async name => {
    await page.getByRole('button',{name,exact:true}).press('Enter');
    await page.getByRole('link',{name:'打开任务详情'}).press('Enter');
  };
  const comparisonPath = getPath();
  const returned = async expectedFocus => {
    await expect.poll(getPath).toBe(comparisonPath);
    assert.equal(new URL(page.url()).pathname,'/tasks');
    await expect(page.getByRole('button',{name:expectedFocus,exact:true})).toBeFocused();
    await expect(search).toHaveValue(group);
    await expect(page.getByRole('button',{name:'移除目标 · '+group})).toBeVisible();
    await expect(page.getByRole('button',{name:'排序字段：名称'})).toBeVisible();
    await expect(page.getByRole('button',{name:'排序方向：降序'})).toBeVisible();
    assert.equal(await scroller.evaluate(node=>node.scrollLeft),70);
    return {path:getPath(), focus:expectedFocus, filter:group, direction:'降序', scrollLeft:70};
  };
  await open(title('中间任务'));
  await expect(page).toHaveURL(new RegExp('/tasks/'+main.taskId+'\\?from=task-table$'));
  await page.getByRole('link',{name:title('关联任务'),exact:true}).click();
  await expect(page).toHaveURL(new RegExp('/tasks/'+sibling.taskId+'\\?from=task-table$'));
  await page.getByRole('link',{name:'返回任务比较表',exact:true}).click();
  evidence.relatedReturn = await returned(title('中间任务'));

  await open(title('删除任务'));
  await page.getByRole('button',{name:'更多操作',exact:true}).press('Enter');
  await page.getByRole('button',{name:'永久删除',exact:true}).press('Enter');
  await page.getByRole('dialog',{name:/^永久删除任务/}).getByRole('button',{name:'永久删除',exact:true}).press('Enter');
  const notice = page.getByRole('status').filter({hasText:'已永久删除'});
  await expect(notice).toContainText(title('删除任务'));
  await expect(page.getByRole('button',{name:title('删除任务'),exact:true})).toHaveCount(0);
  await expect.poll(() => page.locator(':focus').textContent()).toMatch(new RegExp(group + ' (关联任务|中间任务)'));
  const focus = await page.locator(':focus').textContent();
  evidence.deletion = {...await returned(focus), notice:await notice.textContent(), deletedReadBack:(await fetch(api.url+'/api/tasks/'+removed.taskId,{headers:{'Sec-Fetch-Site':'same-origin'}})).status};
  assert.equal(evidence.deletion.deletedReadBack,404);
  await page.screenshot({path:new URL('./business-canonical-return-390.png',import.meta.url).pathname, animations:'disabled'});
} finally {
  console.log(JSON.stringify(evidence,null,2));
  await browser.close();
}

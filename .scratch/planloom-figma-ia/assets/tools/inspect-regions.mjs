import { writeFileSync } from 'node:fs'
import { openDocument, evalJs } from '../../../../docs/design/frontend/tools/headless.mjs'

const [file, out] = process.argv.slice(2)
const graph = await openDocument(file)
const results = await evalJs(graph, `(() => {
  const pages = figma.root.children
  const board = (page, name) => pages.find(p => p.name === page).children.find(b => b.name === page + ' / ' + name)
  const bounds = (root,node) => {
    const b = node.absoluteBoundingBox, r = root.absoluteBoundingBox
    return [b.x - r.x, b.y - r.y, b.width, b.height].map(Math.round)
  }
  const collect = (b, predicate) => b.findAll(predicate).map(n => ({name:n.name, type:n.type, id:n.id, rect:bounds(b,n)}))
  const region = (b, names) => collect(b, n => names.includes(n.name))
  const schedule = board('schedule','变体 / 周模板缺口')
  const band = schedule.findOne(n => n.name === 'Band')
  const interval = [12,13].map(hour => Math.round((hour-4)*band.width/24))
  const segments = band.children.map(n => ({ name:n.name, rect:bounds(band,n) }))
  const gapCovered = segments.filter(n => n.rect[0] < interval[1] && n.rect[0]+n.rect[2] > interval[0])
  const groups = Object.fromEntries(['1440×900','1366×768'].map(size => [size,{
    schedule:region(board('schedule',size),['Week template','Slot table','Schedule preferences','Budget','Manage activity labels','Exceptions']),
    goal:region(board('goal-detail',size),['Change subject','Before','After','Milestones','Phase route','Phases','Tasks']),
    feedback:region(board('day-review',size),['Review feedback facts','Feedback group','Plan group','Execution group']),
    source:region(board('snapshot',size),['Document header','Stale notice','Privacy','Date index','Day/11月12日'])
  }]))
  const states = ['未配置','已配置零预算','周模板缺口','编辑周模板','编辑规划偏好','管理活动标签','保存部分成功']
    .map(name => ({name, groups: region(board('schedule','变体 / '+name),['Slot table','Tag table','Intervals','Field conflict','Budget total','Save result'])}))
  const settings = ['批量安装部分成功','恢复启动方式确认 手动启动','本地路径详情','首次断连 尚无缓存']
    .map(name => ({name, nodes:region(board('settings','变体 / '+name+' / 1366×768'),['Bulk install results','Dialog/恢复为手动启动？','Space path details','No cached data'])}))
  const amounts = ['空状态','有计划尚无执行','目标范围已选'].map(name => {
    const b=board('stats','变体 / '+name), k=b.findOne(n=>n.name==='KPI row')
    return {name,values:k.findAll(n=>n.type==='TEXT' && n.name==='Value').map(n=>n.characters)}
  })
  const placements=pages.map(p=>({page:p.name,roots:p.children.map(b=>({id:b.id,name:b.name,x:b.x,y:b.y,w:b.width,h:b.height}))}))
  const intersections=[]
  for(const {page,roots} of placements) for(let i=0;i<roots.length;i++) for(const b of roots.slice(i+1)){
    const a=roots[i]
    if(Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>1 && Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>1)intersections.push([page,a.name,b.name])
  }
  return {groups,states,settings,amounts,gap:{interval,segments,covering:gapCovered},intersections,placements}
})()`)
writeFileSync(out, JSON.stringify(results, null, 2))

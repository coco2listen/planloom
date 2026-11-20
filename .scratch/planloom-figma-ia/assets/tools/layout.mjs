import {openDocument,evalJs} from '../../../../docs/design/frontend/tools/headless.mjs'
import {writeFileSync} from 'node:fs'
let [file,out,scope]=process.argv.slice(2);let g=await openDocument(file)
let rows=await evalJs(g,`figma.root.children.filter(p=>p.name!=="Components" && (!${JSON.stringify(scope??'')} || p.name===${JSON.stringify(scope??'')})).flatMap(p=>p.children.map(b=>{
 const r=b.absoluteBoundingBox, x0=r.x, y0=r.y, w=r.width, h=r.height;
 const pos=n=>{let z=n.absoluteBoundingBox;return [Math.round(z.x-x0),Math.round(z.y-y0),Math.round(z.width),Math.round(z.height)]};
 const visible=n=>{for(let a=n;a&&a.id!==b.id;a=a.parent)if(a.visible===false)return false;return true};
 const texts=b.findAll(n=>n.type==="TEXT" && n.characters.trim() && visible(n));
 const overlay=b.findAll(n=>["Dialog/","Drawer/","Popover/"].some(s=>n.name.startsWith(s)) && visible(n)).map(n=>({name:n.name,rect:pos(n)}));
 const overflow=texts.filter(n=>{let [x,y,nw,nh]=pos(n);return y<h && y+nh>0 && (x< -1 || x+nw>w+1)}).map(n=>[n.characters,pos(n)]);
 const actions=texts.filter(n=>/^(记录计划外活动|新增计划项|编辑星期|修改启动方式|Codex MCP|确认恢复|确认执行|发布草稿|确认今日复盘|修改日界与时区|修正结束时刻|确认并发布|确认发布|刷新状态|完成标准|总实际投入|已确认|未配置|0 小时|查看执行详情|查看反馈详情)$/.test(n.characters)).map(n=>[n.characters,pos(n)]);
 return {page:p.name,name:b.name,id:b.id,size:[w,h],overlay,overflow,actions};
}))`)
writeFileSync(out,JSON.stringify(rows,null,2))

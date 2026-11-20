import {openDocument,evalJs} from '../../../../docs/design/frontend/tools/headless.mjs'
import {writeFileSync} from 'node:fs'
let [file,out]=process.argv.slice(2)
let g=await openDocument(file)
let pages=await evalJs(g,`figma.root.children.map(p=>({id:p.id,name:p.name,boards:p.children.map(n=>({id:n.id,name:n.name,type:n.type,width:n.width,height:n.height,sections:n.children.map(q=>q.name)}))}))`)
writeFileSync(out,JSON.stringify({file,pages},null,2))

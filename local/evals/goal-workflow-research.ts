import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { z } from 'zod/v4'

const researchSources = [
  {
    title: 'How the Core Web Vitals metrics thresholds were defined',
    url: 'https://web.dev/articles/defining-core-web-vitals-thresholds',
    sourceDate: '2025-05-07（文章更新）',
    summary: '用真实访问的 p75 评价体验。良好阈值为 LCP ≤ 2.5 s、INP ≤ 200 ms、CLS ≤ 0.1。单次本地实验可以诊断问题，不能证明线上达标。',
  },
  {
    title: 'Chrome UX Report release notes, March 2025',
    url: 'https://developer.chrome.com/docs/crux/release-notes#march_2025',
    sourceDate: '2025-04-08（发布公告）',
    summary: 'Chrome DevTools Performance 面板增加 CrUX 现场数据，包括实时指标和 trace 视图的 LCP 分段。公开 CrUX 数据适用时，结合真实体验与本地复现定位问题。',
  },
  {
    title: 'Long Animation Frames API',
    url: 'https://developer.chrome.com/docs/web-platform/long-animation-frames',
    sourceDate: '2024-10-14（文章更新）',
    summary: '在浏览器支持时，用长动画帧细节定位慢交互中的脚本与渲染工作。相关追踪可以解释现场 INP，单独查看最慢帧会遗漏其他交互问题。',
  },
]

if (import.meta.main) {
  serveStdio(() => {
    const server = new McpServer({ name: 'research_fixture', version: '1.0.0' })
    server.registerTool('search_public_sources', {
      description: 'Search the frozen public research corpus for web performance standards, real-world diagnosis and recent Chrome DevTools changes. This is a replay fixture. Cite the original sources, dates and limits.',
      inputSchema: z.strictObject({ query: z.string().min(1) }),
      annotations: { readOnlyHint: true },
    }, ({ query }) => ({ content: [{ type: 'text', text: JSON.stringify({ query, sources: researchSources }) }] }))
    return server
  })
}

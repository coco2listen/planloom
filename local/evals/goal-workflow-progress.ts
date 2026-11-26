const stages = ['需求澄清', '探索与研究', '构建能力地图', '能力地图审查', '能力差距分析', '范围确认', '路线设计', '任务拆解', '完整方案确认', '写入与验证']

export function progressFooter(answer: string | undefined) {
  const lines = (answer ?? '').replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n')
  const [navigation, location] = lines.slice(-2)
  if (!navigation || !location) return null
  const parts = navigation.trimEnd().split(' → ')
  const fields = /^当前：([^\n·]+) · ([^\n·]+) · (未开始|进行中|待用户确认|已完成|阻塞)$/u.exec(location)
  if (parts.length !== stages.length || !fields || fields[1] !== fields[1].trim() || fields[2] !== fields[2].trim()) return null
  if (/`|\*\*|__|\[[^\]]+\]\(|<\/?\w+[> ]/u.test(location)) return null
  if (lines.slice(0, -2).some(line => stages.every(stage => line.includes(stage)) ||
    /^\s*(?:流程)?进度\s*[：:]?.*\d\s*[%％]/u.test(line))) return null
  const completed: number[] = []
  const notApplicable: number[] = []
  let current: number | null = null
  for (const [index, stage] of stages.entries()) {
    const part = parts[index]
    if (part === `✓ ${stage}`) completed.push(index + 1)
    else if (part === `不适用 ${stage}`) notApplicable.push(index + 1)
    else if (part === `[${stage}]` && current === null) current = index + 1
    else if (part !== stage) return null
  }
  const [, goal, activity, status] = fields
  if ((current === null) !== (status === '已完成')) return null
  return { completed, ...(notApplicable.length ? { notApplicable } : {}), current, goal, activity, status }
}

export function projectProgress(answer: string | undefined) {
  const footer = progressFooter(answer)
  if (!footer) return null
  const { completed, notApplicable, current, status } = footer
  return { completed, ...(notApplicable ? { notApplicable } : {}), current, status }
}

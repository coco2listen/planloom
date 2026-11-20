"""从最终文字检测导出的画板记录复核逐页决定，输出原节点名、坐标、文本与是否进入首屏。"""
from pathlib import Path
import json
import re

assets = Path(__file__).resolve().parents[1]
# 每页列出删除后应消失的原文、核心证据及展示补充内容或状态的画板。
cases = {
    'day-plan': ('不改变正式计划', '记录计划外活动', '执行反馈详情展开', '执行位置'),
    'day-draft': ('来自 AI 更新 · 11月16日 22:35', '逐项安排理由', '未安排的任务展开', '未安排的任务'),
    'day-review': ('计划内与计划外之和', '修正执行反馈', '修正执行反馈', '执行位置'),
    'day-versions': ('每次保存计划改动都会生成新版', '各版与上一版比较', '展开第 2 版完整内容', '11:00–11:50'),
    'goal-detail': ('已达成 1 / 共 3', '记录成果证明', '目标属性展开与影响提示', '2027-04-30'),
    'goal-list': ('这里查看', '创建目标请前往', '搜索无结果', '移除状态筛选'),
    'task-detail': ('预计 6 小时', '资料与执行步骤', '任务属性展开', '预计耗时'),
    'task-list': ('目标归属、子任务与依赖由', '新建独立任务', '搜索无结果', '清除搜索'),
    'rules': ('在 Goal Planning 或 Plan Tomorrow', '更多操作', '新规则提议 确认后已失效', '新规则提议已失效'),
    'stats': ('计划内 16 小时 40 分', '比预计少', '目标范围已选', '不受范围筛选影响'),
    'schedule': ('作息只在 Web 修改', '编辑周模板', '编辑周模板', '添加时段'),
    'settings': ('当前配置自 11月10日 生效', '查看配置历史', '恢复启动方式确认 手动启动', '确认恢复'),
    'setup': ('不会覆盖已有资料', '确认创建', '已有规划空间无法读取', '更换位置'),
    'snapshot': ('快照生成后不会再更新', '只反映生成时已保存的事实', '不包含备注与反馈', '任务和目标名称'),
}


def read(folder, board):
    slug = re.sub(r'[\s/\\:]+', '_', board)
    file = assets / 'review' / folder / (slug + '.texts.json')
    if not file.exists():
        return None
    return json.loads(file.read_text())


def observations(nodes, text, height):
    return [dict(layer=n['name'], text=n['text'], x=n['x'], y=n['y'], first_screen=0 <= n['y'] < height)
            for n in nodes if text in n['text']]


rows = []
for page, (removed, core, state, detail) in cases.items():
    for width, height in [(1440, 900), (1366, 768)]:
        size = f'{width}×{height}'
        default = f'{page} / {size}'
        key = f'{page} / 变体 / {state}'
        nodes = read('candidate', default)
        old = read('ticket57', default)
        formal = read('formal', default)
        variant = (read('candidate', key + ' / ' + size) or read('narrow-candidate', key)) if width == 1366 else (read('wide-candidate', key) or read('candidate', key))
        if variant is None:
            raise ValueError((key, size))
        rows.append(dict(page=page, size=size, old_label=removed, formal_occurrences=len(observations(formal or [], removed, height)),
                         ticket57_occurrences=len(observations(old or [], removed, height)),
                         candidate_occurrences=observations(nodes, removed, height),
                         default_evidence=observations(nodes, core, height),
                         state_board=key, state_evidence=observations(variant, detail, height)))
out = assets / 'gates/rendered-observations.json'
out.write_text(json.dumps(rows, ensure_ascii=False, indent=2))
for row in rows:
    if row['candidate_occurrences'] or not row['default_evidence'] or not row['state_evidence']:
        print(row['page'], row['size'], row['candidate_occurrences'], row['default_evidence'], row['state_evidence'])
print('双视口对照', len(rows))

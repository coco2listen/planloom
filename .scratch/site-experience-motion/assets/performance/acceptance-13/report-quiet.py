#!/usr/bin/env python3
"""Create the per-group acceptance table from frozen, paired and final summaries."""
import json
import sys
from pathlib import Path

from compare import inspect_group, middle

root = Path(__file__).parent
folder = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'quiet'
original = json.loads((root.parent / 'before-summary.json').read_text())
quiet = json.loads((root / 'quiet' / 'before-summary.json').read_text())
after = json.loads((folder / 'after-summary.json').read_text())
cadences = json.loads((folder / 'after-cadence.json').read_text())


def value(metric):
    return '·' if metric is None else str(round(metric, 3))


def pairs(group, key):
    before, after = (group[side].get(key) for side in ('before', 'after'))
    return f'{value(before)} → {value(after)}'


def metrics(group, side, names):
    return '/'.join(value(group[side].get(name)) for name in names)


print('| 场景及节流 | 前态来源 | 样本 | 流水线 p50 / p95（ms） | 掉帧数 / 比例（%） | 部分呈现数 / 比例（%） | 输入 p95 等待 / 处理 / 呈现 / 总时长（ms） | 长任务数 / 最长（ms） | 意外偏移 |')
print('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
for key, baseline in original.items():
    chosen = quiet.get(key, baseline)
    if key not in after:
        print(f'| {key} | — | 0 | 待重采 | — | — | — | — | — |')
        continue
    group = inspect_group(chosen, after[key])
    b, a = group['before'], group['after']
    paired = '本轮配对' if key in quiet else '第三步冻结'
    active = metrics(group, 'before', ('frameP50Ms', 'frameP95Ms')) + ' → ' + metrics(group, 'after', ('frameP50Ms', 'frameP95Ms'))
    drops = metrics(group, 'before', ('dropped', 'droppedPct')) + ' → ' + metrics(group, 'after', ('dropped', 'droppedPct'))
    partial = metrics(group, 'before', ('partial', 'partialPct')) + ' → ' + metrics(group, 'after', ('partial', 'partialPct'))
    fields = tuple('input_' + name + '_p95' for name in ('delayMs', 'processingMs', 'presentationMs', 'totalMs'))
    inputs = metrics(group, 'before', fields) + ' → ' + metrics(group, 'after', fields)
    long = metrics(group, 'before', ('longTaskCount', 'longTaskMaxMs')) + ' → ' + metrics(group, 'after', ('longTaskCount', 'longTaskMaxMs'))
    shift = pairs(group, 'layoutShiftWithoutRecentInput')
    numbers = '/'.join(map(str, group['sampleCounts']))
    print(f'| {key} | {paired} | {numbers} | {active} | {drops} | {partial} | {inputs} | {long} | {shift} |')

print()
print('| 场景及节流 | 样式次数 / 耗时 | 布局次数 / 耗时 | 绘制次数 / 耗时 |')
print('| --- | --- | --- | --- |')
for key in sorted(original.keys() & after.keys()):
    group = inspect_group(quiet.get(key, original[key]), after[key])
    rows = []
    for kind in ('recalculateStyle', 'layout', 'paint'):
        fields = (kind + 'Count', kind + 'Ms')
        rows.append(' → '.join(metrics(group, side, fields) for side in ('before', 'after')))
    print(f'| {key} | ' + ' | '.join(rows) + ' |')

print()
print('| 作息常速步骤 | 相邻 DrawFrame 间隔 p95（各次中位数，ms） | 完全掉帧最长连续数 | 脚本内同步布局（各次最大） |')
print('| --- | --- | --- | --- |')
schedule = [data for name, data in cadences.items() if name.startswith('schedule-motion-1x-') and 'error' not in data]
for step in schedule[0] if schedule else ():
    scopes = [data[step] for data in schedule if step in data]
    interval = middle([scope['consecutiveDrawIntervalMs']['p95'] for scope in scopes])
    print(f'| {step} | {value(interval)} | '
          f"{max(scope['maxConsecutiveFullyDroppedScheduledFrames'] for scope in scopes)} | "
          f"{max(scope['synchronousLayoutsInScript']['count'] for scope in scopes)} |")

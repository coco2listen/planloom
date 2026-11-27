#!/usr/bin/env python3
"""Compare two CDP summaries while retaining matched common steps and every sample's metrics."""

import argparse
import json
from collections import Counter
from pathlib import Path
from statistics import median


def middle(values):
    measured = [value for value in values if value is not None]
    return round(median(measured), 6) if measured else None


def percentile(values, fraction=0.95):
    values = sorted(values)
    if not values:
        return None
    order = (len(values) - 1) * fraction
    lower = int(order)
    upper = min(len(values) - 1, lower + 1)
    return round(values[lower] + (values[upper] - values[lower]) * (order - lower), 3)


def samples(group):
    return [run for run in group.get('runs', []) if not run.get('gap')
            and not run['sample'].get('error') and not run['sample'].get('dataLossOccurred')]


def medians(group):
    return {key: value['median'] for key, value in group['medians'].items()}


def same_environment(left, right):
    keys = ('browser', 'settings', 'seed', 'categories', 'screenshots', 'networkThrottle')
    return [key for key in keys if left['sample'].get(key) != right['sample'].get(key)]


def browser_modes(group):
    # 历史采集配置固定打开前台窗口，样本尚无 browserMode 字段。
    return {run['sample'].get('browserMode', 'headed') for run in group['runs']}


def change(before, after):
    if before is None or after is None:
        return None
    return round(after - before, 6)


def relative_regression(before, after):
    return before is not None and after is not None and after > 1.1 * before and after - before > 4


def inspect_step(runs, name):
    rows = [run['steps'][name] for run in runs if name in run['steps']]
    if not rows:
        return None
    count = len(rows)
    frame_p95 = [row['frames']['presentedPipelineMs']['p95'] for row in rows]
    return {
        'runs': count,
        'presentedFrames': sum(row['frames']['presentedPipelineMs']['count'] for row in rows),
        'pipelineP50Ms': middle([row['frames']['presentedPipelineMs']['p50'] for row in rows]),
        'pipelineP95Ms': middle(frame_p95),
        'p95ByRun': frame_p95,
        'dropPct': middle([row['frames']['droppedPct'] for row in rows]),
        'droppedByRun': [row['frames']['dropped'] for row in rows],
        'maxDropRun': max(row['frames']['maxConsecutiveDropsOnLayerSource'] for row in rows),
        'partialPct': middle([row['frames']['partialPct'] for row in rows]),
        'observedMs': middle([row['untilObservedMs'] for row in rows]),
        'observedP95Ms': percentile([row['untilObservedMs'] for row in rows]),
        'inputP95': {field: percentile([event[field] for row in rows for event in row['inputs']])
                     for field in ('delayMs', 'processingMs', 'presentationMs', 'totalMs')},
    }


def inspect_group(before, after):
    a, b = samples(before), samples(after)
    by_run = {run['sample']['run']: run for run in a}
    mismatches = {run['sample']['run']: mismatch for run in b if
                  run['sample']['run'] in by_run and
                  (mismatch := same_environment(by_run[run['sample']['run']], run))}
    a_steps = {step for run in a for step in run['steps']}
    b_steps = {step for run in b for step in run['steps']}
    left, right = medians(before), medians(after)
    flags = []
    if relative_regression(left.get('frameP95Ms'), right.get('frameP95Ms')):
        flags.append('scenario-frame-p95')
    if (change(left.get('droppedPct'), right.get('droppedPct')) or 0) >= 2:
        flags.append('scenario-drop-rate')
    if (change(left.get('layoutShiftWithoutRecentInput'), right.get('layoutShiftWithoutRecentInput')) or 0) > 0:
        flags.append('scenario-unexpected-layout-shift')
    observed = {}
    for name in sorted(a_steps | b_steps):
        l, r = inspect_step(a, name), inspect_step(b, name)
        signals = []
        if l and r:
            if relative_regression(l['pipelineP95Ms'], r['pipelineP95Ms']):
                signals.append('step-frame-p95')
            if (change(l['dropPct'], r['dropPct']) or 0) >= 2:
                signals.append('step-drop-rate')
        observed[name] = {'before': l, 'after': r, 'comparisonSignals': signals}
    intervals = []
    for runs in (a, b):
        merged = Counter()
        for run in runs:
            merged.update(run['rendererBeginFrameIntervalMs'])
        intervals.append(merged)
    return {
        'sampleCounts': [len(a), len(b)],
        'beginFrameIntervalsMs': intervals,
        'environmentMismatches': mismatches,
        'instrumentationGaps': [[(run['sample']['run'], run.get('gap') or run.get('gaps'))
                                 for run in group['runs'] if run.get('gap') or run.get('gaps')]
                                for group in (before, after)],
        'before': left, 'after': right,
        'delta': {key: change(left[key], right[key]) for key in sorted(left.keys() & right.keys())},
        'scenarioSignals': flags,
        'steps': observed,
        'beforeObservations': [run['sample'].get('observation') for run in a],
        'afterObservations': [run['sample'].get('observation') for run in b],
    }


def pilot_issues(before, after, before_cadence, after_cadence):
    expected_group = 'narrow-date-filter 1x'
    expected_steps = {'previous-day', 'next-day', 'goals-navigation', 'goal-filter-open', 'goal-filter-apply'}
    expected_boundaries = {'initial', 'previousDay', 'nextDay', 'goalList', 'filterBefore', 'appliedFilter', 'filteredList'}
    issues = []
    pair = []
    for side, summary, cadence in (('before', before, before_cadence), ('after', after, after_cadence)):
        if set(summary) != {expected_group} or len(summary[expected_group]['runs']) != 1:
            issues.append(f'{side}: 应有一份窄屏切日与筛选的常速实测样本')
            continue
        run, = summary[expected_group]['runs']
        sample = run['sample']
        if run.get('gap') or run.get('gaps') or sample.get('error') or sample['dataLossOccurred']:
            issues.append(f'{side}: 轨迹不完整 {run.get("gap") or run.get("gaps") or sample.get("error") or "CDP trace data loss"}')
        if set(run.get('steps', {})) != expected_steps:
            issues.append(f'{side}: 缺少完整的正常站内操作分段')
        actual = (sample.get('observation') or {}).get('boundaries', {})
        if set(actual) != expected_boundaries or not all(actual.values()):
            issues.append(f'{side}: DOM 观测缺少实际起止状态')
        frame_counts = cadence.get(run['trace'], {}).get('scenario', {}).get('uniqueScheduledFrameClassifications', {})
        if not (frame_counts.get('presented', 0) or frame_counts.get('partial', 0)):
            issues.append(f'{side}: 无法按计划帧归并出页面呈现')
        pair.append((run, actual))
    if len(pair) == 2:
        (before_run, before_dom), (after_run, after_dom) = pair
        if differences := same_environment(before_run, after_run):
            issues.append('两端采集条件不一致：' + '、'.join(differences))
        if before_dom != after_dom:
            issues.append('两端实际 DOM 起止状态不一致')
    return issues


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    parser.add_argument('--pilot', nargs=2, type=Path, metavar=('BEFORE_CADENCE', 'AFTER_CADENCE'))
    args = parser.parse_args()
    before = json.loads(args.before.read_text())
    after = json.loads(args.after.read_text())
    common = sorted(before.keys() & after.keys())
    modes = {mode for key in common for side in (before, after) for mode in browser_modes(side[key])}
    if len(modes) > 1:
        parser.error('两端必须分别使用同一种浏览器模式采集，当前含 ' + '、'.join(sorted(modes)))
    comparison = {key: inspect_group(before[key], after[key]) for key in common}
    if args.pilot:
        issues = pilot_issues(before, after, *(json.loads(path.read_text()) for path in args.pilot))
        print(json.dumps({'comparable': not issues, 'browserMode': next(iter(modes), None), 'issues': issues,
                          'comparison': comparison}, indent=2, ensure_ascii=False))
        raise SystemExit(1 if issues else 0)
    print(json.dumps(comparison, indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()

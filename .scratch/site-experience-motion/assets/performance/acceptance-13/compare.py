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
    return [key for key in keys if json.dumps(left['sample'].get(key), sort_keys=True)
            != json.dumps(right['sample'].get(key), sort_keys=True)]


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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    args = parser.parse_args()
    before = json.loads(args.before.read_text())
    after = json.loads(args.after.read_text())
    print(json.dumps({key: inspect_group(before[key], after[key]) for key in sorted(before.keys() & after.keys())},
                     indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()

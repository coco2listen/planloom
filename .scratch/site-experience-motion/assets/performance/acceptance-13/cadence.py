#!/usr/bin/env python3
"""Supplement presentation-pipeline latency with scheduled-frame cadence and diagnostic task attribution."""

import argparse
import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path

from compare import percentile


def inspect(path, action_window=False):
    with gzip.open(path, 'rt') as stream:
        events = json.load(stream)['traceEvents']
    marks = {event['name'].removeprefix('planloom:'): (event['ts'], event['pid'], event['tid'])
             for event in events if event['name'].startswith('planloom:')}
    if not {'scenario:start', 'scenario:stable'} <= marks.keys():
        return {'error': 'scenario marks missing'}
    start = marks['scenario:start'][0]
    end = marks['scenario:stable'][0]
    threads = {(pid, tid) for _, pid, tid in marks.values()}
    renderers = {pid for pid, _ in threads}
    trace = sorted((event for event in events if event['pid'] in renderers and start <= event.get('ts', 0) <= end),
                   key=lambda event: event['ts'])
    beginning, draws = {}, {}
    reports = defaultdict(list)
    for event in trace:
        name, args = event['name'], event.get('args', {})
        if name in ('BeginFrame', 'DrawFrame'):
            key = (event['pid'], args.get('layerTreeId'), args.get('frameSeqId'))
            if None not in key:
                (beginning if name == 'BeginFrame' else draws)[key] = event['ts']
        if name == 'PipelineReporter' and event['ph'] == 'b':
            data = args.get('frame_reporter', {})
            key = (event['pid'], data.get('frame_source'), data.get('layer_tree_host_id'), data.get('frame_sequence'))
            if None not in key:
                reports[key].append(data)
    scopes = {'scenario': (start, end)}
    scopes.update({name.removesuffix(':input'): (stamp, marks[name.removesuffix(':input') + ':observed'][0])
                   for name, (stamp, _, _) in marks.items()
                   if name.endswith(':input') and name.removesuffix(':input') + ':observed' in marks})
    if action_window and len(scopes) > 1:
        first_input = min(left for name, (left, _) in scopes.items() if name != 'scenario')
        scopes['first-input-to-stable'] = (first_input, end)
    by_scope = {}
    for label, (left, right) in scopes.items():
        counts = Counter()
        consecutive_draws = []
        smooth = Counter()
        assigned = defaultdict(dict)
        for (pid, source, layer, seq), rows in reports.items():
            coordinate = (pid, layer, seq)
            time = beginning.get(coordinate)
            if time is None or not left <= time <= right:
                continue
            states = {row.get('state') for row in rows}
            if states <= {'STATE_NO_UPDATE_DESIRED'}:
                counts['idle'] += 1
                continue
            if 'STATE_PRESENTED_PARTIAL' in states or {'STATE_PRESENTED_ALL', 'STATE_DROPPED'} <= states:
                state = 'partial'
            elif 'STATE_PRESENTED_ALL' in states:
                state = 'presented'
            elif 'STATE_DROPPED' in states:
                state = 'dropped'
            else:
                state = 'other'
            counts[state] += 1
            assigned[pid, source, layer][seq] = state
            if any(row.get('affects_smoothness') for row in rows):
                smooth[state] += 1
            following = (pid, layer, seq + 1)
            if coordinate in draws and following in draws and following in beginning and beginning[following] <= right:
                interval = (draws[following] - draws[coordinate]) / 1_000
                if interval > 0:
                    consecutive_draws.append(interval)

        main_tasks = [row for row in trace if (row['pid'], row['tid']) in threads and row['name'] == 'RunTask' and
                      row.get('dur', 0) > 50_000 and left <= row['ts'] <= right]
        attributed = []
        for task in main_tasks:
            stop = task['ts'] + task['dur']
            components = Counter()
            for event in trace:
                if (event['pid'], event['tid']) == (task['pid'], task['tid']) and task['ts'] <= event['ts'] < stop and event['name'] in {
                    'v8.callFunction', 'EvaluateScript', 'v8.compile', 'RunMicrotasks', 'FunctionCall',
                    'UpdateLayoutTree', 'Layout', 'Paint', 'EventDispatch', 'BeginMainThreadFrame',
                }:
                    components[event['name']] += event.get('dur', 0)
            attributed.append({'atMs': round((task['ts'] - start) / 1_000, 3), 'durationMs': round(task['dur'] / 1_000, 3),
                               'inclusiveChildMs': {name: round(amount / 1_000, 3) for name, amount in components.items()}})
        longest_drop = 0
        for states in assigned.values():
            last_sequence, drop_run = None, 0
            for sequence, state in sorted(states.items()):
                drop_run = (drop_run + 1 if last_sequence == sequence - 1 else 1) if state == 'dropped' else 0
                longest_drop = max(longest_drop, drop_run)
                last_sequence = sequence
        script_parents = [event for event in trace if (event['pid'], event['tid']) in threads and event['name'] in {
            'EventDispatch', 'FunctionCall', 'FireAnimationFrame',
        } and 'dur' in event and left <= event['ts'] <= right]
        synchronous_layouts = [event for event in trace if (event['pid'], event['tid']) in threads and event['name'] == 'Layout' and
                               left <= event['ts'] <= right and any((parent['pid'], parent['tid']) == (event['pid'], event['tid']) and parent['ts'] <= event['ts'] and
                               event['ts'] + event.get('dur', 0) <= parent['ts'] + parent['dur'] for parent in script_parents)]
        document_paints = [event.get('args', {}).get('data', {}).get('clip') for event in trace
                           if (event['pid'], event['tid']) in threads and event['name'] == 'Paint' and left <= event['ts'] <= right
                           and event.get('args', {}).get('data', {}).get('nodeName') == '#document']
        by_scope[label] = {
            'uniqueScheduledFrameClassifications': dict(counts),
            'classificationsAffectingSmoothness': dict(smooth),
            'maxConsecutiveFullyDroppedScheduledFrames': longest_drop,
            'synchronousLayoutsInScript': {'count': len(synchronous_layouts), 'totalMs':
                                            round(sum(event.get('dur', 0) for event in synchronous_layouts) / 1_000, 3)},
            'documentPaintEvents': {'count': len(document_paints), 'clips': list(dict.fromkeys(
                tuple(rect) for rect in document_paints if rect))[:6]},
            'consecutiveDrawIntervalMs': {'count': len(consecutive_draws), 'p50': percentile(consecutive_draws, 0.5),
                                          'p95': percentile(consecutive_draws)},
            'longTasks': attributed,
        }
    return by_scope


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('--action-window', action='store_true')
    args = parser.parse_args()
    print(json.dumps({path.name: inspect(path, args.action_window) for path in sorted(args.directory.glob('*.json.gz'))},
                     indent=2, ensure_ascii=False))

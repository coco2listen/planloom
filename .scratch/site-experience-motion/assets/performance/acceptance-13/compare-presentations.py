#!/usr/bin/env python3
"""Compare CDP reporter lifetimes with one latency sample per actual renderer submission."""

import argparse
import gzip
import json
from collections import defaultdict
from pathlib import Path

from compare import middle, percentile, relative_regression


PRESENTED = {'STATE_PRESENTED_ALL', 'STATE_PRESENTED_PARTIAL'}
SUBMIT = 'SubmitCompositorFrameToPresentationCompositorFrame'


def read_trace(path):
    with gzip.open(path, 'rt') as stream:
        events = json.load(stream)['traceEvents']
    marks = {event['name'].removeprefix('planloom:'): event['ts']
             for event in events if event['name'].startswith('planloom:')}
    renderers = {event['pid'] for event in events if event['name'].startswith('planloom:')}
    draws = defaultdict(list)
    active = {}
    reports = []
    for event in sorted(events, key=lambda row: row.get('ts', 0)):
        if event['pid'] not in renderers:
            continue
        name = event['name']
        args = event.get('args', {})
        key = (event['pid'], event['tid'], event.get('id2', {}).get('local', event.get('id')))
        if name == 'DrawFrame' and {'layerTreeId', 'frameSeqId'} <= args.keys():
            draws[(*key[:2], args['layerTreeId'], args['frameSeqId'])].append(event['ts'])
        elif name == 'PipelineReporter' and event['ph'] == 'b':
            data = args.get('frame_reporter', {})
            if data.get('state') in PRESENTED:
                active[key] = {**data, 'start': event['ts'], 'thread': key[:2]}
        elif name == SUBMIT and event['ph'] == 'b' and key in active:
            active[key]['submit'] = event['ts']
        elif name == 'PipelineReporter' and event['ph'] == 'e' and key in active:
            reports.append({**active.pop(key), 'end': event['ts']})
    return marks, draws, reports


def inspect(path, segments):
    marks, draws, reports = read_trace(path)
    groups = defaultdict(list)
    for report in reports:
        # A renderer can report old main-thread work and current compositor work in one submission.
        # Keep both lifetimes, then match the `DrawFrame` sequence to the exact submission.
        group = (*report['thread'], report.get('layer_tree_host_id'), report.get('display_trace_id'),
                 report.get('submit'), report['end'])
        groups[group].append(report)
    result = {}
    for segment in segments:
        left, right = ((marks.get('scenario:start'), marks.get('scenario:stable')) if segment == 'scenario' else
                       (marks.get(segment + ':input'), marks.get(segment + ':observed')))
        if left is None or right is None:
            continue
        rows = []
        for (pid, tid, layer, display, submit, end), group in groups.items():
            scoped = [row for row in group if left <= row['start'] <= right]
            if not scoped:
                continue
            # The trace emits DrawFrame after the renderer submit call. A previous DrawFrame
            # for a companion reporter can carry the same sequence as work submitted again later.
            matches = [row for row in group if submit is not None and any(
                submit <= draw <= min(end, submit + 1_000)
                for draw in draws[pid, tid, layer, row.get('frame_sequence')])]
            actual = min(matches, key=lambda row: row['start']) if matches else None
            rows.append({
                'renderer': pid,
                'layer': layer,
                'display': display,
                'submitMs': round((submit - left) / 1_000, 3) if submit is not None else None,
                'presentedMs': round((end - left) / 1_000, 3),
                'reporters': [{
                    'sequence': row.get('frame_sequence'),
                    'surface': row.get('surface_frame_trace_id'),
                    'state': row['state'],
                    'startMs': round((row['start'] - left) / 1_000, 3),
                    'inWindow': left <= row['start'] <= right,
                    'pipelineMs': round((end - row['start']) / 1_000, 3),
                    'actualDraw': row is actual,
                } for row in group],
            })
        individual = [row for group in rows for row in group['reporters']]
        raw = [row['pipelineMs'] for row in individual if row['inWindow']]
        actual = [row['pipelineMs'] for row in individual if row['actualDraw'] and row['inWindow']]
        result[segment] = {
            'reporterCount': len(raw),
            'matchedSubmissionCount': len(actual),
            'unmatchedSubmissionCount': sum(not any(row['actualDraw'] for row in group['reporters']) for group in rows),
            'reporterP95Ms': percentile(raw),
            'drawMatchedP95Ms': percentile(actual),
            'presentations': rows,
        }
    return result


def summarize(samples, segment):
    rows = {name: sample[segment] for name, sample in samples.items() if segment in sample}
    return {
        'samples': len(rows),
        'reporterCount': sum(row['reporterCount'] for row in rows.values()),
        'matchedSubmissionCount': sum(row['matchedSubmissionCount'] for row in rows.values()),
        'unmatchedSubmissionCount': sum(row['unmatchedSubmissionCount'] for row in rows.values()),
        'reporterP95MedianMs': middle([row['reporterP95Ms'] for row in rows.values()]),
        'drawMatchedP95MedianMs': middle([row['drawMatchedP95Ms'] for row in rows.values()]),
        'perTrace': rows,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    parser.add_argument('scenario')
    parser.add_argument('rate', choices=['1x', '4x'])
    parser.add_argument('segments', nargs='+')
    args = parser.parse_args()
    pattern = f'{args.scenario}-{args.rate}-*.json.gz'
    samples = [{file.name: inspect(file, args.segments) for file in sorted(directory.glob(pattern))}
               for directory in (args.before, args.after)]
    if not all(samples):
        parser.error(f'both directories must contain {pattern}')
    output = {}
    for segment in args.segments:
        before, after = [summarize(side, segment) for side in samples]
        output[segment] = {'before': before, 'after': after, 'relativeRegression': {
            metric: relative_regression(before[metric], after[metric])
            for metric in ('reporterP95MedianMs', 'drawMatchedP95MedianMs')
        }}
    print(json.dumps(output, indent=2))


if __name__ == '__main__':
    main()

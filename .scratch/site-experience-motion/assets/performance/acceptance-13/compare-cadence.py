#!/usr/bin/env python3
"""Compare complete scheduled-frame drops across matching views and observable steps."""

import argparse
from collections import defaultdict
import json
from pathlib import Path
import re

from compare import middle


def load(paths):
    groups = {}
    for path in paths:
        latest = defaultdict(lambda: defaultdict(list))
        for name, sample in json.loads(path.read_text()).items():
            match = re.fullmatch(r'(.+)-(\d+x)-\d+\.json\.gz', name)
            if match and 'error' not in sample:
                for step, events in sample.items():
                    latest[' '.join(match.groups())][step].append(events)
        groups.update(latest)
    return groups


def summary(rows):
    counts = [row['uniqueScheduledFrameClassifications'] for row in rows]
    active = [sum(value for key, value in count.items() if key != 'idle') for count in counts]
    dropped = [count.get('dropped', 0) for count in counts]
    partial = [count.get('partial', 0) for count in counts]
    return {
        'runs': len(rows), 'active': active, 'dropped': dropped, 'partial': partial,
        'droppedPctMedian': middle([100 * drops / total for drops, total in zip(dropped, active) if total]),
        'droppedPctPooled': round(100 * sum(dropped) / sum(active), 6) if sum(active) else None,
        'drawIntervalP95MedianMs': middle([row['consecutiveDrawIntervalMs']['p95'] for row in rows]),
        'maxConsecutiveFullDrops': max((row['maxConsecutiveFullyDroppedScheduledFrames'] for row in rows
                                        if 'maxConsecutiveFullyDroppedScheduledFrames' in row), default=None),
        'longTasksMs': [task['durationMs'] for row in rows for task in row.get('longTasks', [])],
    }


parser = argparse.ArgumentParser()
parser.add_argument('after', type=Path)
parser.add_argument('before', nargs='+', type=Path)
args = parser.parse_args()
before, after = load(args.before), load([args.after])
result = {group: {step: {'before': summary(before[group][step]), 'after': summary(after[group][step])}
                  for step in sorted(before[group].keys() & after[group].keys())}
          for group in sorted(before.keys() & after.keys())}
print(json.dumps(result, ensure_ascii=False, indent=2))

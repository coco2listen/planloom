#!/usr/bin/env python3
"""Summarize target-renderer CDP samples without modifying the raw traces."""

import gzip
import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path
from statistics import median


def percentile(values, fraction):
    if not values:
        return None
    values = sorted(values)
    offset = (len(values) - 1) * fraction
    lower = math.floor(offset)
    upper = math.ceil(offset)
    return round(values[lower] + (values[upper] - values[lower]) * (offset - lower), 3)


def distribution(values):
    return {"count": len(values), "p50": percentile(values, 0.5), "p95": percentile(values, 0.95)}


def args(event, key):
    return event.get("args", {}).get(key, {})


def milliseconds(microseconds):
    return round(microseconds / 1_000, 3)


def relative(event, origin):
    return milliseconds(event["ts"] - origin)


def active_frames(events, start, end):
    opened = {}
    frames = []
    missing = 0
    for event in events:
        if event["name"] != "PipelineReporter":
            continue
        key = (event["pid"], event["tid"], event.get("id2", {}).get("local", event.get("id")))
        if event["ph"] == "b":
            opened[key] = event
        elif event["ph"] == "e":
            begin = opened.pop(key, None)
            if begin is None:
                missing += start <= event["ts"] <= end
            elif start <= begin["ts"] <= end:
                reporter = args(begin, "frame_reporter")
                frames.append((reporter, milliseconds(event["ts"] - begin["ts"])))
    missing += sum(start <= entry["ts"] <= end for entry in opened.values())
    states = Counter(frame.get("state", "UNKNOWN") for frame, _ in frames)
    presented = {"STATE_PRESENTED_ALL", "STATE_PRESENTED_PARTIAL"}
    active = sum(states[state] for state in presented | {"STATE_DROPPED"})
    max_drop_run = 0
    by_source = defaultdict(dict)
    for frame, _ in frames:
        source = (frame.get("layer_tree_host_id"), frame.get("frame_source"))
        sequence = frame.get("frame_sequence")
        if sequence is not None:
            by_source[source][sequence] = frame.get("state")
    for sequence_states in by_source.values():
        previous_sequence = -1
        current_drop_run = 0
        for sequence, state in sorted(sequence_states.items()):
            if sequence != previous_sequence + 1 or state != "STATE_DROPPED":
                current_drop_run = 0
            if state == "STATE_DROPPED":
                current_drop_run += 1
            max_drop_run = max(max_drop_run, current_drop_run)
            previous_sequence = sequence
    return {
        "states": dict(sorted(states.items())),
        "presentedPipelineMs": distribution([duration for frame, duration in frames if frame.get("state") in presented]),
        "active": active,
        "dropped": states["STATE_DROPPED"],
        "droppedPct": round(100 * states["STATE_DROPPED"] / active, 3) if active else None,
        "partial": states["STATE_PRESENTED_PARTIAL"],
        "partialPct": round(100 * states["STATE_PRESENTED_PARTIAL"] / active, 3) if active else None,
        "maxConsecutiveDropsOnLayerSource": max_drop_run,
        "unpairedTraceEvents": missing,
    }


def input_latency(events, start):
    inputs = []
    for event in events:
        if event["name"] != "EventTiming" or event["ph"] != "b":
            continue
        data = args(event, "data")
        fields = ("timeStamp", "processingStart", "processingEnd", "duration")
        if not all(field in data for field in fields):
            continue
        event_start, processing_start, processing_end, duration = (data[field] for field in fields)
        inputs.append({
            "atMs": relative(event, start), "type": data.get("type"), "interactionId": data.get("interactionId"),
            "delayMs": round(max(0, processing_start - event_start), 3),
            "processingMs": round(max(0, processing_end - processing_start), 3),
            "presentationMs": round(max(0, event_start + duration - processing_end), 3),
            "totalMs": round(duration, 3),
        })
    return inputs


def network_timing(events, start):
    requests = {}
    durations = []
    for event in events:
        data = args(event, "data")
        identifier = data.get("requestId")
        if event["name"] == "ResourceSendRequest" and "/api/" in data.get("url", ""):
            requests[identifier] = (event["ts"], data["url"].split("/api/", 1)[-1].split("?", 1)[0])
        elif event["name"] == "ResourceFinish" and identifier in requests:
            started, path = requests.pop(identifier)
            durations.append({"path": path, "atMs": milliseconds(started - start),
                              "durationMs": milliseconds(event["ts"] - started), "failed": data.get("didFail")})
    return durations


def inspect(raw, sample):
    events = json.load(gzip.open(raw, "rt"))["traceEvents"]
    marks = [event for event in events if event.get("name", "").startswith("planloom:")]
    markers = {event["name"].removeprefix("planloom:"): event["ts"] for event in marks}
    if "scenario:start" not in markers or "scenario:stable" not in markers:
        return {"trace": raw.name, "sample": sample, "gap": "missing scenario start or stable mark"}
    start, end = markers["scenario:start"], markers["scenario:stable"]
    workers = {(event["pid"], event["tid"]) for event in marks}
    renderers = {pid for pid, _ in workers}
    renderer_events = sorted((event for event in events if event.get("pid") in renderers), key=lambda event: event.get("ts", 0))
    within = [event for event in renderer_events if start <= event.get("ts", 0) <= end]
    main = [event for event in within if (event["pid"], event["tid"]) in workers]
    frames = active_frames(renderer_events, start, end)
    begin_intervals = Counter(
        milliseconds(interval) for event in within if event["name"] == "Scheduler::BeginImplFrame"
        for interval in [args(event, "args").get("interval_us")] if interval
    )
    task_lengths = [milliseconds(event["dur"]) for event in main if event["name"] == "RunTask" and event.get("dur", 0) > 50_000]
    rendering = {
        label: {"count": len(times), "totalMs": round(sum(times), 3)}
        for label, event_name in (("recalculateStyle", "UpdateLayoutTree"), ("layout", "Layout"), ("paint", "Paint"))
        for times in [[milliseconds(event["dur"]) for event in main if event["name"] == event_name and "dur" in event]]
    }
    shifts = [
        {"atMs": relative(event, start), "score": data.get("weighted_score_delta", 0),
         "hadRecentInput": data.get("had_recent_input"), "impactedNodes": data.get("impacted_nodes", [])}
        for event in main if event["name"] == "LayoutShift" for data in [args(event, "data")]
    ]
    pairs = {
        key.removesuffix(":input"): milliseconds(markers[key.removesuffix(":input") + ":observed"] - value)
        for key, value in markers.items() if key.endswith(":input") and key.removesuffix(":input") + ":observed" in markers
    }
    inputs = input_latency(main, start)
    steps = {}
    for label, duration in pairs.items():
        step_start, step_end = markers[label + ":input"], markers[label + ":observed"]
        steps[label] = {
            "untilObservedMs": duration,
            "frames": active_frames(renderer_events, step_start, step_end),
            "inputs": [event for event in inputs if relative({"ts": step_start}, start) <= event["atMs"] <= relative({"ts": step_end}, start)],
            "layoutShifts": [shift for shift in shifts if relative({"ts": step_start}, start) <= shift["atMs"] <= relative({"ts": step_end}, start)],
        }
    return {
        "trace": raw.name, "sample": sample, "elapsedMs": milliseconds(end - start),
        "marksMs": {key: milliseconds(value - start) for key, value in markers.items()},
        "scriptedActionUntilObservedMs": pairs, "steps": steps,
        "frames": frames, "rendererBeginFrameIntervalMs": dict(sorted(begin_intervals.items())),
        "inputs": inputs, "network": network_timing(main, start), "rendering": rendering,
        "longTasks": {"count": len(task_lengths), "maxMs": max(task_lengths, default=0)},
        "layoutShiftWithoutRecentInput": sum(shift["score"] for shift in shifts if not shift["hadRecentInput"]),
        "layoutShifts": shifts,
        "gaps": (["no classified active renderer frames"] if not frames["active"] else [])
        + (["short active sample (fewer than five presented frames)"] if frames["presentedPipelineMs"]["count"] < 5 else [])
        + (["unpaired frame trace events"] if frames["unpairedTraceEvents"] else []),
    }


def medians(results):
    indicators = defaultdict(list)
    for item in results:
        if "gap" in item or item["sample"].get("error") or item["sample"].get("dataLossOccurred"):
            continue
        frames = item["frames"]
        measurements = {
            "elapsedMs": item["elapsedMs"],
            "frameP50Ms": frames["presentedPipelineMs"]["p50"], "frameP95Ms": frames["presentedPipelineMs"]["p95"],
            "dropped": frames["dropped"], "droppedPct": frames["droppedPct"],
            "partial": frames["partial"], "partialPct": frames["partialPct"],
            "maxConsecutiveDrops": frames["maxConsecutiveDropsOnLayerSource"],
            "longTaskCount": item["longTasks"]["count"], "longTaskMaxMs": item["longTasks"]["maxMs"],
            "layoutShiftWithoutRecentInput": item["layoutShiftWithoutRecentInput"],
        }
        for name in ("delayMs", "processingMs", "presentationMs", "totalMs"):
            measurements["input_" + name + "_p95"] = percentile([event[name] for event in item["inputs"]], 0.95)
        for name, details in item["rendering"].items():
            measurements[name + "Count"] = details["count"]
            measurements[name + "Ms"] = details["totalMs"]
        for name, duration in item["scriptedActionUntilObservedMs"].items():
            measurements["actionMs:" + name] = duration
        for name, value in measurements.items():
            if value is not None:
                indicators[name].append(value)
    return {name: {"median": round(median(values), 6), "samples": len(values)} for name, values in sorted(indicators.items())}


def main(directory):
    grouped = defaultdict(list)
    for path in sorted(directory.glob("*.sample.json")):
        sample = json.loads(path.read_text())
        raw = path.with_name(path.name.removesuffix(".sample.json") + ".json.gz")
        key = f'{sample["name"]} {sample["rate"]}x'
        grouped[key].append(inspect(raw, sample))
    return {key: {"runs": items, "medians": medians(items)} for key, items in grouped.items()}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: summarize.py TRACE_DIR")
    print(json.dumps(main(Path(sys.argv[1])), ensure_ascii=False, indent=2))

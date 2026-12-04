import argparse
from contextlib import closing
from datetime import datetime
from functools import partial
import difflib
import json
import os
from pathlib import Path
import socket
import sqlite3
import subprocess
import tempfile
import time
import urllib.request
from urllib.error import HTTPError

from cleanup import cleanup
from task_graph_test import verify_task_graph

parser = argparse.ArgumentParser()
parser.add_argument("java")
parser.add_argument("jar")
parser.add_argument("--clock", action="store_true", help="回归打包版的业务测试时钟")
args = parser.parse_args()
artifact_dir = tempfile.TemporaryDirectory(prefix="planloom-clock-http-")
root = Path(artifact_dir.name)
children = []
logs = []

def set_clock(app_home, payload):
    pending = app_home / "test-clock.next"
    pending.write_text(json.dumps(payload) if isinstance(payload, dict) else payload)
    pending.replace(app_home / "test-clock.json")

def start(app_home, port, fixed):
    app_home.mkdir(exist_ok=True)
    if not (app_home / "config.json").is_file():
        (app_home / "config.json").write_text(json.dumps({"port": port}))
    set_clock(app_home, {"mode": "FIXED", "instant": fixed})
    log = (root / f"service-{len(logs)}.log").open("w")
    logs.append(log)
    java = [args.java, "--enable-native-access=ALL-UNNAMED"]
    user_home = root / "user-home"
    user_home.mkdir()
    java.extend([f"-Duser.home={user_home}", "-Duser.timezone=UTC"])
    child = subprocess.Popen([*java, "-jar", args.jar],
        stdout=log, stderr=subprocess.STDOUT,
        env={**os.environ, "PLANLOOM_HOME": str(app_home), "SPRING_PROFILES_ACTIVE": "test"})
    children.append(child)
    deadline = time.monotonic() + 20
    last = "未收到响应"
    while time.monotonic() < deadline:
        if child.poll() is not None:
            raise RuntimeError(f"Planloom exited {child.returncode}. See {log.name}.")
        try:
            response = call(port, "/api/health")
            data = response[1].get("data", {})
            if response[0] == 200 and data.get("service") == "planloom" and data.get("pid") == child.pid:
                return child, response
            last = f"HTTP {response[0]}, service={data.get('service')}, pid={data.get('pid')}"
        except OSError as error:
            last = repr(error)
        time.sleep(0.1)
    raise RuntimeError(f"No health from JAR pid={child.pid}, exit={child.poll()}: {last}. See {log.name}.")

def call(port, path, body=None, *, timeout=3, method=None, **headers):
    host = f"127.0.0.1:{port}"
    request_headers = {"Sec-Fetch-Site": "same-origin", **headers}
    if body is not None:
        request_headers.setdefault("Origin", f"http://{host}")
        request_headers["Content-Type"] = "application/json"
        body = json.dumps(body).encode()
    request = urllib.request.Request(f"http://{host}{path}", data=body, headers=request_headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as result:
            return result.status, json.loads(result.read()), result.headers
    except HTTPError as error:
        return error.code, json.loads(error.read()), error.headers

def csrf(port):
    _, _, headers = call(port, "/api/health")
    cookie = headers["Set-Cookie"].split(";")[0]
    return {"Cookie": cookie, "X-XSRF-TOKEN": cookie.split("=")[1]}

def compact(response):
    status, data, _ = response
    return [status, data.get("data", {}).get("status") or data["code"]]

def stop(child):
    if child.poll() is not None:
        return
    child.terminate()
    try:
        child.wait(timeout=10)
    except subprocess.TimeoutExpired:
        child.kill()
        child.wait(timeout=5)

def portnum():
    with socket.socket() as server:
        server.bind(("127.0.0.1", 0))
        return server.getsockname()[1]

def assert_expected(outcome, expectation):
    actual = json.dumps(outcome, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    expected = Path(__file__).with_name(expectation).read_text()
    if actual != expected:
        raise AssertionError("".join(difflib.unified_diff(expected.splitlines(keepends=True),
            actual.splitlines(keepends=True), fromfile="expected", tofile="actual")))
    print(actual, end="")


def verify_clock():
    app_home = root / "app"
    workspace = app_home / "Planloom"
    port = portnum()
    child, health = start(app_home, port, "2026-11-20T03:59:00Z")
    database = workspace / "planloom.db"
    verify_task_graph(database)
    security = csrf(port)
    settings_path = "/api/settings/business-day"
    settings = {"zoneId": "UTC", "boundaryTime": "04:00"}
    base_version = call(port, settings_path)[1]["data"]["version"]
    updated = call(port, settings_path, {**settings, "baseVersion": base_version},
                   method="PUT", **security, **{"Idempotency-Key": "initial-boundary"})

    def business_dates(response):
        data = response[1]["data"]
        return [
            data["current"]["zoneId"], data["current"]["boundaryTime"],
            data["currentBusinessDay"]["businessDate"], data["nextBusinessDay"]["businessDate"],
            data["currentBusinessDay"]["durationMinutes"],
        ]

    initial = call(port, settings_path)
    tags = call(port, "/api/activity-tags")[1]["data"]["items"]
    tag = next(item for item in tags if item["category"] == "LIFE")
    activity_path = "/api/days/2026-11-20/unplanned-activities"
    activity = {"name": "时钟错误不得落库", "activityTagId": tag["activityTagId"]}
    write_headers = {**security, "Idempotency-Key": "clock-rejected"}
    set_clock(app_home, {"mode": "RUNNING", "from": "2026-11-20T03:59:58Z"})
    running_initial = call(port, settings_path)
    # 持续轮询能区分保留锚点的 RUNNING 与每次请求重新冻结到 from。
    until = time.monotonic() + 10
    running_advanced = running_initial
    while time.monotonic() < until:
        candidate = call(port, settings_path)
        running_advanced = candidate
        if business_dates(candidate)[2] == "2026-11-20":
            break
        time.sleep(0.05)

    set_clock(app_home, {"mode": "FIXED", "instant": "2026-11-20T03:59:59Z"})
    rewind = compact(call(port, activity_path, activity, **write_headers))
    set_clock(app_home, "{invalid")
    malformed = compact(call(port, activity_path, activity, **write_headers))
    health_during_invalid = compact(call(port, "/api/health"))
    set_clock(app_home, {"mode": "FIXED", "instant": "2026-11-20T08:00:00Z"})
    restored = call(port, settings_path)

    mcp_headers = {"Authorization": "Bearer " + (app_home / "mcp-token").read_text().strip()}
    mcp_response = call(port, settings_path, **mcp_headers)
    mcp = mcp_response[1]["data"]
    mcp_private = compact(call(port, "/api/settings/planning-space", **mcp_headers))
    with closing(sqlite3.connect(f"{database.as_uri()}?mode=ro&readonly_shm=1", uri=True)) as reader:
        persisted = reader.execute("""
          SELECT (SELECT COUNT(*) FROM operation_record), (SELECT COUNT(*) FROM unplanned_activity),
                 (SELECT COUNT(*) FROM idempotency_record), (SELECT COUNT(*) FROM business_day)
          """).fetchone()
    unavailable = workspace / "temporarily-unavailable.db"
    database.rename(unavailable)
    try:
        degraded = call(port, "/api/health")
        failed_settings = call(port, settings_path)
        space = call(port, "/api/settings/planning-space")
    finally:
        unavailable.rename(database)
    healthy_again = call(port, "/api/health")
    old_sample = business_dates(call(port, settings_path))
    set_clock(app_home, {"mode": "FIXED", "instant": "2026-11-21T04:00:00Z"})
    next_sample = business_dates(call(port, settings_path))
    isolated_instant = "2040-01-02T08:00:00Z"
    set_clock(app_home, {"mode": "FIXED", "instant": isolated_instant})
    isolated_path = "/api/days/2040-01-02/unplanned-activities"
    isolated_activity = {**activity, "name": "固定业务时钟与雪花 ID 联验"}
    key = "clock-independent"
    isolated_headers = {**security, "Idempotency-Key": key}
    def clock_activity_names(headers):
        day = call(port, "/api/days/2040-01-02", **headers)
        return [row["name"] for row in day[1]["data"]["unplannedActivities"]]

    before_busy = clock_activity_names(mcp_headers)
    with closing(sqlite3.connect(database)) as blocker:
        blocker.execute("BEGIN IMMEDIATE")
        busy = call(port, isolated_path, isolated_activity, timeout=12, **isolated_headers)
        blocker.rollback()

    after_busy = clock_activity_names(mcp_headers)
    with closing(sqlite3.connect(database)) as fault:
        fault.execute("""
            CREATE TRIGGER fail_activity_after_insert AFTER INSERT ON unplanned_activity
            BEGIN SELECT RAISE(ABORT, 'TEST_ACTIVITIES_ROLLBACK'); END
            """)
        fault.commit()
        try:
            rolled_back = call(port, isolated_path, isolated_activity, timeout=12,
                               **security, **{"Idempotency-Key": "clock-mid-write-failure"})
        finally:
            fault.execute("DROP TRIGGER fail_activity_after_insert")
            fault.commit()
    after_rollback = clock_activity_names(mcp_headers)
    wall_start = time.time_ns() // 1_000_000
    written = call(port, isolated_path, isolated_activity, timeout=12, **isolated_headers)
    wall_end = time.time_ns() // 1_000_000
    identifier = int(written[1]["data"]["unplannedActivityId"])
    # MyBatis-Plus 3.5.18.1 Sequence.parseIdTimestamp 使用 22 位偏移和 Twitter epoch。
    snowflake_millis = (identifier >> 22) + 1_288_834_974_657
    fixed_millis = int(datetime.fromisoformat(isolated_instant).timestamp() * 1000)
    with closing(sqlite3.connect(f"{database.as_uri()}?mode=ro&readonly_shm=1", uri=True)) as reader:
        persisted_write = reader.execute("""
          SELECT a.business_date, a.created_at, r.occurred_at
          FROM unplanned_activity a
          JOIN idempotency_record i ON i.resource_id = a.id
          JOIN operation_record r ON r.id = i.operation_id
          WHERE a.id = ? AND i.idempotency_key = ?
          """, (identifier, key)).fetchone()
    activity_date, created_at, occurred_at = persisted_write
    return {
        "idAndTimeoutClocks": {
            "busy": compact(busy),
            "activityReadBack": [before_busy, after_busy, after_rollback, clock_activity_names(mcp_headers)],
            "midTransactionFailure": compact(rolled_back),
            "writeStatus": written[0],
            "snowflakeUsedWallTime": wall_start - 1000 <= snowflake_millis <= wall_end + 1000,
            "snowflakeDiffersFromBusinessTime": abs(snowflake_millis - fixed_millis) > 86_400_000,
            "businessDate": activity_date,
            "writeUsedBusinessTime": created_at == occurred_at == fixed_millis,
        },
        "startup": [compact(health), updated[0]],
        "initial": business_dates(initial),
        "running": [business_dates(running_initial), business_dates(running_advanced)],
        "invalidClock": [rewind, malformed, health_during_invalid],
        "forwardFixed": business_dates(restored),
        "requestSample": [old_sample, next_sample],
        "noRejectedSideEffects": persisted,
        "mcp": [mcp_response[0], mcp["allowedActions"], mcp["blockedActions"], str(workspace.resolve()) in json.dumps(mcp), mcp_private],
        "degraded": [compact(degraded), degraded[1]["data"]["pid"] == child.pid,
                     sorted(degraded[1]["data"].keys()), compact(failed_settings), space[0],
                     Path(space[1]["data"]["location"]["path"]) == workspace.resolve(), compact(healthy_again)],
    }


try:
    assert_expected(verify_clock(), "setup_clock.expected.json")
except Exception:
    for opened_log in logs:
        with Path(opened_log.name).open() as log_file:
            print(log_file.read())
    raise
finally:
    cleanup(*(partial(stop, child) for child in reversed(children)),
            *(log.close for log in logs), artifact_dir.cleanup)

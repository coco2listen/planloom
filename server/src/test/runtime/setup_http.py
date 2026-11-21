import argparse
from contextlib import closing
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
import difflib
import hashlib
import json
import os
from pathlib import Path
import socket
import sqlite3
import stat
import subprocess
import tempfile
import time
import urllib.request
from urllib.error import HTTPError

parser = argparse.ArgumentParser()
parser.add_argument("java")
parser.add_argument("jar")
parser.add_argument("--existing-v1-jar", help="使用先前的 V1 JAR 创建规划空间，再用被测 JAR 重启与接入")
suite = parser.add_mutually_exclusive_group()
suite.add_argument("--recovery", action="store_true")
suite.add_argument("--clock", action="store_true")
args = parser.parse_args()
artifact_dir = tempfile.TemporaryDirectory(prefix="planloom-setup-http-")
root = Path(artifact_dir.name)
children = []
logs = []

def set_clock(app_home, payload):
    pending = app_home / "test-clock.next"
    pending.write_text(json.dumps(payload) if isinstance(payload, dict) else payload)
    pending.replace(app_home / "test-clock.json")

def start(app_home, port, fixed, debug_port=None, user_home=None, jar=None):
    app_home.mkdir(exist_ok=True)
    if not (app_home / "config.json").is_file():
        (app_home / "config.json").write_text(json.dumps({"port": port}))
    set_clock(app_home, {"mode": "FIXED", "instant": fixed})
    log = (root / f"service-{len(logs)}.log").open("w")
    logs.append(log)
    java = [args.java, "--enable-native-access=ALL-UNNAMED"]
    if user_home is not None:
        java.append(f"-Duser.home={user_home}")
    if debug_port is not None:
        java.append(f"-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=127.0.0.1:{debug_port}")
    child = subprocess.Popen([*java, "-jar", jar or args.jar],
        stdout=log, stderr=subprocess.STDOUT,
        env={**os.environ,"PLANLOOM_HOME": str(app_home), "SPRING_PROFILES_ACTIVE": "test"})
    children.append(child)
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        if child.poll() is not None:
            raise RuntimeError(f"Planloom exited {child.returncode}. See {log.name}.")
        try:
            response = call(port, "/api/health")
            data = response[1].get("data", {})
            if response[0] == 200 and data.get("service") == "planloom" and data.get("pid") == child.pid:
                return child, response
        except OSError:
            pass
        time.sleep(0.1)
    raise RuntimeError(f"No health from JAR. See {log.name}.")

def call(port, path, body=None, *, timeout=3, **headers):
    host = f"127.0.0.1:{port}"
    request_headers = {"Sec-Fetch-Site": "same-origin", **headers}
    if body is not None:
        request_headers.setdefault("Origin", f"http://{host}")
        request_headers["Content-Type"] = "application/json"
        body = json.dumps(body).encode()
    request = urllib.request.Request(f"http://{host}{path}", data=body, headers=request_headers)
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

def wait_setup(port, limit=20):
    until = time.monotonic() + limit
    while time.monotonic() < until:
        response = call(port, "/api/setup")
        phase = response[1]["data"]["status"]
        if phase != "IN_PROGRESS":
            return response
        time.sleep(0.1)
    raise RuntimeError("Timed out waiting for setup")

def stop(child):
    child.terminate()
    child.wait(timeout=10)

def portnum():
    with socket.socket() as server:
        server.bind(("127.0.0.1", 0))
        return server.getsockname()[1]

def digest(path):
    return {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in path.iterdir() if f.is_file()}

def assert_expected(outcome, expectation):
    actual = json.dumps(outcome, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    expected = Path(__file__).with_name(expectation).read_text()
    if actual != expected:
        raise SystemExit("".join(difflib.unified_diff(expected.splitlines(keepends=True),
            actual.splitlines(keepends=True), fromfile="expected", tofile="actual")))
    print(actual, end="")


def verify_setup():
    workspace = root / "workspace"
    sandbox_home = root / "application"
    port = portnum()
    fixed = "2026-11-20T05:00:00Z"
    user_home = root / "user-home"
    cloud_directory = user_home / "Library" / "CloudStorage" / "Dropbox-Planloom"
    cloud_directory.mkdir(parents=True)
    cloud_link = root / "cloud-link"
    cloud_link.symlink_to(cloud_directory, target_is_directory=True)
    child, initial = start(sandbox_home, port, fixed, user_home=user_home, jar=args.existing_v1_jar)
    security = csrf(port)
    args_json = {"name": "核心闭环测试", "location": str(workspace), "zoneId": "UTC", "boundaryTime": "04:00"}
    outcome = {
        "before": {**initial[1]["data"], "pidMatches": initial[1]["data"]["pid"] == child.pid},
        "businessBefore": compact(call(port, "/api/days/2026-11-20")),
        "beforeNoDatabase": not workspace.exists(),
        "badHost": compact(call(port, "/api/health", Host="evil.invalid")),
        "badBearer": compact(call(port, "/api/health", Authorization="Bearer invalid")),
        "badBearerChallenge": call(port, "/api/health", Authorization="Bearer invalid")[2]["WWW-Authenticate"],
        "crossSiteHealth": compact(call(port, "/api/health", Origin="https://foreign.invalid")),
        "badSite": compact(call(port, "/api/setup", **{"Sec-Fetch-Site": "cross-site"})),
        "withoutCsrf": compact(call(port, "/api/setup/location-check", {"location": str(workspace)})),
        "withMcpSetup": compact(call(port, "/api/setup", Authorization="Bearer " + (sandbox_home / "mcp-token").read_text().strip())),
        "tokenMode": oct(stat.S_IMODE((sandbox_home / "mcp-token").stat().st_mode)),
    }
    outcome["before"].pop("pid")
    example = root / "existing unrelated"
    example.mkdir()
    (example / "notes").write_text("保留既有资料")
    before = digest(example)
    outcome["unrelated"] = compact(call(port, "/api/setup/location-check", {"location": str(example)}, **security))
    outcome["unrelatedUnchanged"] = before == digest(example)
    missing_cloud_directory = cloud_link / "missing"
    cloud_check = call(port, "/api/setup/location-check", {"location": str(missing_cloud_directory)}, **security)
    cloud = cloud_check[1]["data"]
    outcome["cloudSymlink"] = [compact(cloud_check), cloud["cloudSync"], not missing_cloud_directory.exists(),
                               Path(cloud["location"]["path"]) == cloud_directory.resolve() / "missing"]
    outcome["location"] = compact(call(port, "/api/setup/location-check", {"location": str(workspace)}, **security))
    outcome["start"] = compact(call(port, "/api/setup", args_json, **security))
    outcome["completed"] = compact(wait_setup(port))
    health = call(port, "/api/health")[1]["data"]
    outcome["after"] = {key: value for key, value in health.items() if key != "pid"}
    outcome["after"]["samePid"] = health["pid"] == child.pid
    outcome["duplicate"] = compact(call(port, "/api/setup", args_json, **security))
    outcome["appShell"] = call(port, "/api/app-shell")[1]["data"]
    with closing(sqlite3.connect(f"{(workspace / 'planloom.db').as_uri()}?mode=ro&readonly_shm=1", uri=True)) as db:
        outcome["rows"] = {
            "migrations": db.execute("SELECT version, success FROM flyway_schema_history").fetchall(),
            "initialOperations": db.execute("SELECT channel, operation_type FROM operation_record").fetchall(),
            "tagNames": db.execute("SELECT name FROM activity_tag ORDER BY id").fetchall(),
            "fieldRevisions": db.execute("SELECT COUNT(*) FROM field_revision").fetchone()[0],
        }
    tags = call(port, "/api/activity-tags")[1]["data"]["items"]
    life_tag = next(tag for tag in tags if tag["name"] == "运动")
    day_path = "/api/days/2026-11-20"
    activity_path = day_path + "/unplanned-activities"
    activity_body = {"name": "计划外散步", "activityTagId": life_tag["activityTagId"]}
    writing = {**security, "Idempotency-Key": "setup-runtime-unplanned"}
    created = call(port, activity_path, activity_body, **writing)
    activity_id = created[1]["data"]["unplannedActivityId"]
    replay = call(port, activity_path, activity_body, **writing)
    outcome["activityCreated"] = [created[0], replay[0],
        replay[1]["data"]["unplannedActivityId"] == activity_id]
    outcome["unauthenticatedReplay"] = compact(call(port, activity_path, activity_body, **writing,
        Authorization="Bearer invalid"))
    day = call(port, day_path)[1]["data"]
    outcome["activityReadback"] = [
        [activity["name"], activity["unplannedActivityId"] == activity_id, len(activity["segments"])]
        for activity in day["unplannedActivities"]
    ]
    outcome["dayBeforeFormalPlanOrSchedule"] = ["formalPlan" in day, len(day["scheduleTrack"])]
    previous_token = (sandbox_home / "mcp-token").read_bytes()
    stop(child)
    child, restarted = start(sandbox_home, port, fixed)
    outcome["restart"] = {"initialized": restarted[1]["data"]["initialized"],
         "pidMatches": restarted[1]["data"]["pid"] == child.pid,
         "tokenRotated": previous_token != (sandbox_home / "mcp-token").read_bytes()}
    restarted_day = call(port, day_path)
    outcome["restartReadback"] = [restarted_day[0], [
        [activity["name"], activity["unplannedActivityId"] == activity_id]
        for activity in restarted_day[1].get("data", {}).get("unplannedActivities", [])
    ]]
    stop(child)
    next_home = root / "adopt"
    next_port = portnum()
    child, _ = start(next_home, next_port, fixed)
    security = csrf(next_port)
    before = digest(workspace)
    adopted_check = call(next_port, "/api/setup/location-check", {"location": str(workspace)}, **security)
    data = adopted_check[1]["data"]
    outcome["adoptCheck"] = [adopted_check[0], data["status"], data.get("existingSpace", {}).get("schemaCompatibility")]
    outcome["adoptCheckUnchanged"] = before == digest(workspace)
    with closing(sqlite3.connect(workspace / "planloom.db")) as writer:
        writer.execute("PRAGMA wal_autocheckpoint=0")
        writer.execute("UPDATE planning_space SET name='WAL 可见名称' WHERE id=1")
        writer.commit()
        before = digest(workspace)
        wal_check = call(next_port, "/api/setup/location-check", {"location": str(workspace)}, **security)
        outcome["walCheck"] = [wal_check[0], wal_check[1]["data"]["existingSpace"]["name"], before == digest(workspace)]
    adopt_body = {"location": str(workspace)}
    adopt_mcp = "Bearer " + (next_home / "mcp-token").read_text().strip()
    app_config_before = (next_home / "config.json").read_bytes()
    workspace_before = digest(workspace)
    outcome["adoptProtection"] = [
        compact(call(next_port, "/api/setup/existing", adopt_body, Authorization=adopt_mcp)),
        compact(call(next_port, "/api/setup/existing", adopt_body, Authorization="Bearer invalid")),
        compact(call(next_port, "/api/setup/existing", adopt_body)),
        (next_home / "config.json").read_bytes() == app_config_before,
        digest(workspace) == workspace_before,
    ]
    outcome["adoptWrite"] = compact(call(next_port, "/api/setup/existing", adopt_body, **security))
    if outcome["adoptWrite"][0] != 200:
        return outcome
    adopted_day = call(next_port, day_path)[1]["data"]
    outcome["adoptReadback"] = [
        [activity["name"], activity["unplannedActivityId"] == activity_id]
        for activity in adopted_day["unplannedActivities"]
    ]
    adopted_activity = call(next_port, activity_path, {"name": "接入后活动", "activityTagId": life_tag["activityTagId"]},
        **security, **{"Idempotency-Key": "setup-runtime-adopted"})
    after_adopt_write = call(next_port, day_path)[1]["data"]
    outcome["adoptedWriteReadback"] = [adopted_activity[0], sorted(
        entry["name"] for entry in after_adopt_write["unplannedActivities"]
    )]
    with closing(sqlite3.connect(f"{(workspace / 'planloom.db').as_uri()}?mode=ro&readonly_shm=1", uri=True)) as db:
        outcome["adoptedMigrations"] = db.execute(
            "SELECT version, success FROM flyway_schema_history ORDER BY installed_rank"
        ).fetchall()
    return outcome


def verify_recovery():
    details = {}
    debugger = Path(__file__).with_name("SetupCrashBreakpoint.java")
    for mode in ["MIGRATION", "ACTIVATE", "CONCURRENT"]:
        workspace = root / mode
        app = root / f"{mode}-app"
        port, debug = portnum(), portnum()
        child, _ = start(app, port, "2026-11-20T05:00:00Z", debug)
        headers = csrf(port)
        listener = subprocess.Popen([args.java, "--add-modules", "jdk.jdi", str(debugger), str(debug), mode],
                                    stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        try:
            if listener.stdout.readline().strip() != "ARMED":
                raise RuntimeError("Could not arm setup breakpoint")
            # 回放三处可观察边界。并发场景只挂起迁移线程以便继续接收真实 HTTP。
            body = {"name": mode, "location": str(workspace), "zoneId": "UTC", "boundaryTime": "04:00"}
            with ThreadPoolExecutor() as requests:
                original = requests.submit(call, port, "/api/setup", body, timeout=45, **headers)
                paused = listener.stdout.readline().strip()
                if paused != "PAUSED " + mode:
                    raise RuntimeError("Could not stop setup at " + mode)
                if mode == "CONCURRENT":
                    first = original.result(timeout=5)
                    duplicate = call(port, "/api/setup", body, **headers)
                    changed = call(port, "/api/setup", {**body, "name": "不同名称"}, **headers)
                    alternative = root / "alternative"
                    moved = call(port, "/api/setup", {**body, "location": str(alternative)}, **headers)
                    same_attempt = first[1]["data"]["startedAt"] == duplicate[1]["data"]["startedAt"]
                    details[mode] = [compact(first), compact(duplicate), same_attempt, compact(changed), compact(moved),
                                     not alternative.exists()]
                else:
                    child.kill()
                    child.wait(timeout=10)
            listener.stdin.close()
            listener.wait(timeout=5)
        finally:
            if listener.poll() is None:
                listener.kill()
                listener.wait()
        if mode == "CONCURRENT":
            details[mode].append(compact(wait_setup(port)))
            with closing(sqlite3.connect(f"{(workspace / 'planloom.db').as_uri()}?mode=ro&readonly_shm=1", uri=True)) as db:
                details[mode].append(db.execute("SELECT COUNT(*) FROM operation_record").fetchone()[0])
            stop(child)
            continue
        child, health = start(app, port, "2026-11-20T05:00:00Z")
        setup = call(port, "/api/setup")[1]["data"]
        details[mode] = ["before", setup["status"], health[1]["data"]["initialized"],
                         [(step["step"], step["state"]) for step in setup["steps"]]]
        if mode == "MIGRATION":
            resume_body = {"location": str(workspace)}
            resume_headers = csrf(port)
            resume_mcp = "Bearer " + (app / "mcp-token").read_text().strip()
            app_config_before = (app / "config.json").read_bytes()
            workspace_before = digest(workspace)
            details["RESUME_PROTECTION"] = [
                compact(call(port, "/api/setup/resume", resume_body, Authorization=resume_mcp)),
                compact(call(port, "/api/setup/resume", resume_body, Authorization="Bearer invalid")),
                compact(call(port, "/api/setup/resume", resume_body)),
                (app / "config.json").read_bytes() == app_config_before,
                digest(workspace) == workspace_before,
            ]
            database = workspace / "planloom.db"
            # V1 已建立迁移历史，尚未提交结构。控制较晚 DDL 的真实冲突，随后撤销夹具。
            with closing(sqlite3.connect(database)) as fixture:
                fixture.execute("CREATE TABLE goal (id INTEGER PRIMARY KEY)")
                fixture.commit()
            attempted = call(port, "/api/setup/resume", resume_body, **resume_headers)
            failed = wait_setup(port)
            failed_state = failed[1]["data"]["failure"]
            failed_health = call(port, "/api/health")[1]["data"]
            with closing(sqlite3.connect(database)) as fixture:
                prior_tables = fixture.execute("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name").fetchall()
                fixture.execute("DROP TABLE goal")
                fixture.commit()
            details["LIVE_FAILURE"] = [
                compact(attempted), compact(failed),
                [failed_state["step"], failed_state["code"]],
                [failed_health["pid"] == child.pid, failed_health["initialized"]],
                compact(call(port, "/api/days/2026-11-20")), prior_tables,
            ]
            result = call(port, "/api/setup/resume", resume_body, **resume_headers)
            details[mode].extend(["resume", compact(result), compact(wait_setup(port))])
        with closing(sqlite3.connect(f"{(workspace / 'planloom.db').as_uri()}?mode=ro&readonly_shm=1", uri=True)) as db:
            details[mode].append(db.execute("SELECT operation_type FROM operation_record").fetchall())
            details[mode].append(db.execute("SELECT COUNT(*) FROM flyway_schema_history WHERE success").fetchone()[0])
        stop(child)
    return details


def verify_clock():
    workspace = root / "workspace"
    app_home = root / "app"
    port, debug = portnum(), portnum()
    child, _ = start(app_home, port, "2026-11-20T03:59:00Z", debug)
    security = csrf(port)
    setup = {"name": "时钟联验", "location": str(workspace), "zoneId": "UTC", "boundaryTime": "04:00"}
    call(port, "/api/setup", setup, **security)
    setup_state = compact(wait_setup(port))
    settings_path = "/api/settings/business-day"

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
    mcp_private = compact(call(port, "/api/planning-space", **mcp_headers))
    database = workspace / "planloom.db"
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
        space = call(port, "/api/planning-space")
    finally:
        unavailable.rename(database)
    healthy_again = call(port, "/api/health")
    debugger = Path(__file__).with_name("SetupCrashBreakpoint.java")
    listener = subprocess.Popen([args.java, "--add-modules", "jdk.jdi", str(debugger), str(debug), "CLOCK"],
                                stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    try:
        if listener.stdout.readline().strip() != "ARMED":
            raise RuntimeError("Could not arm business clock checkpoint")
        with ThreadPoolExecutor() as requests:
            in_flight = requests.submit(call, port, settings_path, timeout=45)
            # 拦截器已采样，在业务日期读取前原子推进。正在处理的请求仍应使用旧采样。
            if listener.stdout.readline().strip() != "PAUSED CLOCK":
                raise RuntimeError("Could not stop request after clock sampling")
            set_clock(app_home, {"mode": "FIXED", "instant": "2026-11-21T04:00:00Z"})
            listener.stdin.close()
            listener.wait(timeout=5)
            old_sample = business_dates(in_flight.result(timeout=5))
        next_sample = business_dates(call(port, settings_path))
    finally:
        if listener.poll() is None:
            listener.kill()
            listener.wait()
    isolated_instant = "2040-01-02T08:00:00Z"
    set_clock(app_home, {"mode": "FIXED", "instant": isolated_instant})
    isolated_path = "/api/days/2040-01-02/unplanned-activities"
    isolated_activity = {**activity, "name": "固定业务时钟与雪花 ID 联验"}
    key = "clock-independent"
    isolated_headers = {**security, "Idempotency-Key": key}
    with closing(sqlite3.connect(database)) as blocker:
        blocker.execute("BEGIN IMMEDIATE")
        busy_start = time.monotonic()
        busy = call(port, isolated_path, isolated_activity, timeout=12, **isolated_headers)
        busy_elapsed = time.monotonic() - busy_start
        blocker.rollback()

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
            "busyUsedElapsedTime": 1.0 <= busy_elapsed < 10.0,
            "writeStatus": written[0],
            "snowflakeUsedWallTime": wall_start - 1000 <= snowflake_millis <= wall_end + 1000,
            "snowflakeDiffersFromBusinessTime": abs(snowflake_millis - fixed_millis) > 86_400_000,
            "businessDate": activity_date,
            "writeUsedBusinessTime": created_at == occurred_at == fixed_millis,
        },
        "setup": setup_state,
        "initial": business_dates(initial),
        "running": [business_dates(running_initial), business_dates(running_advanced)],
        "invalidClock": [rewind, malformed, health_during_invalid],
        "forwardFixed": business_dates(restored),
        "requestSample": [old_sample, next_sample],
        "noRejectedSideEffects": persisted,
        "mcp": [mcp_response[0], mcp["allowedActions"], mcp["blockedActions"], str(workspace.resolve()) in json.dumps(mcp), mcp_private],
        "degraded": [compact(degraded), degraded[1]["data"]["initialized"], degraded[1]["data"]["pid"] == child.pid,
                     sorted(degraded[1]["data"].keys()), compact(failed_settings), space[0],
                     Path(space[1]["data"]["location"]["path"]) == workspace.resolve(), compact(healthy_again)],
    }


try:
    if args.recovery:
        assert_expected(verify_recovery(), "setup_recovery.expected.json")
    elif args.clock:
        assert_expected(verify_clock(), "setup_clock.expected.json")
    else:
        assert_expected(verify_setup(), "setup_http.expected.json")
except Exception:
    for opened_log in logs:
        with Path(opened_log.name).open() as log_file:
            print(log_file.read())
    raise
finally:
    for child in reversed(children):
        if child.poll() is None:
            stop(child)
    for log in logs:
        log.close()
    artifact_dir.cleanup()

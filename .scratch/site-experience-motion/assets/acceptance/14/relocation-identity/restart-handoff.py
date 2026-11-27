"""在独立 launchd 作业中核实已受理重启后的搬迁更换窗口。"""

import argparse
from contextlib import closing
import difflib
import hashlib
from http.client import HTTPConnection
from http.cookies import SimpleCookie
import json
import os
from pathlib import Path
import plistlib
import selectors
import shutil
import socket
import sqlite3
import subprocess
import tempfile
import time
from urllib.parse import unquote


HEALTH = "/api/health"
SPACE = "/api/settings/planning-space"
RELOCATION = SPACE + "/relocation"
RESTART = "/api/settings/runtime/restart"
RUNTIME = "/api/settings/runtime"
SOURCES = Path(__file__).resolve().parent


def command(*args):
    return subprocess.run(args, capture_output=True, text=True, check=True, timeout=20).stdout


def ports():
    with socket.socket() as http, socket.socket() as debug:
        for endpoint in (http, debug):
            endpoint.bind(("127.0.0.1", 0))
        return http.getsockname()[1], debug.getsockname()[1]


def request(port, path, method="GET", body=None, headers=None):
    request_headers = {"Sec-Fetch-Site": "same-origin", "Origin": f"http://127.0.0.1:{port}"}
    request_headers.update(headers or {})
    if body is not None:
        request_headers["Content-Type"] = "application/json"
    with closing(HTTPConnection("127.0.0.1", port, timeout=7)) as conn:
        conn.request(method, path, None if body is None else json.dumps(body).encode(), request_headers)
        response = conn.getresponse()
        return response.status, json.loads(response.read()), response.getheaders()


def data(response):
    status, result, _ = response
    if status != 200:
        raise RuntimeError(f"无法继续核验，HTTP {status} {result.get('code')}")
    return result.get("data")


def csrf(port, pid):
    cookies = SimpleCookie()
    for name, value in request(port, SPACE)[2]:
        if name.lower() == "set-cookie":
            cookies.load(value)
    token = cookies["XSRF-TOKEN"].value
    return {"Cookie": f"XSRF-TOKEN={token}", "X-XSRF-TOKEN": unquote(token),
            "X-Planloom-Service-Pid": str(pid)}


def wait_for_health(port, earlier_pid=None):
    deadline = time.monotonic() + 45
    latest = None
    while time.monotonic() < deadline:
        try:
            latest = data(request(port, HEALTH))
            if latest["pid"] != earlier_pid and latest["service"] == "planloom" and latest["status"] == "UP":
                return latest
        except (OSError, ValueError, RuntimeError):
            pass
        time.sleep(0.15)
    raise RuntimeError(f"等待健康回执超时，最近回执：{latest}")


def launch_fields(target):
    fields = {}
    for line in command("/bin/launchctl", "print", target).splitlines():
        if line.startswith("\t") and not line.startswith("\t\t") and " = " in line:
            key, value = line.strip().split(" = ", 1)
            fields[key] = value
    return fields


def checkpoint(debugger, log):
    with selectors.DefaultSelector() as selector:
        selector.register(debugger.stdout, selectors.EVENT_READ)
        if not selector.select(timeout=20):
            raise RuntimeError("等待 JDI 断点通知超时")
        line = debugger.stdout.readline().strip()
        print(line or "<断点通知流已关闭>", file=log, flush=True)
        if not line:
            raise RuntimeError("JDI 断点通知流已关闭")
        return line


def release_checkpoint(debugger):
    if not debugger.stdin.closed:
        debugger.stdin.close()
    return debugger.wait(timeout=12)


def summary(response):
    return [response[0], response[1].get("code")]


def pending_projection(space, lookup):
    pending = space.get("pendingRelocation")
    return None if pending is None else [lookup.get(pending["directory"]), pending["mode"], pending["deleteOldDirectory"]]


def verify(java, jar, root, report, jdi_log, server_log):
    app, home, source, x, y = (root / name for name in ("app", "home", "source", "X", "Y"))
    for directory in (app, home, source, app / "logs"):
        directory.mkdir(mode=0o700)
    lookup = {str(source): "原规划空间", str(x): "X", str(y): "Y"}
    frozen_jar = app / "server.jar"
    shutil.copyfile(jar, frozen_jar)
    with frozen_jar.open("rb") as payload:
        report["jarSHA256"] = hashlib.file_digest(payload, "sha256").hexdigest()
    port, debug_port = ports()
    config = app / "config.json"
    config.write_text(json.dumps({"port": port, "workspace": str(source)}))
    label = "com.planloom.test." + hashlib.sha256(str(app).encode()).hexdigest()[:16]
    domain = f"gui/{os.getuid()}"
    target = f"{domain}/{label}"
    plist = app / f"{label}.plist"
    plist.write_bytes(plistlib.dumps({
        "Label": label,
        "RunAtLoad": False,
        "ProgramArguments": [str(java), "--enable-native-access=ALL-UNNAMED", f"-Duser.home={home}",
                             f"-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=127.0.0.1:{debug_port}",
                             "-jar", str(frozen_jar)],
        "EnvironmentVariables": {"HOME": str(home), "PLANLOOM_HOME": str(app), "SPRING_PROFILES_ACTIVE": "prod"},
        "WorkingDirectory": str(app),
        "StandardOutPath": str(server_log), "StandardErrorPath": str(server_log),
    }))

    command("/bin/launchctl", "bootstrap", domain, str(plist))
    debugger = None
    try:
        command("/bin/launchctl", "kickstart", target)
        initial = wait_for_health(port)
        old_pid = initial["pid"]
        report["oldPid"] = old_pid
        before_launchd = launch_fields(target)
        before_runtime = data(request(port, RUNTIME))
        managed_before = before_runtime["processKind"]
        source_db = source / "planloom.db"
        source_identity = source_db.stat().st_ino
        security = csrf(port, old_pid)

        def schedule(path, session):
            return request(port, RELOCATION, "POST",
                           {"mode": "NEW", "directory": str(path), "deleteOldDirectory": False}, session)

        schedule_x = schedule(x, security)
        report["scheduleX"] = summary(schedule_x)
        pending_x = data(schedule_x)
        x_id = pending_x["pendingRelocation"]["id"]
        report["xId"] = x_id

        debugger = subprocess.Popen([str(java), "--add-modules", "jdk.jdi", str(SOURCES / "RestartHandoffBreakpoint.java"),
                                     str(debug_port)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=jdi_log,
                                    text=True)
        if checkpoint(debugger, jdi_log) != "ARMED":
            raise RuntimeError("JDI 交接断点未装载")
        restart = request(port, RESTART, "POST", headers={**security, "X-Planloom-Relocation-Id": x_id})
        report["restartForX"] = summary(restart)
        data(restart)
        pause = checkpoint(debugger, jdi_log)
        report["checkpoint"] = pause
        if not pause.startswith("PAUSED "):
            raise RuntimeError("重启已受理，但未暂停交接线程")

        paused_health = data(request(port, HEALTH))
        before_cancel = data(request(port, SPACE))
        other_session = csrf(port, old_pid)
        cancel_x = request(port, RELOCATION, "DELETE", headers={**other_session, "X-Planloom-Relocation-Id": x_id})
        report["cancelX"] = summary(cancel_x)
        cancelled = data(cancel_x)
        schedule_y = schedule(y, other_session)
        report["scheduleY"] = summary(schedule_y)
        pending_y = data(schedule_y)
        during = data(request(port, SPACE))
        stable_old = data(request(port, HEALTH))
        y_id = pending_y["pendingRelocation"]["id"]
        report["yId"] = y_id
        saved = json.loads(config.read_text())
        y_persisted = saved["pendingRelocation"]["id"] == y_id and saved["pendingRelocation"]["directory"] == str(y)
        jdi_status = release_checkpoint(debugger)

        new_health = wait_for_health(port, old_pid)
        report["newPid"] = new_health["pid"]
        after_launchd = launch_fields(target)
        next_runtime = data(request(port, RUNTIME))
        after = data(request(port, SPACE))
        y_db = y / "planloom.db"
        integrity = None
        if y_db.is_file():
            with closing(sqlite3.connect(y_db.as_uri() + "?mode=ro", uri=True)) as database:
                integrity = database.execute("PRAGMA integrity_check").fetchone()[0]
        next_saved = json.loads(config.read_text())

        return {
            "scheduleX": [summary(schedule_x), pending_projection(pending_x, lookup)],
            "restartForX": summary(restart),
            "checkpoint": pause,
            "whilePaused": {
                "sameOldPid": paused_health["pid"] == old_pid == stable_old["pid"],
                "activeSpace": lookup.get(during["directory"]),
                "pendingBeforeCancel": pending_projection(before_cancel, lookup),
                "cancelX": [summary(cancel_x), pending_projection(cancelled, lookup)],
                "scheduleY": [summary(schedule_y), pending_projection(pending_y, lookup)],
                "pendingReadback": pending_projection(during, lookup),
                "differentRelocationIds": x_id != y_id,
                "yPersisted": y_persisted,
            },
            "afterResume": {
                "debuggerExit": jdi_status,
                "differentPid": new_health["pid"] != old_pid,
                "health": [new_health["service"], new_health["status"]],
                "managedBefore": managed_before,
                "managedAfter": next_runtime["processKind"],
                "launchdPidMatches": int(before_launchd["pid"]) == old_pid == before_runtime["pid"]
                and int(after_launchd["pid"]) == new_health["pid"] == next_runtime["pid"],
                "ownsLaunchJob": before_launchd["path"] == after_launchd["path"] == str(plist),
                "activeSpace": lookup.get(after["directory"]),
                "databaseIsY": after["database"]["path"] == str(y_db),
                "planningSpaceStatus": after["status"],
                "pending": pending_projection(after, lookup),
                "persistedWorkspace": lookup.get(next_saved["workspace"]),
                "xExists": x.exists(),
                "sourceDatabaseRetained": source_db.exists() and source_db.stat().st_ino == source_identity,
                "yIntegrity": integrity,
            },
        }
    finally:
        if debugger is not None:
            try:
                release_checkpoint(debugger)
            except subprocess.TimeoutExpired:
                debugger.kill()
                debugger.wait(timeout=5)
        # 只卸载本次以独立临时目录哈希生成的作业。
        command("/bin/launchctl", "bootout", target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("java", type=Path)
    parser.add_argument("jar", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    java = args.java.resolve(strict=True)
    jar = args.jar.resolve(strict=True)
    output = args.output.resolve()
    output.mkdir(mode=0o700)
    report = {}
    try:
        with tempfile.TemporaryDirectory(prefix="planloom-se06-") as directory, (output / "jdi.log").open("w") as log:
            actual = verify(java, jar, Path(directory).resolve(), report, log, output / "server.log")
        report["projection"] = actual
        expected = json.loads((SOURCES / "restart-handoff.expected.json").read_text())
        if actual != expected:
            def formatted(value):
                return (json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + "\n").splitlines(keepends=True)

            raise RuntimeError("".join(difflib.unified_diff(formatted(expected), formatted(actual), "expected", "actual")))
        report["result"] = "通过"
    except Exception as error:
        report["result"] = "失败"
        report["error"] = str(error)
        raise
    finally:
        (output / "restart-handoff.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(output / "restart-handoff.json")


if __name__ == "__main__":
    main()

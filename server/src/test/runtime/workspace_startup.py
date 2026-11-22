"""对临时 launchd 作业测量首次启动并复核启动中断后的恢复。"""
import argparse
from contextlib import closing
import json
import os
from pathlib import Path
import plistlib
import select
import socket
import sqlite3
import subprocess
import tempfile
import time
from urllib.request import Request, urlopen
from uuid import uuid4
from zipfile import ZipFile


def free_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


def query(file, sql):
    with closing(sqlite3.connect(f"{file.as_uri()}?mode=ro", uri=True)) as connection:
        return connection.execute(sql).fetchone()[0]


def migration_versions(file):
    return query(file, "SELECT group_concat(version) FROM (SELECT version FROM flyway_schema_history ORDER BY installed_rank)")


def launchctl(*args, check=True):
    return subprocess.run(["/bin/launchctl", *args], check=check, text=True, capture_output=True, timeout=15)


class Job:
    def __init__(self, root, name, java, jar, fixture, legacy=False):
        self.home = root / name
        self.home.mkdir()
        self.java, self.jar, self.fixture = java, jar, fixture
        self.port = free_port()
        self.domain = f"gui/{os.getuid()}"
        self.label = f"com.planloom.trim-probe.{uuid4().hex}"
        self.target = self.domain + "/" + self.label
        self.log = self.home / "process.log"
        self.plist = self.home / (self.label + ".plist")
        self.workspace = self.home / "Planloom"
        self.loaded = False
        (self.home / "config.json").write_text(json.dumps({"port": self.port}))
        if legacy:
            self.workspace.mkdir()
            self.fixture_run("legacy", self.workspace / "planloom.db")

    def fixture_run(self, *args, **kwargs):
        return subprocess.run(self.fixture + [str(value) for value in args], check=True, timeout=15, **kwargs)

    def load(self, debug=None):
        argv = [str(self.java), "--enable-native-access=ALL-UNNAMED", f"-Duser.home={self.home}"]
        if debug is not None:
            argv.append(f"-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=127.0.0.1:{debug}")
        argv += ["-jar", str(self.jar)]
        self.plist.write_bytes(plistlib.dumps({
            "Label": self.label,
            "ProgramArguments": argv,
            "EnvironmentVariables": {"PLANLOOM_HOME": str(self.home), "SPRING_PROFILES_ACTIVE": "prod"},
            "StandardOutPath": str(self.log),
            "StandardErrorPath": str(self.log),
        }))
        launchctl("bootstrap", self.domain, str(self.plist))
        self.loaded = True

    def kick(self):
        process = launchctl("kickstart", "-p", self.target)
        return int(process.stdout.strip())

    def unload(self):
        if self.loaded:
            launchctl("bootout", self.target)
            self.loaded = False
            deadline = time.monotonic() + 10
            while time.monotonic() < deadline and self.listening():
                time.sleep(0.05)

    def call(self, path, data=None, **headers):
        host = f"127.0.0.1:{self.port}"
        kwargs = {"Sec-Fetch-Site": "same-origin", "Origin": "http://" + host, **headers}
        body = None
        if data is not None:
            kwargs["Content-Type"] = "application/json"
            body = json.dumps(data).encode()
        with urlopen(Request(f"http://{host}{path}", body, kwargs), timeout=1) as result:
            return json.loads(result.read())["data"], result.headers

    def listening(self, port=None):
        try:
            with socket.create_connection(("127.0.0.1", port or self.port), timeout=0.2):
                return True
        except OSError:
            return False

    def ready(self):
        self.load()
        began = time.monotonic()
        pid = self.kick()
        deadline = began + 35
        while time.monotonic() < deadline:
            try:
                response, _ = self.call("/api/health")
                if response["pid"] == pid:
                    return response["status"], round(time.monotonic() - began, 3)
            except OSError:
                pass
            time.sleep(0.05)
        raise RuntimeError(f"launchd 作业未能在 35 秒内返回健康检查：{self.log}")

    def schedule_move(self, destination):
        _, headers = self.call("/api/health")
        cookie = headers["Set-Cookie"].split(";")[0]
        data, _ = self.call("/api/settings/planning-space/relocation",
                            {"mode": "MOVE", "directory": str(destination), "deleteOldDirectory": True},
                            Cookie=cookie, **{"X-XSRF-TOKEN": cookie.split("=", 1)[1]})
        return data["pendingRelocation"]["mode"]

    def pause(self, mode):
        debug = free_port()
        self.load(debug)
        self.kick()
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            if self.log.exists() and f"address: {debug}" in self.log.read_text():
                break
            time.sleep(0.05)
        debugger = subprocess.Popen(self.fixture + [mode, str(debug)], stdin=subprocess.PIPE,
                                    stdout=subprocess.PIPE, text=True)
        try:
            readable, _, _ = select.select([debugger.stdout], [], [], 20)
            observed = debugger.stdout.readline().strip() if readable else "无标准输出"
            if observed != f"PAUSED {mode}":
                raise RuntimeError(f"未命中启动断点 {mode}，收到 {observed!r}：{self.log}")
            return debugger
        except BaseException:
            debugger.kill()
            debugger.wait(timeout=5)
            raise

    def kill_paused(self, debugger):
        try:
            launchctl("kill", "SIGKILL", self.target)
        finally:
            debugger.stdin.close()
            debugger.wait(timeout=10)
            self.unload()


def install_fixture(root, java, jar):
    fixture = Path(__file__).with_name("WorkspaceStartupFixture.java")
    with ZipFile(jar) as archive:
        for entry in archive.namelist():
            if entry.startswith(("BOOT-INF/lib/", "BOOT-INF/classes/db/migration/")) and not entry.endswith("/"):
                archive.extract(entry, root)
    classpath = os.pathsep.join(str(root / entry) for entry in ["BOOT-INF/lib/*", "BOOT-INF/classes"])
    subprocess.run([str(java.with_name("javac")), "--add-modules", "jdk.jdi", "-cp", classpath,
                    "-d", str(root), str(fixture)], check=True, timeout=15)
    return [str(java), "--enable-native-access=ALL-UNNAMED", "--add-modules", "jdk.jdi", "-cp",
            str(root) + os.pathsep + classpath, "WorkspaceStartupFixture"]


def observe_move(job, root, mode, results, timing):
    status, _ = job.ready()
    existing = job.workspace
    snapshot = existing / "snapshot"
    snapshot.mkdir(exist_ok=True)
    (snapshot / "retained.html").write_text("保留快照")
    destination = root / f"target-{mode}"
    pending = job.schedule_move(destination)
    job.unload()
    if mode != "normal":
        debugger = job.pause(mode)
        try:
            results[mode + " 中断"] = [job.listening(), existing.exists(), destination.exists(),
                                       len(list(root.glob(".planloom-relocation-*")))]
        finally:
            job.kill_paused(debugger)
    restarted, timing[mode] = job.ready()
    path = job.call("/api/settings/planning-space")[0]
    results[mode] = [status, pending, restarted, Path(path["directory"]).name, existing.exists(),
                     (destination / "snapshot/retained.html").read_text(),
                     query(destination / "planloom.db", "PRAGMA integrity_check"),
                     len(list(root.glob(".planloom-relocation-*")))]
    job.unload()


def observe(java, jar, root):
    fixture = install_fixture(root, java, jar)
    jobs, results, timing = [], {}, {}

    def job(name, legacy=False):
        instance = Job(root, name, java, jar, fixture, legacy)
        jobs.append(instance)
        return instance

    try:
        fresh = job("fresh")
        status, timing["建库"] = fresh.ready()
        results["建库"] = [status, len(fresh.call("/api/activity-tags")[0]["items"])]
        fresh.unload()

        normal_upgrade = job("normal-upgrade", legacy=True)
        status, timing["升级"] = normal_upgrade.ready()
        db = normal_upgrade.workspace / "planloom.db"
        results["升级"] = [status, migration_versions(db), query(db, "SELECT name FROM goal WHERE id=11")]
        normal_upgrade.unload()

        interrupted = job("interrupted-upgrade", legacy=True)
        debugger = interrupted.pause("upgrade")
        try:
            backup = next(interrupted.workspace.glob(".planloom-workspace-*/backup.db"))
            source = interrupted.workspace / "planloom.db"
            results["升级中断"] = [interrupted.listening(), migration_versions(source), migration_versions(backup)]
        finally:
            interrupted.kill_paused(debugger)
        status, timing["升级恢复"] = interrupted.ready()
        results["升级恢复"] = [status, migration_versions(source), query(source, "SELECT name FROM goal WHERE id=11"),
                              backup.exists()]
        interrupted.unload()

        for mode in ["normal", "move-copy", "move-published"]:
            observe_move(job(mode), root, mode, results, timing)
        return results, timing
    except BaseException:
        for instance in jobs:
            if instance.log.exists():
                print(instance.log.read_text()[-5000:])
        raise
    finally:
        for instance in reversed(jobs):
            instance.unload()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("java", type=Path)
    parser.add_argument("jar", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="planloom-trim-launchd-") as directory:
        observed, timing = observe(args.java.resolve(), args.jar.resolve(), Path(directory).resolve())
    rendered = json.dumps(observed, indent=2, ensure_ascii=False, sort_keys=True) + "\n"
    print(rendered, end="")
    print("launchd kickstart → 首个健康响应（秒）", json.dumps(timing, ensure_ascii=False))
    expected = Path(__file__).with_name("workspace-startup.expected.json").read_text()
    if rendered != expected:
        raise SystemExit("启动与恢复结果和期望快照不符")

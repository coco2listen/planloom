"""对临时 launchd 作业测量首次启动并复核启动中断后的恢复。"""
import argparse
from contextlib import closing, contextmanager
import hashlib
import json
import os
from pathlib import Path
import plistlib
import shutil
import signal
import socket
import sqlite3
import subprocess
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4
from zipfile import ZipFile

from cleanup import cleanup


OBSERVATION_TIMEOUT = 90


def free_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


def query(file, sql):
    with closing(sqlite3.connect(f"{file.as_uri()}?mode=ro", uri=True)) as connection:
        return connection.execute(sql).fetchone()[0]


def migration_versions(file):
    return query(file, "SELECT group_concat(version) FROM (SELECT version FROM flyway_schema_history ORDER BY installed_rank)")


def planning_space_columns(file):
    return query(file, "SELECT group_concat(name) FROM (SELECT name FROM pragma_table_info('planning_space') ORDER BY cid)")


def seed_legacy_planning_space(database, completed):
    with closing(sqlite3.connect(database)) as connection:
        connection.executescript("""
            PRAGMA foreign_keys = ON;
            INSERT INTO planning_space (id, setup_completed_at, created_at, updated_at)
            VALUES (1, 1000, 1000, 1000);
            INSERT INTO operation_record (id, channel, operation_type, occurred_at)
            VALUES (1, 'SYSTEM', 'PROVISION_PLANNING_SPACE', 1000), (2, 'WEB', 'SAVE_SCHEDULE_TEMPLATE', 1500);
            INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, operation_id, created_at)
            VALUES (1, '2000-01-01', '06:00', 'Asia/Shanghai', 1, 1000);
            INSERT INTO schedule_setting (id, focus_minutes, rest_minutes, updated_at) VALUES (1, 45, 15, 1000);
            INSERT INTO repetition_setting (id, updated_at) VALUES (1, 1000);
            INSERT INTO activity_tag (id, name, category, color_key, created_at, updated_at)
            VALUES (42, '旧作息标签', 'LIFE', 'free', 1500, 1500);
            INSERT INTO schedule_template_version (id, effective_at, saved_at, weekday_mask, operation_id)
            VALUES (1, 1500, 1500, 0, 2);
            INSERT INTO schedule_template_slot (id, template_version_id, weekday, start_time, end_time, activity_tag_id)
            VALUES (1, 1, 0, '06:00', '06:00', 42);
            INSERT INTO task (id, name, created_at, updated_at) VALUES (21, '旧任务', 1000, 1000);
        """)
        if completed:
            with connection:
                connection.execute("UPDATE planning_space SET welcome_ai_skipped=1, welcome_completed_at=2000")


def workspace_business(job):
    goal = job.call("/api/goals/11")[0]["goal"]
    task = job.call("/api/tasks/21")[0]["task"]
    schedule = job.call("/api/schedule")[0]
    business_day = job.call("/api/settings/business-day")[0]["current"]
    return {
        "目标": goal["name"],
        "任务": task["name"],
        "作息": [[slot["startTime"], slot["endTime"], slot["activityTag"]["name"]]
                 for slot in schedule["template"]["baseSlots"]],
        "专注及休息分钟": [schedule["settings"]["focusMinutes"], schedule["settings"]["restMinutes"]],
        "业务日期配置": [business_day["zoneId"], business_day["boundaryTime"]],
    }


def upgraded_workspace(job, status):
    source = job.workspace / "planloom.db"
    return {
        "启动状态": status,
        "迁移版本": migration_versions(source),
        "规划空间列": planning_space_columns(source),
        "初始配置标记": query(source, "SELECT setup_completed_at FROM planning_space"),
        "初始配置写入次数": query(source, "SELECT count(*) FROM operation_record"
                                          " WHERE operation_type='PROVISION_PLANNING_SPACE'"),
        "业务读回": workspace_business(job),
        "完整性": query(source, "PRAGMA integrity_check"),
        "外键问题数": query(source, "SELECT count(*) FROM pragma_foreign_key_check"),
        "临时升级目录数": len(list(job.workspace.glob(".planloom-workspace-*"))),
    }


def launchctl(*args, check=True):
    return subprocess.run(["/bin/launchctl", *args], check=check, text=True, capture_output=True, timeout=15)


class Job:
    def __init__(self, root, name, java, jar, fixture, legacy_version=None):
        self.home = root / name
        self.home.mkdir()
        self.java, self.jar, self.fixture = java, jar, fixture
        self.port = free_port()
        self.domain = f"gui/{os.getuid()}"
        self.target = None
        self.log = self.home / "process.log"
        self.workspace = self.home / "Planloom"
        self.loaded = False
        (self.home / "config.json").write_text(json.dumps({"port": self.port}))
        if legacy_version is not None:
            self.workspace.mkdir()
            self.fixture_run(self.workspace / "planloom.db", legacy_version)

    def fixture_run(self, *args, **kwargs):
        return subprocess.run(self.fixture + [str(value) for value in args], check=True, timeout=15, **kwargs)

    def load(self, label=None):
        argv = [str(self.java), "--enable-native-access=ALL-UNNAMED", f"-Duser.home={self.home}",
                "-jar", str(self.jar)]
        label = label or f"com.planloom.trim-probe.{uuid4().hex}"
        plist = self.home / (label + ".plist")
        plist.write_bytes(plistlib.dumps({
            "Label": label,
            "ProgramArguments": argv,
            "EnvironmentVariables": {"PLANLOOM_HOME": str(self.home), "SPRING_PROFILES_ACTIVE": "prod"},
            "StandardOutPath": str(self.log),
            "StandardErrorPath": str(self.log),
        }))
        launchctl("bootstrap", self.domain, str(plist))
        self.target = self.domain + "/" + label
        self.loaded = True

    def kick(self):
        process = launchctl("kickstart", "-p", self.target)
        return int(process.stdout.strip())

    def unload(self):
        if self.loaded:
            launchctl("bootout", self.target, check=False)
            deadline = time.monotonic() + 10
            while time.monotonic() < deadline:
                if launchctl("print", self.target, check=False).returncode != 0 and not self.listening():
                    self.loaded = False
                    return
                time.sleep(0.05)
            raise RuntimeError(f"无法移除临时 launchd 作业 {self.target}")

    def response(self, path, data=None, method=None, timeout=1, **headers):
        host = f"127.0.0.1:{self.port}"
        kwargs = {"Sec-Fetch-Site": "same-origin", "Origin": "http://" + host, **headers}
        body = None
        if data is not None:
            kwargs["Content-Type"] = "application/json"
            body = json.dumps(data).encode()
        try:
            with urlopen(Request(f"http://{host}{path}", body, kwargs, method=method), timeout=timeout) as result:
                return result.status, json.loads(result.read()), result.headers
        except HTTPError as error:
            return error.code, json.loads(error.read()), error.headers

    def call(self, path, data=None, **headers):
        _, result, headers = self.response(path, data, **headers)
        return result["data"], headers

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
        deadline = began + OBSERVATION_TIMEOUT
        last = "未收到响应"
        while time.monotonic() < deadline:
            try:
                response, _ = self.call("/api/health")
                if response["pid"] == pid:
                    return response["status"], round(time.monotonic() - began, 3)
                last = f"响应 PID={response.get('pid')}"
            except OSError as error:
                last = repr(error)
            time.sleep(0.05)
        raise RuntimeError(f"launchd 作业未能在 {OBSERVATION_TIMEOUT} 秒内返回健康检查：pid={pid}，{last}，日志 {self.log}")

    def csrf(self):
        _, headers = self.call("/api/health")
        cookie = headers["Set-Cookie"].split(";")[0]
        return {"Cookie": cookie, "X-XSRF-TOKEN": cookie.split("=", 1)[1]}

    def schedule_move(self, destination):
        data, _ = self.call("/api/settings/planning-space/relocation",
                            {"mode": "MOVE", "directory": str(destination), "deleteOldDirectory": False},
                            **self.csrf())
        return [data["pendingRelocation"]["mode"], data["pendingRelocation"]["deleteOldDirectory"]]

    def pause_during_copy(self, directory, pattern):
        self.load()
        pid = self.kick()
        deadline = time.monotonic() + OBSERVATION_TIMEOUT
        while time.monotonic() < deadline:
            for path in directory.glob(pattern):
                try:
                    copied = path.stat().st_size
                except FileNotFoundError:
                    continue
                if copied > 0:
                    os.kill(pid, signal.SIGSTOP)
                    try:
                        status = "尚未观测"
                        while time.monotonic() < deadline:
                            try:
                                status = subprocess.check_output(["/bin/ps", "-p", str(pid), "-o", "stat="],
                                    text=True, timeout=max(0, deadline - time.monotonic()))
                            except subprocess.TimeoutExpired as error:
                                raise RuntimeError(f"ps 查询超时：pid={pid}，最后状态={status.strip()}") from error
                            if status.strip().startswith("T"):
                                return pid, copied
                            time.sleep(0.01)
                        raise RuntimeError(f"临时 launchd 进程未进入暂停状态：pid={pid}，最后状态={status.strip()}")
                    except BaseException:
                        self.kill_paused(pid)
                        raise
            if self.listening():
                raise RuntimeError("SQLite 复制完成后才观测到临时文件，请增大夹具")
            time.sleep(0.002)
        raise RuntimeError("等待 SQLite 临时复制文件超时")

    def kill_paused(self, pid):
        os.kill(pid, signal.SIGKILL)
        self.unload()


def install_fixture(root, java, jar):
    fixture = Path(__file__).with_name("WorkspaceStartupFixture.java")
    with ZipFile(jar) as archive:
        for entry in archive.namelist():
            if entry.startswith(("BOOT-INF/lib/", "BOOT-INF/classes/db/migration/")) and not entry.endswith("/"):
                archive.extract(entry, root)
    classpath = os.pathsep.join(str(root / entry) for entry in ["BOOT-INF/lib/*", "BOOT-INF/classes"])
    subprocess.run([str(java.with_name("javac")), "-cp", classpath,
                    "-d", str(root), str(fixture)], check=True, timeout=15)
    return [str(java), "--enable-native-access=ALL-UNNAMED", "-cp",
            str(root) + os.pathsep + classpath, "WorkspaceStartupFixture"]


def add_copy_payload(database):
    with closing(sqlite3.connect(database, timeout=5)) as connection, connection:
        connection.execute("CREATE TABLE probe_payload (payload BLOB)")
        connection.execute("INSERT INTO probe_payload VALUES (zeroblob(?))", (256 * 1024 * 1024,))


def observe_move(job, root, mode, results, timing):
    status, _ = job.ready()
    existing = job.workspace
    snapshot = existing / "snapshot"
    html = snapshot / "retained.html"
    if mode == "move-copy":
        snapshot.mkdir(exist_ok=True)
        html.write_text("保留快照")
    destination = root / f"target-{mode}"
    pending = job.schedule_move(destination)
    job.unload()
    if mode == "normal":
        # 兼容在旧版保存但尚未执行的搬迁请求。
        config_path = job.home / "config.json"
        config = json.loads(config_path.read_text())
        config["pendingRelocation"].pop("sourceDatabaseKey")
        config["pendingRelocation"]["deleteOldDirectory"] = True
        config_path.write_text(json.dumps(config))
    if mode == "move-copy":
        source = existing / "planloom.db"
        add_copy_payload(source)
        pid, copied = job.pause_during_copy(root, ".planloom-relocation-*/planloom.db")
        try:
            results[mode + " 中断"] = [job.listening(), existing.exists(), destination.exists(),
                                       0 < copied < source.stat().st_size]
        finally:
            job.kill_paused(pid)
    restarted, timing[mode] = job.ready()
    path = job.call("/api/settings/planning-space")[0]
    target_html = destination / "snapshot/retained.html"
    results[mode] = [status, pending, restarted, Path(path["directory"]).name, existing.exists(),
                     (existing / "planloom.db").exists(), html.read_text() if html.exists() else None,
                     target_html.read_text() if target_html.exists() else None,
                     query(destination / "planloom.db", "PRAGMA integrity_check"),
                     len(list(root.glob(".planloom-relocation-*")))]
    job.unload()


def observe_managed_restart(job):
    label = "com.planloom.test." + hashlib.sha256(os.fsencode(job.home)).hexdigest()[:16]
    job.load(label)
    old_pid = job.kick()
    before = health_for(job, lambda pid: pid == old_pid)
    before_kind = job.call("/api/settings/runtime", timeout=5)[0]["processKind"]
    status, payload, headers = job.response("/api/settings/runtime/restart", method="POST", timeout=5, **job.csrf())
    if status != 200:
        return {"restart": [status, headers.get_content_type(), payload["code"]]}
    after = health_for(job, lambda pid: pid != old_pid)
    after_kind = job.call("/api/settings/runtime", timeout=5)[0]["processKind"]
    return {
        "restart": [status, headers.get_content_type(), payload],
        "before": [before["status"], before["service"], before_kind],
        "after": [after["status"], after["service"], after_kind],
        "replaced": after["pid"] != old_pid,
    }


def observe_unmanaged_restart(job):
    job.workspace.mkdir()
    kept = job.workspace / "keep.txt"
    kept.write_text("用户文件")
    destination = job.home.parent / "restart-new-workspace"
    launch_jar = job.home / "app.jar"
    shutil.copyfile(job.jar, launch_jar)
    arguments = ["--enable-native-access=ALL-UNNAMED", f"-Duser.home={job.home}",
                 "-jar", launch_jar.name, f"--PLANLOOM_HOME={job.home}", "@application-literal"]
    with unmanaged_child(job, arguments) as child:
        before = health_for(job, lambda pid: pid == child.pid)
        initial_runtime = job.call("/api/settings/runtime", timeout=5)[0]
        response = job.response("/api/settings/planning-space/relocation",
                                {"mode": "NEW", "directory": str(destination),
                                 "deleteOldDirectory": False}, **job.csrf())
        if response[0] != 200:
            raise RuntimeError(f"无法安排测试规划空间：{response[:2]}")
        pending = [response[0], response[1]["data"]["pendingRelocation"]["mode"], destination.exists()]
        log_path = job.home / "logs"
        log_path.touch()
        try:
            restart_path = "/api/settings/runtime/restart"
            token = (job.home / "mcp-token").read_text().strip()
            csrf_rejection = problem(job.response(restart_path, method="POST"))
            mcp_rejection = problem(job.response(restart_path, method="POST", Authorization=f"Bearer {token}"))
            refused = problem(job.response(restart_path, method="POST", timeout=5, **job.csrf()))
            after_refusal = job.call("/api/health")[0]
        finally:
            log_path.unlink()
        saved_jar = launch_jar.rename(launch_jar.with_suffix(".saved.jar"))
        try:
            launch_jar.mkdir()
            try:
                rejected_directory = observe_restart_rejection(job, child.pid)
            finally:
                launch_jar.rmdir()
            if rejected_directory[0] == 200:
                return {"jarDirectory": rejected_directory}
            launch_jar.write_text("invalid jar")
            try:
                rejected_corrupt_jar = observe_restart_rejection(job, child.pid)
            finally:
                launch_jar.unlink()
            if rejected_corrupt_jar[0] == 200:
                return {"jarDirectory": rejected_directory, "corruptJar": rejected_corrupt_jar}
        finally:
            saved_jar.rename(launch_jar)
        status, payload, headers = job.response(restart_path, method="POST", timeout=5, **job.csrf())
        if status != 200:
            return {"restart": [status, headers.get_content_type(), payload["code"]]}
        exit_code = child.wait(timeout=45)
        after = health_for(job, lambda pid: pid != child.pid)
        runtime = job.call("/api/settings/runtime", timeout=5)[0]
        workspace = job.call("/api/settings/planning-space")[0]
        return {
            "restart": [status, headers.get_content_type(), payload],
            "before": [before["status"], before["service"], initial_runtime["processKind"]],
            "after": [after["status"], after["service"], runtime["processKind"]],
            "replaced": after["pid"] != child.pid,
            "rejected": [csrf_rejection, mcp_rejection, refused, after_refusal["status"],
                         after_refusal["pid"] == child.pid],
            "jarDirectory": rejected_directory,
            "corruptJar": rejected_corrupt_jar,
            "normalStop": [exit_code, initial_runtime["lastNormalStopAt"] is None,
                           runtime["lastNormalStopAt"] is not None],
            "planningSpace": [pending, Path(workspace["location"]["path"]).name,
                              workspace.get("pendingRelocation"), kept.read_text()],
        }

def observe_argfile_restart(job):
    launcher = job.home / "launcher.args"
    launch_jar = job.home / "@app.jar"
    shutil.copyfile(job.jar, launch_jar)
    # 参数文件关闭展开后，启动器应把 @app.jar 当作服务程序路径。
    launcher.write_text(f'''--enable-native-access=ALL-UNNAMED
"-Duser.home={job.home}"
--disable-@files
''')
    arguments = ["@" + launcher.name, "-jar", launch_jar.name, f"--PLANLOOM_HOME={job.home}"]
    with unmanaged_child(job, arguments) as child:
        health_for(job, lambda pid: pid == child.pid)
        saved = launcher.rename(launcher.with_suffix(".saved"))
        try:
            rejection = observe_restart_rejection(job, child.pid)
        finally:
            saved.rename(launcher)
        if rejection[0] == 200:
            return {"missingArgfile": rejection}
        response = job.response("/api/settings/runtime/restart", method="POST", timeout=5, **job.csrf())
        restart = problem(response)
        if response[0] != 200:
            return {"missingArgfile": rejection, "restoredArgfile": restart}
        exit_code = child.wait(timeout=45)
        after = health_for(job, lambda pid: pid != child.pid)
        return {"missingArgfile": rejection, "restoredArgfile": [*restart, exit_code, after["pid"] != child.pid]}


@contextmanager
def unmanaged_child(job, arguments):
    with job.log.open("w") as log:
        child = subprocess.Popen([str(job.java), *arguments], stdout=log, stderr=subprocess.STDOUT,
                                 cwd=job.home, start_new_session=True)
        try:
            yield child
        finally:
            # 重启前后进程均属于本次测试单独创建的进程组。
            try:
                os.killpg(child.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
            child.wait(timeout=15)
            deadline = time.monotonic() + 15
            while job.listening():
                if time.monotonic() >= deadline:
                    raise RuntimeError("临时非受管进程没有释放端口")
                time.sleep(0.05)


def observe_restart_rejection(job, pid):
    response = job.response("/api/settings/runtime/restart", method="POST", timeout=5, **job.csrf())
    if response[0] == 200:
        return problem(response)
    after = job.call("/api/health")[0]
    return [*problem(response), after["pid"] == pid]


def problem(response):
    status, payload, headers = response
    return [status, headers.get_content_type(), payload["code"]]


def health_for(job, matches):
    deadline = time.monotonic() + OBSERVATION_TIMEOUT
    while time.monotonic() < deadline:
        try:
            status, payload, _ = job.response("/api/health")
            health = payload["data"]
            if status == 200 and matches(health["pid"]):
                return health
        except OSError:
            pass
        time.sleep(0.05)
    raise RuntimeError(f"服务未在原地址返回预期进程的健康状态：{job.log}")


def observe(java, jar, root):
    fixture = install_fixture(root, java, jar)
    jobs, results, timing = [], {}, {}

    def job(name, legacy_version=None):
        instance = Job(root, name, java, jar, fixture, legacy_version)
        jobs.append(instance)
        return instance

    try:
        fresh = job("fresh")
        status, timing["建库"] = fresh.ready()
        fresh_db = fresh.workspace / "planloom.db"
        results["建库"] = {
            "启动状态": status,
            "迁移版本": migration_versions(fresh_db),
            "规划空间列": planning_space_columns(fresh_db),
            "初始配置已写入": query(fresh_db, "SELECT setup_completed_at FROM planning_space") is not None,
            "默认标签数": len(fresh.call("/api/activity-tags")[0]["items"]),
            "默认日界": fresh.call("/api/settings/business-day")[0]["current"]["boundaryTime"],
        }
        fresh.unload()

        normal_upgrade = job("normal-upgrade", legacy_version="6")
        db = normal_upgrade.workspace / "planloom.db"
        legacy_html = normal_upgrade.workspace / "snapshot/planloom-snapshot.html"
        legacy_html.parent.mkdir()
        legacy_html.write_text("升级前的 HTML 快照")
        prior_version = migration_versions(db)
        status, timing["升级"] = normal_upgrade.ready()
        upgraded = [
            status, prior_version, migration_versions(db), query(db, "SELECT name FROM goal WHERE id=11"),
            query(db, "SELECT count(*) FROM sqlite_schema WHERE type = 'table' AND name = 'snapshot_state'"),
        ]
        normal_upgrade.unload()
        results["升级"] = [
            *upgraded,
            legacy_html.read_text(), (normal_upgrade.home / "runtime-snapshot.json").exists(),
        ]

        for completed in [False, True]:
            scenario = "已完成引导" if completed else "未完成引导"
            legacy = job("completed-upgrade" if completed else "uncompleted-upgrade", legacy_version="9")
            source = legacy.workspace / "planloom.db"
            seed_legacy_planning_space(source, completed)
            prior = [migration_versions(source), query(source, "SELECT welcome_completed_at FROM planning_space")]
            if completed:
                add_copy_payload(source)
                pid, copied = legacy.pause_during_copy(legacy.workspace, ".planloom-workspace-*/backup.partial")
                try:
                    results["升级中断"] = [legacy.listening(), migration_versions(source),
                                         0 < copied < source.stat().st_size]
                finally:
                    legacy.kill_paused(pid)
            status, timing[scenario] = legacy.ready()
            results[scenario + "的旧库升级"] = {"升级前": prior, "升级后": upgraded_workspace(legacy, status)}
            legacy.unload()

        for version in ["11", "12"]:
            legacy = job(f"legacy-delete-{version}", legacy_version=version)
            source = legacy.workspace / "planloom.db"
            seed_legacy_planning_space(source, False)
            with closing(sqlite3.connect(source)) as connection:
                connection.executescript("""
                    PRAGMA foreign_keys = ON;
                    INSERT INTO operation_record (id, channel, operation_type, occurred_at)
                    VALUES (3, 'WEB', 'DELETE_EXECUTION_SEGMENT', 2500);
                    INSERT INTO deletion_record (id, entity_type, entity_id, operation_id, deleted_at)
                    VALUES (1, 'EXECUTION_SEGMENT', 31, 3, 2500);
                    """)
            prior = migration_versions(source)
            status, timing[f"V{version} 升级"] = legacy.ready()
            results[f"V{version} 旧库升级"] = {
                "升级前": prior, "升级后": upgraded_workspace(legacy, status),
                "历史删除记录数": query(source, "SELECT count(*) FROM deletion_record"),
                "删除业务日关联数": query(source, "SELECT count(*) FROM execution_deletion_day"),
            }
            legacy.unload()

        for mode in ["normal", "move-copy"]:
            observe_move(job(mode), root, mode, results, timing)
        results["非受管进程重启"] = observe_unmanaged_restart(job("unmanaged restart"))
        results["非受管参数文件启动"] = observe_argfile_restart(job("argfile restart"))
        results["受管进程重启"] = observe_managed_restart(job("managed-restart"))
        return results, timing
    except BaseException:
        for instance in jobs:
            for log in (instance.log, instance.home / "logs/restart.log"):
                if log.exists():
                    print(log.read_text()[-5000:])
        raise
    finally:
        cleanup(*(instance.unload for instance in reversed(jobs)))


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

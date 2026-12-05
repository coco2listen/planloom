"""重建含正式计划、执行和复习历史的 V19 SQLite 测试母本。"""

import argparse
import json
import os
from contextlib import closing
from pathlib import Path
import shutil
import socket
import sqlite3
import subprocess
import tempfile
import time
from urllib.request import Request, urlopen
from zipfile import ZipFile

def build_fixture(root, java, jar):
    fixture = Path(__file__).with_name("WorkspaceStartupFixture.java")
    with ZipFile(jar) as archive:
        for entry in archive.namelist():
            if entry.startswith(("BOOT-INF/lib/", "BOOT-INF/classes/db/migration/")) and not entry.endswith("/"):
                archive.extract(entry, root)
    classpath = os.pathsep.join(str(root / entry) for entry in ("BOOT-INF/lib/*", "BOOT-INF/classes"))
    subprocess.run([java.with_name("javac"), "-cp", classpath, "-d", root, fixture], check=True, timeout=15)
    return [java, "--enable-native-access=ALL-UNNAMED", "-cp",
            str(root) + os.pathsep + classpath, "WorkspaceStartupFixture"]


def prepare(java, jar, output):
    seed = Path(__file__).resolve().parents[1] / "resources" / "legacy-formal-plan-v19.sql"
    with tempfile.TemporaryDirectory(prefix="planloom-v19-") as directory:
        root = Path(directory)
        database = root / "planloom.db"
        fixture = build_fixture(root, java, jar)
        subprocess.run([*fixture, str(database), "19"], check=True, timeout=15)
        with closing(sqlite3.connect(database)) as connection, connection:
            connection.executescript("PRAGMA foreign_keys = ON;\n" + seed.read_text(encoding="utf-8"))
            connection.execute(
                "INSERT INTO task_goal_link(task_id, goal_id, created_at, updated_at) VALUES (10, 11, 1, 1)"
            )
            connection.execute(
                "INSERT INTO task_goal_period(task_id, goal_id, valid_from_at) VALUES (10, 11, 1)"
            )
        with database.open("rb") as source, output.open("xb") as destination:
            shutil.copyfileobj(source, destination)


def serve_copy(java, jar, baseline):
    with tempfile.TemporaryDirectory(prefix="planloom-upgrade-") as directory:
        root = Path(directory).resolve()
        workspace = root / "workspace"
        workspace.mkdir()
        shutil.copyfile(baseline, workspace / "planloom.db")
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        (root / "config.json").write_text(json.dumps({"port": port, "workspace": str(workspace)}))
        env = {**os.environ, "PLANLOOM_HOME": str(root)}
        url = f"http://127.0.0.1:{port}"
        with (root / "server.log").open("w+") as log, subprocess.Popen(
            [java, "--enable-native-access=ALL-UNNAMED", f"-Duser.home={root}", "-jar", jar,
             "--spring.profiles.active=test", f"--server.port={port}",
             f"--spring.datasource.url=jdbc:sqlite:{workspace / 'planloom.db'}"],
            env=env, stdout=log, stderr=subprocess.STDOUT,
        ) as child:
            try:
                deadline = time.monotonic() + 20
                request = Request(url + "/api/health", headers={"Sec-Fetch-Site": "same-origin"})
                while time.monotonic() < deadline and child.poll() is None:
                    try:
                        with urlopen(request, timeout=1) as response:
                            data = json.load(response)["data"]
                            if data["pid"] == child.pid and data["status"] == "UP":
                                break
                    except OSError:
                        pass
                    time.sleep(0.1)
                else:
                    log.seek(0)
                    raise RuntimeError(f"隔离服务未就绪：\n{log.read()}")
                print(url + "/day/2026-11-20", flush=True)
                input("按回车结束本次验证。")
            finally:
                if child.poll() is None:
                    child.terminate()
                    try:
                        child.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        child.kill()
                        child.wait(timeout=5)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("java", type=Path)
    parser.add_argument("jar", type=Path)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("--serve-copy", action="store_true", help="启动已有母本的隔离副本")
    args = parser.parse_args()
    action = serve_copy if args.serve_copy else prepare
    action(args.java.resolve(strict=True), args.jar.resolve(strict=True), args.baseline)

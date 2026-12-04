"""重建含正式计划、执行和复习历史的 V19 SQLite 测试母本。"""

import argparse
from contextlib import closing
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile

from workspace_startup import Job, install_fixture


def prepare(java, jar, output):
    seed = Path(__file__).resolve().parents[1] / "resources" / "legacy-formal-plan-v19.sql"
    with tempfile.TemporaryDirectory(prefix="planloom-v19-") as directory:
        root = Path(directory)
        database = root / "planloom.db"
        fixture = install_fixture(root, java, jar)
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
        job = Job(Path(directory), "isolated", java, jar, [])
        job.workspace.mkdir()
        shutil.copyfile(baseline, job.workspace / "planloom.db")
        try:
            status, _ = job.ready()
            if status != "UP":
                raise RuntimeError(f"隔离服务未就绪：{status}")
            print(f"http://127.0.0.1:{job.port}/day/2026-11-20", flush=True)
            input("按回车结束本次验证。")
        finally:
            job.unload()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("java", type=Path)
    parser.add_argument("jar", type=Path)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("--serve-copy", action="store_true", help="启动已有母本的隔离副本")
    args = parser.parse_args()
    action = serve_copy if args.serve_copy else prepare
    action(args.java.resolve(strict=True), args.jar.resolve(strict=True), args.baseline)

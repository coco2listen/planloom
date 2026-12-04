"""重建含正式计划、执行和复习历史的 V19 SQLite 测试母本。"""

import argparse
from contextlib import closing
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile

from workspace_startup import install_fixture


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


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("java", type=Path)
    parser.add_argument("jar", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.java.resolve(), args.jar.resolve(), args.output)

"""增加与候选依赖无关的任务链，观察生产查询的决定和 SQLite 虚拟机开销。"""
from contextlib import closing
import json
from pathlib import Path
import re
import sqlite3
import xml.etree.ElementTree as ET


RESOURCES = Path(__file__).resolve().parents[2] / "main/resources"
GRAPH = RESOURCES / "mapper/task/TaskGraphMapper.xml"
INSERT = "INSERT INTO task(id, parent_id, name, created_at, updated_at) VALUES (?, ?, '示例', 0, 0)"


def observe(db, query, source, target):
    steps = 0

    def progress():
        nonlocal steps
        steps += 1
        return 0

    db.set_progress_handler(progress, 1)
    try:
        row = db.execute(query, {
            "parents": "[]",
            "dependencies": json.dumps([{"taskId": source, "dependsOnTaskId": target}]),
            "replacedSources": json.dumps([source]),
        }).fetchone()
    finally:
        db.set_progress_handler(None, 0)
    return row[1] if row else "OK", steps


def run():
    # 复用当前映射的整条静态查询，只将 MyBatis 的值占位符转换为 SQLite 绑定参数。
    element = ET.parse(GRAPH).find(".//select[@id='findViolation']")
    query = re.sub(r"#\{(\w+)\}", r":\1", element.text)
    decisions = [(1, 3, "OK"), (2, 1, "ANCESTOR"), (1, 2, "DESCENDANT")]
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute("PRAGMA foreign_keys=ON")
        migrations = sorted((RESOURCES / "db/migration").glob("V*__*.sql"),
                            key=lambda path: int(path.name[1:].split("__", 1)[0]))
        for path in migrations:
            db.executescript(path.read_text())
        # 初始图仅有 2 的父节点 1；3 独立。
        db.executemany(INSERT, [(1, None), (2, 1), (3, None)])
        original = [observe(db, query, source, target) for source, target, _ in decisions]
        failures = []
        previous = 0
        lengths = (1, 8, 64, 256)
        for depth in lengths:
            db.executemany(INSERT, ((4 + i, 3 + i if i else None) for i in range(previous, depth)))
            previous = depth
            for (source, target, expected), (initial, initial_steps) in zip(decisions, original):
                outcome, steps = observe(db, query, source, target)
                # 允许查询计划的常数开销波动；无关父链不应触发随深度增加的遍历。
                if initial != expected or outcome != expected or steps > 2 * initial_steps:
                    failures.append([depth, source, target, initial, outcome, initial_steps, steps])
    return json.dumps({"cases": len(lengths) * len(decisions), "counterexamples": failures})


if __name__ == "__main__":
    result = run()
    if result != '{"cases": 12, "counterexamples": []}':
        raise SystemExit(result)
    print(result)

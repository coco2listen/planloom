"""通过 Redocly 和 Python 的 CLI 验证契约结构变换。"""

from collections import defaultdict
from contextlib import redirect_stdout
from copy import deepcopy
from difflib import unified_diff
from io import StringIO
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import os
import subprocess
import sys

import yaml


HERE = Path(__file__).resolve().parent
RESULT_SCHEMA = "PlanItemWriteResultVOResult"
RESULTS = (
    {"$ref": f"#/components/schemas/{RESULT_SCHEMA}"},
    {"$ref": "#/components/schemas/VoidResult"},
)
VO = {"$ref": "#/components/schemas/PlanItemWriteResultVO"}


def run(command):
    return subprocess.run(command, cwd=HERE, capture_output=True, text=True, timeout=90,
                          env={**os.environ, "REDOCLY_TELEMETRY": "off"})


def write_spec(directory, name, spec):
    path = directory / f"{name}.json"
    path.write_text(json.dumps(spec, ensure_ascii=False), encoding="utf-8")
    return path


def response(schema):
    return {"description": "Success", "content": {"application/json": {"schema": schema}}}


def add_operation(spec, label, schema, *, shared=False, status="200", method="post", lookup=False):
    path = f"/api/contract-fixtures/{label}" + ("/result" if lookup else "")
    operation_id = "contractFixture" + "".join(part.title() for part in label.split("-"))
    success = response(schema)
    if shared:
        spec["components"]["responses"][operation_id] = success
        success = {"$ref": f"#/components/responses/{operation_id}"}
    spec["paths"][path] = {
        method: {
            "operationId": operation_id,
            "summary": label,
            "security": [{"csrfHeader": []}],
            "responses": {
                status: success,
                "401": {"$ref": "#/components/responses/Unauthorized"},
                "403": {"$ref": "#/components/responses/Forbidden"},
            },
        },
    }
    return path


def lint_responses(base, directory):
    spec = deepcopy(base)
    labels = {}

    # 用三种成功状态组合内联/共享表示，再把同一个信封换成裸 VO。
    for status, storage, wrapper in product(("200", "201", "202"), ("inline", "shared"), ("result", "vo")):
        label = f"f019-{status}-{storage}-{wrapper}"
        path = add_operation(spec, label, RESULTS[0] if wrapper == "result" else VO,
                             shared=storage == "shared", status=status)
        labels[path] = label

    # 分支次序可变，每个位置的裸 VO 都应被识别。普通成功及其他方法不享有同一例外。
    for ordering, invalid_position in product(("forward", "reverse"), (None, 0, 1)):
        branches = list(RESULTS if ordering == "forward" else reversed(RESULTS))
        outcome = "all-results" if invalid_position is None else f"bad-{invalid_position + 1}"
        if invalid_position is not None:
            branches[invalid_position] = VO
        label = f"f018-{ordering}-{outcome}"
        path = add_operation(spec, label, {"oneOf": branches}, lookup=True)
        labels[path] = label
    for label, method, status, lookup in (
        ("f018-ordinary-path", "post", "200", False),
        ("f018-other-method", "get", "200", True),
        ("f018-other-status", "post", "201", True),
    ):
        path = add_operation(spec, label, {"oneOf": list(RESULTS)}, method=method, status=status, lookup=lookup)
        labels[path] = label

    # 使用真正的计划项回执组件形状，将其 data 编码换为历史写法或添加同级字段。
    component_labels = {}
    for storage, representation in product(("inline", "shared"), ("anyof", "oneof", "sibling")):
        label = f"f073-{storage}-{representation}"
        name = f"Nullable{storage.title()}{representation.title()}Result"
        schema = deepcopy(spec["components"]["schemas"][RESULT_SCHEMA])
        values = [VO, {"type": "null"}]
        data = {"oneOf": values} if representation == "oneof" else {"anyOf": values}
        if representation == "sibling":
            data["description"] = "A disallowed sibling"
        schema["properties"]["data"] = data
        spec["components"]["schemas"][name] = schema
        path = add_operation(spec, label, {"$ref": f"#/components/schemas/{name}"},
                             shared=storage == "shared", lookup=True)
        labels[path] = label
        component_labels[name] = label

    path = write_spec(directory, "responses", spec)
    result = run([HERE / "node_modules/.bin/redocly", "lint", path, "--config", HERE / "redocly.yaml",
                  "--format", "json"])
    try:
        report = json.loads(result.stdout)
    except json.JSONDecodeError as error:
        raise RuntimeError(f"Redocly did not return a report (exit {result.returncode}): {result.stderr}") from error

    errors_by_case = defaultdict(list)
    other_errors = []
    for problem in report["problems"]:
        if problem["severity"] != "error":
            continue
        for location in problem["location"]:
            parts = location["pointer"].split("/")
            item = parts[2].replace("~1", "/").replace("~0", "~") if len(parts) > 2 else ""
            label = labels.get(item) if parts[1:2] == ["paths"] else None
            if parts[1:3] == ["components", "schemas"] and len(parts) > 3:
                label = component_labels.get(parts[3])
            if label is None:
                other_errors.append(f'{problem["ruleId"]} {location["pointer"]}')
            else:
                target = "/".join(parts[3:] if parts[1] == "paths" else parts[4:])
                errors_by_case[label].append(f'{problem["ruleId"]} {target}')
    print(f'Redocly exit {result.returncode}, error count {report["totals"]["errors"]}')
    for label in sorted(labels.values()):
        observations = errors_by_case[label]
        print(f'{label}: {"; ".join(sorted(observations)) if observations else "accepted"}')
    for error in sorted(other_errors):
        print(f"Unexpected Redocly error: {error}")


def check_path_metadata(base, directory):
    original = write_spec(directory, "original", base)
    variant = deepcopy(base)
    # 在真正的变异测试定位器之前加入非 Operation 字段。列表、文本和对象均为合法 Path Item 元数据。
    metadata = {
        "parameters": [{"name": "X-Contract-Fixture", "in": "header", "schema": {"type": "string"}}],
        "summary": "Path summary",
        "description": "Path description",
        "servers": [{"url": "/"}],
        "x-contract-fixture": {"operationId": "createGoal", "description": "non-operation metadata"},
    }
    for index, (path, operations) in enumerate(variant["paths"].items()):
        decoration = deepcopy(metadata)
        if index % 2 == 0:
            variant["paths"][path] = {**decoration, **operations}
        else:
            variant["paths"][path] = {**operations, **decoration}
    decorated = write_spec(directory, "path-metadata", variant)

    for script in ("contract-checks.py", "contract-checks-mutations.py"):
        before = run([sys.executable, HERE / script, original])
        after = run([sys.executable, HERE / script, decorated])
        print(f"F074 {script}: exits {before.returncode}/{after.returncode}")
        if script == "contract-checks-mutations.py":
            print("\n".join(line for line in after.stdout.splitlines() if line.startswith("== ")))
        for line in unified_diff(before.stdout.splitlines(), after.stdout.splitlines(), "original", "metadata"):
            print(line)
        for result in (before, after):
            if result.stderr:
                print(result.stderr.rstrip())


def main():
    if len(sys.argv) != 2:
        sys.exit(f"用法：{sys.argv[0]} <openapi.yaml>")
    with Path(sys.argv[1]).open(encoding="utf-8") as source:
        contract = yaml.safe_load(source)
    output = StringIO()
    with TemporaryDirectory(prefix="contract-properties-") as temporary, redirect_stdout(output):
        directory = Path(temporary)
        lint_responses(contract, directory)
        check_path_metadata(contract, directory)
    actual = output.getvalue()
    expected = (HERE / "contract-checks-properties.expected.txt").read_text(encoding="utf-8")
    if actual != expected:
        sys.stderr.writelines(unified_diff(expected.splitlines(keepends=True), actual.splitlines(keepends=True),
                                          "expected", "observed"))
        return 1
    print(actual, end="")
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""枚举清理步骤的成功或失败，核对执行顺序及原异常的诊断。"""
from contextlib import redirect_stderr
from io import StringIO
from itertools import product
import json

from cleanup import cleanup


def observe(failures, original):
    visited = []
    stderr = StringIO()

    def release(index):
        visited.append(index)
        if failures[index]:
            raise OSError(str(index))

    actions = [lambda i=i: release(i) for i in range(len(failures))]
    with redirect_stderr(stderr):
        try:
            try:
                if original is not None:
                    raise original
            finally:
                cleanup(*actions)
        except ExceptionGroup as group:
            details = [str(error) for error in group.exceptions]
            return visited, str(group.args[0]), details
        except (ValueError, SystemExit) as error:
            notes = getattr(error, "__notes__", []) + stderr.getvalue().splitlines()
            return visited, "original" if error is original else repr(error), notes
    return visited, "ok", []


def main():
    cases = 0
    counterexamples = []
    for failures in product([False, True], repeat=4):
        failed = [str(i) for i, fail in enumerate(failures) if fail]
        for original in [None, ValueError("test failure"), SystemExit(1)]:
            if original is None:
                outcome = "Unable to clean up runtime test resources" if failed else "ok"
                details = failed
            else:
                outcome = "original"
                details = [f"Runtime test cleanup failed: OSError('{i}')" for i in failed]
            actual = observe(failures, original)
            if actual != (list(range(4)), outcome, details):
                counterexamples.append([failures, repr(original), actual])
            cases += 1
    actual = json.dumps({"cases": cases, "counterexamples": counterexamples})
    expected = '{"cases": 48, "counterexamples": []}'
    if actual != expected:
        raise SystemExit(actual)
    print(actual)


if __name__ == "__main__":
    main()

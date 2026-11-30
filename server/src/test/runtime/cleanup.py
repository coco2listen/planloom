"""在清理剩余资源后报告错误，保留测试失败的原始诊断。"""
import sys


def cleanup(*actions):
    active_error = sys.exception()
    errors = []
    for action in actions:
        try:
            action()
        except Exception as error:
            errors.append(error)
    if not errors:
        return
    if active_error is None:
        raise ExceptionGroup("Unable to clean up runtime test resources", errors)
    for error in errors:
        note = f"Runtime test cleanup failed: {error!r}"
        if isinstance(active_error, SystemExit):
            print(note, file=sys.stderr)
        else:
            active_error.add_note(note)

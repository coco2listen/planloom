"""通过独立的伪 Maven 与 ECJ 进程回归报告的错误边界。"""
import difflib
import json
import os
from pathlib import Path
from shutil import copyfile
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile


def observe(directory):
    server = directory / "server"
    extension = directory / "extension"
    (server / ".mvn").mkdir(parents=True)
    (extension / "server/plugins").mkdir(parents=True)
    (directory / ".vscode").mkdir()
    (directory / ".vscode/java.prefs").touch()
    (extension / "server/plugins/org.eclipse.jdt.core.compiler.batch_fixture.jar").touch()
    annotations = {name: "fixture." + name for name in ("nonnull", "nullable", "nonnullbydefault")}
    (extension / "package.json").write_text(json.dumps({"contributes": {"configuration": [{
        "properties": {f"java.compile.nullAnalysis.{name}": {"default": [annotation]}
                       for name, annotation in annotations.items()},
    }]}}))
    classpath = directory / "lombok-fixture.jar"
    with ZipFile(classpath, "w") as jar:
        for annotation in annotations.values():
            jar.writestr(annotation.replace(".", "/") + ".class", "")
    maven = server / "mvnw"
    maven.write_text(
        f"#!{sys.executable}\n"
        "from pathlib import Path\nimport sys\n"
        "output = next(arg.split('=', 1)[1] for arg in sys.argv if arg.startswith('-Dmdep.outputFile='))\n"
        f"Path(output).write_text({str(classpath)!r})\n"
    )
    maven.chmod(0o700)
    report = server / ".mvn/ecj-report.py"
    copyfile(Path(__file__).with_name(report.name), report)
    report_parent = server / "target/ecj"
    report_parent.mkdir(parents=True)
    stale = report_parent / "shared.xml"
    stale.write_text(
        f'<compiler><source path="{server / "Stale.java"}"><problems>'
        '<problem severity="WARNING" id="STALE"/></problems></source></compiler>'
    )
    java_home = directory / "jdk"
    java = java_home / "bin/java"
    java.parent.mkdir(parents=True)
    java.write_text(
        f"#!{sys.executable}\n"
        "from pathlib import Path\nimport os, sys\n"
        "mode = os.environ['PLANLOOM_ECJ_FIXTURE_MODE']\n"
        "print('ECJ diagnostic for ' + mode)\n"
        "report = Path(sys.argv[sys.argv.index('-log') + 1])\n"
        "if mode == 'bad-xml': report.write_text('<compiler>')\n"
        "if mode == 'valid-xml': report.write_text('<compiler/>')\n"
        "sys.exit(0 if mode == 'valid-xml' else 17)\n"
    )
    java.chmod(0o700)

    outcomes = {}
    for mode in ("no-xml", "bad-xml", "valid-xml", "cannot-start"):
        previous = set(report_parent.glob("shared-*/"))
        result = subprocess.run([sys.executable, report, extension], timeout=20, text=True, capture_output=True,
                                env={**os.environ, "PLANLOOM_ECJ_FIXTURE_MODE": mode,
                                     "JAVA_HOME": str(directory / "missing" if mode == "cannot-start" else java_home)})
        run, = set(report_parent.glob("shared-*/")) - previous
        log = run / "shared.log"
        outcomes[mode] = {
            "exit": result.returncode,
            "summary": result.stdout.splitlines()[-1:] if result.stdout else [],
            "stderr": result.stderr.split("：", 1)[0].strip(),
            "logPathReported": str(log) in result.stderr,
            "diagnostic": log.read_text().strip(),
        }
    return outcomes


EXPECTED = r'''{
  "bad-xml": {
    "diagnostic": "ECJ diagnostic for bad-xml",
    "exit": 17,
    "logPathReported": true,
    "stderr": "ECJ 退出码 17，报告读取失败",
    "summary": []
  },
  "cannot-start": {
    "diagnostic": "",
    "exit": 1,
    "logPathReported": true,
    "stderr": "无法运行 ECJ",
    "summary": []
  },
  "no-xml": {
    "diagnostic": "ECJ diagnostic for no-xml",
    "exit": 17,
    "logPathReported": true,
    "stderr": "ECJ 退出码 17，报告读取失败",
    "summary": []
  },
  "valid-xml": {
    "diagnostic": "ECJ diagnostic for valid-xml",
    "exit": 0,
    "logPathReported": true,
    "stderr": "ECJ 退出码 0；日志",
    "summary": [
      "合计\t0"
    ]
  }
}
'''


if __name__ == "__main__":
    with TemporaryDirectory(prefix="planloom-ecj-") as temporary:
        actual = json.dumps(observe(Path(temporary).resolve()), ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    if actual != EXPECTED:
        raise SystemExit("".join(difflib.unified_diff(EXPECTED.splitlines(keepends=True), actual.splitlines(keepends=True),
                                                  fromfile="expected", tofile="actual")))
    print(actual, end="")

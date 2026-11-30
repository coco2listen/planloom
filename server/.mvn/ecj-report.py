#!/usr/bin/env python3
"""用 VS Code Java 扩展自带的 ECJ 生成 XML 报告及分类统计。"""

import argparse
from collections import Counter
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from zipfile import ZipFile


def read_classpath(path):
    return path.read_text().strip().split(os.pathsep)


def write_preferences(extension, compile_classpath, prefs, include_unchecked_nulls):
    settings = json.loads((extension / "package.json").read_text())
    definitions = {
        name: definition
        for group in settings["contributes"]["configuration"]
        for name, definition in group["properties"].items()
    }
    class_names = set()
    for jar in compile_classpath:
        with ZipFile(jar) as archive:
            class_names.update(archive.namelist())

    with prefs.open("w") as output:
        # JDT LS 与 ECJ 批处理模式的默认检查级别有差异。
        print("org.eclipse.jdt.core.compiler.problem.redundantSuperinterface=warning", file=output)
        for option in ("missingSerialVersion", "unusedLambdaParameter", "unhandledWarningToken", "forbiddenReference"):
            print(f"org.eclipse.jdt.core.compiler.problem.{option}=ignore", file=output)
        output.write(Path("../.vscode/java.prefs").read_text())
        print("org.eclipse.jdt.core.compiler.annotation.nullanalysis=enabled", file=output)
        for option in ("nonnull", "nullable", "nonnullbydefault"):
            candidates = definitions[f"java.compile.nullAnalysis.{option}"]["default"]
            annotation = next(name for name in candidates if name.replace(".", "/") + ".class" in class_names)
            print(f"org.eclipse.jdt.core.compiler.annotation.{option}={annotation}", file=output)
        # JDT LS 会在 automatic 模式下设置这些选项。
        for option in ("nullReference", "potentialNullReference", "nullSpecViolation", "nullAnnotationInferenceConflict"):
            print(f"org.eclipse.jdt.core.compiler.problem.{option}=warning", file=output)
        print("org.eclipse.jdt.core.compiler.problem.syntacticNullAnalysisForFields=enabled", file=output)
        if include_unchecked_nulls:
            print("org.eclipse.jdt.core.compiler.problem.nullUncheckedConversion=warning", file=output)


def print_counts(report):
    files = Counter()
    categories = Counter()
    for source in ET.parse(report).findall(".//source"):
        path = Path(source.attrib["path"]).relative_to(Path.cwd())
        for problem in source.findall("./problems/problem"):
            category = problem.get("optionKey") or problem.attrib["id"]
            categories[problem.attrib["severity"], category.rsplit(".", 1)[-1]] += 1
            files[path.as_posix()] += 1

    print("问题数\t严重级别\t类别")
    for (severity, category), count in sorted(categories.items()):
        print(f"{count}\t{severity}\t{category}")
    print("\n问题数\t文件")
    for path, count in sorted(files.items()):
        print(f"{count}\t{path}")
    print(f"\n合计\t{files.total()}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("extension", type=Path, help="VS Code 的 redhat.java 扩展目录")
    parser.add_argument("--include-unchecked-nulls", action="store_true", help="复现关闭检查前的诊断")
    args = parser.parse_args()
    extension = args.extension.expanduser().resolve()
    ecj, = sorted((extension / "server/plugins").glob("org.eclipse.jdt.core.compiler.batch_*.jar"))

    os.chdir(Path(__file__).resolve().parents[1])
    status = "before" if args.include_unchecked_nulls else "shared"
    directory = Path("target/ecj")
    directory.mkdir(parents=True, exist_ok=True)
    directory = Path(tempfile.mkdtemp(prefix=f"{status}-", dir=directory)).resolve()
    main_cp = directory / "main-classpath.txt"
    test_cp = directory / "test-classpath.txt"
    maven = ["./mvnw", "-q", "-B"]
    subprocess.run([
        *maven, "test-compile", "dependency:build-classpath", f"-Dmdep.outputFile={test_cp}",
    ], check=True, stdout=sys.stderr)
    subprocess.run([
        *maven, "dependency:build-classpath", "-Dmdep.includeScope=compile", f"-Dmdep.outputFile={main_cp}",
    ], check=True, stdout=sys.stderr)

    classpath = read_classpath(test_cp)
    lombok, = (jar for jar in classpath if Path(jar).name.startswith("lombok-"))
    java_home = os.environ.get("JAVA_HOME")
    java = Path(java_home) / "bin/java" if java_home else "java"
    prefs = directory / f"{status}.prefs"
    write_preferences(extension, read_classpath(main_cp), prefs, args.include_unchecked_nulls)
    report = directory / f"{status}.xml"
    compiler_status = Path("target/maven-status/maven-compiler-plugin")
    sources = directory / "sources.args"
    with sources.open("w") as output:
        for input_list in sorted(compiler_status.glob("*/*/inputFiles.lst")):
            for source in input_list.read_text().splitlines():
                print(f'"{source}"', file=output)
    log = directory / f"{status}.log"
    try:
        with log.open("w") as output:
            result = subprocess.run([
                java, f"-javaagent:{lombok}", "-jar", ecj, "-25", "-proc:none", "-d", "none",
                "-cp", os.pathsep.join(classpath), "-properties", prefs, "-log", report,
                f"@{sources}",
            ], stdout=output, stderr=subprocess.STDOUT)
    except OSError as error:
        print(f"无法运行 ECJ：{error}；日志：{log}", file=sys.stderr)
        return 1
    try:
        print_counts(report)
    except (OSError, ET.ParseError) as error:
        print(f"ECJ 退出码 {result.returncode}，报告读取失败：{error}；日志：{log}", file=sys.stderr)
        return result.returncode or 1
    print(f"ECJ 退出码 {result.returncode}；日志：{log}", file=sys.stderr)
    return result.returncode


if __name__ == "__main__":
    raise SystemExit(main())

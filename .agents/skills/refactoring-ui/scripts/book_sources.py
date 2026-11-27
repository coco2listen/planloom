"""Resolve local book evidence without printing any source contents."""

import argparse
from functools import lru_cache
import json
import os
from pathlib import Path, PurePosixPath
import re
import sys


REFERENCES = Path(__file__).resolve().parents[1] / "references"
PAGE_MARKER = re.compile(r"<!--\s*PDF page\s+(\d+)\s*-->")
FIGURE_LINK = re.compile(r"!\[[^\n]*?\]\(([^\s)]+)\)")
HEADING = re.compile(r"^#{1,6} +(.+?) *$", re.MULTILINE)
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def relative_file(value, suffixes):
    if not isinstance(value, str):
        return False
    path = PurePosixPath(value)
    return not path.is_absolute() and ".." not in path.parts and path.suffix in suffixes


@lru_cache(maxsize=None)
def reference_sections(path):
    content = path.read_text(encoding="utf-8")
    headings = list(HEADING.finditer(content))
    sections = {}
    for heading, following in zip(headings, headings[1:] + [None]):
        anchor = re.sub(r"[^\w -]", "", heading[1].lower()).replace(" ", "-")
        end = following.start() if following else len(content)
        sections[anchor] = content[heading.end():end]
    return sections


def load_units():
    files = sorted((REFERENCES / "coverage").glob("*.json"))
    if not files:
        raise ValueError("The coverage matrix is empty.")

    units = {}
    for path in files:
        try:
            matrix = json.loads(path.read_text(encoding="utf-8"))
            reference = matrix["reference"]
            entries = matrix["units"]
        except (OSError, UnicodeError, ValueError, KeyError, TypeError) as error:
            raise ValueError(f"{path.name}: unreadable coverage matrix.") from error
        if not relative_file(reference, {".md"}):
            raise ValueError(f"{path.name}: invalid reference path.")
        reference_path = (REFERENCES / reference).resolve()
        if not reference_path.is_relative_to(REFERENCES):
            raise ValueError(f"{path.name}: reference path leaves the Skill.")
        try:
            sections = reference_sections(reference_path)
        except (OSError, UnicodeError) as error:
            raise ValueError(f"{path.name}: unreadable Skill reference.") from error
        if not isinstance(entries, list) or not entries:
            raise ValueError(f"{path.name}: no units.")

        for entry in entries:
            if not isinstance(entry, dict):
                raise ValueError(f"{path.name}: invalid unit record.")
            unit_id = entry.get("id")
            if not isinstance(unit_id, str) or not SLUG.fullmatch(unit_id):
                raise ValueError(f"{path.name}: invalid unit ID.")
            if unit_id in units:
                raise ValueError(f"{path.name}: duplicate unit ID {unit_id}.")
            anchor = entry.get("anchor")
            if not isinstance(anchor, str) or anchor not in sections:
                raise ValueError(f"{unit_id}: reference anchor cannot be resolved.")
            if f"`{unit_id}`" not in sections[anchor]:
                raise ValueError(f"{unit_id}: unit ID is missing at its reference anchor.")
            if entry.get("review") not in ("author-checked", "independently-verified"):
                raise ValueError(f"{unit_id}: invalid review status.")
            if entry.get("kind") not in ("decision", "condition", "rationale", "example"):
                raise ValueError(f"{unit_id}: invalid unit kind.")
            sources = entry.get("sources")
            if not isinstance(sources, list) or not sources:
                raise ValueError(f"{unit_id}: no source locators.")
            for source in sources:
                validate_source(source, unit_id)
            units[unit_id] = {
                "id": unit_id,
                "kind": entry["kind"],
                "review": entry["review"],
                "reference_path": str(reference_path),
                "anchor": anchor,
                "sources": sources,
            }
    return units


def validate_source(source, unit_id):
    if not isinstance(source, dict) or not relative_file(source.get("markdown"), {".md"}):
        raise ValueError(f"{unit_id}: invalid Markdown path.")
    page = source.get("page")
    if type(page) is not int or page < 1:
        raise ValueError(f"{unit_id}: invalid physical PDF page.")
    offsets = source.get("offsets")
    if (
        not isinstance(offsets, list)
        or len(offsets) != 2
        or any(type(offset) is not int or offset < 0 for offset in offsets)
        or offsets[0] > offsets[1]
    ):
        raise ValueError(f"{unit_id}: invalid Markdown line offsets.")
    figures = source.get("figures", [])
    if not isinstance(figures, list):
        raise ValueError(f"{unit_id}: invalid figure list.")
    for figure in figures:
        if not isinstance(figure, dict) or not relative_file(
            figure.get("path"), {".png", ".jpg", ".jpeg", ".webp"}
        ):
            raise ValueError(f"{unit_id}: invalid figure path.")
        relation = figure.get("relation")
        if not isinstance(relation, str) or not relation.strip():
            raise ValueError(f"{unit_id}: missing figure relationship.")
        if "pdf_ordinal" in figure:
            ordinal = figure["pdf_ordinal"]
            if type(ordinal) is not int or ordinal < 1:
                raise ValueError(f"{unit_id}: invalid canonical PDF figure ordinal.")


def local_file(root, path):
    resolved = path.resolve()
    if resolved.is_relative_to(root) and resolved.is_file():
        return resolved
    return None


def find_pdf(root):
    pdfs = []
    for path in sorted(root.iterdir()):
        if path.suffix.lower() != ".pdf":
            continue
        local = local_file(root, path)
        if local:
            with local.open("rb") as stream:
                if stream.read(5) == b"%PDF-":
                    pdfs.append(local)
    if len(pdfs) != 1:
        raise ValueError("Expected one readable PDF at the book root.")
    return pdfs[0]


@lru_cache(maxsize=None)
def markdown_pages(path):
    lines = path.read_text(encoding="utf-8").splitlines()
    pages = {}
    page = None
    for index, line in enumerate(lines):
        match = PAGE_MARKER.search(line)
        if match:
            if page is not None:
                pages[page][1].append(line[:match.start()])
            page = int(match[1])
            if page in pages:
                raise ValueError("Duplicate Markdown page markers in one file.")
            pages[page] = (index, [line[match.end():]])
        elif page is not None:
            pages[page][1].append(line)
    return {
        page: (start, content, FIGURE_LINK.findall("\n".join(content)))
        for page, (start, content) in pages.items()
    }


def resolve_source(root, source):
    figures = []
    for figure in source.get("figures", []):
        resolved = {"relative_path": figure["path"], "relation": figure["relation"], "path": None}
        if "pdf_ordinal" in figure:
            resolved["pdf_ordinal"] = figure["pdf_ordinal"]
        figures.append(resolved)
    result = {
        "page": source["page"],
        "markdown_path": None,
        "markdown_lines": None,
        "figures": figures,
        "issues": [],
    }
    if root is None:
        return result
    markdown = local_file(root, root / source["markdown"])
    if markdown is None:
        result["issues"].append("Markdown file could not be resolved.")
        return result

    try:
        page = markdown_pages(markdown).get(source["page"])
    except (OSError, UnicodeError, ValueError):
        result["issues"].append("Markdown page markers could not be read.")
        return result
    if page is None:
        result["issues"].append("Physical PDF page marker was not found in Markdown.")
        return result

    first, lines, figure_links = page
    start, end = source["offsets"]
    if end < len(lines) and lines[start].strip() and lines[end].strip():
        result["markdown_path"] = str(markdown)
        result["markdown_lines"] = [first + start + 1, first + end + 1]
    else:
        result["issues"].append("Markdown locator does not resolve to content on this page.")

    for figure in figures:
        relative = figure["relative_path"]
        ordinal = figure.get("pdf_ordinal")
        if ordinal is not None and (
            ordinal > len(figure_links) or figure_links[ordinal - 1] != relative
        ):
            result["issues"].append(f"Canonical PDF figure position does not match the export: {relative}.")
        path = local_file(root, markdown.parent / relative)
        if relative in figure_links and path is not None:
            figure["path"] = str(path)
        else:
            result["issues"].append(f"Figure is missing or absent from this Markdown page: {relative}.")
    return result


def resolve_book(configured_root, units):
    root = None
    pdf = None
    issues = []
    if configured_root:
        root = Path(configured_root).expanduser().resolve()
        if not root.is_dir():
            root = None
            issues.append("Configured book root is unavailable.")
    else:
        issues.append("Set REFACTORING_UI_BOOK_ROOT to enable local book access.")

    if root:
        try:
            pdf = find_pdf(root)
        except (OSError, ValueError):
            issues.append("Expected one readable PDF at the book root.")

    results = []
    for unit in units:
        sources = [resolve_source(root, source) for source in unit["sources"]]
        results.append({**unit, "sources": sources})
        for source in sources:
            issues.extend(f"{unit['id']}, p. {source['page']}: {issue}" for issue in source["issues"])

    return {
        "mode": "degraded" if issues else "full",
        "pdf_path": str(pdf) if pdf else None,
        "issues": issues,
        "units": results,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--book-root", default=os.environ.get("REFACTORING_UI_BOOK_ROOT"))
    commands = parser.add_subparsers(dest="command", required=True)
    locate = commands.add_parser("locate", help="Locate units by ID or physical PDF page.")
    locate.add_argument("ids", nargs="*")
    locate.add_argument("--page", type=int)
    check = commands.add_parser("check", help="Validate coverage and configured local locators.")
    check.add_argument("--require-book", action="store_true", help="Require full local access.")
    args = parser.parse_args()

    try:
        units = load_units()
        if args.command == "locate":
            if bool(args.ids) == (args.page is not None):
                parser.error("Supply one or more unit IDs or a physical PDF page.")
            if args.page is not None:
                selected = [
                    unit for unit in units.values()
                    if any(source["page"] == args.page for source in unit["sources"])
                ]
                if not selected:
                    parser.error("No mapped units on that physical PDF page.")
            else:
                if any(unit_id not in units for unit_id in args.ids):
                    parser.error("Unknown unit ID.")
                selected = [units[unit_id] for unit_id in dict.fromkeys(args.ids)]
            report = resolve_book(args.book_root, selected)
        elif args.book_root or args.require_book:
            resolved = resolve_book(args.book_root, units.values())
            report = {
                "structure": "valid",
                "mode": resolved["mode"],
                "unit_count": len(units),
                "issues": resolved["issues"],
            }
        else:
            report = {"structure": "valid", "mode": "unchecked", "unit_count": len(units)}
    except (OSError, RuntimeError, ValueError) as error:
        print(str(error), file=sys.stderr)
        return 1

    print(json.dumps(report, indent=2))
    return int(args.command == "check" and report["mode"] == "degraded")


if __name__ == "__main__":
    sys.exit(main())

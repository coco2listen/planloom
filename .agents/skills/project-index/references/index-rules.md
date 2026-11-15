# Index rules

These rules are implemented in `scripts/project_index.py`. This file explains them; it does not replace the code.

## What is scanned

- **File list.** In a git work tree the file list is `git ls-files --cached --others --exclude-standard`, so tracked files and untracked-but-not-ignored files count. `.scratch/` is always walked as well, even when it is git-ignored. Outside git the whole tree is walked.
- **Managed formats.** `.md`, `.mdx`, `.markdown`, `.txt`, `.rst`, `.adoc`, `.pdf`, `.docx`, `.xlsx`.
- **Formats not managed.** Images and design files (`.png`, `.svg`, `.fig` and similar) are not indexed. Their support has not been decided, so the skill does not pretend to read them.
- **Excluded directories.** Dependency and build directories at any depth: `node_modules`, `bower_components`, `vendor`, `dist`, `build`, `out`, `target`, `coverage`, `__pycache__`, `venv`, `site-packages`, `Pods`, `DerivedData`.
- **Hidden directories.** Every hidden directory is excluded except the top-level `.scratch/`. This covers `.git`, `.github`, `.claude`, `.agents`, `.venv` and `docs/.project-index/`.
- **Excluded files.**
  - `AGENTS.md` and `CLAUDE.md`, which are agent configuration.
  - Every file named `INDEX.md` or `index.md`, matched case-insensitively. These are navigation files, not business documents. Inside `.scratch/` such a file counts as an ordinary note.
  - Hidden files.
- **Never followed.** Symlinks, both files and directories. Nothing outside the project root is read.

## Fingerprints and changes

Each document is identified by its path and the sha256 of its bytes. Comparing the manifest with the current files gives each document one status:

| Status | Meaning |
| --- | --- |
| unchanged | same path, same hash; the stored title and description are reused |
| changed | same path, new hash; the old description is prefilled for review |
| moved | a new path whose hash matches a path that disappeared; the description carries over |
| new | needs a description |
| deleted | gone; it is dropped from the indexes and the manifest |

## Which directories get an INDEX.md

A directory's **direct navigation items** are its own documents plus one entry for each subdirectory that still has something to show. That subdirectory entry is resolved recursively.

| Situation | Result |
| --- | --- |
| Project root | Always present, materialized as `docs/INDEX.md` (see below) |
| 2 or more direct items | The directory gets its own `INDEX.md` |
| Exactly 1 item (a single document, or a pass-through directory with one child entry) | No index; the parent links straight to that item |
| No items | No index |
| An existing hand-written `INDEX.md` with at least one item | Kept as an index node; the managed block is appended to it |
| Anything under `.scratch/` | Never gets an index (see below) |

Single-item compression is the only case where a parent links more than one level down. It never flattens a whole subtree into the root.

## Root layout

`docs/INDEX.md` is both the index of `docs/` and the node for the project root. It lists, in this order:

1. The direct items of `docs/`.
2. The direct items of the repository root outside `docs/`, such as a root `README.md` or `apps/mobile/INDEX.md`, linked with `../`.
3. `.scratch/`: a direct link when it holds a single document, otherwise `docs/.project-index/scratch-INDEX.md`.

Section headings appear only when more than one of these groups is non-empty.

Directories outside `docs/` follow the same rules as everything else. Their `INDEX.md` lives in the directory itself.

## .scratch/

The skill never writes inside `.scratch/`. When it holds two or more documents, `docs/.project-index/scratch-INDEX.md` lists all of them, grouped by subdirectory, with links back to the real files.

## Ordering and duplicates

- **Ordering.** Inside an index, subdirectory entries come first, then documents. Each group is sorted case-insensitively by path, with ties broken by exact path. The order never depends on model output.
- **One primary entry.** Every document appears in exactly one managed block, its primary entry, and the manifest records that index as `index`. Links that people add outside the managed blocks are theirs and are not counted.

## Managed blocks

A managed block is the region between `<!-- project-index:begin -->` and `<!-- project-index:end -->`, each on its own line.

- **New file.** When the skill creates an `INDEX.md`, the whole file is the block and its heading is `#`.
- **Existing file without markers.** The block is appended after the human content, with a `##` heading, and the human content stays byte-identical.
- **Damaged markers.** Unbalanced, duplicated or out-of-order markers stop the run before anything is written.
- **Index no longer needed.** A file that contains only a block is deleted. A file that also has human content keeps that content and loses only the block.
- **Existing file name.** An existing `index.md` or `INDEX.md` is reused under its current name and never duplicated. If both names exist in one directory, the run stops.

## Validation (`check`, also run after `apply`)

The check is read-only:

- Every managed document is reachable from `docs/INDEX.md` by following links inside managed blocks.
- No dead links, no navigation cycles, and no document with more than one primary entry.
- No link points to a file that is not a managed document.
- Every index file, `AGENTS.md`, `CLAUDE.md` and the manifest match what the current files and stored descriptions would produce. This catches stale structure, missing or redundant indexes and outdated records.
- No index exists inside `.scratch/`.
- Documents the script could not parse are listed as `UNPARSED:` restricted items.

This is a runtime consistency check of the files. It is not a test of whether agents actually follow the rules.

# AGENTS.md and CLAUDE.md

`AGENTS.md` at the project root is the single home of the long-lived rules: read the relevant originals through the index before a task, and sync the index after it. `CLAUDE.md` should only point to it with an `@AGENTS.md` line, so the two cannot drift apart.

The rules text lives in `assets/agents-block.<locale>.md`. The script wraps it in project-index markers and inserts or replaces it as the managed block. Everything else in `AGENTS.md` is left byte-identical.

## The four starting states

| State | What `apply` does |
| --- | --- |
| Neither file exists | Creates `AGENTS.md` containing only the managed block, and a `CLAUDE.md` containing only `@AGENTS.md`. |
| Only `AGENTS.md` exists | Keeps its content, adds or replaces the managed block, and creates `CLAUDE.md` with `@AGENTS.md`. |
| Only `CLAUDE.md` exists | Migrates it (see below). |
| Both exist | Adds or replaces the block in `AGENTS.md`. Makes sure `CLAUDE.md` has exactly one `@AGENTS.md` line: appends one if it is missing and removes later duplicates. Nothing else in `CLAUDE.md` changes, and the two files are never merged. |

### Migrating when only `CLAUDE.md` exists

Write steps happen in this order:

1. Create `AGENTS.md` from the complete original `CLAUDE.md` content, followed by the managed block.
2. Read `AGENTS.md` back from disk. Verify that it is exactly what was planned and that it contains the original `CLAUDE.md` text.
3. Only then replace `CLAUDE.md` with `@AGENTS.md`.

If step 2 fails, or any later write fails, every file written so far is restored. The original `CLAUDE.md` is never lost.

## Symlinks

- **Both names resolve to the same file**, for example `CLAUDE.md -> AGENTS.md`. Only the managed block is maintained. No self-referencing `@AGENTS.md` line is added, and the symlink stays.
- **One of the files is a symlink to a file inside the project.** The real target is updated.
- **A symlink points outside the project, or `CLAUDE.md` is a symlink while `AGENTS.md` is missing.** The run stops so a person can decide.

## Why the rules mention `/project-index` instead of a script path

Each agent installs skills in a different place, so a hard-coded path would be wrong for somebody. The rules therefore tell agents to run the skill, and to edit only the managed entries when the skill is unavailable. The next `/project-index` run reconciles those edits with the real files.

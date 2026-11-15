---
name: project-index
description: Build and maintain a layered documentation index for AI coding agents. It creates a fixed root docs/INDEX.md, per-directory INDEX.md files that follow the real directory tree, a docs/.project-index/manifest.json state file, and managed doc-reading rules in AGENTS.md and CLAUDE.md. Original documents are never moved or edited. Use this skill whenever the user runs /project-index; asks to index, map, catalog or organize navigation for the project's docs (requirements, specs, designs, ADRs, plans, tickets, .scratch notes, PDF/DOCX/XLSX); wants agents to read the relevant docs before coding; or says docs were added, edited, moved, renamed or deleted and the indexes may be stale. Also use it at the end of any task in which you yourself created, moved or deleted project documents. Chinese triggers include 建立文档索引, 更新/同步文档索引, 整理 INDEX.md, 让 Agent 先读需求文档.
---

# project-index

Give AI agents a reliable way into a project's documents: start at `docs/INDEX.md`, drill down one directory level at a time, and arrive at the original requirement, design, ADR, plan or ticket. The index follows the documents; the documents never change to suit the index.

## Division of labour

`scripts/project_index.py` (Python 3 standard library) owns everything that must be deterministic: scanning, filtering, fingerprints, deciding which directories get an `INDEX.md`, ordering, rendering, `AGENTS.md`/`CLAUDE.md` handling, safe writes and validation. You own the semantic part: reading originals and writing a title and a one-line purpose for each new or changed document and each indexed directory.

Keep it that way. Do not hand-write or reformat `INDEX.md` files, the manifest or the managed block in `AGENTS.md`. Re-runs must produce byte-identical output when nothing changed, and that only holds if the script does the rendering from stored descriptions.

Below, `PI` means `python3 <this skill's directory>/scripts/project_index.py`, and `<root>` is the project root.

## Write boundary

The skill may write only these:

- the managed block in `INDEX.md` files, and whole `INDEX.md` files it created itself;
- `docs/.project-index/` (manifest and `scratch-INDEX.md`);
- the managed block in `AGENTS.md`, plus `CLAUDE.md` according to the four-state rules in `references/agent-config.md`.

Original documents are read-only. Do not rename, move, delete, reformat or "fix" them, even when the directory layout looks untidy. Text outside the managed blocks belongs to people. Never write anything inside `.scratch/`.

## Workflow

Use this for a first run, a manual `/project-index`, and a sync after documents changed.

1. **Scan.** Run `PI scan --root <root>`. It prints a JSON summary and writes a work file (path in `work_file`). If `errors` is non-empty, stop and handle them as described under "Errors and conflicts". Do not work around them.
2. **Describe documents.** Read each original listed in `describe_docs`, `review_docs` and `unparsed_new_docs`, then edit its entry in the work file (see "Writing descriptions"):
   - **Text formats** (`.md`, `.txt`, `.rst`, `.adoc`): open the file directly.
   - **PDF, DOCX and XLSX**: use `PI extract <path>`.
   - **`unparsed_new_docs`**: the script could not extract text. If your own tools can genuinely read the file (for example, a PDF reader), read it, write the description and set `"parsed": true`. Otherwise leave the description empty. The index then marks the file "content not parsed", which is the honest result. Never invent a description for content you did not read.
   - **`review_docs`** (content changed): the old description is prefilled. Keep it verbatim unless the document's purpose or scope actually changed. Typo fixes, formatting and small wording edits keep the old text, which is what keeps re-runs free of churn.
3. **Describe directories.** Each entry in `describe_dirs` and `review_dirs` is a directory that gets its own `INDEX.md`; `items` lists what it will contain:
   - `title`: a short business name, such as "项目规划" or "Design docs".
   - `description`: what kind of material the directory holds, derived from its documents.
   - For `review_dirs`, keep the old text unless the directory's scope changed.
4. **Edit only** `title`, `description` and `parsed` in the work file. Never touch `sha256`. On a first run you may correct the top-level `locale` (`zh` or `en`) if the detected language is wrong. Later runs reuse the stored locale so the wording does not flip.
5. **Apply.** Run `PI apply --root <root> --work <work_file>`:
   - It writes only the files whose bytes change and prints `created:`, `updated:` and `deleted:` lines for them.
   - It then runs the read-only validation and prints any `PROBLEM:` lines, plus `UNPARSED:` lines for restricted documents.
   - If nothing needed describing, run apply anyway, without `--work`. Moves, deletions, structural changes and the agent rules are handled there, and when nothing changed it writes nothing.
6. **Finish.** Tell the user the outcome in one or two sentences and name the index files that changed. If there are `UNPARSED:` documents, list them as restricted items that the index registers by file name only. Do not create report files or statistics summaries; the user wants the index, not a report about it. If apply or check printed any `PROBLEM:`, `ERROR:` or rollback message, say so plainly and do not call the run successful.

To validate without writing, for example when the user asks whether the index is up to date, run `PI check --root <root>`.

## Writing descriptions

A description helps a future agent decide in seconds whether a document matters for its task. Write one sentence in the manifest's locale that says what the document covers and what it is used for. Name the concrete subject, such as the feature, page, decision or component.

- Good: `今日计划页面的时间轴布局、拖拽吸附与滑动手势交互设计。`
- Good: `Decision record choosing SQLite over AsyncStorage for on-device storage.`
- Bad: `本文档描述了设计。` (empty), `重要文档，务必阅读` (no content), or a sentence that mentions sections or conclusions the file does not contain.
- Do not repeat the title at the start of the description. The index already prints `[title](link)：description`, so `登录需求：登录需求……` reads as a duplicate.

To rewrite descriptions after an apply, for example because the first wording was poor or the user asked for changes, run `PI scan --root <root> --redescribe <path> [<path> …]`. You can pass document paths, indexed directory paths, or `all`. Those entries come back in the work file with their current text, listed under `redescribe_docs` and `redescribe_dirs`. Edit them, then apply as usual. Never delete or hand-edit the manifest to force a redo.

For `title`, use the document's own title or main heading. The suggested title comes from the first heading and is usually right; fix it when it is a file stem such as `survey-results` but the content has a real title.

When there are many documents, read them in parallel batches. Reading the beginning plus the headings is enough for long files, but every description must come from text you actually opened.

## After your own document changes

The project's `AGENTS.md` asks agents to read the relevant originals before a task and to sync the index afterwards. If you created, moved, renamed or deleted documents during another task, or substantively changed one, run the workflow at the end of that task. Only the touched documents and directories show up in scan, so this is quick. If nothing in the documents changed, leave the index alone.

## Errors and conflicts

The script refuses to write when it cannot do so safely, and it never writes half of a change set. Handle its messages like this:

| Message | What to do |
| --- | --- |
| `manifest.json is unreadable` | Do not delete or hand-edit it. Show the user the error. With their consent, rerun scan and apply with `--rebuild-manifest`. That keeps a backup copy beside the manifest, but every document then needs a fresh description. |
| `markers are unbalanced or duplicated` | A managed block was damaged by hand. Show the user the file. Do not patch it yourself unless the intended boundary is obvious and they agree. |
| `several index files` | The directory holds both `index.md` and `INDEX.md`. Ask the user which one to keep. |
| `changed after scan` / `changed while planning` | Someone else, such as an editor or another agent, is editing. Rerun scan, re-read only the affected documents, and apply again. Never force a write. |
| `descriptions missing for` | Scan has not been run since new documents appeared, or entries were left empty. Run scan and fill them in. |
| `symlink ... resolve it by hand` | Explain the `AGENTS.md`/`CLAUDE.md` symlink situation and ask the user how they want it arranged. |
| `write failed ...; rolled back` | Report it verbatim, including any file the script could not restore. |
| `PROBLEM:` after apply | Usually caused by manual edits inside a managed block or links added by hand. Run scan and apply once more. If the problem persists, report it. |

After two failed attempts on the same problem, stop and ask the user. Do not loop.

## Reference material

Read these only when you need them:

- `references/index-rules.md`: what gets scanned, which directories get an `INDEX.md`, root layout, `.scratch/` handling, ordering and managed blocks. Read it when a result looks surprising or the user asks why the tree has a certain shape.
- `references/manifest-schema.md`: the fields of the manifest and the work file.
- `references/agent-config.md`: the four `AGENTS.md`/`CLAUDE.md` states and the safe `CLAUDE.md` migration.

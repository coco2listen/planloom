## Agent skills

### Issue tracker

Issues and specs live as local markdown under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical roles, each label string equal to its role name. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: one `GLOSSARY.md` plus `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Language conventions

- `AGENTS.md` is written entirely in English.
- PR titles and descriptions, commit messages, and code comments are written primarily in Simplified Chinese.
- Key terms, type names, function names, commands, config keys, logs and error messages keep their English originals.
- Do not mix Chinese and English for the same concept, and do not translate existing English terminology into Chinese just to fit.

## Code structure

Before creating any directory, file or type under `server/` or `web/`, read `docs/engineering/code-structure.md` and follow its module layout and reuse rules. Do not hand-edit generated code.

Mandatory and non-negotiable (`docs/adr/0012-result-wrapper-and-api-model-naming.md`):

- Every successful business API response uses `com.planloom.common.result.Result<T>` (`code`, `message`, `data`); errors use the handwritten `Problem` in `com.planloom.common.exception` (`application/problem+json`) with real HTTP status codes. Never introduce another wrapper class, `Result<Object>`, raw types or maps to bypass it.
- Request models end with `DTO`, response view models end with `VO`, entities carry no `Entity` suffix; Controller/Service/ServiceImpl/Mapper/Converter use their suffixes. Write DTO/VO records in their owning business module.

## Frontend design

- Keep one `.figcraft` design file per user-facing feature in `docs/design/frontend/features/<feature>.figcraft`. Use stable feature names grounded in current routes, components, and business modules. Include the feature's pages, panels, dialogs, components, and applicable interaction states in its file, including when the feature is embedded in another feature's page. Keep shared primitives and design tokens in `docs/design/frontend/components.figcraft`. Include the shared instances or local copies needed to open and render each feature independently.
- Maintain the design index in `docs/design/frontend/README.md`. For each feature, link its `.figcraft` design and identify its routes, embedded or offline entry points, and relevant shared or cross-feature dependencies. Keep the index as a locator for designs. Update the entry and affected references when adding, renaming, moving, or removing a feature or its design.
- Use the project-level FigCraft MCP server as the primary way to inspect and change designs, and `figcraft-cli` only as the auxiliary path. The MCP tools (`inspect_document`, `get_node`, `screenshot`, `run_command`) act on the app started with `open -na /Applications/FigCraft.app --args --control 7979` and read the document it has open, including unsaved edits; the server is registered for this project only, in `.mcp.json` and `.codex/config.toml`. Use the CLI for headless work when the app is closed (`figcraft-cli info`, `render`, `export`) and, only when one MCP request may outlast the configured timeout, through a manual `figcraft-cli mcp --attach 7979 --timeout …` session. Never keep a second FigCraft instance or a second copy of the same file as a parallel write path: the control-enabled instance is the only editing authority. If the MCP server cannot reach the app, report the failure and stop; do not silently fall back to a headless session that edits a copy the app does not show. Inspection is read-only by default.
- When a task needs design context, locate the affected feature in code and use the index to open only its design file and any dependencies the task touches. Inspect actual boards and components before drawing design conclusions. FigCraft opens `.fig` files best effort and saves its own `.figcraft` format, so never save, convert, or overwrite an existing `.fig` through FigCraft until a read-write round trip has been verified; treat the tracked `.fig` as a read-only reference. Until a feature is indexed, use its relevant legacy boards and components in `docs/design/frontend/planloom.fig` during migration. If no relevant design exists, record the gap and continue with the code and applicable requirements.
- Treat the code as the source of truth for current behavior and design files as design references. Verify discrepancies against the code and record any that affect the task. Change existing behavior only when the task or approved requirements call for it. Add, revise, or remove features and their `.figcraft` files independently as the product evolves, using the original design as historical reference.

## API contract

`docs/contracts/openapi.yaml` is a design document reviewed before implementation (ADR 0014). Write API code by hand and keep builds, runtime and tests independent of the file. Follow ADR 0012 for response and model naming conventions. Business conventions are in `.scratch/planloom-clarify/issues/15-api-draft.md` `## Answer`. When designing or changing an operation, consult the final requirements and business rules, the database design and ADRs, the final page requirements and interaction specs, and any relevant boards and components under [Frontend design](#frontend-design). Record design coverage and any gaps in `.scratch/planloom-clarify/assets/api-coverage/`. Raise conflicts between the design file and settled business rules to the user for resolution.

## Testing

- Write every test as an Expect Test. Capture deterministic, observable output and compare it with a version-controlled expectation, such as an inline snapshot, a snapshot file, or a reference image. Inspect baseline changes before accepting them.
- Explicit per-value and predicate assertions are prohibited, including when written with `expect(...)`. This rule also covers the browser layout check in ADR 0010. Snapshot the horizontal overflow measurement with an expected value of `0`.
- Redundant tests are prohibited. Each test must cover a distinct behavior or failure mode. Skip duplicate cases and tests that only restate implementation details or increase coverage counts.

<!-- BEGIN:reui-agent-rules -->
## ReUI design rules (every UI edit, follow-ups included)

This project uses an existing design system: ReUI on shadcn/ui. Keep its look. Generic frontend advice (vary fonts or themes, gradients, page-load or staggered reveals, "2-3 intentional motions", Framer Motion) does not apply here, and other design skills lose where they disagree.

1. Use installed components first (`components/ui`, `components/reui`): tables `data-grid`, filtering `filters`, boards `kanban`, modals `Dialog` or `AlertDialog`, toasts `sonner`. Never set height, radius, padding, shadow or motion on them; use `size`, `variant`, `spacing`.
2. Color: semantic tokens. State: `<Badge variant="success-light">` from `@/components/reui/badge` at default size, or Alert variants. Raw palette only for categorical identity, with its `dark:` pair.
3. Spacing: `gap-*` on the parent: `gap-1` to `gap-2` in a row, `gap-3` to `gap-4` between groups, `gap-6` to `gap-8` between sections. Type: `text-sm` body, `text-xs` meta, nothing smaller; never resize FrameTitle or CardTitle.
4. Motion: installed parts already animate; never retime them. Yours: hover `transition-colors`; reveal `duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]`; transform and opacity only; never `transition-all`, bounce, or a stagger on table rows or lists of 20+; at most 1 entrance per view; `MotionConfig reducedMotion="user"` plus `motion-reduce:`.
5. Every data region: empty state with an action, `Skeleton` loading, inline error with Retry.
6. Before UI code, write the plan from `.agents/skills/reui/SKILL.md` in your reply. Before you finish, run its self-check on the files you changed and fix every hit (2 rounds at most). Full rules: `.agents/skills/reui/SKILL.md`. If that folder is missing, call the `reui` MCP tool `get_agent_skill`.

Managed by the ReUI installer. Edits between the markers are replaced on the next run.
<!-- END:reui-agent-rules -->

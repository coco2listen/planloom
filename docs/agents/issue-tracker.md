# Issue tracker: Local Markdown

Keep working specs, issue drafts, experiments and generated evidence in the ignored `.scratch/` directory. Put shared open work in the repository’s issue tracker. Write accepted rules needed by future contributors in the relevant product documentation, ADR, API contract or test fixture. Record the source commit or shared issue when a decision needs traceability.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- The spec is `.scratch/<feature-slug>/spec.md`
- Write one implementation issue per file at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order.
- Record the state in a `Status:` line near the top of each issue file (see `triage-labels.md` for the triage role strings).
- For implementation issues, put `## 当前结论` directly below the status and blocking lines. Update it in place when the outcome or next step changes. State the latest result, any remaining action or condition, and link to the evidence. Include the candidate SHA when the result applies to a specific build.
- Append earlier observations and conversation history under `## Comments`. Identify the candidate or baseline when preserving a result tied to one.
- When handing off an implementation issue to a new chat, link to the issue and name the worktree and next action. Use the issue for the current conclusion and evidence links.

## When a skill says "publish to the issue tracker"

Create a local draft under `.scratch/<feature-slug>/`. If shared tracking is authorized, publish or update the corresponding repository issue and record its link. Link large evidence from the shared issue using an authorized location.

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or the issue number directly.

## Find current behavior and prior decisions

Start with the affected implementation, tests, and API contract. If a term has many matches, use `rg -l` in those areas before reading the relevant passages. For prior decisions, open the feature's spec and issues first. Search historical logs, snapshots, and evidence when checking a specific claim.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a file with one **child** file per ticket.

- **Map**: `.scratch/<effort>/map.md` (the Notes / Decisions-so-far / Fog body).
- **Child ticket**: `.scratch/<effort>/issues/NN-<slug>.md`, numbered from `01`, with the question in the body. A `Type:` line records the ticket type (`research`/`prototype`/`grilling`/`task`); a `Status:` line records `claimed`/`resolved`.
- **Blocking**: a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: scan `.scratch/<effort>/issues/` for files that are open, unblocked, and unclaimed; first by number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: append the answer under an `## Answer` heading, set `Status: resolved`, then append a context pointer (gist + link) to the map's Decisions-so-far in `map.md`.

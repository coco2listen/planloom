# Issue tracker: GitHub

Track shared work in GitHub Issues for `coco2listen/planloom`. Use `gh` for GitHub operations. Run commands from this checkout and confirm the target with `gh repo view --json nameWithOwner` before the first write, or pass `--repo coco2listen/planloom` explicitly.

## Record a direct user request

When the user asks to file their own request as an issue, create one issue with a concise title, a plain-language body describing the affected page or behavior and the change they asked for, and `user-request` as its only label. Include constraints the user actually gave. Skip acceptance criteria, spec and ticket templates, and triage briefs. Apply this rule before the default publication steps in `/to-spec` and `/to-tickets`.

Keep issues with `user-request` outside the default `/triage` queue and state transitions. If the user names one during triage, show the existing request and keep its body and label unless the user explicitly directs a change.

## GitHub operations

- **Publish** using `gh issue create --title "..." --body-file <file>` once the user has authorized posting. For a direct request, add `--label user-request`.
- **Read** a GitHub number or URL using `gh issue view <number-or-url> --json number,title,body,state,labels,comments`. If the reference is a local file path, read that file.
- **List** using `gh issue list --state open` with the relevant filters.
- **Link a child** using `gh issue create --parent <parent-number>` or `gh issue edit <parent-number> --add-sub-issue <child-number>`.
- **Link a blocker** using `gh issue create --blocked-by <number>,<number>` or `gh issue edit <child-number> --add-blocked-by <blocker-number>`. A ticket is unblocked when every blocker is closed.
- **Comment** using `gh issue comment <number> --body-file <file>`. Use `gh issue edit <number> --add-label <label>` or `--remove-label <label>` for label changes.
- **Close** using `gh issue close <number>`. If an explanation is needed, post it as a comment first.

## Pull requests as a triage surface

**PRs as a request surface: no.**

## Local drafts and evidence

Keep working specs, issue drafts, experiments and generated evidence in the ignored `.scratch/` directory. When publishing a draft, record the GitHub link in the local file. Link large evidence from the GitHub issue using an authorized location.

- One feature per directory: `.scratch/<feature-slug>/`
- The spec is `.scratch/<feature-slug>/spec.md`
- Write one implementation issue per file at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order.
- Record the state in a `Status:` line near the top of each issue file (see `triage-labels.md` for the triage role strings).
- For implementation issues, put `## 当前结论` directly below the status and blocking lines. Update it in place when the outcome or next step changes. State the latest result, any remaining action or condition, and link to the evidence. Include the candidate SHA when the result applies to a specific build.
- Append earlier observations and conversation history under `## Comments`. Identify the candidate or baseline when preserving a result tied to one.
- When handing off an implementation issue to a new chat, link to the issue and name the worktree and next action. Use the issue for the current conclusion and evidence links.

## Find current behavior and prior decisions

Start with the affected implementation, tests, and API contract. If a term has many matches, use `rg -l` in those areas before reading the relevant passages. For prior decisions, open the feature's spec and issues first. Search historical logs, snapshots, and evidence when checking a specific claim.

Write accepted rules needed by future contributors in the relevant product documentation, ADR, API contract or test fixture. Record the source commit or shared issue when a decision needs traceability.

## Wayfinding operations

- **Map** is a GitHub issue labelled `wayfinder:map`, holding the notes, decisions, and open questions.
- **Child tickets** use GitHub sub-issues and native issue dependencies. Label each child with its `wayfinder:<type>` label. Use `gh label create` for any missing wayfinding label needed for the authorized publication.
- **Frontier** starts with the map's open children. Skip assigned tickets and any ticket with an open blocker. Pick the first remaining child in map order.
- **Claim** using `gh issue edit <number> --add-assignee @me` before starting work.
- **Resolve** by posting the answer on the child issue, closing it, and linking the decision from the map.

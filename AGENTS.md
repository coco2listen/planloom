## Agent skills

### Issue tracker

For tracking issues, handling work in progress, or preserving approved decisions, read `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical roles, each label string equal to its role name. See `docs/agents/triage-labels.md`.

### Domain docs

For product behavior and its original feature IDs, read `docs/product/requirements.md`. Use the root `GLOSSARY.md` and `docs/adr/` for terminology and decisions. See `docs/agents/domain.md` when clarifying or revising an approved requirement.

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

## Frontend workflow

- Implement new pages and UI changes directly in `web/` using the approved requirements, existing components, and theme tokens. Verify the rendered views and affected interactions in the browser.
- Keep all frontend text and links free of underlines in every interaction state. Use existing focus rings and interaction styles to show focus and hover.
- Use the code as the source of truth for current behavior. Consult `docs/design/frontend/README.md` when you need feature entry points or written UI conventions. Treat archived design assets as historical references.

## API contract

`docs/contracts/openapi.yaml` is a design document reviewed before implementation (ADR 0014). Write API code by hand and keep builds, runtime and tests independent of the file. Follow ADR 0012 for response and model naming conventions. Before designing or changing an API operation, read `docs/contracts/conventions.md`. When designing or changing an operation, consult the final requirements and business rules, the database design and ADRs, the final page requirements and interaction specs, and the affected frontend code. Record design coverage and gaps in the active feature’s local issue or shared issue. Raise conflicts between the API design document and settled business rules to the user for resolution.

## Testing

- Write every test as an Expect Test. Capture deterministic, observable output and compare it with a version-controlled expectation, such as an inline snapshot, a snapshot file, or a reference image. Inspect baseline changes before accepting them.
- Explicit per-value and predicate assertions are prohibited, including when written with `expect(...)`. This rule also covers the browser layout check in ADR 0010. Snapshot the horizontal overflow measurement with an expected value of `0`.
- Redundant tests are prohibited. Each test must cover a distinct behavior or failure mode. Skip duplicate cases and tests that only restate implementation details or increase coverage counts.

## Verification and release

- This repository has no GitHub Actions CI. Verify locally before merging or releasing, choosing checks proportional to the changed area. Run `npm run verify` for the full suite and `npm run verify:contracts` before a release.
- Build release artifacts with `./local/release/release.sh <version>`. It writes the archive, `SHA256SUMS`, and `source.txt`; verify the checksum and recorded tree before distributing.
- Run the formal install smoke in a clean macOS account or VM without Planloom data. Never clean, stop, or overwrite the personal Planloom instance or another project's environment.
- Do not delete macOS users, runner data, caches, or Planloom data without explicit user confirmation.

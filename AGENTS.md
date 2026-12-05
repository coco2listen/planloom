## Agent skills

### Issue tracker

For tracking issues, handling work in progress, or preserving approved decisions, read `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical roles, each label string equal to its role name. See `docs/agents/triage-labels.md`.

### Domain docs

For product behavior and its original feature IDs, read `docs/product/requirements.md`. Use the root `GLOSSARY.md` and `docs/adr/` for terminology and decisions. See `docs/agents/domain.md` when clarifying or revising an approved requirement.

## Language conventions

- `AGENTS.md` is written entirely in English.
- PR titles and descriptions and commit messages are written primarily in Simplified Chinese.
- Key terms, type names, function names, commands, config keys, logs and error messages keep their English originals.
- Do not mix Chinese and English for the same concept, and do not translate existing English terminology into Chinese just to fit.
- Do not add ordinary code comments in project-owned code (line comments, block comments, Javadoc, JSDoc, `TODO`/`FIXME`, author, or creation date notes). For comments with actual build, runtime, or tool-control effects, prefer standard non-comment alternatives; keep only legally or license-required notices and unavoidable functional directives.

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

- TDD (Red-Green-Refactor) is not mandatory. You may implement production code first and add targeted tests based on complexity, change scope, and risk; you may still use TDD when it adds clear value.
- Focus tests on real business behavior and externally observable outcomes rather than internal implementation details.
- Do not write per-method tests for routine CRUD, trivial components, or framework-native behavior. There is no mandatory coverage target; do not write low-value tests to raise coverage.
- Do not introduce unnecessary interfaces, abstraction layers, dependency injection seams, or test-only production code solely to make testing easier.
- Derive test expectations from confirmed business requirements rather than reverse-engineering assertions from the current implementation. Never hide defects by editing expected outputs, weakening assertions, or deleting valid tests.
- Prefer Expect Tests for deterministic, observable outputs (inline snapshots, snapshot files, or reference images) and inspect baseline changes before accepting them. Skip redundant or duplicate test cases.

## Verification

- This repository has no GitHub Actions CI. Planloom runs directly from source in a single-user local setup (`~/Planloom/planloom.db`, default port `18080`); formal release packaging and install smoke are retired.
- Verify locally before merging, choosing checks proportional to the changed area. Run `npm run verify` when full local verification is needed.
- Keep test environments isolated from `~/Planloom/planloom.db`. Never clean, stop, or overwrite personal Planloom data or another project's environment.
- Do not delete macOS users, runner data, caches, or Planloom data without explicit user confirmation.

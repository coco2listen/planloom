# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring

Planloom uses a single domain context. Read the root `GLOSSARY.md` for project terminology and the relevant ADRs in `docs/adr/`. Continue with the sources that exist if a file or directory is absent.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Revisit an approved requirement

Read the latest accepted spec and relevant ADR before recommending a change. When a short request could apply to different features, name the specific routes or behaviors it could change and state which one the approved scope covers. Ask for clarification when the interpretations would materially change scope. Once confirmed, update the affected decision and acceptance criteria together.

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_

Use [product requirements](../product/requirements.md) when checking confirmed business behavior and feature IDs.

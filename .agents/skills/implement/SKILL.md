---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

TDD (Red-Green-Refactor) is optional, not mandatory. You may implement the production code first and then add targeted tests based on actual complexity, change scope, and risk; invoke the `tdd` skill only when test-first development adds clear value.

When writing tests:
- Focus on real business behavior and externally observable outcomes rather than internal implementation details.
- Do not write per-method tests for routine CRUD, simple components, or framework-native behavior, and do not chase coverage metrics.
- Do not introduce unnecessary interfaces, abstraction layers, dependency injection points, or test-only production code just to make testing easier.
- Base expectations on confirmed business requirements rather than reverse-engineering assertions from current code; never hide defects by editing expected results, weakening assertions, or deleting valid tests.

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Once done, commit your work to the current branch.

Then call the Skill tool with "code-review" to review the work. Commit any fixes on top.

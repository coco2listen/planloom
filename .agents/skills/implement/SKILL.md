---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

TDD (Red-Green-Refactor) is optional, not mandatory. You may implement production code first and add targeted tests afterward based on complexity, change scope, and risk; invoke the `tdd` skill only when test-first adds clear value. Follow the testing policy in `AGENTS.md` (focus on real business behavior and observable outcomes, no coverage chasing, no test-only abstractions, and never hide defects by editing expectations, weakening assertions, or deleting valid tests).

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Once done, commit your work to the current branch.

Then call the Skill tool with "code-review" to review the work. Commit any fixes on top.

---
name: refactoring-ui
description: "Design, refine, and review web interfaces using Refactoring UI. Use for comprehensive UI reviews, scoped refinements, or decisions about visual and action hierarchy, layout and spacing, typography, color and contrast, depth, images, or visual finishing."
---

# Refactoring UI

For a comprehensive UI review, open the [review and refinement workflow](references/review-and-refinement.md) before the topic index. Use its evidence inventory to choose which topical references to read. Use the same workflow for a refinement limited to part of an interface.

Use the user's task, existing design system, and visible interface to decide what should attract attention. For an existing UI, inspect the relevant page or state before recommending changes. Treat a review as read-only. For an authorized refinement, compare the affected states before and after and check the interactions the change touches.

For an edit limited to a component or stylesheet section, locate its boundary before changing it. Keep any boundary markers and surrounding code intact. Check the diff against the authorized scope, then render the result to confirm the changed rules apply and neighboring components still look and behave as expected.

If an edit is authorized only for a demonstrated problem, verify a concrete defect in the rendered state before editing. Preserve the files when the interface already meets the request or when you cannot obtain the required visual evidence. Report what you observed and any part you could not verify.

Open the [topic index](references/topics.md) and read each reference that materially affects the decision before making recommendations or edits. For a combined task, consider the relevant topics together, such as hierarchy and grouping or typography and color, and verify them in the same rendered states. When using a book-backed decision, name the relevant page or figure and explain the observable cue and how it applies to the user's interface.

## Local evidence

The book stays in a separate local directory. Set `REFACTORING_UI_BOOK_ROOT` to the directory containing the original PDF and Markdown export directories. For a repository-installed Skill, run the locator from the project root.

```sh
python3 .agents/skills/refactoring-ui/scripts/book_sources.py locate UNIT_ID
```

For other installations, use the actual `scripts/book_sources.py` under the directory containing the opened `SKILL.md`. Replace `UNIT_ID` with an ID from the relevant reference. To look up a physical PDF page, pass only its `--page` argument after `locate`. The locator returns metadata including the Markdown line range and associated figure paths. In full mode, read the relevant Markdown lines locally. To inspect an associated PNG in Codex, call the native `view_image` tool with the resolved figure path as its `path` argument. Use the physical PDF page for context when needed. Keep original text, images, and PDF pages local and out of deliverables.

When figure metadata contains `pdf_ordinal`, use the canonical PDF. Open or render the indicated physical PDF page with a local PDF tool and inspect the figure at that position on the page, counting from one in reading order. The export path provides a locator and may look different.

If a relevant source or image cannot be inspected, work from the available verified reference entries and identify what you could not check. Distinguish book guidance from application decisions based on the live project.

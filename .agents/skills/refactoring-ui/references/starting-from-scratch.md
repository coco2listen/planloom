# Starting a design

## Start with the feature

Identify a concrete task someone needs to complete. Sketch the controls, content, and result they need, then add the surrounding structure when its job is clearer.

- `feature-before-shell` · pp. 7, 8. Starting a new product with its shell invites premature decisions about navigation position, a centered or full-width container, and logo placement. Start with a specific capability. Decide what navigation or surrounding structure the features actually require later.
- `shell-options-defer` · p. 7. The alternative shells illustrate structural choices that are difficult to settle before the interface has a concrete task.
- `flight-search-task` · pp. 8, 9. Sketch flight search around departure and destination cities, outward and return dates, and the action that runs the search. The isolated feature design can stand on its own within a larger product.
- `single-task-may-need-no-shell` · pp. 8, 9. A product with one essential task, such as a simple web search, can sometimes work without much surrounding interface. Learn the demands of that task before assuming it requires a shell.

## Defer visual detail

- `early-detail-cost` · p. 10. Iterating on the layout and flow is easier before investing in typography, shadows, icon choices, and other polish. Assess whether those early decisions help test the feature before spending time on them.
- `coarse-sketching` · p. 10. Sketch with a broad marker when you tend to add detail too early. Its stroke width limits what you can draw and keeps your attention on rough structure.
- `grayscale-before-color` · pp. 10, 11. Use grayscale as a temporary working constraint when you move toward higher fidelity. Make relative size, spacing, and lightness do the work of communicating importance.
- `introduce-color-with-purpose` · p. 11. Add color once the grayscale hierarchy works. Color can reinforce an established structure, reducing the need to lean on color to distinguish every group or priority.
- `low-fidelity-is-disposable` · p. 12. Use rough sketches and wireframes to explore and test. Move on once they have settled the design decisions you need. A throwaway sketch can be useful without being a polished deliverable.

## Design and build in short cycles

- `design-details-in-real-use` · pp. 13, 14. Designing a complete application up front forces you to guess about states that are hard to predict in the abstract. A real interface exposes questions such as browsing 2,000 contacts, placing validation errors, and handling calendar conflicts.
- `minimal-feature-loop` · pp. 14, 15. Design enough of one feature to make the core flow usable, implement it, and test what happens with real data and states. Revisit the design as the implementation reveals complexity and repeat until that feature works, then move to the next one. Build early to avoid carrying every unsolved case in your head.
- `minimum-usable-scope` · pp. 15, 16. A polished design can make a desirable capability feel like a commitment before its cost is understood. Treat expensive optional capabilities as open decisions while working on a new feature.
- `simpler-option-still-works` · p. 16. If attachments would delay a new comment flow, ship usable text comments and design attachments later. The project can deliver the core value while keeping the addition available as a future option.

## Choose a coherent personality

- `personality-for-audience` · p. 17. Choose a tone that fits the users and the work the product supports. Interfaces for handling money and for social or playful activities can warrant different decisions even if the interactions are structurally similar.
- `serif-personality` · p. 18. A serif is one option for a refined or classic tone. Check the tone it brings to actual product language.
- `rounded-typeface-personality` · p. 18. A rounded sans serif can create a friendly, playful impression.
- `neutral-typeface-personality` · p. 19. A neutral sans serif is an option when you want a less assertive type style or plan to use other design choices to convey personality.
- `color-personality` · pp. 19, 20. Treat color associations as subjective inputs. Evaluate the color with the intended tone and the target audience's expectations in mind. It is often enough to start from the impression the color actually gives in the design.
- `blue-color-personality` · p. 19. Blue is an example of a familiar color unlikely to produce a strongly negative first reaction.
- `gold-color-personality` · p. 20. A gold main color can give a design an expensive or sophisticated feel.
- `pink-color-personality` · p. 20. A pink treatment can feel fun and informal.
- `small-radius-personality` · p. 21. Slight rounding can feel neutral.
- `large-radius-personality` · p. 21. More pronounced curves can feel friendly and playful.
- `square-corner-personality` · p. 22. Square corners can feel formal.
- `consistent-corner-character` · p. 22. Choose a coherent corner style across the interface so components contribute to the same tone.
- `tone-of-voice` · pp. 22, 23. Copy is part of visual character. Compare a deliberately impersonal or official voice with a direct conversational one before changing the layout. A consistent voice can make a material difference even when the two designs share the same visual structure.
- `borrow-audience-expectations` · p. 23. When the right personality is unclear, look at other products the audience already uses for clues about norms. Use adjacent products as evidence of expectations. Close imitation of a direct competitor can make the design look derivative.

## Limit repeat decisions

- `fine-choice-fatigue` · p. 24. Almost indistinguishable alternatives take time to compare and often offer little practical gain. Typical low-level choices include 12 vs 13 px text, 10% vs 15% shadow opacity, 24 vs 25 px avatar height, medium vs semibold weight, and 18 vs 20 px below a heading.
- `define-options-first` · pp. 25, 26. Define a bounded palette or value scale before selecting values for individual elements. A difficult choice is made once and reused across later screens.
- `predefine-color-shades` · p. 25. The example uses 8–10 predefined shades of a color to select from.
- `predefine-text-sizes` · p. 25. Use a limited set of type sizes to avoid selecting each one pixel by pixel. The example steps through 12, 14, 16, 18, 20, 24, 32, and 48 px.
- `compare-neighboring-steps` · pp. 26, 27. Try a plausible scale value and compare the neighbors. Keep the middle if it wins. If an outer value looks better, make it the new center and test it against the adjacent steps. Discernibly different values let you eliminate alternatives quickly.
- `systemize-repeated-choices` · pp. 27, 28. Look for repeatable choices in type size, weight, and line height, color, outer and inner spacing, dimensions, shadow, corner roundness, and stroke or border width, and opacity. Introduce systems incrementally when decisions recur. You can design with a consistent set of values while discovering where more constraints are needed.

Related decisions in [visual hierarchy](visual-hierarchy.md) and [layout and spacing](layout-and-spacing.md) describe how to choose and apply those systems.

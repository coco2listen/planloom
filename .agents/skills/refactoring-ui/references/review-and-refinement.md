# Comprehensive review and scoped refinement

## Comprehensive review

1. Establish what is in scope. Before drawing conclusions, list the pages, component instances, relevant states, and viewports. Consider normal use, interaction feedback, dialogs, disabled states, and data-dependent states. Carry forward in-scope rows from a supplied inventory even when they have no screenshot. Record a disabled control separately from the flow it gates. If that flow is in scope and its prerequisites are missing, mark it as unverified. Use the [topic index](topics.md) to mark the applicable design dimensions for each item. Give a brief reason when a dimension does not apply.
2. Inspect the rendered interface and exercise the interactions. Check each shared instance in context. At each viewport, check whether controls and their labels fit inside their own containers. Open applicable dialogs by keyboard and record the initial focus and dismissal behavior. Capture screenshots and record interaction outcomes such as feedback or navigation. Read measurements and interaction results alongside the screenshots and identify the source of any supplied evidence.
3. Report each item with its state and viewport, observation, and design judgment. Point to the specific screenshot detail, measurement, or interaction result that supports it. Report exact values only when the browser evidence records them. Include observed items that need no change and label source-only findings as hypotheses. For an unverified item, cite the evidence of the obstacle, describe what you could verify, and state what would unblock it.
4. Keep the implementation read-only. Recommend changes with their priorities and evidence. Compare the report against the initial inventory. Mark the review complete only if every applicable item has observation evidence. Report it as partial while any applicable state remains unobserved.

## Scoped refinement

1. Identify the authorized component or state and the allowed changes. Observe its starting appearance and behavior. Use surrounding pages and shared instances to establish context and spot side effects.
2. Apply the smallest change that meets the request. Keep changes outside the authorized area as suggestions.
3. Compare before and after evidence at the relevant viewports and states. Exercise the interactions affected by the change, including related navigation or feedback, through their normal entry points. Inspect the diff for side effects and report what passed and what remains unverified.

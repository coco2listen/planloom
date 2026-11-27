# Visual hierarchy

## Lead with what matters

Scan the rendered screen. Identify what should register first, what explains it, and what needs to remain available for a later glance. Apply priority within the group and across the screen.

- `relative-importance` · pp. 30, 31. The order in which people notice interface elements should reflect their relative importance. Equal emphasis makes a screen hard to scan. Raising the priority of essential content and lowering the priority of supporting details can improve clarity with the same colors, typefaces, and basic layout.
- `font-size-alone` · p. 32. Relying on size alone can make primary text outsized and supporting text uncomfortably small. Keep text comfortably readable and use other signals when the size gap would need to be excessive.
- `weight-as-emphasis` · pp. 32, 33. Increase weight for text that needs emphasis without forcing a large size difference.
- `color-as-emphasis` · p. 33. Use lower-contrast text color for supporting content so it takes less attention at a similar size.
- `small-text-color-system` · p. 34. A small hierarchy often needs two or three text colors. A strong color can lead, a gray can support it, and a lighter tone can handle tertiary text. Test the tones as a set on their actual backgrounds.
- `two-practical-font-weights` · p. 34. A pair of weights is usually enough for interface text. Regular weights around 400 or 500 suit most content, while 600 or 700 can give important content more weight. Choose the actual usable faces in the project.
- `avoid-overly-light-body-text` · pp. 34, 35. Weights below 400 tend to become difficult to read at small sizes. If you intentionally use a lighter display treatment, reserve it for large text. For less important smaller text, first try a softer color or a modest size change.

## Secondary text on a colored surface

- `grey-on-color` · pp. 36, 37. The familiar effect of gray secondary text on white comes from reduced contrast with its surface. Carry the contrast relationship to colored backgrounds by choosing a color closer to that background. A neutral gray from the white surface can appear dull or out of place.
- `white-opacity-tradeoff` · pp. 37, 38. Translucent white sometimes works on a solid colored background, but can leave the text looking dim. Texture or imagery can show through translucent glyphs, changing their appearance across their surface.
- `background-tinted-foreground` · p. 38. Choose an opaque foreground based on the background hue, then adjust saturation and lightness until the relationship feels coherent and the text is legible. This gives control over the desired contrast and hue even on a patterned surface.

## Give the main content room

- `subdue-competing-elements` · p. 39. When important content already has a strong treatment, soften the things competing with it. This can restore emphasis without escalating size, weight, or contrast across the screen. In navigation, quiet inactive items enough for the current item to stand out and remain easy to find.
- `sidebar-treatment` · pp. 39, 40. If a region such as a sidebar competes with the main content, try setting it directly on the page background. Removing the separate color field can make the main area feel more important.

## Rank data by how people find it

- `flat-label-value-display` · p. 41. Listing database fields as equal label–value pairs makes every point compete at the same priority. Look for information users recognize from its form and context, then present keys and values in an order that supports scanning.
- `values-with-obvious-form` · pp. 41, 42. A name or job role beside a portrait, or a recognizable email address, phone number, or currency value, can explain itself in context. Omit only labels whose meanings remain clear with representative values and realistic surrounding content.
- `meaning-inside-the-value` · pp. 42, 43. Work the meaning into a short natural phrase when the bare value is ambiguous. A count can say how many items remain, or a property summary can indicate how many bedrooms it has. This keeps each fact scannable and gives visual room to distinguish priorities.
- `labels-support-the-value` · pp. 43, 44. Use explicit labels where similar values cannot be distinguished by format alone, such as related metrics on a dashboard. When people are looking for the value, make its label smaller, softer, lighter in weight, or use a combination that remains readable.
- `labels-lead-lookup` · pp. 44, 45. When the first step is finding one attribute among many, give the labels some priority. Technical specifications for a phone make dimensions easier to find by emphasizing field names. With a darker label and a slightly softer value, the value remains readable and quick to find after the label.

## Set visible headings by their role

- `semantics-and-prominence` · pp. 46, 47. Choose heading markup for document structure. Decide visible size and weight by the role the heading plays in the interface. An account-settings heading may provide orientation while the controls are the main event, so a modest style can make sense even for the top-level heading.
- `visible-heading-needed` · p. 47. If context already makes a section obvious, check whether its visible heading adds information. Preserve any semantic or accessible name the interface needs where a separate visual heading adds little.

## Balance contrast and visual weight

- `surface-area-and-weight` · p. 48. A heavier stroke occupies more visible area. The same color can look stronger on a bold letter or solid icon than on a light text stroke. Judge weight and contrast in the context of neighboring elements.
- `lighten-heavy-icons` · pp. 48, 49, 50. When an accompanying icon feels heavier than its text, try lowering the icon's contrast. A solid icon can still be identifiable at a softer color next to text.
- `thicken-low-contrast-borders` · pp. 50, 51. A low-contrast 1 px border may disappear, but darkening it can make it too harsh. Try increasing the stroke width while keeping the gentler color when the boundary needs to remain visible.

For buttons and links, use [action hierarchy](action-hierarchy.md). To express relationships using position and spacing, use [layout and spacing](layout-and-spacing.md#group-related-elements).

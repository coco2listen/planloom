# Working with color

Use the section that matches the color decision. Compare colors in their actual surfaces and states. Physical PDF pages are cited through the locator. For figures with a recorded PDF ordinal, use the local PDF page as the visual authority.

## Reasoning about HSL

- Hex and RGB are common. HSL makes relationships easier to see and edit by giving hue, saturation, and lightness separate components. The three blues in the example share 220° even though their hexadecimal values look unrelated `hsl-readable-relationships`.
- Hue identifies a position on the wheel in degrees. Common reference points are red at 0°, green at 120°, and blue at 240° `hsl-hue-angle`.
- Saturation controls how colorful the hue appears. At 0% the result is gray. At 100% it can be vivid. The p. 120 swatches vary just saturation from 0% to 100% to show the effect `hsl-saturation-scale`.
- At 0% saturation, changing hue has no visible effect `hsl-saturation-hue-independence`.
- Lightness runs from black at 0% to white at 100%. The fully saturated example displays the pure hue at 50% `hsl-lightness-scale`.
- HSB brightness and HSL lightness are different controls. In HSB, 0% brightness gives black and 100% gives white only at 0% saturation. Full HSB brightness with 100% saturation corresponds to HSL with 100% saturation and 50% lightness `hsl-hsb-distinction`.
- Design tools commonly offered HSB when the book was written. It recommends HSL for editing web colors because CSS supports HSL notation. See [web color and accessibility checks](#web-color-and-accessibility-checks) `hsl-web-workflow`.

## Choosing palette roles

- Build out neutrals, primary colors, and accents for the roles the product needs. A small set of five swatches from a generator can be a starting point but is insufficient as the entire palette for the illustrated interface `palette-coverage-by-role`.
- Neutrals serve many frequent jobs, including text, backgrounds, panels, and controls. They account for much of an interface `palette-neutral-jobs`.
- Three or four gray shades often leave gaps. Around 8–10 is a practical range where choices are available without many nearly identical shades `palette-neutral-count`.
- True black can look unnatural. Start with a very dark gray and progress toward white at regular visual intervals `palette-neutral-endpoints`.
- Most sites use one primary color, sometimes two, for such roles as primary actions and active navigation. That choice establishes the overall color identity. Build about 5–10 shades, so the pale end can tint a surface and the dark end can color text `palette-primary-roles`.
- An accent such as yellow, pink, or teal can draw attention to a new feature. Use it where the emphasis serves the task `palette-feature-accent`.
- Accents can reinforce semantics. The examples use red for destructive confirmation, yellow for warnings, and green for favorable changes. Keep several shades per accent even when accents are used sparingly `palette-semantic-accents`.
- Interfaces that distinguish multiple lines, calendar events, or tags may need additional accents. Cross-check how those items are differentiated in [non-color cues](#non-color-cues) `palette-categorical-accents`.
- A complex interface can reach around ten color families, with five to ten shades per family. Size the palette to the actual jobs `palette-complex-system-count`.

## Building a shade scale

- Set a fixed collection of shades to pick from while working. Ad hoc calls to lighten or darken a color can accumulate dozens of shades that read as the same color `shade-scale-defined-upfront`.
- Pick a middle shade first for a primary or accent ramp. A swatch that works as a button background is a useful trial. Judge the rendered shade in context. The suitable base lightness varies by color and can differ from 50% HSL lightness `shade-scale-choose-base`.
- Choose endpoints for actual roles. An alert can help find a very dark text color and a very light surface tint together. Start with the base hue then tune lightness and saturation `shade-scale-endpoint-roles`.
- Most projects need at least five and can benefit from closer to ten shades per color. Nine is a convenient example because it leaves space to bisect the gaps around the base `shade-scale-count`.
- Label the dark, base, and light swatches 900, 500, and 100 in a nine-stop scale. Choose 700 and 300 as visual midpoints. Then choose 800, 600, 400, and 200 between adjacent stops. These numbers are shade labels `shade-scale-bisection`.
- A middle anchor matters less in a neutral ramp. Start with the darkest text and a subtle off-white background, then fill the gaps `shade-scale-neutral-method`.
- Start with a system and tune its shades in real designs. Evaluate visual relationships after adjusting saturation or lightness rather than treating a mathematical ramp as a finished result `shade-scale-in-context`.
- Adjust existing choices when practical. Add new shades sparingly to keep a usable set of choices `shade-scale-restrain-new-stops`.

## Adjusting saturation and hue

- HSL saturation has a weaker visual effect near 0% and 100% lightness. The same saturation at 50% lightness appears more colorful than at 90% `shade-lightness-compresses-saturation`.
- Raise saturation away from 50% lightness when the pale and dark shades look washed out. The difference can matter on larger areas. A base already at 100% saturation needs a different lever `shade-saturation-at-ends`.
- Colors with equal HSL lightness can look quite different in brightness. The book compares fully saturated yellow and blue at 50% HSL lightness `hue-perceptual-brightness`.
- The illustrative brightness estimate is √(0.299R² + 0.587G² + 0.114B²) / 255, with 8-bit RGB components. For web contrast, use the separate WCAG calculation `hue-brightness-formula`.
- At 100% saturation and 50% lightness, the plotted brightness varies nonlinearly across hues. Yellow, cyan, and magenta are local bright peaks. Red, green, and blue are local dark troughs `hue-brightness-peaks-and-troughs`.
- Moving HSL lightness makes a swatch brighter or darker and pushes it toward white or black, which can weaken apparent intensity `hue-lightness-tradeoff`.
- To brighten a shade while retaining intensity, try rotating its hue toward the nearest bright peak at 60°, 180°, or 300° `hue-rotate-brighter`.
- To darken, try rotating toward the nearest trough at 0°, 120°, or 240°. When darkening a light family such as yellow, shift it gradually toward orange as lightness drops to keep it warm and rich `hue-rotate-darker`.
- Adjust hue and HSL lightness together when each can contribute part of the desired brightness change `hue-combine-adjustments`.
- Keep hue rotation within about 20–30° when the result still needs to look like a shade of the original color. A larger change can read as a different color `hue-rotation-family-limit`.

## Tinting neutrals

- True gray has 0% saturation. A UI color that functions as gray can have substantial saturation, which gives it a warm or cool cast `neutral-gray-and-tint`.
- Tint gray toward blue for a cool feel. Tint toward yellow or orange for warmth, much like choosing the temperature of a white bulb `neutral-temperature-hue`.
- Increase saturation for lighter and darker tinted grays when they need more tint to match the perceived temperature of grays closer to 50% HSL lightness. The two five-stop examples use lightnesses 28%, 43%, 58%, 76%, 88% with saturations 15%, 12%, 12%, 16%, 21% `neutral-temperature-at-ends`.
- Choose the amount of tint by how subtly or strongly the product should feel warm or cool `neutral-temperature-strength`.

## Text contrast on color

- The book cites 4.5:1 for normal text and 3:1 for large text. Its approximate below-18px description of normal text is a shorthand. Use the standard's definition in [web color and accessibility checks](#web-color-and-accessibility-checks) when measuring `contrast-text-thresholds`.
- Contrasting dark text and a light surface is often simpler than pairing colors. Enough contrast for white text can require a surprisingly dark saturated background `contrast-colored-surfaces`.
- Darkening a filled badge to make white type readable can give the badge more attention than its role warrants `contrast-intensity-hierarchy`.
- For a supporting colored element, try a pale tinted background and dark colored text. This can preserve the color association and achieve readable contrast with less competition from the fill `contrast-flip-light-tints`.
- Colored secondary type inside a dark colored panel can be difficult to differentiate. Adjusting only lightness and saturation can bring the text close to white and weaken its distinction from primary type `contrast-secondary-text-roles`.
- Try moving secondary text toward a brighter hue such as cyan, magenta, or yellow so it can stay visibly colored and distinguishable. The example switches from `hsl(240, 44%, 89%)` to `hsl(188, 100%, 85%)`, showing a lower lightness value with greater perceived brightness. Recalculate the real pair in the interface `contrast-secondary-hue`.

## Non-color cues

- Use color as a supporting cue for meaning. Provide a way to understand the state without having to identify the hue `color-status-noncolor`.
- Red and green alone can fail to communicate whether a metric has improved or declined. Compare the two versions in the original to see which information is lost `color-metric-red-green`.
- Use a visible second cue such as an up or down icon for direction. For status in a product, an existing visible state label or a distinguishable shape can serve the same goal `color-metric-direction`.
- When differentiating chart series or categories, use visible light–dark contrast to improve discrimination. The prose raises a trend-line case and the figures demonstrate the issue in a pie chart. Test additional cues such as direct labels, shapes, or line patterns where the user needs to identify the category `color-chart-contrast`.
- A complementary color makes the message easier to scan when the design already conveys it in another way `color-redundancy-in-meaning`.

## Web color and accessibility checks

CSS supports HSL through `hsl()` and `hsla()`. Hex, RGB, and other CSS color spaces can also be valid representations. [CSS Color Module Level 4, HSL](https://www.w3.org/TR/css-color-4/#the-hsl-notation)

For WCAG 2.2 AA text contrast, use 4.5:1 for ordinary text and 3:1 for large-scale text. For Latin text, large-scale means at least 18pt regular (24 CSS px) or 14pt bold (about 18.67 CSS px). The definition also addresses equivalent sizes for CJK fonts. Check the criterion's incidental-text and logotype exceptions where applicable. Calculate against the effective background with WCAG relative luminance. Verify actual rendered pairs when overlays, transparency, or changing backgrounds affect contrast. [WCAG 2.2, contrast minimum](https://www.w3.org/TR/WCAG22/#contrast-minimum) · [Large-scale definition](https://www.w3.org/TR/WCAG22/#dfn-large-scale) · [Relative luminance definition](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance)

Check that states, actions, and other content have a visual cue in addition to hue. The WCAG understanding document explains when a lightness difference counts as an additional distinction and when knowing a particular hue still requires a separate indicator. When refining a status, inspect the markup and CSS for an existing state label. If it is visually hidden, making it visible beside its item can solve the problem within a styles-only edit. A recognizable, distinct symbol can also carry state meaning. Compare each rendered state at the affected widths and, where applicable, with hue removed or browser forced colors enabled. Check that the cue is visible and that its meaning is clear in context. [WCAG 2.2, use of color](https://www.w3.org/TR/WCAG22/#use-of-color) · [Understanding use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)

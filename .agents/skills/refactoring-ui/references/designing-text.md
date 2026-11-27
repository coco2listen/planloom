# Designing text

Use the section that fits the decision. Measure real copy at the sizes and widths people will use, including related states. Physical PDF pages are cited through the locator. For figures with a recorded PDF ordinal, use the local PDF page as the visual authority.

## Choosing type sizes

- A UI assembled without a size system can end up using every pixel value from 10px to 24px somewhere. The product-detail figure illustrates the uneven scale and labels the price at 26px `type-scale-unstructured-sizes`.
- A finite set of font sizes makes choices quicker and repeated text roles more visually consistent `type-scale-consistency`.
- Use finer steps among small sizes and larger steps among large sizes. Deciding between 46px and 48px on a large headline brings little benefit. The same proportional reasoning applies to [layout and spacing](topics.md) `type-scale-proportional-steps`.
- A modular scale applies a ratio repeatedly to a reasonable base, commonly 16px given the browser default cited in the book. Example ratios are 4:5 (major third), 2:3 (perfect fifth), and 1:1.618 (golden ratio). The golden-ratio specimen spans about 9.9px to 109.7px around its 16px base `type-scale-modular-ratios`.
- Compounding 4:5 from 16px produces sizes such as 31.25px, 39.063px, and 48.828px. If using a modular scale, round the chosen sizes up front to avoid browser-dependent subpixel rounding differences `type-scale-rounding`.
- A modular scale can suit an article with relatively few roles. In a UI, a rounded 3:4 scale with 12px, 16px, 21px, and 28px leaves useful gaps between 12 and 16 and between 16 and 21. A tighter 8:9 ratio can amount to finding a formula for sizes already chosen `type-scale-density`.
- For UI work, hand-picking a limited scale gives control over which sizes exist and avoids fractional scale entries. An example intended to work for many projects and fit the book's spacing system is 12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72px. Check that the choices are few enough to speed decisions and broad enough to cover the roles `type-scale-hand-picked`.
- A scale defined in em can drift when elements are nested. With a 16px base, 1.25em computes to 20px, then a child set to .875em computes to 17.5px, outside the example scale `type-scale-nested-em`.
- Define size values in px or rem to avoid that nesting effect. A width in em is useful when you deliberately want the width to follow the local font size. See [paragraph measure](#paragraph-measure) `type-scale-fixed-units`.

## Selecting typefaces

- Use selection heuristics when a catalogue is large and you are still building an eye for detail `typeface-selection-shortcuts`.
- A fairly neutral sans serif such as Helvetica is a safe UI starting point. The OS font stack offers faces users already see on their platform. The book's example falls back in order through the Apple system face, Segoe UI, Roboto, Noto Sans, Ubuntu, Cantarell, and Helvetica Neue `typeface-neutral-ui`.
- A family with five or more weights often signals that care went into its design, with exceptions. When the catalogue counts italics as styles, try a 10+ styles filter to narrow the choices `typeface-weight-breadth`.
- At the time of writing, the book estimated the filter cut out 85% of the Google Fonts options, leaving under 50 sans-serif families. Treat this as a historical illustration of the shortcut `typeface-catalogue-example`.
- Families designed for headline use often pair tighter letter spacing with shorter lowercase forms. Faces meant to be read at small sizes often have more space and a taller x-height `typeface-optical-role`.
- Avoid choosing condensed, short-x-height faces for the main UI text. Judge the sample at its intended reading size `typeface-main-text-legibility`.
- Popularity is a useful shortlist signal, especially when selecting a more distinctive face such as a serif. It draws on many earlier design choices `typeface-popularity`.
- Inspect typography on well-designed sites to discover families that safe filters might miss. Identify the family and its role on the page `typeface-observe-sites`.
- Pay attention to type on strong interfaces over time to develop judgment. The selection shortcuts are a starting point while that judgment develops `typeface-practice-judgment`.

## Paragraph measure

- Give prose a reading width. The book recommends about 45–75 characters per line and offers 20–35em as a width starting point. Check with actual text and the font in use. This use of em is for width `paragraph-measure`.
- A line slightly longer than 75 characters can work. The 45–75 range is the lower-risk default `paragraph-wider-exception`.
- When images or components need a wider layout, keep the paragraphs at a comfortable measure within it. Mixed widths can give the resulting page a more considered appearance `paragraph-width-independent`.

## Aligning mixed sizes

- Align mixed-size text on a shared line by its typographic baseline. The eye already sees that line, so it gives the group a cleaner point of alignment `mixed-text-baseline`.
- Widely spaced labels can make center alignment pass unnoticed. Inspect closer groups in particular `mixed-text-gap`.

## Choosing line height

- Around 1.5 is a reasonable readability starting point. Adapt it to the length and size of the text `line-height-starting-point`.
- Space between lines helps readers land on the next line, especially when the return across a long line makes it easy to skip or repeat one `line-height-reading-return`.
- Narrow prose may work with a line-height ratio of 1.5, while wider prose may need a value as high as 2. Set measure and line height together `line-height-by-measure`.
- Smaller text typically needs a higher line-height ratio so readers can follow the next line. The figure compares ratios of 1.25 and 1.75 for the same small text `line-height-small-type`.
- Large headlines can often use a lower ratio, with 1 a possible choice. Consider font size separately from line length and inspect the actual wrapped lines `line-height-large-type`.

## Emphasizing links

- Make a link within body prose visibly identifiable and actionable. See [non-color cues](working-with-color.md#non-color-cues) for an additional accessibility check `prose-link-discoverability`.
- In an interface where many elements are links, reserve emphatic treatments for what needs to lead. Heavier weight or a darker color can identify most links with less visual noise `dense-link-hierarchy`.
- An ancillary link off the main flow can stay visually quiet by default. The book illustrates an underline or color change on hover. Check discoverability and keyboard focus when choosing the treatment `ancillary-link-emphasis`.

## Aligning for reading

- Align ordinary text with reading direction. In English, the normal starting edge is the left `text-direction-alignment`.
- Centering can work for a headline or short self-contained block `alignment-short-centered-text`.
- In English, content beyond two or three lines will almost always read better left-aligned. Check actual wrapping on narrower screens `alignment-long-text`.
- If the content is editable and one centered block runs too long, shorten it to make the group more consistent. For a style-only task, use alignment and measure `alignment-shorten-centered-copy`.
- Right-align numbers in a table so similarly formatted values and their decimal positions are easier to compare at a glance `alignment-numerical-columns`.
- Justification can support a formal print-like web presentation, such as a magazine or newspaper. Start alignment still works in that context and may suit the design `alignment-justified-context`.
- Enable hyphenation with justification to reduce conspicuous gaps between words. The figures compare `hyphens: none` and `hyphens: auto` `alignment-justify-hyphenation`.

## Letter spacing

- Usually keep the typeface designer's letter spacing. The figure contrasts tighter, default, and looser samples, with example adjustments of −0.05em and +0.05em `tracking-typeface-default`.
- Faces for small text can be spaced more widely than families drawn for headlines. Compare Open Sans and Oswald in the original when considering a tighter treatment `tracking-headline-face`.
- When reusing a wider-spaced face for a large title, a small reduction can yield a more compact headline. The figure shows one specimen adjustment `tracking-tighten-headlines`.
- Added spacing rarely makes a headline face work as small UI text. Choose a face designed for that size `tracking-display-font-small-text`.
- Default tracking is generally designed for sentence case. Lowercase letters vary in height and form above and below the baseline. Uniform-height capitals give readers fewer distinct silhouettes `tracking-case-and-glyph-shape`.
- Consider a little extra space in uppercase labels to aid legibility. The figure's +0.05em is a comparison value `tracking-capital-labels`.

## Applying the guidance on the web

Compare text at the width where it wraps and alongside the other text roles readers scan. Retain the user's design system and content constraints. When adapting the link examples to web controls, test visible keyboard focus as well as hover. Give justified regions the right document language so the browser can choose language-appropriate hyphenation rules. These checks follow web engineering standards. [WCAG 2.2, focus visible](https://www.w3.org/TR/WCAG22/#focus-visible) · [CSS Text Module Level 3, hyphenation](https://www.w3.org/TR/css-text-3/#hyphenation)

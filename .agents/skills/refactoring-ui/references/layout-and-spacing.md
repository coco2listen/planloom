# Layout and spacing

## Decide how dense the task should be

- `space-changes-the-reading` · p. 56. White space affects how readily people can read the composition. Spacing can make the same content and treatments feel clearer without adding decoration.
- `incremental-space-trap` · p. 57. When a tight design is the starting point, adding only enough space to relieve crowding can leave it less open than the task allows.
- `start-with-more-space` · p. 58. Begin a layout with generously spaced elements and remove space until it feels balanced. Assess the composition with its real text and actions as you reduce spacing.
- `density-for-the-task` · p. 59. Some information-heavy tasks benefit when more information fits within one view. Choose a denser layout deliberately when the tradeoff supports that task, and keep it legible. For an ordinary feature, it is often easier to begin generously and trim.

## Choose a spacing and size scale

- `spacing-choice-cost` · p. 60. Deciding every size or gap ad hoc costs time and produces small inconsistencies. Comparing a 120 px and 125 px sidebar illustrates a decision with little payoff. Restrict choices to an intentional scale and reuse those values in the interface.
- `relative-size-steps` · pp. 61, 62. A uniform 4 px step can be coarse for small values yet barely perceptible for large values. Increasing 12 px to 16 px is about 33%, while moving from 500 px to 520 px is only 4%.
- `steps-distinct-enough-to-compare` · p. 62. Steps in a scale should be distinct enough that trialing neighboring options helps you decide. About 25% between adjacent choices is a useful target for making the differences meaningful.
- `scale-base-and-increments` · pp. 62, 63. Pick a sensible base, such as 16 px, and build the scale around it. Tighter jumps at the small end preserve useful control. Wider jumps at the large end keep choices distinguishable. An illustrative sequence is 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384, 512, 640, and 768 px.
- `choose-from-the-spacing-scale` · pp. 63, 64. Apply the nearest useful spacing option and compare the neighboring steps. If a gap looks a little small, try the next step and judge it in context. The bounded set makes designs quicker to finish and easier to keep consistent.

## Fit the content to the space it needs

- `width-follows-content` · pp. 65, 66. A larger viewport gives the design more capacity. Use only the width the content benefits from. If a checkout reads well at about 600 px, stretching it just to fill a 1200–1400 px screen can reduce clarity. Screen widths and checkout width are examples. Older fixed designs around 960 px provide the historical context.
- `width-by-region` · pp. 66, 67. Decide width per region. A navigation bar can span the viewport while a short login form keeps its own narrower measure. Give each region enough room to perform its task.
- `narrow-first` · pp. 67, 68. If you keep stretching a design to use a large canvas, start from roughly 400 px as an exercise. A narrow design forces you to decide what people actually need and gives you a compact composition to adapt upward.
- `redistribute-on-wide-screens` · pp. 68, 69, 70. A narrow composition may need restructuring on wide screens. Move suitable supporting material into a neighboring column or place related content side by side, so the original content can retain the width that suits it.
- `use-width-when-it-helps` · p. 71. A wide interface can be appropriate when its content or workflow benefits from the space. Constrain regions that need a compact measure and let content that needs more room take it.

## Use grids where the dimensions cooperate

- `grid-for-relative-layout` · pp. 72, 73. A column grid can organize regions that should vary together. In a simplified 12-column example, a single column is approximately 8.33% of the total and elements span multiples of that share, with gutters accounted for in the layout. Use the grid when the relationship is useful.
- `avoid-proportional-sidebars` · pp. 73, 74, 75. With a 25% sidebar and 75% main content region, the same navigation may become unnecessarily wide on desktop and too narrow as the viewport shrinks. When the sidebar content needs a predictable width, set a length suited to the navigation and let the main region take the remaining space. Adapt the arrangement where necessary.
- `size-component-parts-for-role` · p. 75. Apply the same reasoning inside a component. An image can keep a suitable width while accompanying content uses the remainder, when the image has no reason to grow in proportion to the container.
- `grid-breakpoint-jump` · pp. 76, 77. A login card at six of twelve columns uses 50% of a large viewport, with three columns of space on each side. If it uses eight columns on a medium viewport, the switch can make it wider immediately below the breakpoint than above it. Check the rendered dimensions on both sides of the breakpoint.
- `shrink-when-constrained` · pp. 77, 78. When a card has an appropriate width, such as 500 px for this login, keep that available width until the container is smaller. Use a maximum width with a fluid smaller size so the card contracts only when necessary.

## Scale sizes independently

- `proportional-layout-limits` · pp. 79, 80. A change that works for one dimension can be wrong for another. Scaling an entire interface down by 25% sounds consistent, but may leave important size relationships unsuited to a smaller screen. A 2.5em heading is 45 px at an 18 px base and still 35 px at a 14 px base.
- `responsive-size-relationships` · pp. 80, 81. Size headings and body copy for the actual viewport. In the narrow-screen example, 14 px body text pairs with a heading of about 20–24 px, with an approximate headline-to-body ratio of 1.5:1 to 1.7:1. Large elements often need to contract more than already small elements at narrower widths. Readability and proportion determine the local sizes.
- `scale-component-padding-separately` · pp. 81, 82. Treat a control's type size and padding as separate decisions. The illustrated default uses 16 px type and padding of 12 px vertically and 16 px horizontally. Compact variants can reduce padding more aggressively than text. With 12 px type, the example compares proportional padding of 9 px by 12 px with independently selected padding of 6 px by 8 px. The size variants remain distinct and their labels can still be read.

## Group related elements

- `spacing-communicates-groups` · p. 83. A border or background can make a group explicit. Without such boundaries, the perceived grouping comes from distance. Equal gaps between related and unrelated items can make their associations ambiguous.
- `form-field-proximity` · p. 84. Keep a field label closer to its own control than to the next field. Two equal 20 px gaps give the label two plausible associations. In the example, a 10 px gap inside a field and 20 px between fields removes that ambiguity. Pick the actual spacing from the project's scale.
- `heading-proximity` · p. 85. A heading should sit closer to the text it introduces than to the preceding paragraph. The example compares equal 24 px gaps with about 36 px above the heading and 12 px below.
- `list-item-proximity` · p. 85. For a list whose items wrap, distinguish the distance between items from the line rhythm within one item. With a 24 px line rhythm, the example uses a larger 36 px separation between groups of lines.
- `horizontal-proximity` · p. 86. Apply the same relationship horizontally. Place an icon near the count it describes and keep more distance before the next icon-and-count pair. The example contrasts repeated 16 px gaps with 6 px inside and 36 px between groups.

For additional ways to set prominence, read [visual hierarchy](visual-hierarchy.md). For a repeatable approach to selecting values, read [limit repeat decisions](starting-from-scratch.md#limit-repeat-decisions).

# Creating depth


## Simulating overhead light

- `depth-raised-and-recessed` — Depth conveys separate spatial roles on a flat screen. Identify which parts should look raised and which should read as recesses. The interface on physical page 150 contrasts raised buttons with inset fields.
- `depth-overhead-light` — Overhead lighting makes an upward-facing edge appear lighter and a downward-facing edge darker. The brighter upper bevel and darker lower bevel on the door panels show why the panels read as projecting surfaces.
- `depth-recess-light` — On a recessed panel, the lip above blocks light at the top and the upward-facing edge along the bottom catches it. These inverted cues make a cabinet panel read as inset. Borrow that geometry when depicting a recess.
- `depth-choose-profile-first` — First decide which cross section you want the element to suggest. Choose highlights and shadows by considering how light from above reaches each face or is obstructed.
- `depth-raised-show-top` — For a projecting button with flat horizontal rims, the usual slightly downward viewpoint can reveal a little of the top face and hide the bottom face. Both flat faces cannot be visible at once from that viewpoint.
- `depth-raised-highlight` — Give the upward-facing rim a color slightly lighter than the button face. A top border or an inset highlight with a small downward offset can supply the cue. The illustrated blue button uses a 1 px downward inset highlight without blur and a lighter blue with HSL components 224°, 84%, 74%.
- `depth-highlight-saturation` — Pick the lighter rim color deliberately. A translucent white layer can drain too much saturation from the underlying hue.
- `depth-raised-cast-shadow` — The raised element blocks overhead light immediately below it. Add a small dark outer shadow with a slight positive vertical offset and a fairly sharp edge. A couple of pixels of blur is generally plenty. The illustrated shadow sits 1 px below the button with 3 px blur and 20% black opacity. Inspect real shadows cast by outlets or window frames for the edge character.
- `depth-inset-highlight` — In a recessed well viewed slightly from above, the bottom lip is visible and faces the light. Mark it with a slightly lighter bottom border or with a small negative vertical offset on an inset highlight. The illustrated upload well achieves the light edge with a 2 px outer downward offset, zero blur, and white at 15% opacity.
- `depth-inset-top-shadow` — Add a small, dark inset shadow just inside the top, where the upper lip obstructs light. Give it a slight positive vertical offset and keep it from bleeding through the bottom. The upload well uses a 2 px offset and 2 px blur at 10% black opacity.
- `depth-inset-controls` — The same recessed treatment can make text inputs and checkboxes sit within their surface when that is the intended relationship.
- `depth-stop-at-clear-cues` — Stop once the cues establish the relationship. Spending time trying to simulate real materials or achieve photographic fidelity can create busier interfaces with less legible relationships.

## Elevation and interaction

- `depth-shadow-expresses-elevation` — Choose the intended distance from the underlying surface first. Tight, small shadows indicate slight elevation. Larger, blurrier shadows give the impression of greater distance from the surface and stronger visual focus as the raised item seems closer to the viewer.
- `depth-small-button-shadow` — Use a small elevation cue for a button that should be noticed without dominating the page. The example offsets black down 1 px with 3 px of blur and 20% opacity.
- `depth-medium-dropdown-shadow` — A dropdown can sit farther forward than nearby controls. A medium shadow helps it read as a layer crossing the rest of the interface. The dropdown example offsets black down 4 px with 6 px of blur and 10% opacity.
- `depth-large-dialog-shadow` — A modal meant to command attention can occupy a higher level with a larger, softer shadow. The illustrated dialog uses a 15 px downward offset, 35 px blur and 20% black opacity.
- `depth-fixed-elevation-system` — Use a small fixed set of shadows to work faster and keep elevations consistent. Around five distinct choices suffice. Set the smallest and largest first, then choose intermediate sizes that progress roughly linearly between those endpoints.
- `depth-single-shadow-scale-example` — In the five-level example, the downward offset and blur pairs in pixels are (1, 3), (4, 6), (5, 15), (10, 24), and (15, 35). Horizontal offset is zero and black opacity is 20% throughout. Tune such a scale to the interface instead of treating these example values as required.
- `depth-drag-elevation` — As a user picks up a sortable row, increase its elevation to suggest that it has detached and can move over its neighbors. Changing the shadow supplies that state cue.
- `depth-press-elevation` — When a button is held down, use a smaller shadow or remove it to suggest it has moved toward the surface. Choose rest and press shadows according to the corresponding elevations. The figure keeps black at 20% opacity and reduces the illustrated offset and blur from 4 px down and 6 px blur to 1 px down and 3 px blur.

## Direct and ambient shadows

- `depth-two-shadow-construction` — Combine a broad soft shadow and a narrower dark shadow when you need independent control of distant falloff and near-edge definition. The illustrated card uses zero horizontal offset and pairs a tight shadow (4 px down, 6 px blur, 70% black opacity) with a broader one (5 px down, 15 px blur, 10% black opacity). These are the card example values.
- `depth-direct-shadow` — The larger, softer layer has a larger downward offset and blur. It suggests the relatively broad shadow cast away from a direct light source.
- `depth-ambient-shadow` — The tighter, darker layer uses a shorter downward offset and smaller blur. It defines the contact area where ambient light has trouble reaching immediately under the object.
- `depth-fading-contact-shadow` — As distance from the surface increases, the restricted-ambient-light effect fades. Make the small contact shadow distinct at the lowest elevation, progressively subtler at higher elevations, and nearly or entirely absent at the highest level.
- `depth-two-shadow-scale-example` — The five illustrated paired levels have a zero horizontal offset and use the following downward offset and blur in pixels with black opacity. Broad layer (1, 3 at 12%), (3, 6 at 15%), (10, 20 at 15%), (15, 25 at 15%), (20, 40 at 20%). Contact layer (1, 2 at 24%), (2, 4 at 12%), (3, 6 at 10%), (5, 10 at 5%), then omitted. These levels demonstrate how the contact effect fades even when its blur and offset increase.

## Flat depth and overlap

If a single image perimeter disappears against its surface, use the [image edge guidance](working-with-images.md#image-edges).

- `depth-flat-spatial-cues` — A flat interface can still communicate which planes are in front when it avoids gradients and effects that imitate realistic light. Tone, overlap and an intentionally solid shadow are available alternatives.
- `depth-tone-distance` — Especially between shades of the same hue, lighter surfaces tend to appear closer and darker surfaces farther away. Give a raised element a lighter background than its surroundings and a recess a darker one. The same relationship can reinforce depth in a non-flat design.
- `depth-solid-shadow` — Use a short vertical offset and zero blur for a graphic shadow that lifts a flat card or button. The shopping-cart example offsets the solid shadow down 3 px and uses a lightly tinted gray with HSL components 220°, 7%, 83%.
- `depth-overlap-planes` — Place an element across a visible plane or surface transition to imply stacking. For example, offset a card so it straddles the boundary between two background sections.
- `depth-overlap-parent-edges` — An element taller than its parent can project above and below it, making the separate layers visible on both sides. The illustrated card uses a negative 60 px margin at both vertical edges to create the overlap.
- `depth-overlap-small-controls` — Overlap can express depth within a small component too. The book positions carousel controls across the edge of the content they act on.
- `depth-overlap-image-gap` — When overlapped images collide visually, outline each with a stroke matched to the surrounding surface so that it reads as a gap. The illustrated avatars use a 4 px white border on white, enough to show layers while separating arbitrary image colors.

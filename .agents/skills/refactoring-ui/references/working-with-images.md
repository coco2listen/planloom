# Working with images


## Photography quality

- `images-photo-quality` — Poor photography can undermine a carefully designed interface. Compare how the artwork quality and composition change the result on physical page 174 before compensating with more styling.
- `images-bespoke-photography` — When the project needs specific photos and you lack photography expertise, use a professional. Equipment alone does not replace the skill needed to control lighting, composition and color.
- `images-stock-photography` — When the content can use generic subjects, choose high-quality stock. Paid collections and free libraries can both be options. Unsplash is the book's example of a free library.
- `images-placeholder-quality` — Use photos of comparable quality and purpose to the expected final assets during design. A polished layout that depends on professional placeholders can fall apart when they are replaced by casual phone photos.

## Text over photography

- `image-text-variable-background` — Judge the image behind each part of the text. Photos often have both bright and dark areas within one headline. Light text disappears over lighter regions and dark text over darker regions, so swapping text colors can move the problem. Reduce the background's tonal variation across the relevant area to stabilize legibility.
- `image-text-overlay` — Reduce distracting extremes by placing a translucent layer over the photograph. Darken bright areas with a dark overlay behind light text, or lift dark areas with a light overlay behind dark text. In the example for white text the black overlay has 55% opacity. A single overlay also affects the areas that already had enough contrast.
- `image-text-lower-image-contrast` — For control over the image itself, compress its tonal range and adjust its overall brightness afterward. The example increases brightness by 40% and decreases contrast by 70%, illustrating an adjustment for that photograph rather than a preset for other photos.
- `image-text-colorize` — A single-color treatment can settle the range behind text and tie the photograph to the brand. If the editor lacks a colorize feature, reduce contrast, remove existing saturation, then blend a solid brand fill over it using multiply.
- `image-text-shadow` — When the backdrop should retain more of its dynamics, apply a subtle glow at the text itself. Use a large blur and no offset so the shadow does not look directional. Physical page 180 shows the localized treatment on the hero with a 50 px blur and black at 40% opacity.
- `image-text-shadow-combine` — Lowering some of the photo's overall contrast is still useful. Combining it with a text glow can require less reduction than relying on the image edit alone.

## Assets at their intended size

- `image-bitmap-enlargement` — Raster images lose crispness when scaled above their original size. Physical page 181 shows how a bitmap logo's edges degrade on enlargement.
- `image-icon-enlargement` — Vector paths can stay sharp at any scale while their visual proportions become unsuitable. A glyph drawn for 16 px or 24 px can look chunky and under-detailed at three or four times its intended size.
- `image-icon-colored-shape` — If the available glyph is small but an illustration or feature slot needs more presence, keep the glyph near its intended size inside a larger background shape.
- `image-screenshot-small-type` — Avoid squeezing the full-detail desktop capture into a small slot. The book describes shrinking a capture by 70% and illustrates how UI type around 16 px can end up around 4 px, making meaningful details hard to read.
- `image-screenshot-smaller-viewport` — If detail needs to stay visible, capture the application at a smaller viewport such as its tablet layout. The responsive layout removes the need to shrink as much for the same target slot.
- `image-screenshot-crop` — If the reader needs only one part of a UI, present a partial capture of that area. A crop can occupy less space with the relevant content at a more useful scale.
- `image-screenshot-simplify` — When a tight space needs a whole-application impression, redraw a simplified view. Drop incidental details and replace tiny copy with lines so readers can see the design structure without trying to parse unreadable text.
- `image-icon-reduce` — Large, detailed icons can look choppy when shrunk, especially in the small square of a browser favicon. In the example, reducing a mark drawn at 128 px to 16 px loses visual definition.
- `image-icon-redraw` — Redraw a simplified mark at the target size to choose which details can survive. The favicon comparison demonstrates the difference between browser scaling and a deliberate 16 px redraw.

## User supplied image framing

- `image-upload-uncontrolled` — Uploaded images vary in color, contrast, framing and aspect ratio. With multiple assets on one screen, rendering each at its native proportions can break the layout. Define how the interface responds to sizes and shapes you cannot curate.
- `image-upload-fixed-cover` — Center the images in fixed-shape slots and crop what extends beyond the slot. The result trades the complete original framing for consistent card geometry. The illustrated CSS example sets a background image to cover its container.

## Image edges

If multiple images physically overlap, check [overlap and layer separation](creating-depth.md#flat-depth-and-overlap) alongside the edge treatment.

When deciding how to recover an image perimeter that blends into its surface, run `book_sources.py locate image-edge-inner-shadow` using the locator path from the Skill entry. In full mode, open the resolved physical-page-189 comparison PNG with the native `view_image` tool, passing the exact resolved filename as its `path` argument. Compare the regular border and the inset shadow, then explain how the visible difference informs the treatment in the current interface.

- `image-edge-background-blend` — When an uploaded image and its container have similar background colors, the image outline can disappear. Physical page 189 shows the merged perimeter on profile images.
- `image-edge-inner-shadow` — Try an understated inset shadow around an image that needs a visible edge. The comparison on physical page 189 contrasts a hard regular border with a softer perimeter that preserves the appearance of the image.
- `image-edge-border-contrast` — An opaque border can clash with the changing colors at the image edge. A restrained inner shadow can provide sufficient separation without attracting attention. Inspect the physical-page-189 comparison and its continuation on page 190.
- `image-edge-comparison-values` — The comparison depicts a 2 px solid border at HSL 212°, 12%, 72%, and a black inset shadow with no horizontal offset, 2 px downward offset, 4 px blur, no spread, and 20% opacity. The values describe the profile-image comparison.
- `image-edge-translucent-border` — Use a translucent inner stroke when the inset depth implied by a shadow is unwelcome. The underlying pixels still affect the apparent edge color. The profile-image example on physical page 190 uses a blur-free black inset stroke of 1 px at 10% opacity.

### CSS implementation

Check that the separator paints over the opaque image pixels. An image can cover a wrapper's inset shadow. A pointer-transparent overlay at the media perimeter can keep the separator visible while leaving the image and control geometry intact. Verify the edge in the rendered result. [CSS Backgrounds and Borders §6.1.3](https://www.w3.org/TR/css-backgrounds-3/#shadow-layers)

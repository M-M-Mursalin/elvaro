# ELVARO — Design specification (from the reference video)

Source: 19.4 s, 360×640, 30 fps phone-format clip of a laptop screen. The screen was
perspective-corrected to 1440×900 for measurement. Sizes are estimates (±8 px);
small grey text is not legible and is marked *inferred*.

## Tokens
| Token | Value | Notes |
|---|---|---|
| Background | #EDE7DD | warm cream (video exposure reads darker) |
| Surface (cards) | #E5DED2 | |
| Ink | #1B1616 | |
| Muted | #7D746B | |
| Accent (oxblood) | #7A1521 | eyebrow, progress line, CTA |
| Font | Montserrat | best visual match (*inferred*) |
| Hero title | 800, uppercase, ~100 px, leading .97 | |
| Section heading | 800, ~44 px, ends with a period | |
| Eyebrow | 11 px, uppercase, wide tracking | |

## Header (fixed, ~96 px)
Utility links top right (text illegible, *inferred*) · wordmark **ÉLVARO** left ·
centred nav `Shop · Drop 03 · Pieces · Lookbook · Atelier` · search pill (~200×30),
account and bag icons right. No border; same colour as the page.

## 1. Hero — "drop rail" (0.0–3.0 s)
- Left: counter, two-line title, material line, price, underlined "View details →".
- Products float on a diagonal arc from bottom-left to top-right with soft floor
  shadows. Active item is largest (~260 px wide, at 52% x / 55% y); neighbours shrink
  and fade with distance.
- Bottom centre: draggable scrubber, caption "Drag the drop", 01 / 07.
- Bottom right: size picker (XS–XXL, 3×2) with "Size guide".
- Items seen: Bone Hoodie $128, **Marrow** Hoodie $128, Curb Crew $98, tee, pants, cap.
- Motion: ~400 ms ease-out; every item travels one step along the arc together.
  Title lines slide up through a mask (~250 ms), slightly behind the products.

## 2. "Start with the fit." (3.3–6.7 s)
Eyebrow "Shop by category", "View all →" right. Four equal tiles (gap ~16 px, ~325×357):
Hoodies, Tees, Bottoms, Headwear — floating garment, floor shadow, name + style count,
arrow. Hover: arrow gains a filled dark circle (~200 ms), tile darkens slightly,
garment lifts.

The brief says "Accessories"; the video says "Headwear". The video is followed; the
label is editable.

## 3. "Shop the look." (7.0–14.3 s)
- Eyebrow "The lookbook · Drop 03", heading, one line of instructions.
- Five models on a horizontal rail. Centre one sharp; others blurred and faded.
- Pulsing white hotspots on the sharp model; hover/tap shows a leader line + name.
- Right column "In this look": three rows (thumbnail, category, name, price), "Complete
  the look" total, oxblood pill "Add full look to bag".
- Bottom: ← → , pause button, look tabs 01–05 with an autoplay progress line.
- Look change: side rows fade out/in staggered (~330 ms), then the rail slides one
  position while blur/opacity cross-fade (~600 ms).

## 4. "A place for every fit." (14.7–19.4 s)
Eyebrow "Drop 03 · Winter 26", view controls right. 6-column grid, two rows, no card
backgrounds: garment, floor shadow, hairline. Hover: name and price fade in below the
line (~200 ms), garment lifts.

## Page scrolling
Each section fills about one viewport. Movement between them is a smooth eased scroll
(~600 ms). Header stays put.

## Not visible in the video (designed in the same language, not reproductions)
Mobile/tablet layouts, menus and mega menu, footer, every page other than the four
homepage sections, cart, checkout, account and admin.

## Responsive plan
- Phone: hero becomes a swipeable rail with the title above and sizes below; tiles 2×2;
  look becomes full-width model with swipe and product list underneath; grid 2 columns.
- Tablet: hero arc compressed; tiles 2×2; grid 3–4 columns.

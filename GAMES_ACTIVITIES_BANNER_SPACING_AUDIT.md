# Games & Activities Banner Spacing Audit

**Audit scope:** read-only inspection of the current Games & Activities page at a 1440 × 900 CSS-pixel desktop viewport. No source, stylesheet, JSX, or asset was changed for this audit. This report is the only requested output file.

## Files and selectors inspected

- `frontend/src/features/tutor-analytics/pages/GamesActivitiesView.tsx`
  - `.games-activities-page` root (around line 375)
  - Direct banner `<img className="games-welcome-banner-image">` (around line 528)
  - `.games-card-grid` following the image (around line 534)
- `frontend/src/features/tutor-analytics/pages/GamesActivitiesView.css`
  - `.student-dashboard.student-dashboard--games` (lines 1–4)
  - `.student-dashboard .student-dashboard-content.games-content` (lines 6–12)
  - `.games-activities-page` (lines 14–25)
  - `.games-welcome-banner-image` (lines 114–123)
  - `.games-card-grid` (lines 125 onward)
  - Responsive page and image rules (around lines 745–790)
- `frontend/src/features/tutor-analytics/pages/StudentDashboard.tsx`
  - Dashboard classes and `.student-dashboard-content.games-content` parent (around lines 1523–1541)
- `frontend/src/features/tutor-analytics/pages/StudentDashboard.css`
  - `.student-dashboard-content` (lines 22 onward)
  - `.student-dashboard-content > *` (around lines 1592–1599)
- `frontend/src/index.css`
  - Universal `box-sizing` and `html, body, #root` reset (lines 1–14)
  - Image rules found elsewhere in this file are scoped to home-page elements; no global `img` sizing rule applies to this banner.
- Banner asset: `frontend/src/features/tutor-analytics/Images/Banner_Play_game.png`

## Exact cause

The banner has no separate banner card or fixed-height banner wrapper. The JSX places the image directly between the page heading and the game-card grid inside `.games-activities-page`.

The image file is 2172 × 724 pixels and contains a large transparent band above and below its visible artwork. An alpha scan found visible pixels only within source coordinates `x=23…2153`, `y=174…516`. At the current rendered scale, that leaves about **90.0px transparent above** and **107.1px transparent below** the artwork. The page content behind those transparent pixels is white, so the image appears to have excess white space even though the image element itself has no margin or padding.

CSS contributes only the normal row spacing around the image. `.games-activities-page` is a vertical flex container with `gap: 12px` and `justify-content: space-between`. At this viewport the page content is slightly overfull, so `space-between` has no spare vertical room to distribute; the measured heading-to-image and image-to-card canvas gaps are both 12px. The page’s outer white background shows through the PNG transparency, but does not create the large bands inside the image canvas.

The banner rule sets `width: 100%`, `height: auto`, `margin: 0`, and `object-fit: contain`. Its height therefore follows the file’s native aspect ratio. There is no banner-specific fixed height, min-height, padding, empty wrapper, or image positioning rule causing the measured bands.

## Desktop measurements at 1440 × 900

Measurements below are rendered DOM geometry in CSS pixels. Coordinates are relative to the viewport. Rounded values may differ by a fraction of a pixel due to layout rounding.

| Measurement | Result |
|---|---:|
| Viewport | 1440 × 900 |
| `.games-activities-page` parent | 1124px wide × 802px high |
| Banner image canvas | 1124px wide × 374.7px high |
| Image canvas position | top 145.6px, bottom 520.2px |
| Visible artwork within the image | about 1102.8px wide × 177.5px high |
| Transparent band above visible artwork | about 90.0px |
| Transparent band below visible artwork | about 107.1px |
| Page heading bottom | 133.6px |
| Heading-to-image-canvas gap | 12px |
| Heading-to-visible-artwork distance | about 102.0px |
| Game-card grid top | 532.2px |
| Image-canvas-to-card-grid gap | 12px |
| Visible-artwork-to-card-grid distance | about 119.1px |
| Game-card grid rendered height | about 275.7px (CSS requested height resolves to 324px, then flex-shrinks) |
| Achievement panel bottom | about 893.9px |

The dashboard content area begins below the 66px navigation bar. Its Games page padding resolves to 16.2px vertically and 28px horizontally. That yields the 1124px inner page width. The image fills that width while retaining the source aspect ratio.

The document remains 1440 × 900 with no document-level vertical scroll. The Games page’s `scrollHeight` is about 812px against an 802px client height, so its contents exceed the page area by about 10px internally. The four cards and achievement panel remain visible at this viewport.

## CSS properties responsible

| Selector | Property | Effect |
|---|---|---|
| `.games-welcome-banner-image` | `width: 100%; height: auto` | Scales the complete 2172 × 724 PNG to about 1124 × 374.7px. This preserves the file’s transparent bands. |
| `.games-welcome-banner-image` | `margin: 0` | Confirms there is no image margin adding vertical space. |
| `.games-welcome-banner-image` | `object-fit: contain` | Does not remove internal transparent pixels; with automatic image height, the image already uses its intrinsic aspect ratio. |
| `.games-activities-page` | `gap: 12px` | Sets the measured space between the heading/image/card siblings. |
| `.games-activities-page` | `justify-content: space-between` | Can distribute spare height across the sibling gaps when the content fits; it does not add more than the measured 12px gaps in the current overfull layout. |
| `.student-dashboard-content` | `background: #fff` | White is visible through the PNG’s transparent bands. |
| `*` in `index.css` | `box-sizing: border-box` | Global sizing reset; no material banner spacing effect. |

No global image sizing rule or empty banner wrapper was found. The Games page overrides the generic dashboard content padding with its own clamped padding.

## Recommended minimal changes

There is no outer CSS margin or padding to remove: those values are already zero on the image, and the measured sibling gaps are 12px. The large apparent blank bands are part of the PNG’s transparent canvas.

Keeping the existing image fully visible, uncropped, and at its original aspect ratio means those internal bands cannot be removed with a margin or gap adjustment. The minimal recommendation under those constraints is **no CSS change** to the banner.

If a later change is allowed to trim only transparent pixels, the minimum visual adjustment would be to display a viewport that excludes the source’s transparent top and bottom bands (`y=174…516`), preserving the artwork’s proportions. That changes the visible image canvas and is a crop even though it removes no artwork, so it should only be implemented if that constraint is explicitly relaxed. If the image becomes shorter, `.games-activities-page`’s `justify-content: space-between` will distribute the newly available height into larger row gaps; use `flex-start` with the existing `gap: 12px` only if fixed 12px sibling spacing is desired after such a change.

## Expected layout after an authorized transparency trim

At the current 1124px content width, a trim to the visible alpha bounds would display the artwork at approximately 1124 × 181px, rather than using the full 1124 × 374.7px transparent canvas. The visible artwork would retain its proportions, and the current 90px/107px internal blank bands would disappear. The page would have roughly 194px less banner canvas height; depending on the flex alignment rule, that freed height would either be distributed among the rows by `space-between` or remain as space below the content with `flex-start` and a 12px gap. No such change was made as part of this audit.

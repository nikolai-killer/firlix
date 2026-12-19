# Firlix Inventory — Design System

**Status:** Design specification for a later implementation; not an application implementation.

## Product direction

A calm, modern inventory workspace for a small toy and book store. The interface should help a shop operator quickly find products, check stock, and make accurate stock updates. Keep the screen practical and friendly without looking childish: clear structure, generous whitespace, restrained warm accents, and no decorative dashboards or marketing-style hero sections.

The primary brand color is the user-requested `#002096`. It takes precedence over generic palette recommendations.

## Logo reference

![Provided store logo reference: Firlefanz](logo.gif)

`docs/logo.gif` is the supplied store-logo reference (wordmark: “Firlefanz”). Preserve its original lettering, star motif, colors, and proportions when using it; do not stretch, redraw, or recolor it to match the application palette. The logo is brand artwork, not an interface icon. If a smaller asset is needed for the application shell, derive an optimized version while keeping this source as the reference.

## Design principles

1. **Inventory first:** prioritize product search, stock visibility, and reliable stock edits.
2. **Fast to scan:** use a filterable, sortable product table on larger screens and compact product rows on small screens.
3. **Clear status:** pair every stock state with text; never communicate status with color alone.
4. **Simple visual language:** flat surfaces, thin separators, restrained iconography, and little to no shadow.
5. **Responsive by default:** reflow controls and data for narrow screens rather than requiring horizontal scrolling.
6. **Accessible interactions:** keyboard access, visible focus, labeled controls, and clear feedback for saved changes and validation errors.

## Visual style

- **Style:** flat, light, modern app shell; understated and functional.
- **Surfaces:** pale cool-neutral page background with white cards and panels.
- **Brand expression:** royal blue for primary actions and active navigation; a muted marigold accent may add a small, warm cue inspired by books and toys.
- **Icons:** consistent outline SVGs, approximately 1.5–1.75px stroke; no emoji or platform-dependent glyphs as interface icons.
- **Imagery:** optional small, simple product thumbnails or category symbols; do not require remote product images for the core inventory workflow.
- **Avoid:** gradients, glass effects, heavy shadows, overly rounded controls, excessive badges, decorative charts, and saturated color on large surfaces.

## Color tokens

| Token | Value | Intended use |
|---|---|---|
| `--color-primary` | `#002096` | Main action, active navigation, key links |
| `--color-primary-hover` | `#001874` | Hover/pressed primary controls |
| `--color-on-primary` | `#FFFFFF` | Text and icons on primary blue |
| `--color-primary-soft` | `#EEF2FF` | Selected navigation/filter backgrounds |
| `--color-accent` | `#F6C453` | Small decorative highlights only, not text |
| `--color-page` | `#F6F7FB` | Main application background |
| `--color-surface` | `#FFFFFF` | Panels, dialogs, table surface |
| `--color-surface-muted` | `#FBFCFE` | Table header and quiet inset regions |
| `--color-text` | `#172033` | Headings and primary content |
| `--color-text-secondary` | `#465168` | Body text and controls |
| `--color-text-muted` | `#657187` | Supporting text; verify contrast for each surface |
| `--color-border` | `#E3E7EF` | Panel and row separators |
| `--color-focus` | `#4667D5` | Keyboard focus ring |
| `--color-success-text` | `#17603A` | In-stock state text/icon |
| `--color-success-bg` | `#EAF6EE` | In-stock state background |
| `--color-warning-text` | `#814500` | Low-stock state text/icon |
| `--color-warning-bg` | `#FFF2D2` | Low-stock state background |
| `--color-danger-text` | `#A32929` | Out-of-stock/error text/icon |
| `--color-danger-bg` | `#FFF0EF` | Out-of-stock/error background |

Use the status text/icon and its label together. The marigold accent is decorative, not a substitute for warning-state labeling. Check all foreground/surface combinations against WCAG contrast requirements during implementation: at least 4.5:1 for normal text and 3:1 for large text and meaningful graphical controls. Keep a visible focus indicator with at least 3:1 contrast against adjacent colors.

### CSS custom-property reference

```css
:root {
  color-scheme: light;
  --color-primary: #002096;
  --color-primary-hover: #001874;
  --color-on-primary: #ffffff;
  --color-primary-soft: #eef2ff;
  --color-accent: #f6c453;

  --color-page: #f6f7fb;
  --color-surface: #ffffff;
  --color-surface-muted: #fbfcfe;
  --color-text: #172033;
  --color-text-secondary: #465168;
  --color-text-muted: #657187;
  --color-border: #e3e7ef;
  --color-focus: #4667d5;

  --color-success-text: #17603a;
  --color-success-bg: #eaf6ee;
  --color-warning-text: #814500;
  --color-warning-bg: #fff2d2;
  --color-danger-text: #a32929;
  --color-danger-bg: #fff0ef;

  --font-sans: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;
  --space-12: 48px;
  --radius-control: 8px;
  --radius-card: 12px;
  --radius-panel: 16px;
  --shadow-panel: 0 1px 3px rgb(20 36 78 / 5%);
  --motion-fast: 150ms;
  --motion-standard: 200ms;
}
```

Version one is specified for light mode. Do not automatically invert the light palette to create a dark mode; define and contrast-check a separate dark palette if dark mode is added later.

## Typography

Use the system sans-serif stack; avoid a required external font download. Keep labels and numbers crisp and familiar.

| Role | Specification |
|---|---|
| Page title | 28–32px, weight 650–700, tight but readable line-height |
| Section title | 16–18px, weight 650–700 |
| Primary body/control text | 14–16px; prefer 16px on narrow/mobile layouts |
| Table and supporting metadata | 12–14px, regular/medium; do not go below 12px |
| Numeric data | Tabular numerals for prices, quantities, and aligned values |
| Body line-height | 1.45–1.6 |

Use weight, spacing, and alignment for hierarchy rather than muted low-contrast text. Keep product names readable and allow them to wrap or reveal the full name in product details instead of silently clipping essential content.

## Layout and responsive behavior

### Desktop (approximately 1024px and wider)

- Use a persistent left navigation rail around 240–256px wide and a slim top bar around 64–72px high.
- Constrain the main content to approximately 1,400–1,480px and use 24–48px page gutters.
- Start with a page title, concise description, and one clear primary action (`Add product`). Keep secondary actions such as export visually subordinate.
- Place a compact inventory summary strip above the table. Use a few plain headline values (such as catalog count, low-stock count, and units on hand); do not add charts unless a real time series or comparison task requires one.
- Use a filterable product table as the main content. A product detail panel may open from the right on wide screens.

### Tablet (approximately 768–1023px)

- Reduce the navigation footprint and use a two-column summary-card layout.
- Keep search and category/stock filters visible and easy to operate.
- Preserve readable product names and stock quantities; reduce secondary metadata before reducing type size.

### Mobile (below approximately 768px)

- Replace the desktop rail with compact, labeled navigation at the top of the content.
- Use a two-column summary layout, full-width search, and wrapping filter controls.
- Reflow product rows into compact product cards/rows showing product name, quantity, price, and a textual stock state. Hide only secondary columns that remain available in product details.
- Do not introduce horizontal page scrolling. Dialogs/details should use a full-width sheet or full-screen treatment when needed.
- Keep primary tap targets at least 44×44 CSS px and maintain comfortable spacing between adjacent controls.

## Component and interaction specifications

### Navigation

- Active location uses a blue-tinted surface plus a non-color-only cue (such as a leading indicator or stronger label weight).
- Show both an icon and a concise text label for navigation entries. Use a small count badge only where it adds meaningful context.
- Keep top-level destinations limited to the inventory workflow; avoid placeholder links that appear functional but do nothing.

### Buttons

- One primary action per view, in solid `--color-primary` with white text.
- Secondary actions use a white/quiet surface with a visible border; destructive actions are separated and use danger semantics.
- Provide hover, pressed, disabled, and visible keyboard-focus states without moving the layout.
- Icon-only buttons require an accessible name and a minimum 44×44px hit area.

### Search and filters

- Search has a persistent accessible label and supports product name, SKU, and EAN; supplier may be included if present in the data model.
- Represent category filters as a small mutually exclusive group (All, Books, Toys). Provide a separate low-stock filter rather than mixing status into category selection.
- Show selected state with both color and shape/border/weight. On narrow screens, controls wrap rather than overflow.
- Include a clear-filters action and a useful empty state.

### Inventory table

- Suggested columns: Product, Type, SKU/EAN, On hand, Price, Status, Actions.
- Product names are the strongest row label. Use tabular numerals for quantities and prices; align numeric columns consistently.
- Support keyboard-operable sorting and expose the active sort state semantically.
- Use textual statuses: **In stock**, **Low stock**, and **Out of stock**. Pair each with an icon or shape as well as color.
- Use separators and restrained row-hover feedback; avoid heavy gridlines and excessive row decoration.
- For initial sample thresholds, consider low stock at 5 units or fewer, including zero as out of stock; make the threshold a documented product rule, not an unexplained color change.

### Product details and stock editing

- Open a clearly titled side panel on desktop and a sheet/dialog on mobile. Include the name, category, SKU/EAN, supplier, price, current quantity, and an explicitly labeled stock-edit field.
- Reject negative and non-integer quantity changes and show the correction beside the field. Confirm successful changes with a brief, non-blocking status message.
- Dialogs/sheets close with an explicit close/cancel control and Escape; manage focus on open and return focus to the trigger on close.

### Summary values

- Use simple stat tiles for current totals; no sparklines or simulated trends. Each value needs a clear label and a real, defined data source.
- Keep values readable and text-colored. Use an icon or small surface accent only as reinforcement, never as the sole carrier of meaning.

## Motion and feedback

- Keep interaction transitions subtle: about 150–200ms for color, opacity, and small surface changes.
- Avoid decorative motion and layout-changing animations. Respect `prefers-reduced-motion` and render all content immediately when reduced motion is requested.
- Provide visible feedback for save/update actions. Loading feedback should only be introduced for real asynchronous operations.

## Accessibility and implementation guardrails

- Use semantic headings, navigation, buttons, form labels, table captions, and dialog semantics.
- Preserve a visible focus ring and logical keyboard order; include a skip link to the main inventory content.
- Announce non-blocking updates through a restrained live region; do not move focus for ordinary success messages.
- Keep errors next to the relevant field and retain entered values after validation failures.
- Do not rely on color, hover, or icon shape alone to communicate an action or status.
- If charts are introduced later, use only actual data, provide a text/table alternative, and validate the palette and interaction model before implementation.

## Project constraints for the later implementation

This document specifies the post-login inventory interface only. Any implementation must continue to follow the repository constitution: one explicitly configured operator credential pair, fail-closed authentication when credentials are missing/invalid, accurate stock updates, and deployment requirements documented separately. This design document does not define a mock or default login.
# Capital Radar design system: Dark Matte, sharpened

Binding for every screen. Tokens live in `assets/radar-refresh.css`, which loads last.

## Principles
- A working tool, not a brochure: the parcel, its owner lead and the next action come first on every screen.
- Neutral matte black surfaces. Teal is the only accent and marks one thing per view: the primary action or the current selection.
- White text on dark, always. No colored body text. Muted grey only for secondary lines.
- At most two boxes deep. A card inside a panel is the limit; no borders inside that.

## Color
| Token | Value | Use |
|---|---|---|
| `--bg` | `#0B0B0C` | Page, header, map frame |
| `--panel` | `#131315` | Columns, folded sections |
| `--panel2` | `#1B1B1F` | Cards, inputs, secondary buttons |
| `--raise` | `#232328` | Hover on cards and buttons |
| `--line` | `#2A2A30` | Hairline borders |
| `--ink` | `#FFFFFF` | All primary text |
| `--muted` | `#C9CDD2` | Secondary text |
| `--accent` | `#2DD4BF` | Primary button, active tab, focus ring, selection |
| `--accent-ink` | `#04201C` | Text on accent |
| Status | amber `#F59E0B`, red `#F43F5E`, green `#22C55E` | Chips and flags only, never text color |

No violet, no navy, no gradients on surfaces.

## Type
- Family: Inter, then Segoe UI, system-ui. No web-font download.
- Base size follows the reader's text-size control (15 to 21px). Layout must hold at 19px.
- Headings 700, tight tracking (-0.01em). Body 400 to 500. Labels 600.
- Numbers use tabular figures. Dollar amounts and acreages never wrap mid-number.

## Shape and spacing
- Radius: 8px controls, 12px cards and panels, 999px chips. Nothing else.
- Spacing steps: 4, 8, 12, 16, 24.
- Every control is at least 44px tall.

## Components
- **Primary button:** solid accent, dark text, one per view.
- **Secondary button:** `--panel2` fill, hairline border, white text. Links that act as buttons look like secondary buttons and are never underlined.
- **Text link:** white, underlined, only inside running text.
- **Tabs:** plain text; the current tab is white with a 2px accent underline.
- **Card:** `--panel2`, hairline border, 12px radius. The selected card gets an accent left edge.
- **Chip:** pill, hairline border; pressed state uses accent fill.
- **Table:** hairline rows, small uppercase header, words never break mid-syllable; the table scrolls sideways before it breaks a word.

## Motion
- 140ms ease-out on background, border, opacity and transform only.
- A clickable card lifts 2px on hover; buttons press 1px on click.
- No scroll-triggered animation. Everything rests under reduced-motion.

## Focus
- 2px accent outline, 2px offset, on keyboard focus only.

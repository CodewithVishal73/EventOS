# EventOS Design System: Front Desk (v1)

> "A well-run front desk: calm, exact and kind. A notice printed in plain black on white paper, set in one confident grotesque face, ordered by hairline rules, with one teal that means *in*: registered, checked in, open, valid."

## 1. Palette & Surface Tokens

All tokens are defined in `client/src/styles/tokens.css`.

| Token | Hex | Role | Contrast on Paper |
|---|---|---|---|
| `--color-paper` | `#FEFDFB` | Page background | — |
| `--color-paper-2` | `#F6F5F2` | Wells, summary panels | — |
| `--color-paper-3` | `#ECEBE7` | Skeletons, quiet tags | — |
| `--color-ink` | `#0D0D0D` | Primary headings, rules, buttons | 19.12:1 |
| `--color-ink-2` | `#292929` | Body text | 14.31:1 |
| `--color-muted` | `#525252` | Secondary text, meta lines | 7.69:1 |
| `--color-rule` | `#DBDBD8` | Hairlines between list rows | Decorative |
| `--color-rule-2` | `#EAE9E7` | Secondary dividers | Decorative |
| `--color-border-strong` | `#868686` | Interactive control boundaries | 3.58:1 |
| `--color-accent` | `#00746D` | The one meaning color (in/open/valid) | 5.55:1 |
| `--color-accent-soft` | `#C3F3EF` | Soft pill & well background | — |
| `--color-accent-soft-ink`| `#022D2B` | Text on accent-soft | 12.31:1 |
| `--color-danger` | `#A52A26` | Errors, cancelled/rejected | 6.98:1 |
| `--color-danger-soft` | `#FFE7E4` | Error alert backgrounds | — |
| `--color-danger-soft-ink`| `#691211` | Text on danger-soft | 10.50:1 |
| `--color-on-ink` | `#FEFDFB` | Text on ink bands & tickets | 19.12:1 |
| `--color-on-ink-2` | `#D6D6D6` | Secondary text on ink | 13.37:1 |
| `--color-on-ink-rule` | `#5B5B5B` | Dashed lines on ink | 4.60:1 |

## 2. Typography

- **Epilogue Variable** (OFL licensed): Body (400), Names/Buttons/Links (600), Headings & Figures (700). Self-hosted via `@fontsource-variable/epilogue`.
- **IBM Plex Mono 400**: Tabular numerals, dates/times in fixed columns, ticket verification codes. Self-hosted via `@fontsource/ibm-plex-mono`.
- Zero Google Fonts or external CDN runtime dependencies.

## 3. Four Core Signatures

1. **The Ruled List** (`client/src/ui/RuledListRow.jsx`):
   - 1px ink rule at top, hairline `--color-rule` between rows.
   - Date numeral figure or mono time on left, bold name + detail line in center, state pill on right.
2. **The Notched Ticket** (`client/src/ui/Ticket.jsx`):
   - Ink card with 12px radius, paper text, 2px dashed tear line.
   - 24px semicircle cutouts on edges. White QR tile with mono alphanumeric code.
3. **The Date as Visual** (`client/src/ui/DateHeader.jsx`):
   - 128px desktop / 84px mobile day numeral, weekday and month stacked below rule.
   - Event title aligned to baseline. Works cleanly even without a cover image.
4. **Live Agenda Board** (`client/src/ui/AgendaBoard.jsx` + `client/src/ui/agendaState.js`):
   - Pure state computation evaluating Done (muted), Now (teal soft with 4px left bar), Next (ink pill).
   - Automatically activates on event day with 60s timer interval.

## 4. Components

All components live in `client/src/ui/` with CSS Modules:
- `Button` (`Button.jsx`, `Button.module.css`) — Primary, secondary, ghost, danger. Min 44px touch target.
- `Pill` (`Pill.jsx`, `Pill.module.css`) — In (teal soft), Neutral (border), On (ink), Danger (red soft).
- `Field` (`Field.jsx`, `Field.module.css`) — Label, 44px control, reserved error space.
- `EmptyState` (`EmptyState.jsx`, `EmptyState.module.css`) — Notched outline ticket with door copy.
- `Skeleton` (`Skeleton.jsx`, `Skeleton.module.css`) — Static paper-3 blocks, no shimmer.
- `MonthDivider` (`MonthDivider.jsx`, `MonthDivider.module.css`) — 44px 700 month title with count.
- `LogoMark` (`LogoMark.jsx`) — 28px notched logo mark with geometric E.

## 5. Automated Conformance Checks

- `npm run check:design` — Verifies no literal hex/rgb colors outside tokens, no `transition: all`, no buzzwords, no gradients/backdrop-filter.
- `npm run check:contrast` — Computes WCAG 2.2 contrast ratios using `culori` for all token pairs.
- `npm run check:ui-parity` — Ensures 0 routes, API endpoints, form fields, or testids are changed.
- `npm run check:frontend-only` — Ensures zero backend modifications and zero logic changes.


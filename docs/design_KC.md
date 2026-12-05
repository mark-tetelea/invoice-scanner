# Design KC — "Crimson King", light touch

A simple, reusable look based on the colors of King Crimson's *In the Court of
the Crimson King* cover (Barry Godber's 1969 painting). The goal is a **hint** of
the album, not a fan page: it should feel like a well-printed paper form with a
few warm marks, not like a poster.

The code version lives in `frontend/shared/theme.css` (copy that one file into
any project). Technical details: `docs/design-system.md`. Every color and where it comes from: `docs/color-palette.md`.

---

## 1. The feeling

- **Paper and ink.** Ivory paper, dark aubergine ink. Calm, readable, a bit vintage.
- **Warm marks, used sparingly.** Coral-rose shows up only as small accents: a square
  next to the app name, the active menu bar, the upload button, a selected row.
- **Flat and printed.** Solid colors, thin 1px lines, small 4px corners.
- **Quiet, not loud.** No big red areas, no faces, no album art, no screaming.

### How much King Crimson (the "not too heavy" rule)

| Color group | Share of the screen | Where |
|---|---|---|
| Ivory paper (background, cards) | about 80% | page, panels, inputs |
| Aubergine ink (text, sidebar) | about 15% | text, sidebar, top bar on phones |
| Coral / mauve (accent, buttons) | 5% or less | upload button, approve/save, active marks |

If a screen starts to look "red", there is too much coral — swap some of it back to ink or paper.

---

## 2. Colors (sampled from the real cover)

| Name | Hex | Used for |
|---|---|---|
| Ivory | `#eeedd6` | page background ("paper") |
| Ivory 2 | `#dfdec8` | faint dividers |
| Paper (light) | `#f8f7ec` | cards, panels (ivory, lightened) |
| Deep aubergine | `#302233` | main text, sidebar |
| Near-black aubergine | `#261a28` | dark text on coral |
| Plum shadow | `#584258` | secondary text, "Drag and show" mode |
| Coral-rose | `#de727b` | accent: upload button, active item, selected row, small square mark |
| Rose | `#cb757c` | spare accent tone |
| Dusty mauve | `#a05b65` | primary buttons (Approve, Save) — white text |
| Magenta-rose | `#b85c77` | highlight boxes on the invoice image |
| Slate blue | `#4e5e70` | secondary buttons (Test, outlined) |
| Slate grey | `#62647a` | hints and small grey text |
| Peach | `#e6b79e` / `#cda69e` | spare warm tones (not used by default) |
| Pale sky blue | `#9bcced` | "info" lines (auto-approved) |

Status colors, tuned to sit with the palette:
green `#3d6340` (ok), amber-brown `#7a4f0f` (warning), crimson red `#a3333d` (error / reject).

**Readability:** every text color passes 4.5:1 contrast on its background.
Coral is never used as text on paper (too light) — only as a fill or a line.

---

## 3. Fonts — no "AI-looking" fonts

No downloaded web fonts at all. In particular **not** Inter, Space Grotesk, Poppins,
Montserrat, DM Sans, Manrope or similar — those are what make pages look generated.

- **Headings:** a classic book serif already on the computer —
  Iowan Old Style (Mac/iPhone) → Palatino Linotype / Book Antiqua (Windows) → Georgia → serif.
  It gives the late-60s printed-sleeve feel without being a costume.
- **Everything else:** the computer's own system font (Segoe UI on Windows,
  San Francisco on Mac/iPhone, Roboto on Android). Fast, clear, familiar.
- **Numbers / codes:** the system monospace font.

Sizes: page title 28px serif, section title 18px serif, body 14px, hints 13px,
small uppercase labels 11.5px with wide letter spacing.

---

## 4. Shapes and details

- Corners: 4px (3px for small stamps, 6px for cards). No pill-shaped buttons.
- Lines: 1px solid, warm grey. Inputs get a stronger plum-grey border.
- Status badges look like small **rubber stamps**: rectangular, uppercase, thin border.
- Notes/warnings: a thin colored bar on the left edge, like a margin mark.
- Shadows: only for things that float (menus, dialogs), and very soft.
- Icons: thin line icons that take the text color. No emoji in menus.

---

## 5. Don'ts

- No gradients, no glass/blur, no glow, no neon.
- No purple-to-blue "AI" backgrounds.
- No album artwork, faces or band references in the app itself.
- No large coral or red areas; no red text on coral.
- No emoji used as decoration.

---

## 6. Reusing it in another project

1. Copy `frontend/shared/theme.css` into the new project and link it first.
2. Use the classes: `.btn .btn-primary`, `.btn-secondary`, `.btn-danger`, `.input`,
   `.select`, `.card`, `.badge ok|warn|danger|info`, `.table`, `.toggle-switch`, `.tabs`.
3. To change the main colors without editing the file, set
   `--brand-accent`, `--brand-action`, `--brand-sidebar` on `<html>`.
4. Keep the 80 / 15 / 5 color balance from section 1.

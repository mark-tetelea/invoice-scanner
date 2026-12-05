# Design system — "Crimson King"

One CSS file, `frontend/shared/theme.css`, holds the whole look: colors, type,
spacing and a few small components. Every page links it first, then its own
stylesheet (`desktop/style.css`, `mobile/style.css`, `setup/setup.css`), which
only uses the tokens below — no hard-coded colors.

The visual direction (how much "King Crimson", fonts, do's and don'ts) is in
[`design_KC.md`](design_KC.md). The full palette with its inspiration, where each
color comes from on the cover, and the derived tints is in
[`color-palette.md`](color-palette.md).

## Palette

Sampled from the cover of *In the Court of the Crimson King* (Barry Godber, 1969).

| Token | Hex | Where it is used |
|---|---|---|
| `--crimson-ivory` → `--bg` | `#eeedd6` | page background |
| `--crimson-ivory-2` → `--line-soft` | `#dfdec8` | faint dividers |
| `--surface` | `#f8f7ec` | cards, queue column, panels |
| `--surface-raised` | `#fcfbf3` | inputs, menus |
| `--surface-sunk` | `#e6e4cf` | table heads, hovered rows, sort bar |
| `--crimson-aubergine` → `--ink`, sidebar | `#302233` | text, sidebar, phone header/nav |
| `--crimson-night` | `#261a28` | dark text on coral |
| `--crimson-plum` → `--ink-2` | `#584258` | secondary text, "Drag and show" active |
| `--crimson-coral` → `--accent` | `#de727b` | upload button, active menu bar, selected row, brand square |
| `--crimson-rose` | `#cb757c` | spare |
| `--crimson-mauve` → `--action` | `#a05b65` | Approve / Save / primary buttons (white text 5.0:1) |
| `--crimson-magenta` → `--mark` | `#b85c77` | evidence and selection boxes on the invoice image |
| `--crimson-slate` → `--secondary` | `#4e5e70` | secondary (outlined) buttons |
| `--crimson-slate-2` → `--muted` | `#62647a` | hints, meta text (4.9:1) |
| `--crimson-peach`, `--crimson-peach-2` | `#e6b79e`, `#cda69e` | spare |
| `--crimson-sky` → `--info-line` | `#9bcced` | info stamps (auto-approved) |

Meaning colors: `--ok #3d6340`, `--warn #7a4f0f`, `--danger #a3333d`, `--info #405266`,
each with `-soft` (background) and `-line` (border). All text pairs pass 4.5:1.

## Brand colors (changeable at runtime)

`--accent`, `--action` and `--sidebar` read `--brand-accent`, `--brand-action`,
`--brand-sidebar` (plus `-hover`, `-soft`, `-ring`, `--brand-on-*`) when they are
set on `<html>`, and fall back to the Crimson values. In this app,
`shared/branding.js` sets them from the Customize page; it picks dark or white
text for each color by real contrast. Sidebar text tones (`--sidebar-text`,
`--sidebar-muted`, `--sidebar-line`, `--sidebar-tint`) are mixed from the
sidebar color, so any sidebar color stays readable.

## Other tokens

- Type: `--font-sans` (system UI font), `--font-serif` (Iowan Old Style / Palatino /
  Georgia — headings), `--font-mono`; sizes `--fs-xs … --fs-2xl`. No web fonts.
- Space: `--sp-1` (4px) … `--sp-10` (40px).
- Shape: `--radius-sm` 3px, `--radius` 4px, `--radius-lg` 6px, `--border` (1px line),
  `--shadow-pop` (menus/dialogs only), `--focus-ring`.

## Components

| Class | What |
|---|---|
| `.btn` + `.btn-primary` / `.btn-secondary` / `.btn-accent` / `.btn-danger` / `.btn-ghost`, `.btn-sm`, `.btn-block` | buttons |
| `.field` > `.label` + `.input` / `.select` / `.textarea` + `.hint` | form rows |
| `.check` | checkbox with label |
| `.toggle-switch` > `input` + `.slider` | on/off switch |
| `.color-input` | color swatch + hex box |
| `.card`, `.card-title`, `.card-sub`, `.card-foot` | sections |
| `.page-head`, `.page-sub`, `.eyebrow` | page heading, small uppercase label |
| `.note` (+ `.ok` `.warn` `.danger` `.info`) | callouts with a left margin bar |
| `.badge` (+ `.ok` `.warn` `.danger` `.info` `.accent`) | rectangular status "stamps" |
| `.tag`, `.tags` | removable tags |
| `.table`, `.table-wrap` | tables |
| `.tabs` > `.tab.active` | underline tabs |
| `.status-line` (+ `.ok` `.bad`) | result of a save or test |
| `.icon` | inline SVG line icon, takes the text color |
| `.lang-switcher` | language menu built by `shared/i18n.js` (`.drop-down` parent opens it downward) |
| `.brand-logo` | logo `<img>` that `branding.js` puts before the app name |

The app's older class names (`button.approve`, `button.reject`,
`button.delete-invoice`, `.settings-section`, `.acct-card`, …) live in
`desktop/style.css` and are styled with the same tokens.

## Reusing it in another project

1. Copy `frontend/shared/theme.css` (no other files needed).
2. Link it before your own CSS: `<link rel="stylesheet" href="theme.css">`.
3. Build pages from the classes above; in your own CSS use only the tokens.
4. Optional: to rebrand, set `--brand-accent`, `--brand-action`, `--brand-sidebar`
   on `<html>` (inline style or a small script) — or just edit the fallback hex
   values in section 1 of the file.

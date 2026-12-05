# Color palette — "Crimson King"

The colors used across Invoice Scanner, where they came from, and what each one
does. Written so the palette can be reused in other projects on its own.
In code they live in `frontend/shared/theme.css`; how to use them there is in
[`design-system.md`](design-system.md), and the overall look in [`design_KC.md`](design_KC.md).

---

## 1. Inspiration

King Crimson's debut album, *In the Court of the Crimson King* (1969). Its cover
is a hand-painted close-up of a screaming face by Barry Godber.

Why it suits a look that doesn't feel machine-made:

- **Warm and human.** Hand-painted flesh tones instead of the usual tech blues and purples.
- **Reads like print.** Ivory paper with dark aubergine ink feels like a printed page, not a screen.
- **Coral points the way.** The bright coral draws the eye to what needs attention.
- **Mauve marks the actions.** The deeper, calmer rose is used for the buttons you press.

Only the colors are borrowed. The app shows no artwork, faces or band references,
and the colors are used lightly (see [`design_KC.md`](design_KC.md): about 80% paper,
15% ink, 5% coral and mauve).

## 2. How the colors were picked

They were **sampled from the real cover image** (the Wikipedia scan of the
40th-anniversary edition, the same Godber painting) — not guessed and not taken
from palette websites.

The cover is usually described as "pink, red and white". Sampled up close, it is
really coral-pink and dusty rose, with plum and aubergine in the shadows, slate
blue in the corners, and ivory in the teeth and eyes.

## 3. The palette

### Sampled from the cover

| Swatch | Hex | Where on the cover | Role in the theme | Token |
|---|---|---|---|---|
| Coral-rose | `#de727b` | face highlight | **Accent**: upload button, active menu bar, selected invoice, the small square by the app name | `--crimson-coral` → `--accent` |
| Rose | `#cb757c` | face | spare accent tone | `--crimson-rose` |
| Dusty mauve | `#a05b65` | face shading | **Action**: Approve, Save and other main buttons (white text) | `--crimson-mauve` → `--action` |
| Magenta-rose | `#b85c77` | deeper pink areas of the face | boxes drawn on the invoice image (evidence, "Drag and show") | `--crimson-magenta` → `--mark` |
| Plum | `#584258` | shadows | secondary text; "Drag and show" button when on | `--crimson-plum` → `--ink-2` |
| Aubergine | `#302233` | deep shadows | **Ink**: main text, sidebar, phone header and bottom bar | `--crimson-aubergine` → `--ink`, `--sidebar` |
| Near-black aubergine | `#261a28` | darkest areas | dark text on coral | `--crimson-night` |
| Slate blue-grey | `#4e5e70` | corners | secondary (outlined) buttons | `--crimson-slate` → `--secondary` |
| Slate grey | `#62647a` | corners | hints and small grey text | `--crimson-slate-2` → `--muted` |
| Ivory | `#eeedd6` | teeth and eyes | **Paper**: page background | `--crimson-ivory` → `--bg` |
| Ivory 2 | `#dfdec8` | teeth and eyes (shaded) | faint dividers | `--crimson-ivory-2` → `--line-soft` |
| Peach | `#e6b79e` | skin | spare warm tone (not used by default) | `--crimson-peach` |
| Peach 2 | `#cda69e` | skin (shaded) | spare warm tone (not used by default) | `--crimson-peach-2` |
| Pale sky-blue | `#9bcced` | eye | border of "info" stamps (e.g. auto-approved) | `--crimson-sky` → `--info-line` |

### Derived (made from the sampled colors, not on the cover)

Tints for surfaces and lines:

| Name | Hex | Role | Token |
|---|---|---|---|
| Paper, light | `#f8f7ec` | cards, panels, queue column | `--surface` |
| Paper, lightest | `#fcfbf3` | input fields, menus | `--surface-raised` |
| Paper, shaded | `#e6e4cf` | table headers, hovered rows | `--surface-sunk` |
| Line | `#ccc8b9` | normal 1px lines | `--line` |
| Line, strong | `#8b8191` | borders of input fields | `--line-strong` |
| Link | `#8f4f59` | links (a darker mauve, readable on paper) | `--link` |
| Mauve, pressed | `#884d56` | Approve/Save on hover | `--action-hover` |
| Coral, pressed | `#bd6169` | upload button on hover | `--accent-hover` |

Meaning colors, tuned to sit with the palette:

| Meaning | Text | Background | Border | Tokens |
|---|---|---|---|---|
| OK / approved | `#3d6340` | `#dce5cc` | `#b5c79e` | `--ok`, `--ok-soft`, `--ok-line` |
| Warning | `#7a4f0f` | `#f1e0b8` | `#dcc088` | `--warn`, `--warn-soft`, `--warn-line` |
| Error / reject | `#a3333d` | `#f3d6d3` | `#e0a9a6` | `--danger`, `--danger-soft`, `--danger-line` |
| Info | `#405266` | `#d9e8f0` | `#9bcced` (sampled sky-blue) | `--info`, `--info-soft`, `--info-line` |

## 4. Readability

Contrast ratios that were checked (4.5:1 is the usual minimum for normal text):

| Pair | Ratio |
|---|---|
| Aubergine text on ivory | 12.6 : 1 |
| Plum text on ivory | 7.6 : 1 |
| Slate grey text on ivory | 4.9 : 1 |
| White text on dusty mauve (buttons) | 5.0 : 1 |
| Near-black text on coral (upload button) | 5.4 : 1 |
| Coral on aubergine (sidebar marks) | 4.9 : 1 |
| OK / warning / error text on their backgrounds | 5.3 / 5.5 / 5.0 : 1 |

Coral is **not** used as text on ivory (only 2.6 : 1) — only as a fill or a line.

## 5. Reusing the palette

- Quickest: copy `frontend/shared/theme.css` into the new project; every color above is a CSS variable in it.
- By hand: keep the roles — ivory for paper, aubergine for text, coral only for small highlights, mauve for main buttons, slate for secondary buttons — and the 80 / 15 / 5 balance.

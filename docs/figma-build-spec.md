# Cogent → Figma build spec

Everything needed to reconstruct the Cogent shelf as native Figma nodes, extracted from
the source rather than eyeballed from the deployed site. Written for the `figma-use` /
`figma-generate-library` workflow once the Figma MCP server is authorised.

Source of truth: `vendor/tokens.css`, `css/chat-shelf.css`, `js/chat.js`, `js/knowledge.js`.
Machine-readable token dump beside this file: `shelf-tokens.json`.

---

## 0. What this is not

There is no importer that turns a URL into Figma layers. This is a **reconstruction** spec:
the Plugin API builds frames, auto-layout, text and variables from the values below. Fidelity
comes from how much of this gets built, not from the deployed site.

The good news is that the shelf is unusually mechanical to port. It references **43 tokens**
out of the 176 Vallejo defines, sets **three type styles**, and declares almost no literal
pixel values, because spacing comes from `--space-*` only. Two audits confirming that are in
§6.

---

## 1. Variable collections

One mode. `vendor/tokens.css` has a single `:root` block, no light/dark, so every collection
is single-mode. Do not invent a dark mode.

Build **primitives first, then semantics as aliases**, mirroring the CSS. 16 of the 17 colours
the shelf uses are already aliases of a grey/blue/green primitive, so the alias layer is the
structure, not decoration.

### 1.1 `color/primitive`

Scopes: `["FRAME_FILL", "SHAPE_FILL", "STROKE_COLOR", "TEXT_FILL"]`

| Variable | Hex |
| --- | --- |
| `gray/0` | `#FFFFFF` |
| `gray/50` | `#F6F6F5` |
| `gray/100` | `#EEEDEC` |
| `gray/150` | `#ECEEF2` |
| `gray/200` | `#D8DBE2` |
| `gray/500` | `#83868D` |
| `gray/600` | `#62666F` |
| `gray/700` | `#484C54` |
| `gray/900` | `#1D222A` |
| `blue/50` | `#EFF4FF` |
| `blue/100` | `#DBE7FD` |
| `blue/600` | `#2059CC` |
| `blue/700` | `#1046B4` |
| `success/500` | `#098644` |

### 1.2 `color/semantic` — aliases of the above

Bind these, not the primitives, everywhere in the components.

| Variable | Alias of | Scopes |
| --- | --- | --- |
| `surface/raised` | `gray/0` | `FRAME_FILL, SHAPE_FILL` |
| `surface/canvas` | `gray/50` | `FRAME_FILL, SHAPE_FILL` |
| `surface/sunken` | `gray/100` | `FRAME_FILL, SHAPE_FILL` |
| `surface/subtle` | `gray/150` | `FRAME_FILL, SHAPE_FILL` |
| `border/hairline` | `gray/200` | `STROKE_COLOR` |
| `border/focus` | `blue/600` | `STROKE_COLOR` |
| `text/primary` | `gray/900` | `TEXT_FILL` |
| `text/secondary` | `gray/700` | `TEXT_FILL` |
| `text/tertiary` | `gray/600` | `TEXT_FILL` |
| `text/display-muted` | `gray/500` | `TEXT_FILL` |
| `text/link` | `blue/600` | `TEXT_FILL` |
| `text/link-hover` | `blue/700` | `TEXT_FILL` |
| `interactive/primary` | `blue/600` | `FRAME_FILL, SHAPE_FILL` |
| `interactive/primary-hover` | `blue/700` | `FRAME_FILL, SHAPE_FILL` |
| `interactive/selected-fill` | `blue/100` | `FRAME_FILL, SHAPE_FILL` |
| `interactive/selected-wash` | `blue/50` | `FRAME_FILL, SHAPE_FILL` |

### 1.3 `spacing`

Scopes: `["GAP", "WIDTH_HEIGHT"]`. **These nine are the whole vocabulary.** Any padding or gap
in a component must come from one of them.

`0-5` = 2 · `1` = 4 · `1-5` = 6 · `2` = 8 · `3` = 12 · `4` = 16 · `5` = 20 · `6` = 24 · `8` = 32

> There is no `--space-7` or `--space-9`. Asking for one is how the header search lost its
> padding once. If a value is not on this list, round to the nearest step.

### 1.4 `radius`

Scopes: `["CORNER_RADIUS"]`

`none` = 0 · `sm` = 4 · `md` = 6 · `lg` = 8 · `xl` = 12 · `2xl` = 16 · `full` = 50%

`full` is a percentage and has no Figma equivalent — use a large number (9999) on the nodes
that want a pill or circle, and do not make it a variable.

### 1.5 Not worth making variables

- **Motion** (`--duration-*`, `--ease-*`) — Figma variables can't drive CSS transitions.
  Record them in the component descriptions instead; values in `shelf-tokens.json`.
- **`--layer-modal`** (1500) — z-order, expressed by node order in Figma.

---

## 2. Text styles

The shelf sets **exactly three sizes and nothing else**. Verified by extraction: the only
`font-size` values in the file are 12, 14 and 18.

| Style | Size / line height | Weights used | Where |
| --- | --- | --- | --- |
| `Caption` | 12 / 16 | 400, 500 | timestamps, day stamp, subtitle, status badges, tooltips |
| `Body Small` | 14 / 20 | 400, 500, 600 | everything a member reads or presses: messages, card titles at 600, wait line, chips, buttons |
| `Title` | 18 / 28 | 600 | shelf title, confirm-modal title |

Create them as `Caption/Regular`, `Caption/Medium`, `Body Small/Regular`, `Body Small/Medium`,
`Body Small/Semibold`, `Title/Semibold` — six styles, not three, because Figma text styles
carry weight.

**Family:** Inter. `letter-spacing: 0` explicitly in two places; never a positive tracking.

**Three traps, all load-bearing:**

1. **Nothing is 13px or 15px.** Vallejo's own scale contains both — `.alert-title` is 15px and
   Footnote is 13px — and this shelf overrides both away. If a Figma style comes in at 15,
   it came from the library and is wrong here.
2. **Card titles are 14, the same size as body**, deliberately. Weight, centring and the wash
   separate them. Do not bump them a step.
3. Vallejo's Body (16/24) is **set on nothing**. It is inherited by wrappers only. Do not
   create it as a shelf style.

---

## 3. Effect style

One: `elevation/key`, on the transcript-interrupting cards.

```
--elevation-key: inset 0 -1px 0 0 #13161B1A,
                       0 1px 3px 0 #13161B1A;
```

Two layers, both `#13161B` at 10% (`1A`). Figma has no inset drop shadow on frames — use
**Inner shadow** `y -1, blur 0` plus **Drop shadow** `y 1, blur 3`. Same colour and opacity
for both.

---

## 4. Components to build

`shelf-tokens.json` has the values; this is the inventory and what is local vs library.

### 4.1 From the Vallejo library (import, don't redraw)

`btn` (`primary`/`secondary`/`quiet` × `sm`/`md`), `chip`, `input` (+`input-sm`), `textarea`,
`field` + `field-label`, `alert` (+`alert-success`, `alert-dismiss`), `badge`, `avatar`,
`icon-btn` (+`icon-btn-close`), `tooltip`, `modal`, `shelf`.

Two library defaults the shelf overrides, so the imported components need local variants:

- **Chips are flat.** Vallejo gives Chip a key edge at rest and lifts it on hover. Every chip
  in the shelf has `box-shadow: none` in all three states.
- **`avatar-sm` is 12px here**, not Footnote's 13.

### 4.2 Shelf-local components

| Component | Notes |
| --- | --- |
| `Message / Bot` | left, no fill, 14/20, max-width 92% on mobile |
| `Message / Member` | right, `surface-subtle` fill |
| `Message / Agent` | left, agent avatar |
| `Meta row` | 12/16 timestamp + thumbs pair. **Time only, no speaker prefix** — speaker is `sr-only`. |
| `Thumb button` | 28×28, `-6px` block margin, tinted disc when voted (`interactive/selected-wash` + `interactive/primary`). Outline glyph in **both** states. |
| `Thumb tooltip` | 12/16, above the button. Hover only where hover exists. |
| `Typing indicator` | label + three dots. `Thinking` for Cogent, `Typing` for Maya. |
| `Note` | centred status line in the log |
| `Day stamp` | 12/16 |
| `Suggestion row` | ≤ 3 chips, wraps |
| `Escalation card` | **one component, two states.** White, hairline, `elevation/key`. Title + wait line + actions. The wait line is the fixed point both states share. |
| `Queue card` | the same component retitled — build as a variant, not a second component |
| `Confirm modal` | 18/28 title, `modal-sm` 400px |
| `Reasons card` | "What went wrong?" + 4 chips + optional text field |
| `Survey panel` | see §5 — the biggest one |
| `Star row` | 5 × 44px hit area, 28px glyph, cumulative fill, `Poor`/`Excellent` captions centred on the first and last star |
| `Transcript row` | label + 2 icon buttons, `surface-canvas`, radius `md` |
| `Receipt alert` | `alert-success`, dismissible, above the transcript row |
| `Launcher` | dark circular FAB, 60px |

---

## 5. Screens / frames to lay out

Two forms. Build both; they are genuinely different layouts, not one resized.

| Form | Size | Modality |
| --- | --- | --- |
| **Popup** (desktop) | **400 × 780**, radius `2xl` | non-modal, no scrim, sits above the launcher |
| **Sheet** (< 600px) | **full viewport, 100dvh**, radius `none` | modal, scrim, no handle, no drag |

Suggested frames, in build order:

1. Launcher, closed
2. Popup — greeting + 3 chips (empty state)
3. Popup — answered question, links + meta row + chips
4. Popup — typing (Cogent)
5. Popup — escalation **offer** (Cancel / Wait)
6. Popup — escalation **queue** (cancellable)
7. Popup — agent mode: Maya header, `End chat`, agent bubble, typing `Typing`
8. Popup — thumbs-down open: reasons card, **suggestion row hidden**
9. Popup — reasons card with `Other` field revealed
10. Confirm modal over the popup
11. Wrap-up survey, untouched
12. Wrap-up survey + receipt alert above the transcript row
13. Wrap-up submitted: thank-you alert + `Close` / `Start new chat`
14. Sheet versions of 2, 5, 7, 11 — with the **docked action bar**: `Start new chat`
    secondary left, `Submit` primary right, equal halves, 8px gap

Three layout rules that are invisible until they're wrong:

- **The reasons card has the floor.** While it is open the suggestion row is *hidden*. Frame 8
  must not show both.
- **Wrap-up hides everything else.** Transcript, composer, disclaimer and day stamp all go.
  The panel is the screen, not a card in a conversation.
- **The docked action bar is mobile only.** On desktop the two actions stack, `Submit` full
  width with a quiet `Start new chat` beneath.

---

## 6. Two audits worth carrying over

Both were run against the source while writing this, and both are green.

**Every size and space is even.** Stripping comments, the only odd literals in
`css/chat-shelf.css` are `1px` (hairline borders, which cannot be even) and `599px` (a
breakpoint boundary, not a size). Declared even values: 2, 6, 12, 14, 16, 18, 20, 24, 28, 40,
44, 60, 120, 400, 780, plus `-4`/`-6` optical offsets. Everything else comes from `--space-*`.

**The type ramp is three sizes.** Only 12, 14 and 18 appear as `font-size`. No 11, 13, 15, 16
or 20.

Carry both into Figma as constraints: if a frame ends up with 15px text or 7px padding, it
came from the library defaults and needs overriding.

---

## 7. Fixed while writing this

`.chat-survey-star` referenced `var(--ease-standard)`, which **Vallejo does not define**.
An undefined custom property inside a shorthand invalidates the whole declaration at
computed-value time, so the stars had `transition-duration: 0s` and snapped between hover
states instead of easing. Now `--ease-enter`, which is what every other transition in the
shelf uses. Verified: `transition-property: color, transform`, `duration: 0.1s, 0.1s`,
`timing-function: cubic-bezier(0.32, 0.72, 0, 1)`.

---

## 8. Order of operations in Figma

1. Read the file first — existing pages, components, variables, naming conventions. Match them.
2. `color/primitive` → `color/semantic` (aliases) → `spacing` → `radius`. Validate counts.
3. Six text styles, one effect style.
4. Import the Vallejo components; add the two local overrides from §4.1.
5. Build the shelf-local components from §4.2, smallest first: bubble, meta row, thumb,
   chip row, then the cards that compose them.
6. Compose the §5 frames from instances. Screenshot after each.

Keep it to ≲10 operations per `use_figma` call, return every created node id, and validate
before building on top.

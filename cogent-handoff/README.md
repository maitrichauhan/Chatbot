# Cogent Design Handoff

The document is `index.html`, a single self-contained file: ~74KB of text and thirteen
embedded 2x PNG screenshots. It deploys to https://cogent-handoff.vercel.app
(Vercel project `cogent-handoff`, team `maitrichauhann-8070s-projects`).

```bash
npx vercel deploy --prod --yes --archive=tgz --scope maitrichauhann-8070s-projects
```

`--scope` is required; without it the deploy fails with a misleading "Not authorized".

## Why this directory exists

Until 2026-08-24 there was no source anywhere: the deployed page was the only copy, and
the script that generated it was lost. Updating one section meant rebuilding the
generator from the rendered output. `tools/` is that generator, kept so it does not have
to be rebuilt again. `.vercelignore` keeps it out of the deploy.

Archiving it did not, at first, mean it ran. Three modules were renamed on the way in
(`crop.py`, `crop_cal.py`, `deep_panel.py` became hyphenated) and nothing that imported
or invoked them followed, so `gen-section.py` died on `import deep_panel` and
`capture.sh` called two scripts that were not there. `gen-section.py` also carried the
absolute path of the scratch directory of the session that wrote it. All of that is
fixed: the modules keep importable names, and the artefacts a run produces go wherever
`HANDOFF_WORK` points, defaulting to `tools/` itself.

```bash
export HANDOFF_WORK=/some/scratch/dir      # where PNGs, measurements and sections land
```

The check that a change to the generator is safe: regenerate every scene and diff each
against the section already in `index.html`. Unchanged inputs must produce byte-identical
output.

## Regenerating everything

`tools/capture-all.sh` runs every scene with the arguments it needs. Those arguments are
**not guessable**: window size, crop dimensions, wrapper page, motion setting and crop mode all
differ per scene, and one wrong value produces a section that looks fine and is misaligned. Set
up the capture copy as the script's header describes, serve it on 4399, then:

```bash
tools/capture-all.sh                       # all 13 scenes
for s in desktop mobileContext frame picker status offer queue agent closedUnread reasons confirmEnd survey sheetSurvey; do
  python3 tools/gen-section.py "$s"
done
# splice each section-<scene>.html over the matching <section id="..."> in index.html
python3 tools/verify-alignment.py index.html    # must pass before deploying
```

`tools/scene-config.json` holds each scene's id, title, lede, image and calibration mode.

## Regenerating a section

Every section is now generated. `tools/scene-config.json` lists them; `tools/capture-harness.js`
holds one scene each, naming the interaction that produces the state, what the region
percentages are measured against, and the regions themselves.

```bash
cd tools && ./capture.sh <scene> <window> <cropW> <cropH> [page] [reduced|full]
python3 gen-section.py <scene>          # writes section-<scene>.html
python3 verify-alignment.py ../index.html
```

Typical calls:

```bash
./capture.sh picker      1280,1010  800 1560                        # any shelf state
./capture.sh desktop     1440,1037 2880 1900                        # in context
./capture.sh sheetSurvey  900,931   780 1688 sheet-wrapper.html     # the phone sheet
./capture.sh queue       1280,1010  800 1560 index.html reduced     # see below
```

### Five traps in driving the prototype headlessly

- **Reduced motion is required, and it changes the timing.** `chat.js` waits on Web Animations
  promises that never settle under `--virtual-time-budget`, so without
  `--force-prefers-reduced-motion` the agent never joins and the survey is never reached. The
  same flag shortens the scripted handoff from 3600ms to 400ms, which is why the queue scene
  measures 150ms after Wait is pressed: the card is retitled then and removed again the moment
  the agent joins. Reduced motion is also what removes the Wait button synchronously; with motion
  on, its collapse is a 200ms animation that had not finished and the button was still in frame.
- **Chrome rasterises `--screenshot` at the end of the virtual-time budget**, not when the script
  finishes. A budget generous enough for the slowest scene let every other scene run past its
  state: the queue capture drifted into the agent state and came back byte-identical to it.
  Clearing pending timers was not enough. `petrify()` replaces the panel with a deep clone of
  itself before measuring, so nothing in `chat.js` can move it and the frame that is rasterised is
  the frame that was measured. That also removed the need for the old pixel calibration, whose
  delta is now 0.0px.
- **Headless clamps `--window-size` to about 500px wide**, so a 390px phone viewport cannot be had
  from the command line. `sheet-wrapper.html` loads the app in a 390x844 iframe, which gets its own
  viewport and media queries, and the harness inside posts its measurements out because
  `--dump-dom` prints the top document only.
- **The crop origin cannot be assumed.** Chrome screenshots the window, which is taller than the
  viewport (87px). Whether that strip is above or below the viewport depends on the scene.
  `crop-to-viewport.py` finds the panel and crops from there.
- **The confirmation cannot be cropped by landmark.** Every other panel scene lets
  `crop_to_viewport.py` find the panel by its white top edge. Under the confirmation's
  scrim there is no white top edge left, so the scan ran on down the frame and locked
  onto the dialog card 280px in, cropping the header away. That scene crops from zero,
  which is exact because `settle()` pins the panel to the origin, and the measurements
  confirm it rather than assume it: the shelf comes back at top 0, left 0.
- **A crop can never be bigger than its frame.** The hotspots a section carries are
  percentages of whatever `ref` names, so the image has to be exactly that box and
  nothing more. A launcher crop of 160x160 on a 60px frame put 80 CSS px of picture
  behind percentages measured against 60 and slid every region outwards. It came back
  in a quieter form when the panel settled at 840 but the crop stayed at 960x1726
  (863 CSS): a 23px strip of page under every panel shot, which the gate passed
  because its landmarks did not see it. The launcher scenes now crop in "frame" mode,
  sized from the measurement, and `capture.sh` ends with `check_crop.py`, which fails
  any scene whose PNG is not exactly the measured frame at 2x (960x1680 for the
  480x840 panel today). If the panel's height changes, change the crop with it.
- **Support hours gate the handoff.** `ESCALATION.hours` is 6am-8pm CT on weekdays. Capture the
  offer, queue, agent and survey scenes inside that window or the offer becomes the offline
  message and the scenes fail.

### The launcher is its own frame

Most scenes are the panel or the page. `closedUnread` is neither: the panel is shut
and the subject is a 60px button with an 18px count on it, which at page width
renders about 12px in this document's stage with the badge as a speck. So the
harness grew a third framing, `ref: 'launcher'` with `isolate: 'launcher'`, which
pins `.cp-fab` to the origin and hides everything else. It is the same trick the
panel scenes use on the shelf, pointed at a different element, and percentages then
resolve against 60px instead of 1440.

Two signals in that state cannot be photographed at all: the `(n)` on the tab title
and the live region that announces the message. They are named in the section's lede
instead, along with the reason there is no sound.

### Padding is hatched, gap is not

`deep_panel.hatch()` draws padding as a hatched area as well as a number, the way dev
mode does. Four bands and not one ring, because a ring needs a hole and CSS cannot punch
one: top and bottom run the full inner width and the sides fill what is left between
them, so the ring is covered exactly once and the corners are not double-darkened. The
bands are percentages of the region's own border box, inset by its border, and they are
emitted at every size, including the small regions the number pills skip, because a hatch
needs no room for text.

**There is deliberately no hatch for the gap.** The gap value is measured; where the
children sit is not. A band drawn down the middle on a guess would be the one annotation
in this document that is not measured from the capture.

`.ispot` carries its edge as an `outline` at a negative offset rather than a `border` for
this to work. A border is part of the box, so with border-box sizing the button's padding
box sat 1px inside the region it stands for and every percentage inside it resolved
against that smaller box: the hatch was a pixel in and a pixel short, and pinning a
region took the border to 2px and moved the hatch again. An outline costs no layout and
looks the same.

### What each panel carries

`tools/deep-panel.py` renders the depth under the existing spec table: a box-model diagram, a type
specimen for regions that draw their own text, the visible text with the accessible name noted
separately where they differ, copyable CSS, and a provenance line naming the element, whether the
rule is the shelf's own or Vallejo's or the host page's, the file and line, and any Vallejo
component classes the element carries.

### The panel's own height is not a constant either

`dvh` does not resolve to the same number twice here. The shelf's height is
`clamp(640px, 82dvh, 880px)`; `--window-size` is 1140 while `innerHeight` reports 1053,
so when the rects were read the clamp came back **863.45** and when the frame was
rasterised it resolved against the window box and hit its **880** ceiling. Nothing at the
top of the panel showed it. Everything anchored to the bottom rendered about 14px below
its own hotspot, the confirmation's centred card rendered half that, and the crop took
the bottom 17px of the panel off. It shipped in seven sections.

`settle()` now pins the panel to the box it measures, `width` and `height` both, before
anything is read. That makes the measured box and the rasterised box the same box, which
is what `petrify()` already does for the DOM. Do not remove it, and do not assume a scene
is immune because its subject is near the top.

### The one that actually matters: never assume where anything is

Two independent things break alignment, and both shipped more than once before being
caught. **Neither can be assumed. Both must be measured from the capture.**

1. **The scroll offset.** `getBoundingClientRect()` and the rasterised frame disagree about
   where the log's scrolling content sits, by a uniform vertical shift that varies run to run
   (9px in the current lot-cards section). Heights are always right. It survives passing
   `--screenshot` and `--dump-dom` in a single invocation.
2. **The crop origin.** Chrome's `--screenshot` captures the window, which is taller than the
   viewport (87px: `--window-size 1037` against `innerHeight 950`). Whether that strip lands
   above or below the viewport depends on the scene. For the shelf-only scene the offset is 0,
   because the shelf is pinned to the viewport top and the page is hidden. For the in-context
   scene it is 87, so cropping from 0,0 put every hotspot 87px out.

`tools/gen-section.py` handles the first by pixel-scanning the photo's gray top and shifting
every scrolling region by the difference against what JS reported. `tools/crop-to-viewport.py`
handles the second by finding the panel's white band and cropping from there rather than from
0,0. Both print what they applied:

```
calibration: photo top image=212.5 measured=221.5 delta=-9.0px
crop offset from landmark: +174 device px (87.0 CSS)
```

### The gate

`tools/verify-alignment.py <index.html>` decodes the image each section actually ships, finds a
landmark in it by pixel scan, and compares it with the hotspot the section carries. It exits
non-zero if anything drifts more than 1.5px. **Run it before every deploy.**

```
inspect-desktop        Shelf          hotspot=  159.5 image=  159.5 delta=+0.0 px
inspect-confirm-end    Card           hotspot=  343.5 image=  343.5 delta=+0.0 px
inspect-picker         Photo 1        hotspot=  337.8 image=  338.0 delta=-0.2 px
inspect-frame          Send           hotspot=  799.0 image=  799.2 delta=-0.2 px
ALIGNED: every landmark within 1.5px
```

It checks twelve landmarks across nine sections. Three are near the top of their frame
and were the only ones for a long time, which is exactly why the height bug above
survived: **a check that only looks at the top half cannot see a panel that is the wrong
height.** The send button carries the bottom half. It is the send button and not the
composer's own border because the footer's hairline is Vallejo's `.shelf-scrolled`,
painted only when the body overflows: scanning for the first rule across the composer
found the hairline in the scenes that had one and the input's border in the scenes that
did not, and reported the same drift with the sign flipped. A filled control has no twin.
It is measured centre to centre, because a fill starts one border-width inside its box and
comparing top edges put every one of these a flat 1.5px out, sitting exactly on the
tolerance.

The sections with no composer, the two surveys and the confirmation, are skipped rather
than faked. The loop finds its sections in the document rather than from a list, so a
section added later is covered without this file changing.

### Checking alignment before you ship

Add `&overlay=1` to the harness URL. It draws the measured percentages straight back over the
shelf as coloured outlines, so a capture that disagrees with its own numbers is obvious in one
screenshot instead of after a deploy. The outlines need `visibility:visible!important`, since the
harness hides the rest of the page with an `!important` rule.

Two more things that cost time and are not the harness's fault: the document is a **bare
fragment** with no doctype, `<html>` or `<head>`, so `<meta charset="utf-8">` has to be
prepended to the file itself (without it the `.count::before` middot renders as `Â·`); and a
1.8MB HTML file gets cached hard, so append a query string when checking a change locally.

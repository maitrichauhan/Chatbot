#!/bin/bash
# One scene: screenshot and measurements from a single Chrome invocation, then a
# landmark-derived crop. Two runs would disagree; assuming the crop origin was the
# bug that shipped four times.
SP="$(cd "$(dirname "$0")" && pwd)"
# Scripts come from SP; screenshots, measurements and sections go to WORK.
# They were the same directory when this ran out of a scratchpad, which is why
# a capture used to drop 30 files next to the generator. Set HANDOFF_WORK.
WORK="${HANDOFF_WORK:-$SP}"
mkdir -p "$WORK"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
scene="$1"; win="$2"; cw="$3"; ch="$4"; page="${5:-index.html}"; motion="${6:-reduced}"; cropmode="${7:-landmark}"; ref="${8:-}"
# Reduced motion is on by default because chat.js waits on Web Animations promises
# that never settle under --virtual-time-budget: without it the agent never joins
# and the survey is never reached. The queue scene is the exception. Reduced motion
# also shortens the scripted handoff from 3600ms to 400ms, so the queue state is
# gone before it can be measured; that scene runs with motion on and catches the
# card inside the longer wait.
RM="--force-prefers-reduced-motion"
[ "$motion" = "full" ] && RM=""
FLAGS="--headless=new --disable-gpu --hide-scrollbars $RM \
       --force-device-scale-factor=2 --window-size=$win --virtual-time-budget=150000"
"$CHROME" $FLAGS --screenshot="$WORK/$scene-raw.png" --dump-dom \
  "http://localhost:4399/$page?scene=$scene$ref" 2>/dev/null > "$WORK/dom-$scene.html"
python3 - "$scene" "$WORK" <<'PY'
import re, json, html, sys
scene, sp = sys.argv[1], sys.argv[2]
s = open('%s/dom-%s.html' % (sp, scene), encoding='utf-8').read()
e = re.search(r'<pre id="measure-error"[^>]*>(.*?)</pre>', s, re.S)
if e:
    sys.exit('%s FAILED: %s' % (scene, html.unescape(e.group(1)).splitlines()[0]))
m = re.search(r'<pre id="measure"[^>]*>(.*?)</pre>', s, re.S)
if not m:
    sys.exit('%s FAILED: no measurements' % scene)
json.dump(json.loads(html.unescape(m.group(1))),
          open('%s/measure-%s.json' % (sp, scene), 'w'))
PY
[ $? -ne 0 ] && exit 1
# Two crop modes. "landmark" puts the panel where it was measured, which is right
# when the panel is the whole subject. "zero" keeps the frame from its first pixel,
# which is what an in-context shot needs: the window's layout box is 87px taller
# than innerHeight reports, so a landmark crop there ate the page header. Those
# scenes are calibrated the other way instead, by shifting the regions to meet the
# raster (calibrate: "shelf" in scene-config.json).
if [ "$cropmode" = "frame" ]; then
  # The crop is the measured frame itself, at the device scale. The launcher pill
  # grows with its label, so its box is not known until it is measured and cannot be
  # a fixed argument the way every other scene's is: a crop wider than the frame
  # would slide every percentage-based hotspot outwards, the bug the closedUnread
  # comment in capture-all.sh warns about. settle() pins the frame to the origin, so
  # the crop is from 0,0 and its size is round(w*dpr) x round(h*dpr). dpr is 2, the
  # forced device scale factor. cw/ch are ignored in this mode.
  read fcw fch < <(python3 - "$WORK/measure-$scene.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
print(int(round(d['shelf']['w'] * 2)), int(round(d['shelf']['h'] * 2)))
PY
)
  python3 "$SP/crop_png.py" "$WORK/$scene-raw.png" "$WORK/$scene.png" 0 0 "$fcw" "$fch" \
    | sed "s/^/$scene  /"
elif [ "$cropmode" = "zero" ]; then
  python3 "$SP/crop_png.py" "$WORK/$scene-raw.png" "$WORK/$scene.png" 0 0 "$cw" "$ch" \
    | sed "s/^/$scene  /"
else
  python3 "$SP/crop_to_viewport.py" "$WORK/$scene-raw.png" "$WORK/$scene.png" \
    "$WORK/measure-$scene.json" "$cw" "$ch" | sed "s/^/$scene  /"
fi
# The crop has to be the measured frame at 2x, exactly. Hotspots are percentages of
# the frame, so any extra picture slides every one of them, and the alignment gate
# can miss it when its landmarks sit near the top. Fail here instead.
python3 "$SP/check_crop.py" "$WORK/measure-$scene.json" "$WORK/$scene.png" || exit 1

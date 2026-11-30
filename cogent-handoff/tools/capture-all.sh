#!/bin/bash
# Every scene, with the exact arguments each one needs. These are not guessable:
# the window sizes, crop dimensions, wrapper page, motion setting and crop mode all
# differ per scene, and getting one wrong produces a section that looks fine and is
# misaligned. Run from tools/ with the capture copy served on 4399.
#
#   1. cp the prototype (index.html js/ css/ vendor/) to a scratch dir
#   2. cp tools/capture-harness.js there as shot.js, tools/sheet-wrapper.html as sheet.html
#   3. add <script src="shot.js"></script> before </body> in the copied index.html
#   4. cd to that dir and: python3 -m http.server 4399
#   5. run this script from it
set -e
SP="$(cd "$(dirname "$0")" && pwd)"

# --- panel scenes: the shelf alone, cropped to its own box -------------------
# 1600x1140 gives a 480x840 panel: 30vw of 1600 is 480, and settle() pins the
# height at 840. The crop is that box at 2x, 960x1680, and not a pixel more: it was
# 1726 (863 CSS) after the panel's height stopped being 863, which put a 23px strip
# of page under every panel shot and slid every percentage hotspot. capture.sh now
# refuses a crop that differs from the measured frame.
for s in frame picker payment status agent reasons survey; do
  "$SP/capture.sh" "$s" 1600,1140 960 1680
done

# The queue is the exception on motion: reduced motion shortens the scripted
# handoff from 3600ms to 400ms and the queue state is gone before it can be
# measured, so this one runs with animation on.
"$SP/capture.sh" queue 1600,1140 960 1680 index.html full

# The confirmation is the exception on cropping. Every other panel scene lets the
# cropper find the panel by its white top edge; under this scene's scrim there is no
# white top edge left, and the scan locked onto the dialog card 280px down and took
# the header off the shot. It crops from zero instead, which is exact here because
# settle() pins the panel to the origin.
"$SP/capture.sh" confirmEnd 1600,1140 960 1680 index.html reduced zero

# The launcher on its own, for the message that arrives on a closed panel. Crop
# mode "frame", like the three below: it was a fixed 120x120 for a 60px launcher,
# and once the launcher became 56 that crop was 4 CSS px too big. The frame is the
# launcher's own box, pinned to the origin with the page hidden,
# so the crop has to be exactly that box at 2x: 120x120 device px and not a pixel
# more. A crop bigger than its frame is the one thing this scene cannot have. The
# hotspots are percentages of the frame, so 160x160 put 80 CSS px of picture behind
# percentages measured against 60 and slid every region outwards; the gate caught it
# as a missing landmark. Crop from zero, exact because settle() does the pinning.
"$SP/capture.sh" closedUnread 800,700 0 0 index.html reduced frame

# The other three launcher states, folded in beside it. All three use crop mode
# "frame": the launcher is 56px, and the pill's box widens with its unfurled label, so none of
# these has a fixed size to crop to ahead of measuring it. cw/ch are ignored in
# frame mode; the window is still sized generously so nothing clips before settle()
# pins the frame.
"$SP/capture.sh" launcherRest  800,700 0 0 index.html reduced frame
"$SP/capture.sh" launcherPill  800,700 0 0 index.html reduced frame
"$SP/capture.sh" launcherMinus 800,700 0 0 index.html reduced frame

# --- phone scenes: through the iframe wrapper -------------------------------
# Headless Chrome ignores the meta viewport, so a 390px layout viewport can only
# be had from an iframe. crop mode "zero" because the sheet starts at the origin.
"$SP/capture.sh" sheetSurvey    900,931 780 1688 sheet.html reduced zero
"$SP/capture.sh" mobileContext  900,931 780 1688 sheet.html reduced zero

# --- in context: the panel on the page --------------------------------------
# vw/vh are passed explicitly because clientHeight under-reports the frame by 87px
# and a bottom-anchored panel then measures 87px above where it rasterises.
"$SP/capture.sh" desktop 1440,1000 2880 2000 index.html reduced zero '&vw=1440&vh=1000'

echo
echo "now: python3 gen-section.py <scene> for each, splice, then verify-alignment.py"

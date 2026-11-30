"""Fails if a cropped capture is not exactly its measured frame at 2x."""
import json, struct, sys
d = json.load(open(sys.argv[1]))
w, h = struct.unpack('>II', open(sys.argv[2], 'rb').read()[16:24])
ew, eh = int(round(d['shelf']['w'] * 2)), int(round(d['shelf']['h'] * 2))
if (w, h) != (ew, eh):
    sys.exit('%s FAILED: crop %dx%d, frame needs %dx%d' % (sys.argv[2], w, h, ew, eh))

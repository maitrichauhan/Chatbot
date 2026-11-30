"""Crops a capture to the viewport using a landmark instead of assuming the
screenshot starts at the viewport's top left.

Chrome's --screenshot is the window, which is taller than the viewport (87px here:
--window-size 1037 against innerHeight 950). Whether that strip lands above or
below the viewport is not something to assume: cropping the desktop scene from 0,0
put every hotspot 87px out. So the shelf's own white band is found in the raw
image, compared with the shelf rect that was measured in the same run, and the
difference becomes the crop origin."""
import json, os, struct, sys, zlib

# The script's own directory, not the cwd. capture.sh calls this by absolute path
# from wherever the capture copy is being served, so a '.' on the path found
# nothing and the import failed before a single pixel was read.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from crop_png import crop as crop_png, chunks  # noqa


def rows_of(path):
    b = open(path, 'rb').read(); i = 8; idat = b''
    while i < len(b):
        ln = struct.unpack('>I', b[i:i + 4])[0]; typ = b[i + 4:i + 8]
        if typ == b'IHDR':
            w, h, depth, ctype = struct.unpack('>IIBB', b[i + 8:i + 18])
            nch = 3 if ctype == 2 else 4
        elif typ == b'IDAT':
            idat += b[i + 8:i + 8 + ln]
        i += 8 + ln + 4
    raw = zlib.decompress(idat); stride = w * nch
    out = []; prev = bytearray(stride); pos = 0
    for _ in range(h):
        f = raw[pos]; pos += 1
        line = bytearray(raw[pos:pos + stride]); pos += stride
        if f == 1:
            for k in range(nch, stride): line[k] = (line[k] + line[k - nch]) & 255
        elif f == 2:
            for k in range(stride): line[k] = (line[k] + prev[k]) & 255
        elif f == 3:
            for k in range(stride):
                a = line[k - nch] if k >= nch else 0
                line[k] = (line[k] + ((a + prev[k]) >> 1)) & 255
        elif f == 4:
            for k in range(stride):
                a = line[k - nch] if k >= nch else 0
                c = prev[k - nch] if k >= nch else 0
                p = a + prev[k] - c
                pa, pb, pc = abs(p - a), abs(p - prev[k]), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (prev[k] if pb <= pc else c)
                line[k] = (line[k] + pr) & 255
        out.append(line); prev = line
    return w, h, nch, out


def main(raw, dst, measure, cw, ch):
    d = json.load(open(measure))
    vw, vh = d['shelf']['w'], d['shelf']['h']
    shelf = [r for r in d['regions'] if r['label'] == 'Shelf'][0]['box']
    w, h, nch, rows = rows_of(raw)
    scale = w / vw
    x0 = int(shelf['left'] / 100 * w); x1 = int((shelf['left'] + shelf['width']) / 100 * w)
    xs = range(x0 + 8, x1 - 8, 4)
    first = None
    for y in range(h):
        n = sum(1 for x in xs if tuple(rows[y][x * nch:x * nch + 3]) == (255, 255, 255))
        if n / len(xs) > 0.9:
            first = y; break
    if first is None:
        raise SystemExit('could not find the panel in the capture')
    dy = first - shelf['top'] / 100 * vh * scale
    print('crop offset from landmark: %+.0f device px (%.1f CSS)' % (dy, dy / scale))
    crop_png(raw, dst, 0, int(round(dy)), cw, ch)


if __name__ == '__main__':
    a = sys.argv
    main(a[1], a[2], a[3], int(a[4]), int(a[5]))

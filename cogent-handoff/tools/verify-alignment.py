"""Alignment gate. Decodes the image each section actually ships, finds a landmark
in it by pixel scan, and compares that with the hotspot the section carries.

This exists because the same class of bug shipped four times: the rects read in JS
and the rasterised frame do not agree, and neither the crop origin nor the scroll
offset can be assumed. Run it against the built file before every deploy.

  python3 verify-alignment.py <path to index.html>
"""
import base64, io, json, re, struct, sys, zlib


def rows_of(data):
    b = data; i = 8; idat = b''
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


def section(doc, sid):
    i = doc.index('id="%s"' % sid)
    return doc[i:doc.index('</section>', i)]


def hotspot(sec, prefix, label):
    m = re.search(r'style="left:([\d.]+)%;top:([\d.]+)%;width:([\d.]+)%;height:([\d.]+)%"'
                  r'\s*\n?\s*aria-describedby="' + prefix + r'-panel"><span class="sr">'
                  + re.escape(label) + r'</span>', sec)
    return None if not m else [float(m.group(k)) for k in (1, 2, 3, 4)]


def image(sec):
    return base64.b64decode(re.search(r'base64,([A-Za-z0-9+/=]+)"', sec).group(1))


def band_top(rows, w, h, nch, x0, x1, colour, thresh=0.9):
    xs = range(x0 + 8, x1 - 8, 4)
    for y in range(h):
        n = sum(1 for x in xs if tuple(rows[y][x * nch:x * nch + 3]) == colour)
        if n / len(xs) > thresh:
            return y
    return None


def run_top(rows, h, nch, x, colour, minlen):
    inrun = False
    for y in range(h):
        px = tuple(rows[y][x * nch:x * nch + 3])
        if px == colour and not inrun:
            st = y; inrun = True
        elif px != colour and inrun:
            if y - st >= minlen:
                return st
            inrun = False
    return None



def photo_top(rows, h, nch, x0, x1, start=0):
    """Top edge of the lot photo in the column span x0..x1, in device px. The
    photo used to be a flat wash and was found as a run of that one colour; a real
    photograph has no such run. So it is the first row where nearly the whole span
    is something other than the card's white, held for 10 rows: the card's 1px
    border spans the width too but only for a row or two, and a line of text never
    covers 90% of a 200px span."""
    xs = range(x0 + 8, x1 - 8, 3)
    white = (255, 255, 255)
    def solid(y):
        return sum(1 for x in xs if tuple(rows[y][x * nch:x * nch + 3]) != white) / len(xs) > 0.9
    for y in range(start, h - 10):
        if all(solid(y + k) for k in range(10)):
            return y
    return None

def frame(sec):
    """Each section declares its own frame in the stage's aspect-ratio, so the gate
    reads it from the file rather than carrying a copy that goes stale. A hardcoded
    950 against a 1000px frame is what made this check cry wolf once already."""
    m = re.search(r'aspect-ratio:\s*(\d+)\s*/\s*(\d+)', sec)
    return float(m.group(1)), float(m.group(2))


def fill_middle(rows, w, h, nch, x0, x1, y_from, y_to, colour, thresh=0.6, tol=0):
    """The vertical centre of a solid fill inside a box. The centre and not the top
    edge: the fill starts one border-width inside the box, which put every one of
    these landmarks a flat 1.5px out and sitting exactly on the tolerance. A border
    is symmetric, so measuring the middle cancels it and leaves the check real
    headroom instead of a constant it has to be forgiven for.

    `tol` is a per-channel colour slop, default 0 so the send-button check keeps its
    exact match. The unread badge needs it: it is an 18px circle carrying a 2px ring
    and a white digit down its own middle, so across seventeen sample columns the
    rows of pure fill top out at 59%, under the 60% an exact match wants. Counting a
    pixel within a few levels of the fill as fill closes the antialiased ring edge
    and clears the threshold without loosening what the button asks for."""
    xs = range(x0 + 2, x1 - 2, 2)
    if not len(xs):
        return None
    def near(px):
        return all(abs(px[k] - colour[k]) <= tol for k in range(3))
    hits = [y for y in range(max(0, int(y_from)), min(h, int(y_to)))
            if sum(1 for x in xs if near(tuple(rows[y][x * nch:x * nch + 3]))) / len(xs) > thresh]
    return None if not hits else (min(hits) + max(hits)) / 2.0


def composer_check(doc, sid, prefix):
    """The send button, which sits at the foot of the panel and so moves whenever the
    panel's own height is wrong. That is the reason this check exists: the panel's
    height is a clamp on dvh, dvh resolved to one number when the rects were read and
    another when the frame was rasterised, and everything anchored to the bottom
    shipped about 17px above where it drew. The three landmarks already here are all
    in the top half, so not one of them saw it.

    The button and not the composer's own border. The footer's hairline is Vallejo's
    .shelf-scrolled, painted only when the body overflows, so it is there in some
    scenes and not others: scanning for the first rule across the composer found the
    hairline where it existed and the input's border where it did not, and reported
    the same 17px with the sign flipped depending on which one it hit. A filled
    control has no such twin. The fill is sampled from the button's own hotspot
    rather than named here, so a restyle cannot leave this checking for a colour that
    is no longer on the screen. Sections with no composer are skipped, not faked."""
    sec = section(doc, sid)
    spot = hotspot(sec, prefix, 'Send')
    if not spot:
        return None
    fw, fh = frame(sec)
    w, h, nch, rows = rows_of(image(sec))
    scale = w / fw
    x0 = int(spot[0] / 100 * w); x1 = int((spot[0] + spot[2]) / 100 * w)
    want = spot[1] / 100 * fh
    # The button's own fill, taken as the commonest colour in the box rather than
    # the pixel at its centre: dead centre is the arrow, so sampling there asked for
    # a row four fifths made of glyph ink and never found one.
    y0 = int(spot[1] / 100 * h); y1 = int((spot[1] + spot[3]) / 100 * h)
    if not (0 <= y0 < y1 <= h and 0 <= x0 < x1 <= w):
        return (sid, 'Send', want, None)
    tally = {}
    for y in range(y0, y1):
        for x in range(x0, x1):
            px = tuple(rows[y][x * nch:x * nch + 3])
            if px != (255, 255, 255):
                tally[px] = tally.get(px, 0) + 1
    if not tally:
        return None                      # nothing solid to find; not a usable landmark
    colour = max(tally, key=tally.get)
    # Centre to centre. The window is wide enough to catch a real drift and tight
    # enough that it cannot wander into another control; anything outside it is a
    # failure to report, not a delta.
    mid = want + spot[3] / 100 * fh / 2
    got = fill_middle(rows, w, h, nch, x0, x1,
                      (mid - 30) * scale, (mid + 30) * scale, colour)
    return (sid, 'Send', mid, None if got is None else got / scale)


def panel_check(doc, sid, prefix, label):
    """The panel is white on a page that is not, so its own top edge is the landmark."""
    sec = section(doc, sid)
    fw, fh = frame(sec)
    w, h, nch, rows = rows_of(image(sec))
    scale = w / fw
    spot = hotspot(sec, prefix, label)
    x0 = int(spot[0] / 100 * w); x1 = int((spot[0] + spot[2]) / 100 * w)
    top = band_top(rows, w, h, nch, x0, x1, (255, 255, 255))
    if top is None:
        return sid, label, None, None
    return sid, label, spot[1] / 100 * fh, top / scale


def main(path):
    doc = open(path, encoding='utf-8').read()
    fails = []
    rows_out = []

    # Three white-on-not-white landmarks. The confirmation is the odd one: the
    # panel behind it is under a 45% scrim, so the card is the only white left in
    # the frame and its own top edge is what gets scanned for. That is also why
    # this scene crops from zero rather than from a landmark, the way the other
    # panel scenes do: the cropper hunts the first white band and under the scrim
    # it locked onto this same card, 280px down, and cropped the header away.
    for sid, prefix, label in (('inspect-desktop', 'desktop', 'Shelf'),
                               ('inspect-mobile-context', 'mobileContext', 'Sheet'),
                               ('inspect-confirm-end', 'confirmEnd', 'Card')):
        if 'id="%s"' % sid not in doc:
            continue
        _, lab, got, want = panel_check(doc, sid, prefix, label)
        if got is None:
            fails.append('%s / %s (landmark not found)' % (sid, lab)); continue
        rows_out.append((sid, lab, got, want))
        if abs(got - want) > 1.5:
            fails.append('%s / %s' % (sid, lab))

    # Lot cards: the photo and the status band inside card 1.
    # Both the transport picker and the payment strip draw the same card, so the
    # same two landmarks check both; the loop covers whichever sections are present.
    # The photo is a real picture now, so it is found by its top edge (see
    # photo_top) rather than by a wash colour. The band is blue/50
    # (--interactive-selected-wash), which it took when it became the card's link.
    BAND = (239, 244, 255)
    for sid, prefix in (('inspect-picker', 'picker'), ('inspect-payment', 'payment')):
        if 'id="%s"' % sid not in doc:
            continue
        sec = section(doc, sid)
        fw, fh = frame(sec)
        w, h, nch, rows = rows_of(image(sec))
        scale = w / fw
        photo = hotspot(sec, prefix, 'Photo 1')
        # Down the middle of the region being checked. A fixed fraction of the panel
        # drifted into the neighbouring card once the panel width became fluid.
        ptop = photo_top(rows, h, nch, int(photo[0] / 100 * w),
                         int((photo[0] + photo[2]) / 100 * w))
        if ptop is None:
            fails.append('%s / Photo 1 (landmark not found)' % sid); continue
        rows_out.append((sid, 'Photo 1', photo[1] / 100 * fh, ptop / scale))
        if abs(photo[1] / 100 * fh - ptop / scale) > 1.5:
            fails.append('%s / Photo 1' % sid)

        band = hotspot(sec, prefix, 'Status band 1')
        x = int((band[0] + band[2] / 2) / 100 * w)
        start_y = int((photo[1] + photo[3]) / 100 * h) + 8
        btop = None; inrun = False
        for y in range(start_y, h):
            px = tuple(rows[y][x * nch:x * nch + 3])
            if px == BAND and not inrun:
                st = y; inrun = True
            elif px != BAND and inrun:
                if y - st >= 30: btop = st; break
                inrun = False
        if btop:
            rows_out.append((sid, 'Status band 1', band[1] / 100 * fh, btop / scale))
            if abs(band[1] / 100 * fh - btop / scale) > 1.5:
                fails.append('%s / Status band 1' % sid)

    # The unread badge, which is a solid fill in a 60px frame and so is its own
    # landmark. This section has no panel and no composer, so neither of the other
    # two checks reaches it.
    if 'id="inspect-closed-unread"' in doc:
        sec = section(doc, 'inspect-closed-unread')
        fw, fh = frame(sec)
        w, h, nch, rows = rows_of(image(sec))
        scale = w / fw
        spot = hotspot(sec, 'closedUnread', 'Unread count')
        if spot is None:
            fails.append('inspect-closed-unread / Unread count (no hotspot)')
        else:
            x0 = int(spot[0] / 100 * w); x1 = int((spot[0] + spot[2]) / 100 * w)
            y0 = int(spot[1] / 100 * h); y1 = int((spot[1] + spot[3]) / 100 * h)
            tally = {}
            for y in range(max(0, y0), min(h, y1)):
                for x in range(max(0, x0), min(w, x1)):
                    px = tuple(rows[y][x * nch:x * nch + 3])
                    if px != (255, 255, 255):
                        tally[px] = tally.get(px, 0) + 1
            colour = max(tally, key=tally.get) if tally else None
            mid = spot[1] / 100 * fh + spot[3] / 100 * fh / 2
            got = None if colour is None else fill_middle(
                rows, w, h, nch, x0, x1, (mid - 12) * scale, (mid + 12) * scale,
                colour, tol=24)
            if got is None:
                fails.append('inspect-closed-unread / Unread count (landmark not found)')
            else:
                rows_out.append(('inspect-closed-unread', 'Unread count', mid, got / scale))
                if abs(mid - got / scale) > 1.5:
                    fails.append('inspect-closed-unread / Unread count')

    # Every section that draws a composer, found from the document rather than from
    # a list here, so a section added later is covered without this file changing.
    for m in re.finditer(r'<section id="(inspect-[\w-]+)">(.*?)</section>', doc, re.S):
        sid, body = m.group(1), m.group(2)
        pm = re.search(r'data-t="([\w-]+?)-\d+"', body)
        if not pm:
            continue
        res = composer_check(doc, sid, pm.group(1))
        if res is None:
            continue
        _s, lab, got, want = res
        if want is None:
            fails.append('%s / %s (landmark not found within 30px)' % (sid, lab)); continue
        rows_out.append((sid, lab, got, want))
        if abs(got - want) > 1.5:
            fails.append('%s / %s' % (sid, lab))

    for sid, lab, got, want in rows_out:
        print('%-22s %-14s hotspot=%7.1f image=%7.1f delta=%+.1f px'
              % (sid, lab, got, want, got - want))
    print()
    print('MISALIGNED: ' + ', '.join(fails) if fails else
          'ALIGNED: every landmark within 1.5px')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1]))

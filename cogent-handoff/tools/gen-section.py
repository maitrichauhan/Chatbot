"""Regenerates the handoff's "Answer and lot cards" section from measurements
taken in the same headless browser that produced the screenshot. Emits the exact
markup the rest of the document uses: an image, percentage-positioned hotspots,
and one spec panel per region."""
import base64, json, os, re, struct, sys, zlib

import deep_panel
import tokens7

# Two directories, not one. HERE holds the committed inputs, tokens.json and
# scene-config.json, and travels with this script. WORK holds the run's artefacts,
# the PNG and the measurements capture.sh just wrote and the section written back
# out. They were one hardcoded scratchpad path when this was archived, which meant
# the generator only ran inside the temp directory of the session that wrote it.
HERE = os.path.dirname(os.path.abspath(__file__))
SP = os.environ.get('HANDOFF_WORK') or HERE
# Token names come from tokens7, which reads tokens.json; Vallejo 7.0 throughout.

NOTES = {
    'Strip': 'scrolls horizontally; bleeds out of the body inset',
    'Card 1': 'a record, not a control',
    'Card 2': 'clipped by the panel edge, which is the affordance',
    'Photo 1': 'the vehicle; alt is empty, the title names it',
    'Vehicle 1': 'the card’s title; same size as the line below, parted by weight',
    'Lot and yard 1': 'one line, tertiary ink; replaced three and dropped the pin',
    'Status band 1': 'the only tint on the card, and its only link',
    'External glyph': 'the one link glyph in the shelf',
}



# --- Raster calibration -----------------------------------------------------
# The rects read in JS and the rasterised frame disagree on where the log's
# contents sit, by a uniform amount that changes run to run (9px here). The log
# scrolls, its scroll extent is not stable between runs, and the screenshot is not
# taken from the same layout pass as the measurement. Heights are always right;
# only the tops of everything inside the log are shifted.
# So the offset is measured from the capture itself: find the photo's grey top by
# pixel scan, compare with what JS said, and shift every scrolling region by the
# difference. The shelf's own chrome does not scroll and is left alone.
CHROME = {'Shelf', 'Header', 'Avatar', 'Header titles', 'Header name', 'Close',
          'Body', 'Footer', 'Composer', 'Input', 'Send', 'Disclaimer'}


def png_rows(path):
    b = open(path, 'rb').read(); i = 8; idat = b''
    while i < len(b):
        ln = struct.unpack('>I', b[i:i + 4])[0]; typ = b[i + 4:i + 8]
        if typ == b'IHDR':
            w, hh, depth, ctype = struct.unpack('>IIBB', b[i + 8:i + 18])
            nch = 3 if ctype == 2 else 4
        elif typ == b'IDAT':
            idat += b[i + 8:i + 8 + ln]
        i += 8 + ln + 4
    raw = zlib.decompress(idat); stride = w * nch
    rows = []; prev = bytearray(stride); pos = 0
    for _ in range(hh):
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
                pp = a + prev[k] - c
                pa, pb, pc = abs(pp - a), abs(pp - prev[k]), abs(pp - c)
                pr = a if (pa <= pb and pa <= pc) else (prev[k] if pb <= pc else c)
                line[k] = (line[k] + pr) & 255
        rows.append(line); prev = line
    return w, hh, nch, rows


def calibrate_shelf(regions, ref_h):
    """For a scene that keeps the host page, the raster and the JS read disagree by a
    constant: the window's layout box is 1037px tall while innerHeight reports 950,
    and a panel positioned from the bottom lands 87px lower in the frame than
    getBoundingClientRect says. Cropping that away would take the Copart logo and
    search bar off the top of an in-context shot, so the image keeps the page from
    its first pixel and the regions are shifted to meet it instead. Every region in
    these scenes is inside the fixed panel, so one delta covers them all."""
    w, hh, nch, rows = png_rows(SP + '/' + CONF['png'])
    scale = w / CONF['refW']
    # By selector, not by label: the desktop scene calls the panel "Shelf" and the
    # mobile one calls it "Sheet", and the landmark is the panel either way.
    panel = [r for r in regions if r['sel'].split('  (')[0] == '.chat-shelf']
    if not panel:
        raise SystemExit('calibration needs a .chat-shelf region in the scene')
    shelf = panel[0]['box']
    x0 = int(shelf['left'] / 100 * w)
    x1 = int((shelf['left'] + shelf['width']) / 100 * w)
    xs = range(x0 + 8, x1 - 8, 4)
    top = None
    for y in range(hh):
        n = sum(1 for x in xs if tuple(rows[y][x * nch:x * nch + 3]) == (255, 255, 255))
        if n / len(xs) > 0.9:
            top = y / scale
            break
    if top is None:
        raise SystemExit('calibration failed: panel not found in the capture')
    measured = shelf['top'] / 100 * ref_h
    delta = top - measured
    print('calibration: panel top image=%.1f measured=%.1f delta=%+.1fpx' % (top, measured, delta))
    dpct = delta / ref_h * 100
    for r in regions:
        r['box']['top'] += dpct
    return delta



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

def calibrate(regions, shelf_h):
    # The scene's own capture, not a literal picker.png: the payment strip is a
    # second scene that calibrates the same way, off its own Photo 1 landmark, and
    # reading picker.png here would shift its regions to meet a different frame.
    w, hh, nch, rows = png_rows(SP + '/' + CONF['png'])
    # From the measured panel, never a literal. This was 400.0 back when the panel
    # was a fixed 400px wide; once the width became fluid a 512px panel was scaled
    # by 2.56 instead of 2 and the landmark came back 77px high, which shifted every
    # region in the section.
    scale = w / CONF['refW']
    # The centre of Photo 1's own box, not a fixed fraction of the panel. 0.58 was
    # inside the first card while the panel was 400px wide; once it grew to 512 the
    # same fraction landed in the second card, and the landmark was then a different
    # card's photo.
    ph = [r for r in regions if r['label'] == 'Photo 1'][0]['box']
    t = photo_top(rows, hh, nch, int(ph['left'] / 100 * w),
                  int((ph['left'] + ph['width']) / 100 * w))
    top = None if t is None else t / scale
    if top is None:
        raise SystemExit('calibration failed: no photo run found in the capture')
    measured = [r for r in regions if r['label'] == 'Photo 1'][0]['box']['top'] / 100 * shelf_h
    delta = top - measured
    print('calibration: photo top image=%.1f measured=%.1f delta=%+.1fpx' % (top, measured, delta))
    dpct = delta / shelf_h * 100
    for r in regions:
        if r['label'] not in CHROME:
            r['box']['top'] += dpct
    return delta


# Vallejo authors the scrim as color-mix(), which computes to CSS Color 4's
# color(srgb r g b / a) with the channels on 0..1 rather than 0..255. Nothing else
# in the shelf uses that form, so for a long time only rgb()/rgba() was parsed and
# the one value that needed it came back unmatched and was reported as "none".
def _parse_colour(css):
    """(r, g, b, alpha) on 0..255 / 0..1, or None if there is no colour there."""
    css = css or ''
    m = re.match(r'rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)', css)
    if m:
        r, g, b = (int(float(m.group(i))) for i in (1, 2, 3))
        a = float(m.group(4)) if m.group(4) is not None else 1.0
        return r, g, b, a
    m = re.match(r'color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)'
                 r'(?:\s*/\s*([\d.]+))?\)', css)
    if m:
        r, g, b = (int(round(float(m.group(i)) * 255)) for i in (1, 2, 3))
        a = float(m.group(4)) if m.group(4) is not None else 1.0
        return r, g, b, a
    return None


def hexof(css, role='ink'):
    """Returns the hex, the token name, and the alpha. The alpha used to be read and
    thrown away, which was harmless while every colour in the shelf was opaque and
    stopped being harmless at the confirmation's scrim: ink at 45% came back as a
    flat #090B0E, and a swatch showing solid black beside a panel you can read the
    transcript through is the kind of wrong this document exists to prevent."""
    c = _parse_colour(css)
    if not c:
        return None, None, 1.0
    r, g, b, a = c
    if a == 0:
        return None, None, 0.0
    h = '#%02X%02X%02X' % (r, g, b)
    return h, tokens7.colour(h, role)[0], a


def tokrow(px, namer):
    """The token is the value. The pixel figure is shown only where no token
    names it, since a developer building on 7.0 types the token, not the px."""
    name = namer(px)
    return name if name else '%dpx<i>no token</i>' % px


def sides(vals, namer):
    """Four sides, written t r b l, collapsed the way CSS shorthand collapses
    them, each side as its token and as px only where there is none."""
    t, r_, b, l = [(namer(v) if v else '0') or '%dpx' % v for v in vals]
    if t == b and r_ == l:
        parts = [t] if t == r_ else [t, r_]
    else:
        parts = [t, r_, b, l]
    return ' &middot; '.join(parts)


def row(dt, dd):
    return '<div class="ir"><dt>%s</dt><dd>%s</dd></div>' % (dt, dd)


def colour_name(h, role):
    """The semantic token for the role, else the 7.0 primitive, else None."""
    return tokens7.ROLES.get(role, {}).get(h) or tokens7.PRIM.get(h)


def swatch(css, role='ink'):
    h, note, a = hexof(css, role)
    if not h:
        return '<span class="none">none</span>'
    # The chip is painted at the real alpha, over the same white the panel sits on,
    # so a translucent ground reads as the wash it is rather than as the ink it is
    # mixed from. The token is the value; the primitive it resolves to sits under it,
    # and the hex appears only for a colour 7.0 has no token for.
    fill = h if a == 1 else 'rgba(%d,%d,%d,%g)' % (
        int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16), a)
    sem = tokens7.ROLES.get(role, {}).get(h)
    prim = tokens7.PRIM.get(h)
    alpha = '' if a == 1 else ' at %g%%' % round(a * 100, 2)
    if sem or prim:
        main, sub = (sem, prim) if sem else (prim, None)
        return '<b class="sw" style="background:%s"></b>%s%s%s' % (
            fill, main, alpha, '<i>%s</i>' % sub if sub else '')
    return '<b class="sw" style="background:%s"></b>%s%s%s' % (
        fill, h, alpha, '<i>%s</i>' % note if note else '')


def gradient(css):
    """A gradient ground, painted into the chip as the gradient itself and named
    beside it by the tokens of its stops. Vallejo's primary button has a
    transparent background-color and paints its blue with a linear-gradient, so the
    one blue button on the confirmation read as having no ground at all."""
    stops = re.findall(r'rgba?\([^)]*\)|color\(srgb[^)]*\)', css)
    hexes = [hexof(c)[0] for c in stops]
    names = [colour_name(h, 'ground') or h for h in hexes if h]
    fill = re.sub(r'rgba?\([^)]*\)|color\(srgb[^)]*\)',
                  lambda m: hexof(m.group(0))[0] or m.group(0), css)
    kind = css.split('(')[0].replace('-', ' ')
    return '<b class="sw" style="background:%s"></b>%s<i>%s</i>' % (
        fill, ' to '.join(names) if names else deep_panel.E(css), kind)


def spec_rows(r):
    out = [row('Size', '%d &times; %d' % (r['w'], r['h']))]
    pad = r['pad']
    if any(pad):
        if len(set(pad)) == 1:
            out.append(row('Padding', tokrow(pad[0], tokens7.space)))
        else:
            out.append(row('Padding', sides(pad, tokens7.space)))
    if r['radius']:
        # Radii 50% and 9999 both draw a circle or a pill and both are radius-full;
        # the number shown is the one a developer would type.
        rad = 9999 if r['radius'] == 50 else r['radius']
        out.append(row('Radius', tokrow(rad, tokens7.radius)))
    gap = r['gap']
    if any(gap):
        out.append(row('Gap', tokrow(gap[0] or gap[1], tokens7.space)
                       if gap[0] == gap[1] or not (gap[0] and gap[1])
                       else '%s &middot; %s' % (tokrow(gap[0], tokens7.space),
                                                tokrow(gap[1], tokens7.space))))
    # Type is named only on a region that draws its own text. On a wrapper the
    # font is inherited and set on nothing, and naming a style there would tell a
    # developer to apply one.
    if r.get('ownsText'):
        name, why = tokens7.type_style(r['fontSize'], r['lineHeight'], r['weight'],
                                       r.get('tracking'), r.get('familyFull') or r['family'])
        # The style is the value. Raw size/leading/weight only when no 7.0 style
        # names it, and then the note says why the shelf set it off the scale.
        if name:
            out.append(row('Type', name + ('<i>%s</i>' % why if why else '')))
        else:
            out.append(row('Type', '%d/%d &middot; %s%s<i>%s</i>' % (
                r['fontSize'], r['lineHeight'], r['weight'],
                ' &middot; %+gem' % round(r['tracking'] / r['fontSize'], 3) if r.get('tracking') else '',
                why)))
    else:
        name, _why = tokens7.type_style(r['fontSize'], r['lineHeight'], r['weight'],
                                        r.get('tracking'), r.get('familyFull') or r['family'])
        out.append(row('Type', '%s<i>inherited</i>' % (name or '%d/%d &middot; %s' % (
            r['fontSize'], r['lineHeight'], r['weight']))))
    out.append(row('Ink', swatch(r['color'], 'ink')))
    # A region can carry a colour and a gradient at once, and then both are worth
    # having: the launcher's colour is an #EFEFEF nobody ever sees, because the
    # gradient paints over it. So the colour answers "ground" when there is one and
    # the gradient gets a row of its own; with no colour behind it, the gradient is
    # the ground and there is nothing to put on a second line.
    if r.get('bgImage'):
        if hexof(r['bg'])[0]:
            out.append(row('Ground', swatch(r['bg'], 'ground')))
            out.append(row('Gradient', gradient(r['bgImage'])))
        else:
            out.append(row('Ground', gradient(r['bgImage'])))
    else:
        out.append(row('Ground', swatch(r['bg'], 'ground')))
    b = r['border']
    if any(b):
        widths = '%dpx' % b[0] if len(set(b)) == 1 else ' '.join('%dpx' % w if w else '0' for w in b)
        cols = r.get('borderColors') or [r['borderColor']] * 4
        # The colour of a side that is drawn: the top reads currentColor on a rule
        # that only has a bottom.
        col = next(c for w, c in zip(b, cols) if w)
        drawn = swatch(col, 'border')
        if 'class="none"' in drawn:
            drawn = 'transparent'
        out.append(row('Border', widths + ' &middot; ' + drawn))
    if r['shadow']:
        name, _var = tokens7.shadow(r['shadow'])
        sh = re.sub(r'rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*[\d.]+)?\)',
                    lambda m: '#%02X%02X%02X' % tuple(int(float(m.group(i))) for i in (1, 2, 3)),
                    r['shadow'])
        out.append(row('Shadow', name if name else '<span class="mono small">%s</span>' % sh))
    if r['display'] in ('flex', 'inline-flex'):
        out.append(row('Layout', 'flex &middot; %s' % ('col' if r['dir'] == 'column' else 'row')))
    elif r['display'] == 'grid':
        out.append(row('Layout', 'grid'))
    note = NOTES.get(r['label'])
    if note:
        out.append(row('Note', '<span class="note-v">%s</span>' % note))
    return ''.join(out)


def clamp(regions):
    """Trim every region to the shelf. The second card is deliberately clipped by
    the panel edge, so its own box and all of its children run past 100% (left 67
    + width 60 = 127): a hotspot that extends beyond the image is a target sitting
    on nothing. Anything left with no visible area is dropped rather than drawn as
    a zero-width sliver."""
    kept = []
    for r in regions:
        b = r['box']
        x0, y0 = max(0.0, b['left']), max(0.0, b['top'])
        x1 = min(100.0, b['left'] + b['width'])
        y1 = min(100.0, b['top'] + b['height'])
        if x1 - x0 < 0.4 or y1 - y0 < 0.3:
            print('  dropped (not visible): %s' % r['label'])
            continue
        if (x0, y0, x1, y1) != (b['left'], b['top'], b['left'] + b['width'], b['top'] + b['height']):
            print('  clamped: %-16s w %.2f -> %.2f' % (r['label'], b['width'], x1 - x0))
        b['left'], b['top'], b['width'], b['height'] = x0, y0, x1 - x0, y1 - y0
        kept.append(r)
    return kept


def gap_bands(c, regions):
    """The gaps between a flex container's direct children, each as a band between the
    two children it holds apart. Derived from the children's own measured hotspots, so
    a band sits exactly in the gap and carries the same calibration they do, rather
    than being guessed from a gap value with no idea where the children sit. That was
    the whole reason the gap went un-hatched before: the value was measured and the
    positions were not. The positions are here, in the sibling regions the scene
    already captured, so the band can be drawn where it belongs.

    A band carries the distance the eye sees, not the gap token, and the two are not
    always the same: the escalation card sets a 12px gap and pulls its wait line up 8
    with a negative margin, so the space under the title reads 4. That 4 is what a
    reader cannot currently see and is the whole point of drawing the band.

    A band is drawn only where the measured distance is the gap token or less. Less is a
    child pulled in by a negative margin, which is the 4 above and is worth showing.
    More is not the gap: it is free space handed out by an auto margin (the lot card
    pins its status band to the floor with margin-top:auto, so on a short card the space
    above it opens to 32) or a child the scene did not capture sitting unseen in the
    span. Neither is a distance anything set to that number, so the band is left out
    rather than labelled with it."""
    if c.get('display') not in ('flex', 'inline-flex'):
        return []
    g = c['gap']
    cb = c['box']
    if not any(g) or cb['width'] <= 0 or cb['height'] <= 0:
        return []
    col = c.get('dir') == 'column'
    token = g[0] if col else g[1]              # rowGap down a column, columnGap across a row
    if not token:
        return []
    T = 0.5                                     # percentage-point slop for containment
    def inside(a, b):
        return (a['left'] >= b['left'] - T and a['top'] >= b['top'] - T
                and a['left'] + a['width'] <= b['left'] + b['width'] + T
                and a['top'] + a['height'] <= b['top'] + b['height'] + T
                and (a['width'] < b['width'] - T or a['height'] < b['height'] - T))
    cand = [x for x in regions if x is not c and inside(x['box'], cb)]
    # A direct child is one no other candidate contains: it drops the grandchildren, so
    # a card's own parts are its children and the label inside a status band is not.
    direct = [x for x in cand
              if not any(inside(x['box'], y['box']) for y in cand if y is not x)]
    if len(direct) < 2:
        return []
    direct.sort(key=lambda x: x['box']['top'] if col else x['box']['left'])
    # Frame pixels per point of the container box, to read a span back in px. Heights
    # survive calibration; only tops are shifted, and a gap is a difference of two tops,
    # so the shift cancels out of it.
    fh = c['hExact'] / (cb['height'] / 100.0)
    fw = c['wExact'] / (cb['width'] / 100.0)
    bands = []
    for a, b in zip(direct, direct[1:]):
        ab, bb = a['box'], b['box']
        if col:
            span_pct = bb['top'] - (ab['top'] + ab['height'])
            span = span_pct * fh / 100.0
            if span <= 0.3 or span > token + 1.5:
                continue
            bands.append({'axis': 'y',
                          'pos': (ab['top'] + ab['height'] - cb['top']) / cb['height'] * 100,
                          'size': span_pct / cb['height'] * 100, 'val': round(span, 1)})
        else:
            span_pct = bb['left'] - (ab['left'] + ab['width'])
            span = span_pct * fw / 100.0
            if span <= 0.3 or span > token + 1.5:
                continue
            bands.append({'axis': 'x',
                          'pos': (ab['left'] + ab['width'] - cb['left']) / cb['width'] * 100,
                          'size': span_pct / cb['width'] * 100, 'val': round(span, 1)})
    return bands


# One entry per section. The ledes are read from the document they replace, so a
# rebuild never silently reverts wording. `calibrate` is only for the lot-cards
# scene, which is the one with a pixel landmark to calibrate against; every other
# scene relies on the harness petrifying the panel before it measures, which makes
# the measured frame and the rasterised frame the same frame by construction.
SCENES = json.load(open(HERE + '/scene-config.json'))
CONF = {}


def main():
    key = sys.argv[1] if len(sys.argv) > 1 else 'picker'
    conf = SCENES[key]
    data = json.load(open(SP + '/' + conf['measure']))
    regions = [r for r in data['regions'] if not r.get('missing')]
    w, h = int(round(data['shelf']['w'])), int(round(data['shelf']['h']))
    global CONF
    CONF = {'png': conf['png'], 'refW': data['shelf']['w']}
    if conf['calibrate'] == 'shelf':
        calibrate_shelf(regions, data['shelf']['h'])
    elif conf['calibrate']:
        calibrate(regions, data['shelf']['h'])
    regions = clamp(regions)
    # Each region's gap bands are read off the other regions, so this runs once the
    # boxes are final: after calibration has shifted the tops and clamp has trimmed
    # anything past the frame.
    for r in regions:
        r['gapbands'] = gap_bands(r, regions)
    b64 = base64.b64encode(open(SP + '/' + conf['png'], 'rb').read()).decode()

    # Hotspots stack largest first, so a small region sits on top of its container.
    order = sorted(range(len(regions)),
                   key=lambda i: -(regions[i]['box']['width'] * regions[i]['box']['height']))

    pre = conf['prefix']
    spots = []
    for i in order:
        r = regions[i]
        bx = r['box']
        spots.append(
            '<button class="ispot" type="button" data-t="%s-%d"\n'
            '      style="left:%.3f%%;top:%.3f%%;width:%.3f%%;height:%.3f%%"\n'
            '      aria-describedby="%s-panel"><span class="sr">%s</span>%s</button>'
            % (pre, i, bx['left'], bx['top'], bx['width'], bx['height'], pre,
               r['label'], deep_panel.pills(r)))

    panels = []
    for i, r in enumerate(regions):
        ident = 'css-%s-%d' % (pre, i)
        panels.append(
            '<div class="ipanel" id="p-%s-%d" hidden>\n'
            '       <h4>%s</h4><code>%s</code><dl class="ispec">%s</dl>\n'
            '       %s\n'
            '     </div>' % (pre, i, r['label'], r['sel'], spec_rows(r),
                             deep_panel.render(r, ident)))

    lede = conf['lede'] + '<span class="count">%d regions</span>' % len(regions)

    # The hotspots are absolutely positioned, so their percentages resolve against
    # the stage's padding box. The stage carries a 1px border and its aspect-ratio
    # applies to the border box, so a plain width:100% image renders 581.09px tall
    # inside a 583px coordinate space: tops agree and everything drifts by up to 2px
    # by the bottom. Filling the padding box with inset:0 makes the two identical.
    section = (
        '  <section id="%s">\n'
        '    <div class="sechead"><h2>%s</h2></div>\n'
        '    <p class="lede">%s</p>\n'
        '    <div class="isplit">\n'
        '      <div class="istage" data-scene="%s" style="aspect-ratio:%d / %d">\n'
        '        <img src="data:image/png;base64,%s"\n'
        '             alt="%s" loading="lazy" width="%d" height="%d"\n'
        '             style="position:absolute;inset:0;width:100%%;height:100%%">\n'
        '        %s\n'
        '      </div>\n'
        '      <div class="ipanels" id="%s-panel" role="status" aria-live="polite">\n'
        '        <div class="ihint">Pick a region to read its spec.</div>\n'
        '        %s\n'
        '      </div>\n'
        '    </div>\n'
        '    %s%s\n'
        '  </section>' % (conf['id'], conf['title'], lede, conf['scene'], w, h, b64,
                          conf['title'], w, h, ''.join(spots), pre, ''.join(panels),
                          deep_panel.STYLE, deep_panel.SCRIPT))

    open(SP + '/section-' + key + '.html', 'w', encoding='utf-8').write(section)
    print('section written:', len(section), 'chars,', len(regions), 'regions')


if __name__ == '__main__':
    main()

"""The extra depth in each region's panel: a box-model diagram, a type specimen,
the literal text, copyable CSS, and where the class is declared.

Modelled on what Figma's dev mode gives you for a selected layer. The existing
seven-row table stays as the quick read; this is what sits under it."""
import html, os, re
import tokens7

CHATBOT = os.path.expanduser('~/Downloads/Code/chatbot')


def _index_css():
    """class name -> 'file:line' for the first rule that declares it, so a panel can
    say where a value actually comes from instead of leaving the reader to grep."""
    out = {}
    for rel in ('css/chat-shelf.css', 'css/copart.css', 'vendor/vallejo.css'):
        path = os.path.join(CHATBOT, rel)
        if not os.path.exists(path):
            continue
        for n, line in enumerate(open(path, encoding='utf-8'), 1):
            if not line.startswith(('.', '#')):
                continue
            for cls in re.findall(r'[.#]([A-Za-z0-9_-]+)', line.split('{')[0]):
                out.setdefault(cls, '%s:%d' % (rel, n))
    return out


CSS_INDEX = _index_css()
E = html.escape

# The handoff is a self-contained fragment with no icon sprite, so the copy icon is
# inlined the way #icon-external already is. icon-copy is lifted from the prototype's
# vendor/icons.svg at 24/1.5 with round joins, matching the system's own convention;
# the check is drawn to the same box and weight. [data-done] on the button swaps them.
COPY_SVG = ('<svg class="ic-copy" viewBox="0 0 24 24" fill="none" aria-hidden="true">'
            '<path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"'
            ' stroke-width="1.5" d="M6.5 15.25V15.25C5.5335 15.25 4.75 14.4665 4.75'
            ' 13.5V6.75C4.75 5.64543 5.64543 4.75 6.75 4.75H13.5C14.4665 4.75 15.25'
            ' 5.5335 15.25 6.5V6.5"/>'
            '<rect width="10.5" height="10.5" x="8.75" y="8.75" stroke="currentColor"'
            ' stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" rx="2"/>'
            '</svg>')
CHECK_SVG = ('<svg class="ic-check" viewBox="0 0 24 24" fill="none" aria-hidden="true">'
             '<path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"'
             ' stroke-width="1.5" d="M7.75 12.75L10.5 15.5L16.25 8.75"/></svg>')


def copy_btn(target_id, label):
    """The one copy affordance both the text and CSS blocks use: an icon that swaps to
    a check on [data-done]. The shared handler is icon-aware and leaves the SVG alone."""
    return ('<button class="dxcopy dxcopy-icon" type="button" data-copy="%s" '
            'aria-label="%s" title="%s">%s%s</button>'
            % (target_id, label, label, COPY_SVG, CHECK_SVG))


def _owner(where):
    return ('Vallejo' if where.startswith('vendor/')
            else 'Host page' if where.startswith('css/copart') else 'Shelf')


def _origin(r):
    """Where the region's own rule is declared. Keyed off the selector the region was
    found by, not off the first class on the element: the lot cards' button carries
    `btn btn-secondary btn-sm chat-lot-action`, and walking the class list returned
    Vallejo's `.btn` when the rule being documented is `.chat-lot-action`."""
    sel = (r.get('sel') or '').split('  (')[0]
    for cls in re.findall(r'\.([A-Za-z0-9_-]+)', sel):
        where = CSS_INDEX.get(cls)
        if where:
            return cls, where, _owner(where)
    for c in (r.get('classes') or '').split():
        where = CSS_INDEX.get(c)
        if where:
            return c, where, _owner(where)
    return None, None, None


def _system(r):
    """Any Vallejo component classes the element carries, which is the closest thing
    here to Figma's "Component instance" line."""
    out = []
    for c in (r.get('classes') or '').split():
        where = CSS_INDEX.get(c)
        if where and where.startswith('vendor/'):
            out.append(c)
    return out


def sp(v):
    """A spacing value as its 7.0 token, sp N, signed for a negative margin; the
    px figure only where no token names it."""
    if not v:
        return '0'
    name = tokens7.space(abs(v))
    if not name:
        return '%gpx' % v
    return ('&minus;' if v < 0 else '') + name


def box_model(r):
    """Content, padding, border and margin, with the token on the sides that have
    them. Zero sides are drawn as a dash, the way dev tools do it. Border widths
    have no token in 7.0, so they stay in px."""
    def n(v, ring):
        if not v:
            return '&ndash;'
        return '%gpx' % v if ring == 'border' else sp(v)
    m, p, b = r.get('margin') or [0] * 4, r['pad'], r['border']
    cw = r['wExact'] - p[1] - p[3] - b[1] - b[3]
    ch = r['hExact'] - p[0] - p[2] - b[0] - b[2]
    rows = []
    for name, vals, cls in (('margin', m, 'dxm'), ('border', b, 'dxb'), ('padding', p, 'dxp')):
        if not any(vals):
            continue
        rows.append(
            '<div class="dxring %s"><i>%s</i>'
            '<u class="t">%s</u><u class="r">%s</u><u class="b">%s</u><u class="l">%s</u>'
            % (cls, name, n(vals[0], name), n(vals[1], name), n(vals[2], name), n(vals[3], name)))
    inner = '<div class="dxcontent">%g &times; %g</div>' % (round(cw, 2), round(ch, 2))
    return ('<div class="dxbox">' + ''.join(rows) + inner + '</div>' * len(rows) +
            '</div><p class="dxnote">border-box &middot; %g &times; %g</p>'
            % (r['wExact'], r['hExact']))


def specimen(r):
    """Only for a region that draws its own text. Anything else is a container and a
    letterform preview on it would be describing its children."""
    if not r.get('ownsText'):
        return ''
    fam = E(r['familyFull'].split(',')[0].replace('"', ''))
    bits = ['%s/%s' % (r['fontSize'], r['lineHeight']), str(r['weight'])]
    if r.get('tracking'):
        bits.append('%+g tracking' % r['tracking'])
    if r.get('transform') and r['transform'] != 'none':
        bits.append(E(r['transform']))
    if r.get('whiteSpace') and r['whiteSpace'] != 'normal':
        bits.append(E(r['whiteSpace']))
    name, why = tokens7.type_style(r['fontSize'], r['lineHeight'], r['weight'],
                                   r.get('tracking'), r['familyFull'])
    label = ' &middot; '.join(x for x in (name, why) if x) or fam
    return ('<div class="dxtype"><span class="dxag" style="font-family:%s;font-size:%dpx;'
            'line-height:%dpx;font-weight:%s;letter-spacing:%gpx">Ag</span>'
            '<span class="dxtypemeta">%s<i>%s</i></span></div>'
            % (fam, r['fontSize'], r['lineHeight'], r['weight'], r.get('tracking') or 0,
               E(' &middot; '.join(bits)).replace('&amp;', '&'), label))


def text_content(r, ident):
    if not r.get('ownsText'):
        return ''
    vis = r.get('textVisible') or r.get('text') or ''
    if not vis and not r.get('text'):
        return ''
    out = ('<div class="dxsect"><h5>Text content%s</h5>'
           '<p class="dxtext" id="%s-text">%s</p>'
           % (copy_btn('%s-text' % ident, 'Copy text'), ident,
              E(vis) + ('&hellip;' if r.get('textLong') else '')))
    if r.get('srOnly'):
        out += ('<p class="dxnote">Accessible name: %s</p>'
                % E(r.get('text') or ''))
    return out + '</div>'


def css_block(r, ident):
    """The declarations that make the region look the way it does, in a form that can
    be pasted. Only what is set to something: a panel listing forty browser defaults
    is not depth, it is noise."""
    d = []
    if r['display'] not in ('inline', 'block'):
        d.append(('display', r['display']))
    if r['display'] in ('flex', 'inline-flex'):
        if r['dir'] != 'row':
            d.append(('flex-direction', r['dir']))
        if r['alignItems'] not in ('normal', 'stretch'):
            d.append(('align-items', r['alignItems']))
        if r['justifyContent'] not in ('normal', 'flex-start'):
            d.append(('justify-content', r['justifyContent']))
    if any(r['gap']):
        g = r['gap']
        d.append(('gap', tokens7.space_css(g[0] or g[1]) if g[0] == g[1] or not (g[0] and g[1])
                  else '%s %s' % (tokens7.space_css(g[0]), tokens7.space_css(g[1]))))
    if r.get('flex') and r['flex'] not in ('0 1 auto',):
        d.append(('flex', r['flex']))
    if any(r['pad']):
        d.append(('padding', tokens7.space_css(r['pad'][0]) if len(set(r['pad'])) == 1
                  else ' '.join(tokens7.space_css(v) for v in r['pad'])))
    if r.get('margin') and any(r['margin']):
        d.append(('margin', tokens7.space_css(r['margin'][0]) if len(set(r['margin'])) == 1
                  else ' '.join(tokens7.space_css(v) for v in r['margin'])))
    if any(r['border']):
        b = r['border']
        cols = r.get('borderColors') or [r['borderColor']] * 4
        if len(set(b)) == 1:
            d.append(('border', '%dpx solid %s' % (b[0], _var(cols[0], 'border'))))
        else:
            # One side only, like the header's rule: written as that side, since the
            # other three compute to currentColor at zero width and mean nothing.
            for side, w, c in zip(('top', 'right', 'bottom', 'left'), b, cols):
                if w:
                    d.append(('border-' + side, '%dpx solid %s' % (w, _var(c, 'border'))))
    if any(r.get('radii') or []):
        rad = r['radii']
        d.append(('border-radius', _radius(rad[0]) if len(set(rad)) == 1
                  else ' '.join(_radius(v) for v in rad)))
    if r.get('aspect') and r['aspect'] != 'auto':
        d.append(('aspect-ratio', r['aspect']))
    if r.get('minWidth') not in (None, 'auto', '0px'):
        d.append(('min-width', r['minWidth']))
    if r.get('minHeight') not in (None, 'auto', '0px'):
        d.append(('min-height', r['minHeight']))
    if r.get('ownsText'):
        name, why = tokens7.type_style(r['fontSize'], r['lineHeight'], r['weight'],
                                       r.get('tracking'), r['familyFull'])
        raw = '%s %dpx/%dpx %s' % (r['weight'], r['fontSize'], r['lineHeight'],
                                   r['familyFull'].split(',')[0])
        if name and not why:
            d.append(('font', 'var(--%s)' % name))
            d.append(('letter-spacing', 'var(--%s-letter-spacing)' % name))
        elif name:
            # The style with its leading overridden: a button's box sets its height.
            d.append(('font', 'var(--%s)' % name))
            d.append(('line-height', '%dpx' % r['lineHeight']))
            d.append(('letter-spacing', 'var(--%s-letter-spacing)' % name))
        else:
            d.append(('font', '%s  /* %s */' % (raw, why)))
            if r.get('tracking'):
                d.append(('letter-spacing', '%gem' % round(r['tracking'] / r['fontSize'], 3)))
        if r.get('whiteSpace') and r['whiteSpace'] != 'normal':
            d.append(('white-space', r['whiteSpace']))
        if r.get('decoration') and r['decoration'] != 'none':
            d.append(('text-decoration-line', r['decoration']))
    d.append(('color', _var(r['color'], 'ink')))
    if _hex(r['bg']):
        d.append(('background', _var(r['bg'], 'ground')))
    # Absent from every capture taken before the confirmation scene, so the row
    # simply does not appear on the sections generated from those.
    if r.get('bgImage'):
        d.append(('background-image', _grad_vars(r['bgImage'])))
    if r.get('shadow'):
        name, var = tokens7.shadow(r['shadow'])
        raw = re.sub(r'rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)',
                     lambda m: _rgb_to_hex(m), r['shadow'])
        d.append(('box-shadow', 'var(--%s)' % var if var
                  else '%s  /* %s */' % (raw, name) if name else raw))
    if r.get('overflow') and r['overflow'] not in ('visible visible',):
        ox, oy = r['overflow'].split()
        d.append(('overflow', ox if ox == oy else '%s %s' % (ox, oy)))
    if r.get('position') not in (None, 'static'):
        d.append(('position', r['position']))
    if r.get('cursor') == 'pointer':
        d.append(('cursor', 'pointer'))

    def decl(k, v):
        # A note on a raw value goes after the semicolon, where a pasted rule keeps it
        # as a comment rather than carrying it inside the declaration.
        v, _, note = str(v).partition('  /* ')
        return '  %s: %s;%s' % (k, E(v), '  /* ' + E(note) if note else '')
    body = '\n'.join(decl(k, v) for k, v in d)
    sel = E(r['sel'].split('  (')[0])
    return ('<div class="dxsect"><h5>CSS%s</h5>'
            '<pre class="dxcode" id="%s">%s {\n%s\n}</pre></div>'
            % (copy_btn(ident, 'Copy CSS'), ident, sel, body))


def _rgb_to_hex(m):
    return '#%02X%02X%02X' % tuple(int(float(m.group(i))) for i in (1, 2, 3))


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


def _hex(css):
    """Alpha is kept, not dropped. Every colour in the shelf was opaque until the
    confirmation's scrim, which is ink at 45%: rendering that as a bare #090B0E
    hands over a copyable rule that paints the panel solid black. Written the way
    it can be pasted back, so the alpha survives the round trip."""
    c = _parse_colour(css)
    if not c:
        return None
    r, g, b, a = c
    if a == 0:
        return None
    if a == 1:
        return '#%02X%02X%02X' % (r, g, b)
    return 'rgb(%d %d %d / %g%%)' % (r, g, b, round(a * 100, 2))


def _var(css, role):
    """A colour as the 7.0 token a developer would write: the semantic for its role,
    else the primitive, else the raw value with a note on where it comes from.
    Translucent values are a primitive mixed toward transparent, which is how 7.0
    authors the scrim."""
    c = _parse_colour(css)
    if not c or c[3] == 0:
        return _hex(css)
    h = '#%02X%02X%02X' % c[:3]
    _disp, var = tokens7.colour(h, role)
    if c[3] < 1:
        prim = tokens7.PRIM.get(h)
        if prim:
            return 'color-mix(in srgb, var(--%s) %g%%, transparent)' % (prim, round(c[3] * 100, 2))
        return _hex(css)
    if var:
        return 'var(--%s)' % var
    note = tokens7.FOREIGN.get(h)
    return '%s  /* %s */' % (h, re.sub(r'<[^>]+>', '', note)) if note else h


def _radius(px):
    px = 9999 if px == 50 else px
    name = tokens7.radius(px)
    return 'var(--%s)' % name if name else '%dpx' % px


def _grad_vars(css):
    """A gradient with every colour stop written as its token where it has one."""
    def sub(m):
        return _var(m.group(0), 'ground').split('  /*')[0]
    return re.sub(r'rgba?\([^)]*\)|color\(srgb[^)]*\)', sub, css)


def _rgb_all(css):
    """Every colour inside a gradient written back as hex, so the value can be read
    at a glance and pasted back as-is."""
    return re.sub(r'rgba?\([^)]*\)|color\(srgb[^)]*\)',
                  lambda m: _hex(m.group(0)) or m.group(0), css)


def meta_row(r):
    cls, where, owner = _origin(r)
    bits = ['&lt;%s&gt;' % E(r['tag'])]
    if owner and where:
        bits.append('%s <i>%s</i>' % (owner, E(where)))
    sysclasses = _system(r)
    if sysclasses:
        bits.append('Vallejo <i>%s</i>' % E(' '.join('.' + c for c in sysclasses)))
    extra = []
    if r.get('role'):
        extra.append('role="%s"' % E(r['role']))
    if r.get('ariaLabel'):
        extra.append('aria-label="%s"' % E(r['ariaLabel'][:60]))
    if r.get('href'):
        extra.append('href="%s"' % E(r['href']))
    if extra:
        bits.append(' &middot; '.join(extra))
    return '<p class="dxmeta">%s</p>' % ' &middot; '.join(bits)


def hatch(r):
    """Padding drawn as an area rather than only as a number, the way dev mode
    hatches it. Four bands and not one ring, because a ring needs a hole and CSS
    has no way to punch one: the top and bottom bands run the full inner width and
    the side bands fill what is left between them, so the ring is covered exactly
    once with no overlap to darken the corners.

    Percentages of the region's own border box, so the bands scale with the image
    instead of assuming the size it happens to be rendered at. Inset by the border,
    since padding sits inside it: a bordered control hatched from its outer edge
    reports a padding one border-width too big."""
    w, h = r['wExact'], r['hExact']
    pt, pr, pb, pl = r['pad']
    bt, br, bb, bl = r['border']
    if not (w and h) or not any((pt, pr, pb, pl)):
        return ''

    def x(v):
        return '%.4f%%' % (v / w * 100)

    def y(v):
        return '%.4f%%' % (v / h * 100)

    out = []
    if pt:
        out.append('<u aria-hidden="true" style="top:%s;left:%s;right:%s;height:%s"></u>'
                   % (y(bt), x(bl), x(br), y(pt)))
    if pb:
        out.append('<u aria-hidden="true" style="bottom:%s;left:%s;right:%s;height:%s"></u>'
                   % (y(bb), x(bl), x(br), y(pb)))
    if pl:
        out.append('<u aria-hidden="true" style="left:%s;top:%s;bottom:%s;width:%s"></u>'
                   % (x(bl), y(bt + pt), y(bb + pb), x(pl)))
    if pr:
        out.append('<u aria-hidden="true" style="right:%s;top:%s;bottom:%s;width:%s"></u>'
                   % (x(br), y(bt + pt), y(bb + pb), x(pr)))
    return ''.join(out)


def pills(r):
    """Spacing annotations drawn on the design itself, the way dev mode does it:
    padding on the four inner edges, the gap between children, and the content box
    size in the middle. They live inside the hotspot button and appear on hover,
    focus and while pinned, so they follow the state the document already tracks.

    Skipped on a region too small to hold them. A 16px pin with four numbers on it
    is illegible and covers the thing being measured, and pills that overflow their
    own hotspot land on a neighbour and read as its spacing."""
    w, h = r['wExact'], r['hExact']
    # The hatch goes on at every size: it needs no room for text, so it still reads
    # on a 16px glyph. The pills are emitted at every size too and hidden by the
    # container queries in STYLE when the hotspot is too small on screen to hold
    # them. The gates used to be here, comparing a CSS size against a pill measured
    # in rendered pixels, which is the wrong basis and let them overflow.
    out = [hatch(r)]
    pad = r['pad']
    sides = (('t', pad[0]), ('r', pad[1]), ('b', pad[2]), ('l', pad[3]))
    for side, v in sides:
        if v:
            out.append('<i class="pp pp-%s" aria-hidden="true">%s</i>' % (side, sp(v)))
    g = r['gap']
    bands = r.get('gapbands') or []
    if bands:
        # The gap where it is, a hatched band between the two children it holds apart,
        # the way dev mode draws it. Magenta rather than the padding's blue so the two
        # kinds of space read apart, and the number sits on the band it measures. The
        # band spans the content width, inset by border and padding the way the children
        # are, so it lines up with their edges. gen-section.py works the positions out.
        bt, br, bb, bl = r['border']
        pt, pr, pb, pl = r['pad']
        for bd in bands:
            if bd['axis'] == 'y':
                out.append('<u class="pgu" aria-hidden="true" '
                           'style="top:%.4f%%;left:%.4f%%;right:%.4f%%;height:%.4f%%"></u>'
                           % (bd['pos'], (bl + pl) / w * 100, (br + pr) / w * 100, bd['size']))
                out.append('<i class="pg" aria-hidden="true" style="left:%.4f%%;top:%.4f%%">%s</i>'
                           % ((bl + pl + (w - br - pr)) / 2 / w * 100,
                              bd['pos'] + bd['size'] / 2, sp(bd['val'])))
            else:
                out.append('<u class="pgu" aria-hidden="true" '
                           'style="left:%.4f%%;top:%.4f%%;bottom:%.4f%%;width:%.4f%%"></u>'
                           % (bd['pos'], (bt + pt) / h * 100, (bb + pb) / h * 100, bd['size']))
                out.append('<i class="pg" aria-hidden="true" style="left:%.4f%%;top:%.4f%%">%s</i>'
                           % (bd['pos'] + bd['size'] / 2,
                              (bt + pt + (h - bb - pb)) / 2 / h * 100, sp(bd['val'])))
    elif any(g):
        # No child hotspots to place a band between, so the gap keeps the single centred
        # number it always had rather than being dropped.
        label = sp(g[0] or g[1]) if (g[0] == g[1] or not (g[0] and g[1])) \
            else '%s&thinsp;/&thinsp;%s' % (sp(g[0]), sp(g[1]))
        out.append('<i class="pg" aria-hidden="true">%s</i>' % label)
    cw = w - pad[1] - pad[3] - r['border'][1] - r['border'][3]
    ch = h - pad[0] - pad[2] - r['border'][0] - r['border'][2]
    out.append('<i class="ps" aria-hidden="true">%g &times; %g</i>'
               % (round(cw, 2), round(ch, 2)))
    return ''.join(out)


def asset(r, ident):
    """The icon as a file. Figma's dev mode hands over an SVG from its assets panel
    and there is no reason a static sheet cannot: the glyph is already in the page,
    so the download is built from the sprite in the browser rather than fetched.

    Exported with currentColor intact. These are design-system glyphs whose whole
    point is taking the ink of what they sit in, and baking one hex into the file
    would hand over a black icon that has to be edited before use. The colour it
    resolves to here is on the Ink row above."""
    i = r.get('icon')
    if not i:
        return ''
    src = i['svg']
    name = i['id'].replace('icon-', '') + '.svg'
    note = ''
    if (i['w'], i['h']) != (round(i['renderedW']), round(i['renderedH'])):
        note = ('<i>drawn at %g &times; %g here; the file is the glyph\u2019s own '
                '%d &times; %d</i>' % (i['renderedW'], i['renderedH'], i['w'], i['h']))
    return ('<div class="dxsect"><h5>Asset'
            '<span class="dxassetbtns">%s'
            '<button class="dxdl" type="button" data-svg="%s-svg" data-name="%s">'
            'Download SVG</button></span></h5>'
            '<div class="dxasset"><span class="dxassetpv">%s</span>'
            '<span class="dxassetmeta"><b>#%s</b>%s</span></div>'
            '<pre class="dxcode" id="%s-svg">%s</pre></div>'
            % (copy_btn('%s-svg' % ident, 'Copy SVG'), ident, E(name),
               src, E(i['id']), note, ident, E(src)))


def render(r, ident):
    return (meta_row(r) + box_model(r) + specimen(r) +
            text_content(r, ident) + css_block(r, ident) + asset(r, ident))


STYLE = """<style>
/* The deeper half of each panel. Scoped to .dx* so the document's own panel styles
   are untouched, and repeated once per section so each section can be regenerated
   on its own without depending on another one having been emitted first. */
.dxmeta{margin:0 0 10px;font:400 12px/16px var(--mono,ui-monospace,SFMono-Regular,Menlo,monospace);color:#626B78}
.dxmeta i{font-style:normal;color:#7C8593}
.dxbox{margin:0 0 6px;font:400 11px/1 var(--mono,ui-monospace,SFMono-Regular,Menlo,monospace)}
.dxring{position:relative;padding:16px 44px;border:1px dashed #BAC1CB;border-radius:4px}
.dxring>i{position:absolute;top:2px;left:6px;font-style:normal;color:#9AA3B0;font-size:10px}
.dxring>u{position:absolute;text-decoration:none;color:#626B78;white-space:nowrap}
.dxring>u.t{top:3px;left:50%;transform:translateX(-50%)}
.dxring>u.b{bottom:3px;left:50%;transform:translateX(-50%)}
.dxring>u.l{left:2px;width:40px;text-align:center;top:50%;transform:translateY(-50%)}
.dxring>u.r{right:2px;width:40px;text-align:center;top:50%;transform:translateY(-50%)}
.dxm{background:#FDF3E7}.dxb{background:#EEF2FC}.dxp{background:#EAF6EE}
.dxcontent{padding:14px 8px;border-radius:2px;background:#FFF;border:1px solid #D5DAE0;text-align:center;color:#21262D}
.dxnote{margin:0 0 14px;font:400 11px/16px var(--mono,ui-monospace,SFMono-Regular,Menlo,monospace);color:#7C8593}
.dxtype{display:flex;align-items:center;gap:12px;margin:0 0 14px;padding:10px 12px;border:1px solid #D5DAE0;border-radius:6px;background:#F6F7F8}
.dxag{color:#21262D}
.dxtypemeta{font:400 11px/16px var(--mono,ui-monospace,SFMono-Regular,Menlo,monospace);color:#626B78}
.dxtypemeta i{display:block;font-style:normal;color:#9AA3B0}
.dxsect{margin:0 0 14px}
.dxsect h5{display:flex;align-items:center;justify-content:space-between;margin:0 0 6px;font:600 11px/16px var(--sans,Inter,system-ui,sans-serif);letter-spacing:.06em;text-transform:uppercase;color:#7C8593}
.dxcopy{border:1px solid #D5DAE0;border-radius:4px;background:#FFF;padding:2px 8px;font:500 11px/16px var(--sans,Inter,system-ui,sans-serif);color:#21262D;cursor:pointer}
.dxcopy:hover{background:#F6F7F8}
.dxcopy[data-done]{border-color:#2A6F42;color:#2A6F42}
.dxcopy-icon{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;color:#626B78}
.dxcopy-icon svg{width:16px;height:16px;display:block}
.dxcopy-icon .ic-check{display:none}
.dxcopy-icon[data-done]{color:#2A6F42}
.dxcopy-icon[data-done] .ic-copy{display:none}
.dxcopy-icon[data-done] .ic-check{display:block}
.dxcode{margin:0;padding:10px 12px;border:1px solid #D5DAE0;border-radius:6px;background:#FFF;overflow-x:auto;white-space:pre;font:400 11px/18px var(--mono,ui-monospace,SFMono-Regular,Menlo,monospace);color:#343A42}
.dxtext{margin:0;padding:8px 10px;border-left:2px solid #D5DAE0;font:400 12px/18px var(--sans,Inter,system-ui,sans-serif);color:#21262D}

/* Spacing annotations on the design, shown while a region is hovered, focused or
   pinned. pointer-events stay off so they never eat the hover that reveals them. */
.ispot{container-type:size}
.ispot>i{position:absolute;display:none;pointer-events:none;z-index:3;
  font:500 10px/14px var(--mono,ui-monospace,SFMono-Regular,Menlo,monospace);
  padding:0 4px;border-radius:3px;white-space:nowrap}

/* Each pill is revealed only once the hotspot it lives in is big enough on screen
   to hold it. The guard has to be a container query and cannot be a number baked
   in when the section is generated, because the two things are measured in
   different units: a pill is a fixed 10/14 whatever the stage does, while the
   hotspot is a percentage of a stage that is about 300px wide. A 480px panel is
   drawn at 0.62 of life size and a 1440px page at 0.21, so the header, 64px in
   CSS, is 40px tall in one section and 13px in another. Pills sized for the first
   overflowed their hotspot in the second, collided with each other, and, on a
   region at the edge of the frame, were clipped away by `.istage`, which is
   `overflow: hidden`. The size pill was the worst of them: it sits above the
   centre, so on a short region it climbed out through the top.
   The thresholds are what each pill needs to clear its neighbours: 34 so the top
   and bottom pills do not meet, 56 so the gap pill clears both, and 90 so the size
   pill clears the top one, since it reaches 26px above the centre line. The width
   is 88 since the pills name tokens: "sp 3" either side is about 30px a pill. */
@container (min-width: 88px) and (min-height: 34px) {
  .ispot:hover>.pp,.ispot:focus-visible>.pp,.ispot[aria-pressed="true"]>.pp{display:block}
}
@container (min-width: 88px) and (min-height: 56px) {
  .ispot:hover>.pg,.ispot:focus-visible>.pg,.ispot[aria-pressed="true"]>.pg{display:block}
}
@container (min-width: 96px) and (min-height: 90px) {
  .ispot:hover>.ps,.ispot:focus-visible>.ps,.ispot[aria-pressed="true"]>.ps{display:block}
}

/* Padding as a hatched area, the way dev mode draws it. Under the number pills and
   over the photo, so a pill is never read through stripes. The stripes are the same
   blue as the padding pills, at an alpha that leaves the pixels underneath legible:
   the point is to show which band is padding, not to hide what the padding is
   around. The gap is hatched too now, in magenta rather than blue so the two kinds
   of space read apart: each band sits between the two children it holds apart, worked
   out from their own measured hotspots rather than guessed, so it lands exactly in the
   gap it names. See .pgu below and gap_bands() in gen-section.py. */
.ispot>u{position:absolute;display:none;pointer-events:none;z-index:2;
  text-decoration:none;
  background-image:repeating-linear-gradient(45deg,
    rgb(32 89 204 / 38%) 0 2px, rgb(32 89 204 / 0) 2px 5px)}
.ispot:hover>u,.ispot:focus-visible>u,.ispot[aria-pressed="true"]>u{display:block}
/* The gap band. Same hatch, magenta not blue, a touch denser so the pink still reads
   over a photo. It is a <u> like the padding bands, so the one hover rule reveals it. */
.ispot>u.pgu{background-image:repeating-linear-gradient(45deg,
    rgb(194 21 138 / 44%) 0 2px, rgb(194 21 138 / 0) 2px 5px)}
.pp{background:#2059CC;color:#fff}
.pp-t{top:1px;left:50%;transform:translateX(-50%)}
.pp-b{bottom:1px;left:50%;transform:translateX(-50%)}
.pp-l{left:1px;top:50%;transform:translateY(-50%)}
.pp-r{right:1px;top:50%;transform:translateY(-50%)}
.pg{background:#C2158A;color:#fff;left:50%;top:50%;transform:translate(-50%,-50%)}
.ps{background:#21262D;color:#fff;left:50%;bottom:calc(50% + 12px);transform:translateX(-50%)}

.dxassetbtns{display:flex;align-items:center;gap:6px}
.dxdl{border:1px solid #2059CC;border-radius:4px;background:#fff;padding:2px 8px;
  font:500 11px/16px var(--sans,Inter,system-ui,sans-serif);color:#2059CC;cursor:pointer}
.dxdl:hover{background:#EFF4FF}
.dxdl[data-done]{border-color:#2A6F42;color:#2A6F42}
.dxasset{display:flex;align-items:center;gap:12px;margin:0 0 8px;padding:10px 12px;
  border:1px solid #D5DAE0;border-radius:6px;background:#F6F7F8}
.dxassetpv{display:flex;align-items:center;justify-content:center;width:40px;height:40px;
  flex:none;border-radius:4px;background:#fff;border:1px solid #D5DAE0;color:#21262D}
.dxassetpv svg{width:24px;height:24px}
.dxassetmeta{font:400 11px/16px var(--mono,ui-monospace,SFMono-Regular,Menlo,monospace);color:#626B78}
.dxassetmeta b{display:block;font-weight:500;color:#21262D}
.dxassetmeta i{font-style:normal;color:#9AA3B0}
</style>"""

SCRIPT = """<script>
/* Copy buttons for the CSS blocks. Delegated, so it covers every panel including
   the ones still hidden. Each section carries its own copy of this so the sections
   stay independently regenerable, hence the guard: without it ten sections mean ten
   listeners and one click copies ten times. The async clipboard API needs a user gesture and a secure
   context and quietly rejects without either, so a textarea and execCommand is the
   fallback rather than the exception: whichever path succeeds, the button says so,
   and if both fail the text is left selected to be copied by hand. */
if (!window.__dxCopyBound) {
window.__dxCopyBound = 1;
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('.dxcopy');
  if (!b) return;
  var pre = document.getElementById(b.getAttribute('data-copy'));
  if (!pre) return;
  var txt = pre.textContent;

  var icon = b.classList.contains('dxcopy-icon');
  function flag(label) {
    b.setAttribute('data-done', '1');
    if (!icon) b.textContent = label;
    setTimeout(function () {
      b.removeAttribute('data-done');
      if (!icon) b.textContent = 'Copy';
    }, 1600);
  }

  function legacy() {
    var ta = document.createElement('textarea');
    ta.value = txt;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:-9999px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    if (ok) { flag('Copied'); return; }
    var sel = window.getSelection();
    var rg = document.createRange();
    rg.selectNodeContents(pre);
    sel.removeAllRanges();
    sel.addRange(rg);
    flag('Selected');
  }

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(function () { flag('Copied'); }, legacy);
  } else {
    legacy();
  }
});
}

/* Download an icon as a file. The SVG source is already in the page, so this makes
   a Blob from it rather than fetching anything. Guarded like the copy handler so ten
   sections do not mean ten listeners and one click ten downloads. */
if (!window.__dxDlBound) {
window.__dxDlBound = 1;
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('.dxdl');
  if (!b) return;
  var pre = document.getElementById(b.getAttribute('data-svg'));
  if (!pre) return;
  var blob = new Blob([pre.textContent], { type: 'image/svg+xml;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = b.getAttribute('data-name') || 'icon.svg';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  b.setAttribute('data-done', '1');
  b.textContent = 'Saved';
  setTimeout(function () { b.removeAttribute('data-done'); b.textContent = 'Download SVG'; }, 1600);
});
}
</script>"""

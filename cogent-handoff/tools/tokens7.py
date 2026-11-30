"""Vallejo 7.0 token names for measured values, shared by the spec rows and the
copyable CSS so the two can never name the same pixel differently.

Everything is read from tokens.json. Colours resolve by role, not by hex alone:
#21262D is text-primary as ink, bg-inverse as a ground and icon-default on a
glyph, and a spec row that called a ground "text-primary" would be pointing a
developer at the wrong token. A hex with no semantic for its role falls back to
its 7.0 primitive, and one with no 7.0 primitive at all says where it comes from.

The shelf's own CSS still says --gray-* where 7.0 says --neutral-*: it redeclares
7.0's hexes under 1.2's names (see CLAUDE.md). The handoff names the 7.0 tokens,
since that is the system a developer building this for real will be holding."""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
T = json.load(open(HERE + '/tokens.json'))
PRIM = T['primitives']                     # '#21262D' -> 'neutral-900'
ROLES = T['roles']                         # role -> {'#21262D': 'text-primary'}
FOREIGN = T['foreign']                     # hex -> note, for values 7.0 lacks
RADII = {int(k): v for k, v in T['radii'].items()}
SHADOWS = T['shadows']
TYPE = T['type']


def colour(h, role):
    """(display, css var or None) for a hex in a role: ink, ground or border."""
    if not h:
        return None, None
    h = h.upper()
    sem = ROLES.get(role, {}).get(h)
    prim = PRIM.get(h)
    if sem and prim:
        return '%s &middot; %s' % (sem, prim), sem
    if prim:
        return prim, prim
    return FOREIGN.get(h), None


def space(px):
    """sp N, where N is px / 4 (a half step reads sp 1.5). Figma's variable is
    spacing/N; in CSS it is calc(var(--spacing) * N)."""
    if px < 0 or px % 2:
        return None
    return 'sp %g' % (px / 4)


def space_css(px):
    if px == 0:
        return '0'
    if not space(abs(px)):
        return '%gpx' % px
    return 'calc(var(--spacing) * %g)' % (px / 4)


def radius(px):
    return RADII.get(int(px))


def _norm_shadow(css):
    return re.sub(r'\s+', ' ', css.strip())


def shadow(css):
    """(display, css var or None)."""
    hit = SHADOWS.get(_norm_shadow(css or ''))
    if not hit:
        return None, None
    return hit['name'], hit.get('var')


def type_style(size, lh, weight, tracking, family):
    """Names the 7.0 text style a run of text is set in. Exact first; then the
    style whose size, weight and family match with the leading overridden, which
    is what a button does when its box sets the height and line-height is 1; then
    the honest answer, which is that the shelf set it off the scale on purpose."""
    mono = 'mono' in (family or '').lower()
    weight = int(weight)
    cands = [s for s in TYPE['styles'] if s['mono'] == mono
             and s['size'] == size and s['weight'] == weight]
    em = round((tracking or 0) / size, 3) if size else 0
    for s in cands:
        if s['lh'] == lh and abs(s['em'] - em) < 0.002:
            return s['name'], None
    for s in cands:
        if abs(s['em'] - em) < 0.002:
            return s['name'], 'leading %d, set by the box' % lh
    note = TYPE['offscale'].get('%d/%d/%d' % (size, lh, weight))
    return None, note or 'off the 7.0 scale'

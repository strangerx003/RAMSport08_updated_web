"""Accent marks and precomposed accented letters for Antares Grotesk.

Marks are drawn centred on x = 0 with their (above) baseline at y = 0 so a
composite only has to translate them over the base letter.  Below-baseline
marks (cedilla, ogonek, comma accent) are drawn hanging from y = 0.
"""
from __future__ import annotations

import copy
import math

from geom import Path, Nib, stroke
import glyphs as G
from glyphs import CAP, XH, ASC, DESC, OV, Design, Glyph
from markdata import MARKS


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------

def _mark_design(d: Design) -> Design:
    md = copy.copy(d)
    md.T = d.T * 0.70
    md.H = d.H * 0.70
    md.nib = Nib(md.T / 2.0, md.H / 2.0)
    return md


def _tr(subs, dx, dy):
    out = []
    for start, segs in subs:
        s2 = (start[0] + dx, start[1] + dy)
        ns = []
        for s in segs:
            if s[0] == "L":
                p = s[1]
                ns.append(("L", (p[0] + dx, p[1] + dy)))
            else:
                c1, c2, p = s[1], s[2], s[3]
                ns.append(("C",
                           (c1[0] + dx, c1[1] + dy),
                           (c2[0] + dx, c2[1] + dy),
                           (p[0] + dx, p[1] + dy)))
        out.append((s2, ns))
    return out


def _scale(subs, sx, sy):
    out = []
    for start, segs in subs:
        s2 = (start[0] * sx, start[1] * sy)
        ns = []
        for s in segs:
            if s[0] == "L":
                p = s[1]
                ns.append(("L", (p[0] * sx, p[1] * sy)))
            else:
                c1, c2, p = s[1], s[2], s[3]
                ns.append(("C",
                           (c1[0] * sx, c1[1] * sy),
                           (c2[0] * sx, c2[1] * sy),
                           (p[0] * sx, p[1] * sy)))
        out.append((s2, ns))
    return out


def _shear(subs, t):
    """Horizontal shear x' = x + t*y, used to preview the italic tilt."""
    out = []
    for start, segs in subs:
        s2 = (start[0] + t * start[1], start[1])
        ns = []
        for s in segs:
            if s[0] == "L":
                p = s[1]
                ns.append(("L", (p[0] + t * p[1], p[1])))
            else:
                c1, c2, p = s[1], s[2], s[3]
                ns.append(("C",
                           (c1[0] + t * c1[1], c1[1]),
                           (c2[0] + t * c2[1], c2[1]),
                           (p[0] + t * p[1], p[1])))
        out.append((s2, ns))
    return out


def _bbox(subs):
    """Exact curve bounds of a segment list."""
    from fontTools.pens.boundsPen import BoundsPen
    bp = BoundsPen(None)
    for start, segs in subs:
        bp.moveTo(start)
        for s in segs:
            if s[0] == "L":
                bp.lineTo(s[1])
            else:
                bp.curveTo(s[1], s[2], s[3])
        bp.closePath()
    return bp.bounds or (0.0, 0.0, 0.0, 0.0)


def _fit_box(subs, box, mt):
    """Scale a base letter's ink to a measured box, solving the pre-shear
    width when the style is oblique."""
    cur = _bbox(_shear(subs, mt) if mt else subs)
    w = cur[2] - cur[0]
    h = cur[3] - cur[1]
    if w <= 0.01 or h <= 0.01:
        return subs
    sx = (box[2] - box[0]) / w
    sy = (box[3] - box[1]) / h
    if not (0.60 <= sx <= 1.75 and 0.60 <= sy <= 1.75):
        return subs
    for _ in range(4):
        t = _scale(subs, sx, sy)
        if mt:
            t = _shear(t, mt)
        bb = _bbox(t)
        ww = bb[2] - bb[0]
        if ww <= 0.01:
            break
        sx *= (box[2] - box[0]) / ww
    return _scale(subs, sx, sy)


def _extra(design, width, fn):
    g = Glyph(design, "_x", width)
    g.width = width
    fn(g)
    return g.finalize()[1]


def _build_base(design, base, dotless=False):
    import build as B
    if dotless and base == "i":
        w, _ = B.solve_ink(design, "i", design.slant > 0)
        g = Glyph(design, "i", 225)
        g.width = w
        g.stem(w / 2.0, 0, XH)
        return g.finalize()
    if dotless and base == "j":
        w, _ = B.solve_ink(design, "j", design.slant > 0)
        g = Glyph(design, "j", 225)
        g.width = w
        x = w - design.margin - design.nib.a
        p = Path().move(x, XH)
        p.line(x, -108)
        p.arc(x - 88, -108, 88, 88, 0, -96)
        g.add_path(p, cap1=90)
        return g.finalize()
    return B.solve_ink(design, base, design.slant > 0)


def _drawn_width(design, name):
    """Same drawing width build_glyph would use, so dotless bases sit on the
    same pre-anchor origin as the dotted letter."""
    if name in G.INK:
        grow = 1.0 + G.INK_SLOPE.get(name, design.ink_slope) * design.b
        w = G.INK[name] * grow + 2.0 * design.margin
    else:
        base = G.TABLE[name][0]
        w = design.w(base)
    return w + design.width_extra.get(name, 0.0)


# --------------------------------------------------------------------------
# accent marks (centred on x = 0)
# --------------------------------------------------------------------------

def m_acute(g):
    # Solid 45-degree wedge, matching the reference's tapered slash.
    g.quad([(-134.5, 0), (-19.3, 0), (134.5, 128.9), (-5.6, 128.9)])


def m_grave(g):
    g.quad([(9.5, 0), (134.5, 0), (5.6, 128.9), (-134.5, 128.9)])


def m_circumflex(g):
    g.quad([(-188.75, 0), (-80.35, 0), (0.25, 76.6), (80.35, 0),
            (188.75, 0), (55.95, 128.9), (-56.35, 128.9)])


def m_caron(g):
    g.quad([(-188.75, 128.9), (-56.35, 0), (55.95, 0), (188.75, 128.9),
            (80.35, 128.9), (0.25, 52.7), (-80.35, 128.9)])


def m_tilde(g):
    p = Path().move(-177.0, 0)
    p.line(-105.2, 0)
    p.curve(-102.8, 34.6, -94.0, 49.3, -64.7, 49.3)
    p.curve(-27.6, 49.3, 12.9, 0, 81.3, 0)
    p.curve(139.4, 0, 173.1, 52.2, 177.0, 128.9)
    p.line(105.2, 128.9)
    p.curve(103.3, 95.2, 94.0, 80.0, 65.2, 80.0)
    p.curve(27.6, 80.0, -13.4, 128.9, -81.3, 128.9)
    p.curve(-139.9, 128.9, -173.1, 77.1, -177.0, 0)
    p.close()
    g.fillpath(p)


def m_macron(g):
    g.rect(-150.15, 0, 150.15, 69.9)


def m_diaeresis(g):
    g.rect(-168.7, 0, -66.7, 114.8)
    g.rect(67.1, 0, 168.7, 114.8)


def m_ring(g):
    # Outer 224.1 x 215.8 with the reference's lighter ring stroke.
    g.ring(-112.05, 112.05, 0, 215.8, 27.8, 24.9)


def m_dotaccent(g):
    g.rect(-51.0, 0, 51.0, 114.8)


def m_breve(g):
    p = Path().move(0, 0)
    p.curve(83.45, 0, 137.65, 43, 150.35, 130.9)
    p.line(72.65, 130.9)
    p.curve(68.75, 88.9, 42.45, 64.9, 0.0, 64.9)
    p.curve(-42.55, 64.9, -68.45, 88.9, -72.35, 130.9)
    p.line(-149.95, 130.9)
    p.curve(-137.25, 43, -83.55, 0, 0, 0)
    p.close()
    g.fillpath(p)


def m_hungarumlaut(g):
    g.quad([(-253.65, 0), (-138.45, 0), (15.35, 128.9), (-124.75, 128.9)])
    g.quad([(-15.35, 0), (99.35, 0), (253.65, 128.9), (113.55, 128.9)])


def m_cedilla(g):
    p = Path().move(-7.35, 0)
    p.curve(55.15, 29.8, 102.55, 59.6, 102.55, 82.5)
    p.curve(102.55, 127.4, 64.95, 148.4, 25.85, 148.4)
    p.curve(16.05, 148.4, 5.35, 147.5, -3.95, 145.5)
    p.line(46.85, 223.6)
    p.line(-3.95, 223.6)
    p.line(-71.85, 118.2)
    p.line(-42.05, 96.2)
    p.curve(-30.75, 103.5, -16.65, 107.4, -3.45, 107.4)
    p.curve(17.05, 107.4, 33.65, 98.6, 33.65, 79.1)
    p.curve(33.65, 59.6, 14.15, 50.3, -13.25, 50.3)
    p.curve(-41.05, 50.3, -61.55, 58.6, -79.65, 68.4)
    p.line(-102.55, 22.5)
    p.curve(-74.25, 7.8, -42.05, 0, -7.35, 0)
    p.close()
    g.fillpath(p)


def m_ogonek(g):
    p = Path().move(-34.45, 192.9)
    p.curve(-77.85, 170.4, -102.75, 132.8, -102.75, 94.3)
    p.curve(-102.75, 37.1, -55.85, 0, 12.45, 0)
    p.curve(45.65, 0, 78.85, 9.3, 102.75, 24.4)
    p.line(76.45, 84.5)
    p.curve(62.25, 77.2, 46.15, 74.7, 36.85, 74.7)
    p.curve(9.05, 74.7, -12.45, 89.9, -12.45, 116.7)
    p.curve(-12.45, 148.9, 10.05, 173.8, 38.35, 192.9)
    p.close()
    g.fillpath(p)


def m_commaaccent(g):
    # A slanted wedge: the flat comma the family uses below G, K, L, N, R, S
    # and T.  Sized so the measured per-composite fit scales it only slightly.
    g.quad([(0.0, 0.0), (99.6, 0.0), (205.0, 128.9), (91.3, 128.9)])


ACCENTS = {
    "acute": m_acute,
    "grave": m_grave,
    "circumflex": m_circumflex,
    "caron": m_caron,
    "tilde": m_tilde,
    "macron": m_macron,
    "dieresis": m_diaeresis,
    "ring": m_ring,
    "dotaccent": m_dotaccent,
    "breve": m_breve,
    "hungarumlaut": m_hungarumlaut,
    "cedilla": m_cedilla,
    "ogonek": m_ogonek,
    "commaaccent": m_commaaccent,
}

BELOW = {"cedilla", "ogonek", "commaaccent"}


# --------------------------------------------------------------------------
# composite letters
# --------------------------------------------------------------------------

COMPOSITES = {}


def _add(name, base, acc):
    COMPOSITES[name] = (base, acc)


for _b, _a in [
    ("A", "grave"), ("E", "grave"), ("I", "grave"), ("O", "grave"), ("U", "grave"),
    ("a", "grave"), ("e", "grave"), ("i", "grave"), ("o", "grave"), ("u", "grave"),
    ("A", "acute"), ("E", "acute"), ("I", "acute"), ("O", "acute"), ("U", "acute"),
    ("Y", "acute"), ("a", "acute"), ("e", "acute"), ("i", "acute"), ("o", "acute"),
    ("u", "acute"), ("y", "acute"), ("L", "acute"), ("l", "acute"), ("R", "acute"),
    ("r", "acute"), ("S", "acute"), ("s", "acute"), ("Z", "acute"), ("z", "acute"),
    ("C", "acute"), ("c", "acute"), ("N", "acute"), ("n", "acute"),
    ("A", "circumflex"), ("E", "circumflex"), ("I", "circumflex"),
    ("O", "circumflex"), ("U", "circumflex"), ("a", "circumflex"),
    ("e", "circumflex"), ("i", "circumflex"), ("o", "circumflex"), ("u", "circumflex"),
    ("C", "circumflex"), ("c", "circumflex"), ("G", "circumflex"),
    ("g", "circumflex"), ("H", "circumflex"), ("h", "circumflex"),
    ("J", "circumflex"), ("j", "circumflex"), ("S", "circumflex"),
    ("s", "circumflex"), ("W", "circumflex"), ("w", "circumflex"),
    ("Y", "circumflex"), ("y", "circumflex"),
    ("I", "tilde"), ("i", "tilde"), ("U", "tilde"), ("u", "tilde"),
    ("U", "ring"), ("u", "ring"), ("E", "dotaccent"), ("e", "dotaccent"),
    ("Y", "dieresis"), ("L", "caron"), ("l", "caron"),
    ("A", "tilde"), ("N", "tilde"), ("O", "tilde"), ("a", "tilde"),
    ("n", "tilde"), ("o", "tilde"),
    ("A", "dieresis"), ("E", "dieresis"), ("I", "dieresis"), ("O", "dieresis"),
    ("U", "dieresis"), ("a", "dieresis"), ("e", "dieresis"), ("i", "dieresis"),
    ("o", "dieresis"), ("u", "dieresis"), ("y", "dieresis"),
    ("A", "ring"), ("a", "ring"),
    ("C", "cedilla"), ("c", "cedilla"), ("S", "cedilla"), ("s", "cedilla"),
    ("T", "cedilla"), ("t", "cedilla"),
    ("C", "caron"), ("c", "caron"), ("D", "caron"), ("d", "caron"),
    ("E", "caron"), ("e", "caron"), ("N", "caron"), ("n", "caron"),
    ("R", "caron"), ("r", "caron"), ("S", "caron"), ("s", "caron"),
    ("T", "caron"), ("t", "caron"), ("Z", "caron"), ("z", "caron"),
    ("A", "breve"), ("a", "breve"), ("E", "breve"), ("e", "breve"),
    ("G", "breve"), ("g", "breve"), ("I", "breve"), ("i", "breve"),
    ("O", "breve"), ("o", "breve"), ("U", "breve"), ("u", "breve"),
    ("A", "ogonek"), ("a", "ogonek"), ("E", "ogonek"), ("e", "ogonek"),
    ("I", "ogonek"), ("i", "ogonek"), ("U", "ogonek"), ("u", "ogonek"),
    ("Z", "dotaccent"), ("z", "dotaccent"), ("I", "dotaccent"),
    ("C", "dotaccent"), ("c", "dotaccent"), ("G", "dotaccent"), ("g", "dotaccent"),
    ("A", "macron"), ("a", "macron"), ("E", "macron"), ("e", "macron"),
    ("I", "macron"), ("i", "macron"), ("O", "macron"), ("o", "macron"),
    ("U", "macron"), ("u", "macron"),
    ("O", "hungarumlaut"), ("o", "hungarumlaut"),
    ("U", "hungarumlaut"), ("u", "hungarumlaut"),
    ("G", "commaaccent"), ("g", "commaaccent"), ("K", "commaaccent"),
    ("k", "commaaccent"), ("L", "commaaccent"), ("l", "commaaccent"),
    ("N", "commaaccent"), ("n", "commaaccent"), ("R", "commaaccent"),
    ("r", "commaaccent"), ("S", "commaaccent"), ("s", "commaaccent"),
    ("T", "commaaccent"), ("t", "commaaccent"),
]:
    _add(_b + _a, _b, _a)

# extra names that do not follow the base+Accent pattern
_add("Idotaccent", "I", "dotaccent")
_add("Scedilla", "S", "cedilla")
_add("scedilla", "s", "cedilla")
_add("Tcedilla", "T", "cedilla")
_add("tcedilla", "t", "cedilla")


def _tall(base):
    return base in "bdfhklt"


def _accent_bottom(base):
    if base in G.UPPER:
        return CAP + 34.0
    if _tall(base):
        return ASC + 8.0
    return XH + 34.0


# ---- special / ligature letters -----------------------------------------

def _combine(design, a, b, target):
    wa, sa = G.build_glyph(design, a)
    wb, sb = G.build_glyph(design, b)
    abb = _bbox(sa)
    ebb = _bbox(sb)
    dx = target - (ebb[2] - abb[0])
    sb = _tr(sb, dx, 0.0)
    return dx + wb, sa + sb


def _oe(design, upper):
    base = "O" if upper else "o"
    eb = "E" if upper else "e"
    wb, bs = G.build_glyph(design, base)
    we, es = G.build_glyph(design, eb)
    bb = _bbox(bs)
    ebb = _bbox(es)
    # The E's stem sits on the bowl's right stroke, closing the counter, as in
    # a drawn OE ligature.
    eleft = bb[2] - (111.5 if upper else 67.1)
    dx = eleft - ebb[0]
    return dx + we, bs + _tr(es, dx, 0.0)


def _lslash(design, upper):
    w, subs = G.build_glyph(design, "L" if upper else "l")
    if upper:
        band = [(34.2, 233.4), (34.2, 329.1), (415.0, 455.6), (415.0, 550.8)]
    else:
        band = [(22.5, 246.6), (22.5, 341.8), (324.7, 518.6), (324.7, 422.9)]
    extra = _extra(design, w, lambda g: g.quad(band))
    return w, subs + extra


def _oslash(design, base, cap):
    w, subs = G.build_glyph(design, base)
    bb = _bbox(subs)
    if cap:
        # Centre line of the reference stroke, with perpendicular caps, plus
        # the O's own leftward offset.
        p0, p1 = (148.9, -61.75), (678.45, 802.95)
        thickness = design.T * 0.845
        dx = bb[0] - 42.5
    else:
        p0, p1 = (117.2, -49.35), (483.4, 576.15)
        thickness = design.T * 0.778
        dx = bb[0] - 36.6
    p = Path().move(p0[0] + dx, p0[1]).line(p1[0] + dx, p1[1])

    def draw(g):
        g.contours += stroke(p, Nib(thickness / 2.0, thickness / 2.0), None, None)

    return w, subs + _extra(design, w, draw)


def _strike(design, base, y):
    w, subs = G.build_glyph(design, base)
    extra = _extra(design, w, lambda g: g.bar(
        design.margin - 8, w - design.margin + 8, y))
    return w, subs + extra


def _thorn(design, base):
    w, subs = G.build_glyph(design, base)
    x = design.margin + design.nib.a

    def draw(g):
        if base.isupper():
            g.stem(x, DESC, 0)
        else:
            g.stem(x, XH, ASC)
    return w, subs + _extra(design, w, draw)


def _eng(design):
    w, subs = G.build_glyph(design, "n")
    x = w - design.margin - design.nib.a

    def draw(g):
        p = Path().move(x, 0)
        p.line(x, -95)
        p.curve(x, -150, x - 40, -170, x - 96, -160)
        g.add_path(p, cap1=90)
    return w, subs + _extra(design, w, draw)


def _napostrophe(design):
    w, subs = G.build_glyph(design, "n")
    x = w - design.margin - 20

    def draw(g):
        g.quad([(x - 34, ASC), (x, ASC), (x - 10, ASC - 150), (x - 30, ASC - 150)])
    return w, subs + _extra(design, w, draw)


def _germandbls(design):
    # Long-s stem with the reference's tall double-lobed right side and no
    # descender: the shape reads as a German sharp s, not a long s.
    g = Glyph(design, "germandbls", 600)
    x = design.margin + design.nib.a
    g.stem(x, 0, 620)
    w, subs = g.finalize()
    _, three = G.build_glyph(design, "3")
    bb = _bbox(three)
    sx = 393.0 / (bb[2] - bb[0])
    three = _scale(_tr(three, -bb[0], -bb[1]), sx, 1.02)
    three = _tr(three, x + design.nib.a - 20.0, 0.0)
    return w, subs + three


def _ij(design, lower):
    a, b = ("i", "j") if lower else ("I", "J")
    wa, sa = G.build_glyph(design, a)
    wb, sb = G.build_glyph(design, b)
    dx = wa - design.margin * 0.25
    sb = _tr(sb, dx, 0.0)
    return dx + wb, sa + sb


def _ldot(design, lower):
    w, subs = G.build_glyph(design, "l" if lower else "L")
    if lower:
        box = (241.7, 303.7, 351.1, 428.2)
    else:
        box = (342.8, 321.3, 452.1, 445.8)

    def draw(g):
        g.rect(box[0], box[1], box[2], box[3])
    return w, subs + _extra(design, w, draw)


def _sup(design, base, s=0.60, dy=500.0):
    w, subs = G.build_glyph(design, base)
    subs = _tr(_scale(subs, s, s), 0.0, dy)
    return w * s, subs


# Reference fraction geometry: (numerator left, numerator bottom, slash dx,
# denominator left).  The slash is a parallelogram running the full height.
_FRAC = {
    ("1", "4"): (11.2, 293.9, 0.0, 417.5),
    ("1", "2"): (11.2, 293.9, 0.0, 458.5),
    ("3", "4"): (19.5, 285.2, 150.4, 567.9),
}


def _fraction(design, num, den):
    key = (num, den)
    nleft, nbot, sdx, dleft = _FRAC[key]
    s = 0.60
    _, ns = G.build_glyph(design, num)
    _, ds = G.build_glyph(design, den)
    ns = _scale(ns, s, s)
    ds = _scale(ds, s, s)
    nb, db = _bbox(ns), _bbox(ds)
    ns = _tr(ns, nleft - nb[0], nbot - nb[1])
    ds = _tr(ds, dleft - db[0], -db[1])
    slash = [(74.2 + sdx, 0.0), (162.6 + sdx, 0.0),
             (620.1 + sdx, 734.9), (531.7 + sdx, 734.9)]
    return 820.0 + sdx, ns + ds + [(slash[0], [("L", slash[1]), ("L", slash[2]),
                                                ("L", slash[3]), ("L", slash[0])])]


def _ordinal(design, base):
    w, subs = G.build_glyph(design, base)
    subs = _tr(_scale(subs, 0.60, 0.60), 0.0, 380.0)
    return w * 0.60, subs


def _cond(design, name):
    if name == "AE":
        return _combine(design, "A", "E", 976.6)
    if name == "ae":
        return _combine(design, "a", "e", 916.8)
    if name == "OE":
        return _oe(design, True)
    if name == "oe":
        return _oe(design, False)
    if name == "Oslash":
        return _oslash(design, "O", True)
    if name == "oslash":
        return _oslash(design, "o", False)
    if name == "Dcroat":
        return _strike(design, "D", CAP * 0.52)
    if name == "dcroat":
        return _strike(design, "d", CAP * 0.52)
    if name == "Hbar":
        return _strike(design, "H", CAP * 0.60)
    if name == "hbar":
        return _strike(design, "h", XH * 0.72)
    if name == "Lslash":
        return _lslash(design, True)
    if name == "lslash":
        return _lslash(design, False)
    if name == "Thorn":
        return _thorn(design, "P")
    if name == "thorn":
        return _thorn(design, "p")
    if name == "Eth":
        return _strike(design, "D", CAP * 0.80)
    if name == "eth":
        return _strike(design, "d", CAP * 0.80)
    if name == "Eng":
        return _eng(design)
    if name == "eng":
        return _eng(design)
    if name == "IJ":
        return _ij(design, False)
    if name == "ij":
        return _ij(design, True)
    if name == "napostrophe":
        return _napostrophe(design)
    if name in ("germandbls", "Germandbls"):
        return _germandbls(design)
    if name == "Tbar":
        return _strike(design, "T", CAP * 0.51)
    if name == "tbar":
        return _strike(design, "t", XH * 0.56)
    if name == "Ldot":
        return _ldot(design, False)
    if name == "ldot":
        return _ldot(design, True)
    if name == "onesuperior":
        return _sup(design, "1")
    if name == "twosuperior":
        return _sup(design, "2")
    if name == "threesuperior":
        return _sup(design, "3")
    if name == "onequarter":
        return _fraction(design, "1", "4")
    if name == "onehalf":
        return _fraction(design, "1", "2")
    if name == "threequarters":
        return _fraction(design, "3", "4")
    if name == "ordfeminine":
        return _ordinal(design, "a")
    if name == "ordmasculine":
        return _ordinal(design, "o")
    raise KeyError(name)


SPECIAL = {"AE", "ae", "OE", "oe", "Oslash", "oslash", "Dcroat", "dcroat",
           "Hbar", "hbar", "Lslash", "lslash", "Thorn", "thorn", "Eth", "eth",
           "Eng", "eng", "IJ", "ij", "napostrophe", "germandbls", "Germandbls",
           "Tbar", "tbar", "Ldot", "ldot",
           "onesuperior", "twosuperior", "threesuperior",
           "onequarter", "onehalf", "threequarters",
           "ordfeminine", "ordmasculine"}


# --------------------------------------------------------------------------
# public entry point used by build.py
# --------------------------------------------------------------------------

def _lerp_target(t0, t1, k):
    """Blend a regular and medium accent target; k is 0 at Regular and 1 at
    Medium, continuing linearly into the heavier styles."""
    v = [t0[i] + (t1[i] - t0[i]) * k for i in range(4)]
    b0, b1 = t0[4], t1[4]
    bx = tuple(b0[i] + (b1[i] - b0[i]) * k for i in range(4))
    return (v[0], v[1], v[2], v[3], bx)


def compose_glyph(design, name):
    if name == "grave":
        # U+0060 is a wide, shallow backtick, unlike the small accent used on
        # letters (which is still built from ACCENTS["grave"] below).
        g = Glyph(design, name, 304)
        g.quad([(18, 735), (161, 735), (287, 606), (161, 606)])
        return g.finalize()
    if name in ACCENTS:
        md = _mark_design(design)
        g = Glyph(md, name, 300)
        ACCENTS[name](g)
        w, subs = g.finalize()
        return 300.0, _tr(subs, 150.0, 606.0)
    if name in COMPOSITES:
        base, acc = COMPOSITES[name]
        dotless = base in ("i", "j") and acc not in BELOW
        bw, base_subs = _build_base(design, base, dotless)
        md = _mark_design(design)
        mg = Glyph(md, "_mark", 300)
        ACCENTS[acc](mg)
        _, mark_subs = mg.finalize()
        if not mark_subs:
            return bw, base_subs

        mt = math.tan(math.radians(11.5)) if design.slant else 0.0
        entry = MARKS.get(name)
        if design.slant:
            t0 = entry[2].get("i") if entry else None
            t1 = entry[2].get("mi") if entry else None
        else:
            t0 = entry[2].get("r") if entry else None
            t1 = entry[2].get("m") if entry else None
        target = t0
        if t0 is not None and t1 is not None:
            target = _lerp_target(t0, t1, 3.0 * design.b)

        if target is None:
            # Fallback for the rare reference gaps (Ibreve, ibreve): sit the
            # mark above the letter at its natural size.
            above = acc not in BELOW
            if above:
                dy = (CAP + 84.8) if (base in G.UPPER or _tall(base)) else 606.0
            else:
                dy = 0.0
            mm = _bbox(mark_subs)
            dx = bw / 2.0 - (mm[0] + mm[2]) / 2.0
            return bw, base_subs + _tr(mark_subs, dx, dy)

        tw, th, bottom, off, bxb = target
        mw = _bbox(mark_subs)[2] - _bbox(mark_subs)[0]
        mh = _bbox(mark_subs)[3] - _bbox(mark_subs)[1]
        if mw <= 0 or mh <= 0:
            return bw, base_subs

        # The reference draws its italic composites separately from the plain
        # letters, so the base inside a composite is often a little wider or
        # shifted.  Reproduce that from the measured base box so the accent
        # lands where the reference puts it.
        tgt_box = bxb
        base_subs = _fit_box(base_subs, tgt_box, mt)

        sy = th / mh
        sx = tw / mw
        # The italic tilt widens (or, for some marks, narrows) the accent, so
        # solve the pre-shear width that lands the sheared bbox on target.
        for _ in range(5):
            s = _scale(mark_subs, sx, sy)
            if mt:
                s = _shear(s, mt)
            bb = _bbox(s)
            cur = bb[2] - bb[0]
            if cur <= 0.01:
                break
            sx *= tw / cur
        acc_subs = _scale(mark_subs, sx, sy)
        acc_sh = _shear(acc_subs, mt) if mt else acc_subs
        abb = _bbox(acc_sh)
        base_bb = _bbox(_shear(base_subs, mt) if mt else base_subs)
        cx = (base_bb[0] + base_bb[2]) / 2.0 + off
        dy = bottom - abb[1]
        dx = cx - (abb[0] + abb[2]) / 2.0 - mt * dy
        out = base_subs + _tr(acc_subs, dx, dy)
        if tgt_box is not None:
            bb = _bbox(_shear(base_subs, mt) if mt else base_subs)
            out = _tr(out, tgt_box[0] - bb[0], tgt_box[1] - bb[1])
            if not hasattr(design, "anchored"):
                design.anchored = set()
            design.anchored.add(name)
        return bw, out
    if name in SPECIAL:
        return _cond(design, name)
    raise KeyError(name)

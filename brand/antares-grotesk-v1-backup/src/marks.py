"""Accent marks and precomposed accented letters for Antares Grotesk.

Marks are drawn centred on x = 0 with their (above) baseline at y = 0 so a
composite only has to translate them over the base letter.  Below-baseline
marks (cedilla, ogonek, comma accent) are drawn hanging from y = 0.
"""
from __future__ import annotations

import copy
import math

from geom import Path, Nib
import glyphs as G
from glyphs import CAP, XH, ASC, DESC, OV, Design, Glyph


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


def _extra(design, width, fn):
    g = Glyph(design, "_x", width)
    g.width = width
    fn(g)
    return g.finalize()[1]


def _build_base(design, base, dotless=False):
    if dotless and base == "i":
        g = Glyph(design, "i", 250)
        g.stem(g.width / 2.0, 0, XH)
        return g.finalize()
    if dotless and base == "j":
        g = Glyph(design, "j", 260)
        x = g.width - design.margin - design.nib.a
        p = Path().move(x, XH)
        p.line(x, -108)
        p.arc(x - 88, -108, 88, 88, 0, -96)
        g.add_path(p, cap1=90)
        return g.finalize()
    return G.build_glyph(design, base)


# --------------------------------------------------------------------------
# accent marks (centred on x = 0)
# --------------------------------------------------------------------------

def m_acute(g):
    g.diag((-62, 8), (38, 120))


def m_grave(g):
    g.diag((62, 8), (-38, 120))


def m_circumflex(g):
    g.diag((-78, 6), (0, 116))
    g.diag((78, 6), (0, 116))


def m_caron(g):
    g.diag((-78, 116), (0, 6))
    g.diag((78, 116), (0, 6))


def m_tilde(g):
    p = Path().move(-90, 52)
    p.curve(-58, 116, -18, 116, 4, 80)
    p.curve(26, 46, 60, 46, 90, 104)
    g.add_path(p)


def m_macron(g):
    g.bar(-80, 80, 72)


def m_diaeresis(g):
    g.dot(-44, 80, 25)
    g.dot(44, 80, 25)


def m_ring(g):
    g.oval(-54, 54, 24, 130)


def m_dotaccent(g):
    g.dot(0, 78, 27)


def m_breve(g):
    p = Path().move(-80, 96)
    p.curve(-72, 34, 72, 34, 80, 96)
    g.add_path(p)


def m_hungarumlaut(g):
    g.diag((-88, 12), (-30, 114))
    g.diag((28, 12), (86, 114))


def m_cedilla(g):
    p = Path().move(8, 2)
    p.line(8, -58)
    p.curve(8, -98, -28, -108, -54, -92)
    g.add_path(p)


def m_ogonek(g):
    p = Path().move(34, 2)
    p.curve(34, -52, -8, -84, -46, -100)
    g.add_path(p)


def m_commaaccent(g):
    g.dot(0, -16, 24)
    g.quad([(24, -8), (10, -110), (-12, -110), (-6, -14)])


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

def _combine(design, a, b, overlap=0.42):
    wa, sa = G.build_glyph(design, a)
    wb, sb = G.build_glyph(design, b)
    dx = wa * (1.0 - overlap)
    sb = _tr(sb, dx, 0.0)
    return dx + wb, sa + sb


def _oslash(design, base, cap):
    w, subs = G.build_glyph(design, base)
    top = CAP if cap else XH
    extra = _extra(design, w, lambda g: g.diag(
        (design.margin - 6, -26), (w - design.margin + 6, top + 26)))
    return w, subs + extra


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
    # stem + two bowls + a small tail
    g = Glyph(design, "germandbls", 600)
    w = g.width
    x = design.margin + design.nib.a
    g.stem(x, 0, ASC)
    g.half_bowl(x, 0, XH, w - design.margin)
    p = Path().move(x, 0)
    p.line(x, -70)
    p.curve(x, -120, x - 40, -140, x - 90, -130)
    g.add_path(p, cap1=90)
    return g.finalize()


def _ij(design, lower):
    a, b = ("i", "j") if lower else ("I", "J")
    wa, sa = G.build_glyph(design, a)
    wb, sb = G.build_glyph(design, b)
    dx = wa - design.margin * 0.25
    sb = _tr(sb, dx, 0.0)
    return dx + wb, sa + sb


def _ldot(design, lower):
    w, subs = G.build_glyph(design, "l" if lower else "L")
    cx = w * 0.70
    cy = XH * 0.58 if lower else CAP * 0.60

    def draw(g):
        g.dot(cx, cy, design.T * 0.52)
    return w, subs + _extra(design, w, draw)


def _sup(design, base, s=0.56, dy=318.0):
    w, subs = G.build_glyph(design, base)
    subs = _tr(_scale(subs, s, s), 0.0, dy)
    return w * s, subs


def _fraction(design, num, den):
    s = 0.50
    _, ns = G.build_glyph(design, num)
    _, ds = G.build_glyph(design, den)
    ns = _tr(_scale(ns, s, s), 300.0, 400.0)
    ds = _tr(_scale(ds, s, s), 12.0, 18.0)
    _, ss = G.build_glyph(design, "slash")
    ss = _tr(_scale(ss, 0.62, 0.94), 150.0, 0.0)
    return 620.0, ns + ds + ss


def _ordinal(design, base):
    w, subs = G.build_glyph(design, base)
    subs = _tr(_scale(subs, 0.60, 0.60), 0.0, 380.0)
    return w * 0.60, subs


def _cond(design, name):
    if name == "AE":
        return _combine(design, "A", "E", 0.46)
    if name == "ae":
        return _combine(design, "a", "e", 0.46)
    if name == "OE":
        return _combine(design, "O", "E", 0.50)
    if name == "oe":
        return _combine(design, "o", "e", 0.50)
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
        return _strike(design, "L", CAP * 0.42)
    if name == "lslash":
        return _strike(design, "l", XH * 0.60)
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
        return _strike(design, "T", CAP * 0.56)
    if name == "tbar":
        return _strike(design, "t", CAP * 0.56)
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

def compose_glyph(design, name):
    if name in ACCENTS:
        md = _mark_design(design)
        g = Glyph(md, name, 300)
        ACCENTS[name](g)
        w, subs = g.finalize()
        return 300.0, _tr(subs, 150.0, XH)
    if name in COMPOSITES:
        base, acc = COMPOSITES[name]
        dotless = base in ("i", "j") and acc not in BELOW
        bw, base_subs = _build_base(design, base, dotless)
        md = _mark_design(design)
        mg = Glyph(md, "_mark", 300)
        ACCENTS[acc](mg)
        _, mark_subs = mg.finalize()
        dx = bw / 2.0
        if acc == "ogonek":
            dx = bw * 0.55
        elif acc == "commaaccent":
            dx = bw * 0.55
        dy = 0.0 if acc in BELOW else _accent_bottom(base)
        mark_subs = _scale(mark_subs, 1.15, 1.30)
        mark_subs = _tr(mark_subs, dx, dy)
        return bw, base_subs + mark_subs
    if name in SPECIAL:
        return _cond(design, name)
    raise KeyError(name)

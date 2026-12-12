"""Antares Grotesk -- original glyph designs.

Everything here is drawn from scratch on a 1000 unit em with a consistent
neo-grotesque skeleton: tall x-height, sturdy monoline-ish strokes with a
horizontal/vertical contrast (elliptical nib), flat terminals and a
double-storey a / single-storey g.
"""
from __future__ import annotations

import math

from geom import (Path, Nib, stroke, union_contours, subtract_contours,
                  contours_to_cubics, ensure_direction, signed_area)
from weightdata import ADV_SLOPE, INK_SLOPE

# vertical metrics (font units)
CAP = 735.0
XH = 530.0
ASC = 735.0
DESC = -205.0
OV = 7.0
# Flat-topped lowercase stems sit at the true x-height; round letters and
# arches overshoot it by about five units, so they keep using XH.
XFLAT = 521.0
# Round overshoot measured from the reference (cap/x-height to curve top).
ROV = 14.0

UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
LOWER = "abcdefghijklmnopqrstuvwxyz"
DIGITS = "0123456789"


# --------------------------------------------------------------------------
# design + glyph builder
# --------------------------------------------------------------------------

class Design:
    def __init__(self, weight=400):
        b = (weight - 400.0) / 300.0           # 0 regular .. 1 bold
        self.weight = weight
        self.b = b
        self.T = 102.0 + 72.6 * b              # vertical stem
        self.H = self.T * 0.80                 # horizontal bar
        self.nib = Nib(self.T / 2.0, self.H / 2.0)
        self.margin = 44.0 - 12.0 * b
        self.slant = 0.0
        # As the family gets heavier the reference family widens its ink
        # (counters stay open) and its sidebearings tighten slightly while the
        # advances grow.  These factors reproduce that progression.
        self.ink_scale = 1.0 + 0.125 * b
        self.adv_scale = 1.0 + 0.084 * b
        self.lsb_scale = 1.0 - 0.170 * b
        # Fallback growth per unit of b for glyphs with no measured slope.
        self.ink_slope = 0.125
        self.adv_slope = 0.084
        # Per-glyph width corrections, solved at build time so the ink width
        # matches the reference at every weight.
        self.width_extra = {}
        self.italic = False

    def w(self, base):
        return base * (1.0 + 0.032 * self.b)


class Glyph:
    def __init__(self, d: Design, name, base_width):
        self.d = d
        self.name = name
        self.width = d.w(base_width)
        self.contours = []

    # ------------------------------------------------------------------
    # primitives
    # ------------------------------------------------------------------
    def add_path(self, p: Path, cap0=None, cap1=None):
        self.contours += stroke(p, self.d.nib, cap0, cap1)

    def stem(self, x, y0, y1, cap0=None, cap1=None):
        p = Path().move(x, y0).line(x, y1)
        self.add_path(p, cap0, cap1)

    def bar(self, x0, x1, ymid, cap0=None, cap1=None):
        p = Path().move(x0, ymid).line(x1, ymid)
        self.add_path(p, cap0, cap1)

    def bar_out(self, x0, x1, ybottom):
        """Horizontal bar whose bottom edge sits at ybottom."""
        self.bar(x0, x1, ybottom + self.d.H / 2.0)

    def bar_top(self, x0, x1, ytop):
        """Horizontal bar whose top edge sits at ytop."""
        self.bar(x0, x1, ytop - self.d.H / 2.0)

    def diag(self, p0, p1, cap0=None, cap1=None):
        self.add_path(Path().move(*p0).line(*p1), cap0, cap1)

    def oval(self, x0, x1, y0, y1):
        """Stroked elliptical ring, outer box x0..x1 / y0..y1."""
        d = self.d
        cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
        rx = (x1 - x0) / 2.0 - d.nib.a
        ry = (y1 - y0) / 2.0 - d.nib.b
        p = Path().move(cx, cy + ry)
        p.arc(cx, cy, rx, ry, 90, 450)
        p.close()
        self.add_path(p)

    def arc_ring(self, x0, x1, y0, y1, a0, a1, cap0=90, cap1=90):
        d = self.d
        cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
        rx = (x1 - x0) / 2.0 - d.nib.a
        ry = (y1 - y0) / 2.0 - d.nib.b
        p = Path().move(cx + rx * math.cos(math.radians(a0)),
                        cy + ry * math.sin(math.radians(a0)))
        p.arc(cx, cy, rx, ry, a0, a1)
        self.add_path(p, cap0, cap1)

    def half_bowl(self, x_stem, y0, y1, x_reach, cap0=None, cap1=None):
        """Stroked half ellipse whose flat side sits on the stem."""
        d = self.d
        sy0, sy1 = y0 + d.nib.b, y1 - d.nib.b
        cy = (sy0 + sy1) / 2.0
        ry = (sy1 - sy0) / 2.0
        rx = abs(x_reach - x_stem) - d.nib.a
        sign = 1.0 if x_reach > x_stem else -1.0
        p = Path().move(x_stem, sy0)
        # start at the bottom (-90 deg); sweep 180 deg toward the reach side
        p.arc(x_stem, cy, rx, ry, -90, -90 + 180 * sign)
        self.add_path(p, cap0, cap1)

    def soft_bowl(self, x_stem, y0, y1, x_right, r=None):
        """Rounded-corner bowl (B, D, P, R) open on the stem side."""
        d = self.d
        sk_r = x_right - d.nib.a
        yb, yt = y0 + d.nib.b, y1 - d.nib.b
        h = yt - yb
        wdt = sk_r - x_stem
        if r is None:
            r = min(h * 0.46, wdt * 0.62)
        r = max(8.0, min(r, h / 2.0 - 1.0, wdt - 1.0))
        p = Path().move(x_stem, yb)
        p.line(sk_r - r, yb)
        p.arc(sk_r - r, yb + r, r, r, -90, 0)
        p.line(sk_r, yt - r)
        p.arc(sk_r - r, yt - r, r, r, 0, 90)
        p.line(x_stem, yt)
        self.add_path(p)

    def dot(self, cx, cy, r):
        p = Path().move(cx, cy + r)
        p.arc(cx, cy, r, r, 90, 450)
        p.close()
        self.contours += _fill(p)

    def fillpath(self, p: Path):
        """Fill a closed path (curves allowed) rather than stroking it."""
        self.contours += _fill(p)

    def ring(self, x0, x1, y0, y1, nx, ny):
        """Stroked ellipse with an independent horizontal/vertical thickness."""
        cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
        rx = (x1 - x0) / 2.0 - nx
        ry = (y1 - y0) / 2.0 - ny
        p = Path().move(cx, cy + ry)
        p.arc(cx, cy, rx, ry, 90, 450)
        p.close()
        self.contours += stroke(p, Nib(nx, ny))

    def quad(self, pts):
        self.contours.append(ensure_direction(list(pts), ccw=True))

    def rect(self, x0, y0, x1, y1):
        self.quad([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])

    def notch(self, x0, y0, x1, y1):
        """Rectangle used to subtract a slice from the finished fill."""
        if not hasattr(self, "cutouts"):
            self.cutouts = []
        self.cutouts.append(
            [(x0, y0), (x1, y0), (x1, y1), (x0, y1)])

    # ------------------------------------------------------------------
    def finalize(self, tol=0.45):
        # Boolean-union all stroke outlines before fitting.  Without this,
        # a stem crossing the *counter* of an oval ring cancels under the
        # non-zero winding rule and leaves a white slash (a, e, g, @, &).
        # Union gives one clean outline per filled region and preserves the
        # intended counters as holes.
        solids = [c for c in self.contours if len(c) >= 3]
        if not solids:
            return self.width, []
        merged = union_contours(solids)
        cuts = getattr(self, "cutouts", None)
        if cuts:
            merged = subtract_contours(merged, cuts)
        out = []
        for c in merged:
            if len(c) >= 3:
                out.extend(contours_to_cubics([c], tol=tol))
        return self.width, out


def _fill(path: Path):
    """Convert a closed cubic path to a sampled polygon contour (ccw)."""
    from geom import sample_path
    sm = sample_path(path)
    pts = [(s.p[0], s.p[1]) for s in sm]
    if len(pts) > 2:
        return [ensure_direction(pts, ccw=True)]
    return []


# --------------------------------------------------------------------------
# shared layout helpers
# --------------------------------------------------------------------------

def stem_x(g, left_outer=True):
    d = g.d
    return d.margin + d.nib.a if left_outer else g.width - d.margin - d.nib.a


# --------------------------------------------------------------------------
# uppercase
# --------------------------------------------------------------------------

def g_A(g):
    d, m, W = g.d, g.d.margin, g.width
    ax, ay = W / 2.0, CAP
    g.diag((m, 0), (ax, ay), cap0=0, cap1=0)
    g.diag((W - m, 0), (ax, ay), cap0=0, cap1=0)
    t = 250.0 / CAP
    xl = m + (ax - m) * t
    xr = W - m - (W - m - ax) * t
    g.bar(xl, xr, 250)


def g_B(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    g.soft_bowl(x, 365, CAP, W - m)
    g.soft_bowl(x, 0, 365, W - m)


def _cut_round(g, m, W, ybot, ytop, aperture_top, aperture_bot):
    """A C/c built as a full ring with a horizontal slice removed on the
    right.  The ellipse is deliberately a little wider than the drawing box
    so the remaining outer corners reach the full ink width, exactly as in
    the reference."""
    d = g.d
    ay = (ytop - ybot) / 2.0
    cy = (ytop + ybot) / 2.0
    # desired right-hand ink edge (drawing box edge)
    xr = W - m
    # outer half-width so that the ellipse at the aperture's upper edge lands
    # on xr; left extreme sits on the left margin
    t = (aperture_top - cy) / ay
    k = math.sqrt(max(0.0, 1.0 - t * t))
    aout = (xr - m) / (1.0 + k)
    cx = m + aout
    g.oval(cx - aout, cx + aout, ybot, ytop)
    g.notch(cx, aperture_bot, cx + aout + 40, aperture_top)


def g_C(g):
    m, W = g.d.margin, g.width
    _cut_round(g, m, W, -14, CAP + ROV, CAP * 0.685, CAP * 0.315)


def g_D(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    g.soft_bowl(x, 0, CAP, W - m, r=CAP * 0.47)


def g_E(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    g.bar_top(x, W - m, CAP)
    g.bar(x, W - m - 8, CAP / 2.0)
    g.bar_out(x, W - m, 0)


def g_F(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    g.bar_top(x, W - m, CAP)
    g.bar(x, W - m - 6, CAP / 2.0 + 4)


def g_G(g):
    d, m, W = g.d, g.d.margin, g.width
    g.arc_ring(m, W - m, -14, CAP + ROV, 34, 322)
    xr = W - m - d.nib.a
    g.bar(W * 0.54, xr, 258)
    g.stem(xr, 258, 440)


def g_H(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xr = m + d.nib.a, W - m - d.nib.a
    g.stem(xl, 0, CAP)
    g.stem(xr, 0, CAP)
    g.bar(xl, xr, CAP / 2.0)


def g_I(g):
    d, W = g.d, g.width
    half = d.nib.a * 1.04
    g.rect(W / 2.0 - half, 0, W / 2.0 + half, CAP)


def g_J(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W - m - d.nib.a
    g.stem(x, 140, ASC, cap1=0)
    # wide shallow hook: skeleton stops one nib-half in from the left margin
    # so the stroked outer edge lands exactly on it
    left = m + d.nib.a
    rx = (x - left) / 2.0
    cy = 168.0
    p = Path().move(x, cy)
    p.arc((x + left) / 2.0, cy, rx, 140, 0, -180)
    g.add_path(p, cap0=None, cap1=None)


K_TOP = 44.5
K_BOT = 32.5
K_WID = 1.16


def g_K(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    # Both arms leave the junction at ~45deg from inside the stem, so their
    # start caps are hidden.  They overshoot the cap and baseline slightly and
    # are then sliced flat, which gives the reference's wide flat facets.
    g.diag((x - 1.5, 286), (x + 527.5, CAP + 80), cap0=None)
    nib0 = d.nib
    d.nib = type(nib0)(nib0.a * K_WID, nib0.b * K_WID)
    try:
        g.diag((x, 460), (x + 540, -80), cap0=None)
    finally:
        d.nib = nib0
    g.notch(200, CAP, 2000, CAP + 200)
    g.notch(200, -200, 2000, 0)


def g_L(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    g.bar_out(x, W - m, 0)


def g_M(g):
    d, m, W = g.d, g.d.margin, g.width
    a, b = d.nib.a, d.nib.b
    ink = W - 2.0 * m
    # Reference outline is a straight polygon: two vertical stems plus a V
    # whose arms merge into the stems and whose apex is cut flat by the
    # baseline.  Reproduce those proportions directly.
    yj = 0.8604 * CAP          # where the outer diagonal meets the stem
    apy = 2.669 * b            # inner apex of the V
    flat = 1.178 * a           # half-width of the flat cut at the baseline
    tl = 2.0 * a + 65.9        # inner top corner of the left diagonal
    g.quad([
        (m, 0), (m + 2 * a, 0), (m + 2 * a, yj),
        (m + ink / 2.0 - flat, 0), (m + ink / 2.0 + flat, 0),
        (m + ink - 2 * a, yj), (m + ink - 2 * a, 0), (m + ink, 0),
        (m + ink, CAP), (m + ink - tl, CAP),
        (m + ink / 2.0, apy),
        (m + tl, CAP), (m, CAP),
    ])


def g_N(g):
    d, m, W = g.d, g.d.margin, g.width
    a = d.nib.a
    ink = W - 2.0 * m
    # A straight polygon again: two vertical stems joined by one diagonal
    # that leaves the top of the left stem and lands in the foot of the right.
    yj = 0.8211 * CAP
    ylow = 0.1786 * CAP
    xb = 2.0 * a + 344.7
    tl = 2.0 * a + 36.6
    g.quad([
        (m, 0), (m + 2 * a, 0), (m + 2 * a, yj),
        (m + xb, 0), (m + ink, 0), (m + ink, CAP),
        (m + ink - 2 * a, CAP), (m + ink - 2 * a, ylow),
        (m + tl, CAP), (m, CAP),
    ])


def g_O(g):
    m, W = g.d.margin, g.width
    g.oval(m, W - m, -14, CAP + ROV)


def g_P(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    g.soft_bowl(x, 372, CAP, W - m)


def g_Q(g):
    d, m, W = g.d, g.d.margin, g.width
    adv = g.adv
    # The reference Q's bowl is narrower than the ink box because the tail
    # reaches out to the right; centre it on the advance instead.
    rxo = (adv - 86.0) / 2.0
    cx = adv / 2.0
    # The reference's round strokes are a shade heavier than the straight
    # stems, so draw the ring with a slightly enlarged pen (outer box is
    # unaffected because the skeleton radius is derived from it).
    nib0 = d.nib
    d.nib = type(nib0)(nib0.a * 1.10, nib0.b * 1.06)
    try:
        g.oval(cx - rxo, cx + rxo, -14, CAP + ROV)
    finally:
        d.nib = nib0
    # tail: a straight lozenge from inside the bowl's lower right out past the
    # baseline, ending in a flat horizontal cut (measured from the reference)
    bx = cx - rxo
    g.quad([(bx + 513.7, 10.7), (bx + 651.3, -110.4),
            (bx + 790.0, -110.4), (bx + 598.6, 57.1)])


def _cubic_poly(p0, c1, c2, p3, n=18):
    """Sample one cubic into n+1 polygon points (inclusive of the end)."""
    out = []
    for i in range(1, n + 1):
        t = i / n
        mt = 1.0 - t
        x = (mt ** 3 * p0[0] + 3 * mt * mt * t * c1[0]
             + 3 * mt * t * t * c2[0] + t ** 3 * p3[0])
        y = (mt ** 3 * p0[1] + 3 * mt * mt * t * c1[1]
             + 3 * mt * t * t * c2[1] + t ** 3 * p3[1])
        out.append((x, y))
    return out


def g_R(g):
    d, m, W = g.d, g.d.margin, g.width
    a, b = d.nib.a, d.nib.b
    ink = W - 2.0 * m
    L, R = m, m + ink
    x1 = L + 2 * a
    yj = 0.4019 * CAP
    # Solid silhouette: stem, the triangular leg, and the bowl shell.  The
    # leg meets the bowl in a sharp concave notch, exactly as in the
    # reference; there is no rounded fillet at that junction.
    rt = (L + 0.6271 * ink, 0.4171 * CAP)
    pr = (L + 0.9145 * ink, 0.7001 * CAP)
    pr2 = (L + 0.9145 * ink, 0.7015 * CAP)
    pt = (L + 0.4444 * ink, CAP)
    outer = [(L, 0.0), (x1, 0.0), (x1, yj),
             (L + 0.4184 * ink, yj), (L + 0.7751 * ink, 0.0), (R, 0.0), rt]
    outer += _cubic_poly(rt, (L + 0.8220 * ink, 0.4544 * CAP),
                         (L + 0.9145 * ink, 0.5568 * CAP), pr)
    outer += [pr2]
    outer += _cubic_poly(pr2, (L + 0.9145 * ink, 0.8842 * CAP),
                         (L + 0.7644 * ink, CAP), pt)
    outer += [pt, (L, CAP)]
    g.quad(outer)
    # Counter (the eye of the bowl) removed from the silhouette.
    yb = 0.5275 * CAP
    yt = 0.8756 * CAP
    cr = L + 0.7192 * ink
    cband = [(x1, yb), (x1, yt), (L + 0.4374 * ink, yt)]
    cband += _cubic_poly((L + 0.4374 * ink, yt),
                         (L + 0.6312 * ink, yt),
                         (cr, 0.8169 * CAP), (cr, 0.7015 * CAP))
    cband += [(cr, 0.7001 * CAP)]
    cband += _cubic_poly((cr, 0.7001 * CAP),
                         (cr, 0.5853 * CAP),
                         (L + 0.6312 * ink, yb), (L + 0.4374 * ink, yb))
    if not hasattr(g, "cutouts"):
        g.cutouts = []
    g.cutouts.append(cband)


def g_S(g):
    d, m, W = g.d, g.d.margin, g.width
    cx = W / 2.0
    rx = (W - 2 * m) / 2.0 - d.nib.a
    wa = 0.50 * CAP                       # waist height
    ry1 = (CAP - d.nib.b - wa) / 2.0 + 7.0      # upper bowl radius
    c1 = wa + ry1
    ry2 = (wa + OV - d.nib.b) / 2.0 + 3.5        # lower bowl radius
    c2 = wa - ry2
    p = Path().move(cx + rx * math.cos(math.radians(38)),
                    c1 + ry1 * math.sin(math.radians(38)))
    p.arc(cx, c1, rx, ry1, 38, 270)
    p.arc(cx, c2, rx, ry2, 90, -142)
    g.add_path(p)


def g_T(g):
    d, m, W = g.d, g.d.margin, g.width
    g.bar_top(m, W - m, CAP)
    g.stem(W / 2.0, 0, CAP - d.H)


def g_U(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xr = m + d.nib.a, W - m - d.nib.a
    g.stem(xl, 150, CAP)
    g.stem(xr, 150, CAP)
    cy = 150.0
    rx = (xr - xl) / 2.0
    ry = cy + ROV - d.nib.b
    p = Path().move(xl, cy)
    p.arc((xl + xr) / 2.0, cy, rx, ry, 180, 360)
    g.add_path(p)


def g_V(g):
    m, W = g.d.margin, g.width
    g.diag((m - 4, CAP), (W / 2.0, 0), cap0=0, cap1=0)
    g.diag((W - m + 4, CAP), (W / 2.0, 0), cap0=0, cap1=0)


def g_W(g):
    m, W = g.d.margin, g.width
    q = W / 4.0
    g.diag((m, CAP), (q, 0), cap0=0, cap1=0)
    g.diag((q, 0), (W / 2.0, CAP - 34), cap0=0, cap1=0)
    g.diag((W / 2.0, CAP - 34), (W - q, 0), cap0=0, cap1=0)
    g.diag((W - q, 0), (W - m, CAP), cap0=0, cap1=0)


def g_X(g):
    d, m, W = g.d, g.d.margin, g.width
    # extend the skeleton past the margins so the flared stroke corners reach
    # the wide ink span of the reference; horizontal cuts keep cap/baseline
    ex = d.nib.a * 0.36
    g.diag((m - ex, CAP), (W - m + ex, 0), cap0=0, cap1=0)
    g.diag((W - m + ex, CAP), (m - ex, 0), cap0=0, cap1=0)


def g_Y(g):
    m, W = g.d.margin, g.width
    g.diag((m - 6, CAP), (W / 2.0, 315), cap0=0)
    g.diag((W - m + 6, CAP), (W / 2.0, 315), cap0=0)
    g.stem(W / 2.0, 0, 320)


def g_Z(g):
    d, m, W = g.d, g.d.margin, g.width
    g.bar_top(m, W - m, CAP)
    g.bar_out(m, W - m, 0)
    g.diag((W - m, CAP - d.H), (m, d.H), cap0=90, cap1=90)


# --------------------------------------------------------------------------
# lowercase
# --------------------------------------------------------------------------

def _bowl_nib(d):
    """Half-thicknesses for round bowl strokes.

    Up to Medium they match the standard nib, so the reference styles are
    unchanged.  Heavier styles grow the bowls more slowly than the stems,
    which keeps the counters of ``a`` and ``e`` open instead of closing to a
    slit as a linear extrapolation would.
    """
    ramp = max(0.0, min(1.0, (d.b - 1.0 / 3.0) / (2.0 / 3.0)))
    nx = d.nib.a - 0.05 * d.T * ramp
    ny = 0.5 * (d.H - 0.14 * d.T * ramp)
    return nx, ny


def g_a(g):
    d, m, W = g.d, g.d.margin, g.width
    # The reference 'a' is a single-storey bowl with a high shoulder arm.  The
    # arm springs from the top of the right stem, sweeps left over the bowl and
    # ends with a flat horizontal cut; the white gap under that cut is the
    # aperture.  The bowl's right wall is hidden inside the stem.
    a, b = d.nib.a, d.nib.b
    left = 34.7
    right = left + (W - 2.0 * m)       # bbox right edge
    xb = right - a                     # stem centre at the baseline (slight flare)
    xs = xb - 14.7                     # stem centre above the flare
    # The ring's right wall is buried in the stem, so its outer edge is the
    # stem's right edge (not the bbox edge, which comes from the base flare).
    nx, ny = _bowl_nib(d)
    g.ring(left, right - 14.7, -14.2, 327.0, nx, ny)
    # Right stem, swelling very slightly at the baseline like the reference.
    # It runs up to the shoulder so the outer edge turns through one smooth
    # corner instead of ending in a step where the arm meets it.
    joint = 485.0
    p = Path().move(xb, 0.0)
    p.curve(xb - 6.7, 25.0, xs, 45.0, xs, 75.0)
    p.line(xs, joint)
    g.add_path(p, cap0=0, cap1=None)
    # Shoulder arm: vertical at the terminal, over the top, then straight down
    # into the stem.  Ending with a vertical tangent makes the two flat caps
    # coincide, so the union has no notch.  The terminal rises with weight so
    # the aperture stays open under the thicker pen.
    armtop = 535.2 - b
    term = left + 25.4 + a
    topx = left + 249.3
    term_y = 365.2 + 0.50 * (d.T - 102.0)
    q = Path().move(term, term_y)
    q.curve(term, term_y + 104.0, topx - 94.0, armtop, topx, armtop)
    q.curve(topx + 110.0, armtop, xs, 517.0, xs, joint)
    g.add_path(q, cap0=0, cap1=None)


def g_b(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, ASC)
    g.half_bowl(x, -14, XH + 5, W - m)


def g_c(g):
    m, W = g.d.margin, g.width
    _cut_round(g, m, W - 3, -14, XH + 5, XH * 0.685, XH * 0.315)


def g_d(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W - m - d.nib.a
    g.stem(x, 0, ASC)
    g.half_bowl(x, -14, XH + 5, m)


def g_e(g):
    d, m, W = g.d, g.d.margin, g.width
    a, b = d.nib.a, d.nib.b
    L, R = m, W - m
    # A full bowl ring plus a mid-height bar.  The bar encloses the eye above
    # it; the lower-right quadrant is then opened with a rectangular cut so
    # the lower terminal ends flat at the aperture (as in the reference)
    # rather than closing the bowl.  Above Medium the bowl and bar thin
    # together so the eye stays open.
    nx, ny = _bowl_nib(d)
    hc = 2.0 * ny
    g.ring(L, R, -14, XH + 5, nx, ny)
    bar_mid = XH * 0.5137
    g.quad([(L, bar_mid - hc / 2.0), (R, bar_mid - hc / 2.0),
            (R, bar_mid + hc / 2.0), (L, bar_mid + hc / 2.0)])
    bar_bot = bar_mid - hc / 2.0
    # Start the cut well to the right of the left wall so the aperture's left
    # edge is the wall's own inner curve (no artificial step).
    g.notch(L + 0.55 * (R - L), XH * 0.281, R + 80.0, bar_bot + 0.6)


def g_f(g):
    d, m, W = g.d, g.d.margin, g.width
    a, b = d.nib.a, d.nib.b
    L, R = m, W - m                    # ink span (equals INK["f"])
    x = L + 0.2605 * (R - L) + a       # stem centre
    # vertical stem
    g.stem(x, 0, 560)
    # top hook: up from the stem, then out to the right with a flat vertical
    # terminal (the top arm of the reference sits at x-height + one nib).
    p = Path().move(x, 560)
    p.curve(x, 0.885 * CAP, x + 34, 0.941 * CAP, R, 0.941 * CAP)
    g.add_path(p, cap0=None, cap1=None)
    # crossbar sits below x-height, spanning the full ink width; it is a touch
    # taller than the nominal bar thickness, as in the reference.
    y0 = 0.5906 * CAP
    g.quad([(L, y0), (R, y0), (R, y0 + 1.065 * d.H), (L, y0 + 1.065 * d.H)])


def g_g(g):
    d, m, W = g.d, g.d.margin, g.width
    a, b = d.nib.a, d.nib.b
    ink = W - 2.0 * m
    L, R = m, m + ink
    # Bowl: a full ellipse whose right wall is buried in the stem.  Its foot
    # sits just above the baseline (the descender takes over below).
    g.oval(L, R, 14.2, 535.2)
    xs = R - a                          # stem centre
    g.stem(xs, 0.0, 521.0)
    # Descender: an open U-hook.  It leaves the stem, sweeps round the bottom
    # and finishes with a flat vertical cut on the left at y = -23.
    term = L + 0.1337 * ink
    bx = L + 0.497 * ink
    cy = -163.3
    p = Path().move(term, -23.4)
    p.curve(term, -110.0, bx - 93.0, cy, bx, cy)
    p.curve(bx + 97.0, cy, xs, -120.0, xs, 60.0)
    g.add_path(p, cap0=None, cap1=None)


def g_h(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xr = m + d.nib.a, W - m - d.nib.a
    g.stem(xl, 0, ASC)
    g.stem(xr, 0, 400)
    ytop = XH + 5 - d.nib.b
    r = (xr - xl) / 2.0
    p = Path().move(xl, 400)
    p.curve(xl, 400 + 0.5523 * (ytop - 400), xl + r - 0.5523 * r, ytop, xl + r, ytop)
    p.curve(xl + r + 0.5523 * r, ytop, xr, 400 + 0.5523 * (ytop - 400), xr, 400)
    g.add_path(p)


def g_i(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W / 2.0
    g.stem(x, 0, XFLAT)
    # square dot, the same width as the stem, as in the reference
    g.rect(x - d.nib.a, 620, x + d.nib.a, ASC)


def g_j(g):
    d, m, W = g.d, g.d.margin, g.width
    a, b = d.nib.a, d.nib.b
    x = W - m - a
    sx, ex = x - a, x + a
    g.stem(x, 0, XFLAT)
    g.rect(sx, 620, ex, ASC)
    # Descender hook, measured from the reference: the stem continues down,
    # sweeps left under the baseline and ends in a flat vertical terminal.
    xl = sx - 1.827 * a          # left terminal
    xk = sx - 1.512 * a          # inner curve's upper-left knot
    xb = sx - 1.349 * a          # bottom edge start
    y0 = -23.4                   # where the inner curve leaves the stem
    y1 = -105.5                  # inner curve's left end / terminal top
    y2 = -192.4                  # baseline of the descender
    pts = [(sx, 0.0), (ex, 0.0), (ex, -27.3)]
    pts += _cubic_poly((ex, -27.3), (ex, -145.5), (xb + 2.335 * a, y2),
                       (xb, y2))
    pts += [(xl, y2), (xl, y1), (xk, y1)]
    pts += _cubic_poly((xk, y1), (xk + 1.196 * a, y1), (sx, -89.4),
                       (sx, y0))
    pts += [(sx, 0.0)]
    g.quad(pts)


def g_k(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, ASC)
    ax, ay = x + d.nib.a, 250.0
    g.diag((ax, ay), (W - m - 38, CAP), cap1=0)
    g.diag((ax, ay), (W - m - 38, 0), cap1=0)


def g_l(g):
    d, m, W = g.d, g.d.margin, g.width
    g.stem(W / 2.0, 0, ASC)


def g_m(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xm, xr = m + d.nib.a, W / 2.0, W - m - d.nib.a
    g.stem(xl, 0, ASC if False else XH)
    g.stem(xm, 0, 400)
    g.stem(xr, 0, 400)
    ytop = XH + 5 - d.nib.b
    for a, b in ((xl, xm), (xm, xr)):
        r = (b - a) / 2.0
        p = Path().move(a, 400)
        p.curve(a, 400 + 0.5523 * (ytop - 400), a + r - 0.5523 * r, ytop, a + r, ytop)
        p.curve(a + r + 0.5523 * r, ytop, b, 400 + 0.5523 * (ytop - 400), b, 400)
        g.add_path(p)


def g_n(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xr = m + d.nib.a, W - m - d.nib.a
    g.stem(xl, 0, XH)
    g.stem(xr, 0, 400)
    ytop = XH + 5 - d.nib.b
    r = (xr - xl) / 2.0
    p = Path().move(xl, 400)
    p.curve(xl, 400 + 0.5523 * (ytop - 400), xl + r - 0.5523 * r, ytop, xl + r, ytop)
    p.curve(xl + r + 0.5523 * r, ytop, xr, 400 + 0.5523 * (ytop - 400), xr, 400)
    g.add_path(p)


def g_o(g):
    m, W = g.d.margin, g.width
    g.oval(m, W - m, -14, XH + 5)


def g_p(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, -192.4, XH + 5)
    g.half_bowl(x, 0, XH + 5, W - m)


def g_q(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W - m - d.nib.a
    g.stem(x, -192.4, XH + 5)
    g.half_bowl(x, 0, XH + 5, m)


def g_r(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, 526.4)
    # short arm leaving the stem below x-height, its top edge just under the
    # x-height line as in the reference
    p = Path().move(x, XH - 150)
    p.curve(x, XH - 80, x + 0.48 * (W - m - x), XH - 46, W - m, XH - 46)
    g.add_path(p, cap0=None, cap1=90)


def g_s(g):
    d, m, W = g.d, g.d.margin, g.width
    cx = W / 2.0
    rx = (W - 2 * m) / 2.0 - d.nib.a
    wa = 0.50 * XH
    ry1 = (XH + 5 - d.nib.b - wa) / 2.0
    c1 = wa + ry1
    ry2 = (wa + 14 - d.nib.b) / 2.0
    c2 = wa - ry2
    p = Path().move(cx + rx * math.cos(math.radians(36)),
                    c1 + ry1 * math.sin(math.radians(36)))
    p.arc(cx, c1, rx, ry1, 36, 270)
    p.arc(cx, c2, rx, ry2, 90, -145)
    g.add_path(p)


def g_t(g):
    d, m, W = g.d, g.d.margin, g.width
    a = d.nib.a
    # Stem sits under the crossbar with the reference's left/right balance.
    x = m + a + 81
    p = Path().move(x, 656)
    p.line(x, 110)
    p.curve(x, 60, x + 94, 40.8, x + 169, 40.8)
    g.add_path(p, cap0=0, cap1=90)
    g.bar(m, m + 305, 477.5)


def g_u(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xr = m + d.nib.a, W - m - d.nib.a
    g.stem(xl, 150, XFLAT)
    g.stem(xr, 0, XFLAT)
    cy = 150.0
    rx = (xr - xl) / 2.0
    ry = cy + ROV - d.nib.b
    p = Path().move(xl, cy)
    p.arc((xl + xr) / 2.0, cy, rx, ry, 180, 360)
    g.add_path(p)


def g_v(g):
    m, W = g.d.margin, g.width
    g.diag((m, 521.0), (W / 2.0, 0), cap0=0, cap1=0)
    g.diag((W - m, 521.0), (W / 2.0, 0), cap0=0, cap1=0)


def g_w(g):
    m, W = g.d.margin, g.width
    q = W / 4.0
    g.diag((m, XFLAT), (q, 0), cap0=0, cap1=0)
    g.diag((q, 0), (W / 2.0, XFLAT - 26), cap0=0, cap1=0)
    g.diag((W / 2.0, XFLAT - 26), (W - q, 0), cap0=0, cap1=0)
    g.diag((W - q, 0), (W - m, XFLAT), cap0=0, cap1=0)


def g_x(g):
    d, m, W = g.d, g.d.margin, g.width
    ex = d.nib.a * 0.38
    g.diag((m - ex, XFLAT), (W - m + ex, 0), cap0=0, cap1=0)
    g.diag((W - m + ex, XFLAT), (m - ex, 0), cap0=0, cap1=0)


def g_y(g):
    d, m, W = g.d, g.d.margin, g.width
    ink = W - 2.0 * m
    # The right arm runs straight through the junction into the descender, so
    # the outer edge is one continuous line; the left arm stops inside it.
    g.diag((W - m, XFLAT), (m + 0.27 * ink, -192.4), cap0=0, cap1=0)
    g.diag((m, XFLAT), (m + 0.47 * ink, 24), cap0=0, cap1=None)


def g_z(g):
    d, m, W = g.d, g.d.margin, g.width
    g.bar_top(m, W - m, XFLAT)
    g.bar_out(m, W - m, 0)
    g.diag((W - m, XFLAT - d.H), (m, d.H), cap0=90, cap1=90)


# --------------------------------------------------------------------------
# digits (tabular)
# --------------------------------------------------------------------------

def g_zero(g):
    d, m, W = g.d, g.d.margin, g.width
    g.oval(m, W - m, -14, CAP + ROV)


def g_one(g):
    d, W = g.d, g.width
    x = W * 0.745
    g.stem(x, 0, CAP, cap1=0)
    p = Path().move(W * 0.273, CAP - 150)
    p.curve(W * 0.38, CAP - 40, x - 60, CAP, x, CAP)
    g.add_path(p, cap1=0)


def g_two(g):
    d, m, W = g.d, g.d.margin, g.width
    cx = W * 0.5
    rx = W * 0.40 - d.nib.a
    ry = CAP * 0.36 - d.nib.b
    cy = CAP + ROV - d.nib.b - ry          # top of the outer curve = CAP
    p = Path()
    p.arc(cx, cy, rx, ry, 178, -38)  # over the top and down the right
    g.add_path(p)
    # diagonal from the lower-right of the bowl to the baseline on the left
    x_end = cx + rx * math.cos(math.radians(-38))
    y_end = cy + ry * math.sin(math.radians(-38))
    g.diag((x_end, y_end), (m + d.nib.a + 2, d.H))
    g.bar_out(m, W - m, 0)


def g_three(g):
    d, m, W = g.d, g.d.margin, g.width
    cx = W * 0.5
    rx = (W - 2 * m) / 2.0 - d.nib.a + 5
    ury = CAP * 0.30 - d.nib.b + ROV
    uy = CAP * 0.70
    lry = CAP * 0.30 - d.nib.b + 14
    ly = CAP * 0.30
    # make the two bowls meet at the waist; build them as separate strokes so
    # each can carry its own overshoot without creating an arc discontinuity
    waist = (uy + ly) / 2.0
    a_up = math.degrees(math.asin(max(-1.0, min(1.0, (waist - uy) / ury))))
    a_lo = math.degrees(math.asin(max(-1.0, min(1.0, (waist - ly) / lry))))
    p = Path()
    p.arc(cx, uy, rx, ury, 165, a_up)
    g.add_path(p)
    q = Path()
    q.arc(cx, ly, rx, lry, a_lo, -150)
    g.add_path(q)


def g_four(g):
    d, m, W = g.d, g.d.margin, g.width
    a = d.nib.a
    ink = W - 2.0 * m
    L, R = m, m + ink
    y0, y1 = 0.2325 * CAP, 0.3595 * CAP      # crossbar band
    sx1 = L + 0.793 * ink                    # stem right edge
    sx0 = sx1 - 2 * a                        # stem left edge
    g.quad([(sx0, 0), (sx1, 0), (sx1, y0), (R, y0), (R, y1),
            (sx1, y1), (sx1, CAP), (sx0, CAP),
            (L, y1), (L, y0), (sx0, y0)])
    # triangular counter in the upper left
    if not hasattr(g, "cutouts"):
        g.cutouts = []
    g.cutouts.append([(L + 0.173 * ink, y1), (L + 0.528 * ink, 0.732 * CAP),
                      (sx0, 0.829 * CAP), (sx0, y1)])


def g_five(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.bar_top(m, W - m, CAP)
    g.stem(x, CAP * 0.56, CAP - d.H + 5)
    cx = W * 0.5
    rx = W * 0.42 - d.nib.a
    ry = CAP * 0.34 - d.nib.b + 14
    cy = CAP * 0.34
    p = Path()
    p.arc(cx, cy, rx, ry, 140, -150)
    g.add_path(p, cap0=0)


def g_six(g):
    d, m, W = g.d, g.d.margin, g.width
    g.oval(m, W - m, -14, CAP * 0.62)
    cx = W * 0.5
    rx = (W - 2 * m) / 2.0 - d.nib.a
    cy = CAP * 0.62
    ry = CAP + ROV - d.nib.b - cy
    p = Path()
    p.arc(cx, cy, rx, ry, 200, 40)
    g.add_path(p)


def g_seven(g):
    d, m, W = g.d, g.d.margin, g.width
    g.bar_top(m, W - m, CAP)
    g.diag((W - m, CAP - d.H), (W * 0.33, 0), cap0=90, cap1=0)


def g_eight(g):
    W = g.width
    g.oval(W * 0.095, W * 0.905, -14, CAP * 0.57)
    g.oval(W * 0.070, W * 0.930, CAP * 0.50, CAP + ROV)


def _mirror_180(g, fn):
    """Build ``fn`` into a temp glyph and append it rotated 180 degrees."""
    tmp = Glyph(g.d, "_tmp", g.width)
    tmp.width = g.width
    fn(tmp)
    ys = [p[1] for c in tmp.contours for p in c]
    cx, cy = g.width / 2.0, (min(ys) + max(ys)) / 2.0
    for c in tmp.contours:
        g.contours.append([(2 * cx - x, 2 * cy - y) for x, y in c])


def g_nine(g):
    _mirror_180(g, g_six)


# --------------------------------------------------------------------------
# punctuation & basic symbols
# --------------------------------------------------------------------------

def g_space(g):
    pass


def _punct_dot(g, cy):
    """Square punctuation dot: 109 x 125 at regular, scaled with the stem."""
    d, W = g.d, g.width
    hw = d.T * 0.535
    hh = d.T * 0.613
    g.rect(W / 2.0 - hw, cy - hh, W / 2.0 + hw, cy + hh)


def _comma_shape(g):
    """The comma is a leaning parallelogram, not a round dot plus tail."""
    d, W = g.d, g.width
    cx = W / 2.0
    hw = d.T * 0.535
    hh = d.T * 0.613
    top = 2.0 * hh               # reaches the period's top
    bot = -113.0
    g.quad([(cx - hw, top), (cx + hw, top),
            (cx + hw - 87, bot), (cx - hw - 71, bot)])


def g_period(g):
    d = g.d
    _punct_dot(g, d.T * 0.613)


def g_comma(g):
    _comma_shape(g)


def g_colon(g):
    d = g.d
    _punct_dot(g, d.T * 0.613)
    _punct_dot(g, 521.0 - d.T * 0.613)


def g_semicolon(g):
    d = g.d
    _punct_dot(g, 521.0 - d.T * 0.613)
    _comma_shape(g)


def g_exclam(g):
    d, W = g.d, g.width
    x = W / 2.0
    g.stem(x, 175, CAP, cap1=90)
    g.dot(x, d.T * 0.52, d.T * 0.52)


def g_question(g):
    d, m, W = g.d, g.d.margin, g.width
    a, b = d.nib.a, d.nib.b
    # Hook: a tall ellipse swept from the left terminal over the top and down
    # the right, then tucked left into the straight stem.
    cxh = m + 235.5
    cy = 534.0
    rxo, ryo = 235.5, 215.0
    rx, ry = rxo - a, ryo - b
    xs = m + 226.5                      # stem centre
    p = Path().move(m + a, 480)
    p.line(m + a, cy)
    p.arc(cxh, cy, rx, ry, 180, -40)
    p.curve(cxh + rx * math.cos(math.radians(-40)) - 60, 320,
            xs, 350, xs, 240)
    p.line(xs, 216)
    g.add_path(p)
    # Dot: a small upright rectangle, as in the reference.
    g.rect(m + 172, 0, m + 281, 125)


def _quote(g, x0, x1, ytop, ybot):
    g.quad([(x0, ytop), (x1, ytop), (x1 - 18, ybot), (x0 - 10, ybot)])


def g_quoteleft(g):
    W = g.width
    _quote(g, W * 0.16, W * 0.52, 640, 500)


def g_quoteright(g):
    W = g.width
    _quote(g, W * 0.48, W * 0.84, 640, 500)


def g_quotesingle(g):
    W = g.width
    g.quad([(W * 0.30, 735), (W * 0.712, 735),
            (W * 0.58, 493), (W * 0.40, 493)])


def g_quotedbl(g):
    W = g.width
    g.quad([(W * 0.14, 735), (W * 0.40, 735), (W * 0.33, 493), (W * 0.20, 493)])
    g.quad([(W * 0.60, 735), (W * 0.86, 735), (W * 0.75, 493), (W * 0.62, 493)])


def g_quotedblleft(g):
    W = g.width
    _quote(g, W * 0.06, W * 0.34, 640, 500)
    _quote(g, W * 0.40, W * 0.68, 640, 500)


def g_quotedblright(g):
    W = g.width
    _quote(g, W * 0.32, W * 0.60, 640, 500)
    _quote(g, W * 0.66, W * 0.94, 640, 500)


def _dash(g, x0, x1):
    d = g.d
    half = d.T * 0.452
    g.rect(x0, 267.0 - half, x1, 267.0 + half)


def g_hyphen(g):
    d, m, W = g.d, g.d.margin, g.width
    _dash(g, m, W - m)


def g_endash(g):
    d, m, W = g.d, g.d.margin, g.width
    _dash(g, m, W - m)


def g_emdash(g):
    d, m, W = g.d, g.d.margin, g.width
    _dash(g, m, W - m)


def g_underscore(g):
    d, m, W = g.d, g.d.margin, g.width
    g.rect(m - 1.5, -144.0, W - m - 1.5, -51.3)


def g_parenleft(g):
    d, m, W = g.d, g.d.margin, g.width
    a = d.nib.a
    # The arc's ends sit at the right edge; the bulge reaches the left
    # sidebearing.  Ends are cut horizontally so the height is just 2*ry.
    cx = W - m
    rx = (W - 2 * m) - a
    cy, ry = 303.0, 461.0
    p = Path().move(cx, cy + ry)
    p.arc(cx, cy, rx, ry, 90, 270)
    g.add_path(p, cap0=0, cap1=0)


def g_parenright(g):
    d, m, W = g.d, g.d.margin, g.width
    a = d.nib.a
    cx = m
    rx = (W - 2 * m) - a
    cy, ry = 303.0, 461.0
    p = Path().move(cx, cy - ry)
    p.arc(cx, cy, rx, ry, -90, 90)
    g.add_path(p, cap0=0, cap1=0)


def g_bracketleft(g):
    d, m, W = g.d, g.d.margin, g.width
    a, b = d.nib.a, d.nib.b
    x0 = m + a
    x1 = W - m - a + 50
    yb = -157 + b
    yt = 764 - b
    g.stem(x0, yb, yt)
    g.bar(x0, x1, yb)
    g.bar(x0, x1, yt)


def g_bracketright(g):
    d, m, W = g.d, g.d.margin, g.width
    a, b = d.nib.a, d.nib.b
    x0 = m + a
    x1 = W - m - a + 50
    yb = -157 + b
    yt = 764 - b
    g.stem(x1, yb, yt)
    g.bar(x0, x1, yb)
    g.bar(x0, x1, yt)


def _brace(g, opening):
    d, m, W = g.d, g.d.margin, g.width
    nib0 = d.nib
    d.nib = type(nib0)(nib0.a * 0.91, nib0.b * 0.91)
    b = d.nib.b
    yt, yb = 767 - b, -154 + b
    ym = 0.5 * (yt + yb)
    C = m + d.nib.a + 73.0
    s = 1.0 if opening else -1.0
    x_end = C + 133.5 * s
    x_spike = C - 73.5 * s
    p = Path().move(x_end, yt)
    p.line(C + 44 * s, yt)
    p.curve(C + 18 * s, yt, C, yt - 22, C, yt - 62)
    p.line(C, ym + 84)
    p.curve(C - 20 * s, ym + 76, C - 58 * s, ym + 42, x_spike, ym)
    p.curve(C - 58 * s, ym - 42, C - 20 * s, ym - 76, C, ym - 84)
    p.line(C, yb + 62)
    p.curve(C, yb + 22, C + 18 * s, yb, C + 44 * s, yb)
    p.line(x_end, yb)
    g.add_path(p)
    d.nib = nib0


def g_braceleft(g):
    _brace(g, True)


def g_braceright(g):
    _brace(g, False)


def g_slash(g):
    d, W = g.d, g.width
    hx = 156.5
    g.diag((W / 2.0 - hx, -103), (W / 2.0 + hx, 735), cap0=0, cap1=0)


def g_backslash(g):
    d, W = g.d, g.width
    hx = 156.5
    g.diag((W / 2.0 - hx, 735), (W / 2.0 + hx, -103), cap0=0, cap1=0)


def g_bar(g):
    d, m, W = g.d, g.d.margin, g.width
    half = d.T * 0.455
    g.rect(W / 2.0 - half, -103, W / 2.0 + half, 823)


def g_asciicircum(g):
    """Spacing caret: a wide chevron band spanning the cap height."""
    d, W = g.d, g.width
    y0, y1 = 315.0, 735.0
    t = d.T
    apex = W / 2.0
    top = 0.52 * t
    inner = y1 - (0.905 - 0.029 * d.b) * t
    # A single closed band: horizontal feet, a pointed inner apex and a flat
    # top edge, so the caret keeps the same weight as the stems.
    g.quad([(0.0, y0), (t, y0), (apex, inner), (W - t, y0), (W, y0),
            (apex + top, y1), (apex - top, y1)])


def g_asciitilde(g):
    """Spacing tilde: one smooth wave with flat crests and troughs."""
    d, W = g.d, g.width
    x0, x1 = 0.05 * W, 0.95 * W
    p = Path().move(x0, 335.0)
    p.curve(0.16 * W, 410.0, 0.26 * W, 410.0, 0.36 * W, 410.0)
    p.curve(0.46 * W, 410.0, 0.54 * W, 330.0, 0.64 * W, 330.0)
    p.curve(0.74 * W, 330.0, 0.85 * W, 425.0, x1, 425.0)
    g.add_path(p)


def g_at(g):
    d, m, W = g.d, g.d.margin, g.width
    nib0 = d.nib
    light = type(nib0)(nib0.a * 0.74, nib0.b * 0.79)
    d.nib = light
    try:
        g.arc_ring(m, W - m, -57, 701, -44, 304, cap0=None, cap1=None)
        # inner single-storey a: a closed bowl plus a nearly vertical right
        # stem whose top touches the ring and whose foot is cut flat.
        g.oval(208, 580, 118, 538)
        g.diag((594, 108), (580, 520), cap0=None, cap1=0)
    finally:
        d.nib = nib0


def g_hash(g):
    d, m, W = g.d, g.d.margin, g.width
    iw = W - 2 * m
    for x in (m + iw * 0.34, m + iw * 0.66):
        g.stem(x, 0, 735, cap0=16, cap1=16)
    g.bar(m, W - m, 250)
    g.bar(m, W - m, 480)


def g_dollar(g):
    g_S(g)
    cx = g.width / 2.0
    w = g.d.T * 0.52
    g.rect(cx - w / 2.0, -123, cx + w / 2.0, 859)


def g_percent(g):
    d, m, W = g.d, g.d.margin, g.width
    iw = W - 2 * m
    nib0 = d.nib
    d.nib = type(nib0)(nib0.a * 0.86, nib0.b * 0.86)
    try:
        cx1 = m + 0.1835 * iw
        cx2 = m + 0.7748 * iw
        rxo = 0.2042 * iw
        g.oval(cx1 - rxo, cx1 + rxo, 0.452 * CAP, 1.019 * CAP)
        g.oval(cx2 - rxo, cx2 + rxo, -0.019 * CAP, 0.534 * CAP)
        d.nib = type(nib0)(nib0.a * 0.92, nib0.b * 0.92)
        g.diag((m + 0.2931 * iw, 4), (m + 0.6716 * iw, 731))
    finally:
        d.nib = nib0


def g_ampersand(g):
    d, m, W = g.d, g.d.margin, g.width
    # Two loops joined like a figure eight, plus a diagonal leg, which is the
    # underlying skeleton of the classic ampersand.
    g.oval(133, 521, 458, 749)
    g.oval(35, 565, -14, 424)
    g.diag((520, 250), (715, -8), cap0=None, cap1=0)


def g_asterisk(g):
    d, W = g.d, g.width
    cx, cy = W / 2.0, 560.5
    k = 1.0 + 0.05 * d.b
    pts = [(-71.5, -174.35), (0.2, -59.05), (71.5, -174.35),
           (139.4, -125.05), (52.0, -21.45), (183.8, 10.25),
           (158.0, 90.35), (32.0, 39.05), (42.2, 174.35),
           (-41.7, 174.35), (-32.0, 39.05), (-158.0, 90.35),
           (-183.8, 10.25), (-52.0, -21.45), (-139.4, -125.05)]
    g.quad([(cx + k * x, cy + k * y) for x, y in pts])


def g_plus(g):
    d, m, W = g.d, g.d.margin, g.width
    g.bar(m, W - m, 372)
    g.stem(W / 2.0, 110, 634)


def g_equal(g):
    d, m, W = g.d, g.d.margin, g.width
    g.bar(m, W - m, 265)
    g.bar(m, W - m, 480)


def g_less(g):
    d, m, W = g.d, g.d.margin, g.width
    p = Path().move(W - m - 76, 634).line(m, 372).line(W - m - 76, 110)
    g.add_path(p, cap0=0, cap1=0)


def g_greater(g):
    d, m, W = g.d, g.d.margin, g.width
    p = Path().move(m + 76, 634).line(W - m, 372).line(m + 76, 110)
    g.add_path(p, cap0=0, cap1=0)


def g_degree(g):
    # The reference degree is a large, light ring (0.36 em across).
    g.ring(35.6, 391.1, 400.9, 749.0, 43.7, 40.05)


def g_bullet(g):
    g.dot(g.width / 2.0, 260.0, 180.0)


def g_ellipsis(g):
    d, W = g.d, g.width
    for f in (0.20, 0.50, 0.80):
        g.dot(W * f, d.T * 0.52, d.T * 0.5)


def g_plusminus(g):
    d, W = g.d, g.width
    g.bar(70, W - 70, 360)
    g.stem(W / 2.0, 230, 490)
    g.bar(70, W - 70, 90)


def g_multiply(g):
    d, W = g.d, g.width
    cx, cy = W / 2.0, 300.0
    r = 120
    g.diag((cx - r, cy - r), (cx + r, cy + r))
    g.diag((cx - r, cy + r), (cx + r, cy - r))


def g_divide(g):
    d, W = g.d, g.width
    g.bar(70, W - 70, 300)
    g.dot(W / 2.0, 470, d.T * 0.5)
    g.dot(W / 2.0, 130, d.T * 0.5)


def g_copyright(g):
    d, m, W = g.d, g.d.margin, g.width
    g.oval(0, W, 40, CAP - 40)
    g.arc_ring(W * 0.25, W * 0.75, 190, 520, 45, 315)


def g_registered(g):
    d, m, W = g.d, g.d.margin, g.width
    g.oval(0, W, 40, CAP - 40)
    x = W * 0.36
    g.stem(x, 190, 520)
    g.soft_bowl(x, 375, 520, W * 0.72, r=60)
    g.diag((x + 10, 375), (W * 0.68, 190))


def _mini_s(g, y0, y1, dx=0.0):
    """One S curve occupying y0..y1, used twice to build the section sign."""
    d = g.d
    W = g.width
    x0, x1 = W * 0.12 + dx, W * 0.88 + dx
    cx = (x0 + x1) / 2.0
    rx = (x1 - x0) / 2.0 - d.nib.a
    h = y1 - y0
    wa = y0 + h * 0.52
    ry1 = h * 0.26
    ry2 = h * 0.26
    c1 = wa + ry1
    c2 = wa - ry2
    p = Path().move(cx + rx * math.cos(math.radians(18)),
                    c1 + ry1 * math.sin(math.radians(18)))
    p.arc(cx, c1, rx, ry1, 18, 270)
    p.arc(cx, c2, rx, ry2, 90, -162)
    g.add_path(p)


def g_section(g):
    # two vertically offset S curves, the lower one nudged to the right
    _mini_s(g, CAP * 0.48, CAP + OV)
    _mini_s(g, -OV, CAP * 0.52, dx=g.width * 0.02)


def g_dagger(g):
    d, m, W = g.d, g.d.margin, g.width
    cx = W / 2.0
    g.stem(cx, -90, CAP + 10)
    g.bar(m + 6, W - m - 6, CAP - 90)


def g_daggerdbl(g):
    d, m, W = g.d, g.d.margin, g.width
    cx = W / 2.0
    g.stem(cx, -90, CAP + 10)
    g.bar(m + 6, W - m - 6, CAP - 90)
    g.bar(m + 6, W - m - 6, CAP - 205)


def g_periodcentered(g):
    d, W = g.d, g.width
    g.dot(W / 2.0, XH * 0.52, d.T * 0.52)


def g_paragraph(g):
    d, m, W = g.d, g.d.margin, g.width
    g.stem(W * 0.70, 0, CAP)
    g.stem(W * 0.48, 0, CAP)
    g.oval(W * 0.16, W * 0.62, 330, CAP)


def g_trademark(g):
    d, W = g.d, g.width
    g.bar(10, W * 0.28, CAP - 30)
    g.stem(W * 0.145, CAP - 30, CAP - 200)
    g.diag((W * 0.40, CAP - 200), (W * 0.52, CAP - 30))
    g.diag((W * 0.64, CAP - 200), (W * 0.52, CAP - 30))
    g.stem(W * 0.64, CAP - 200, CAP - 30)


def g_euro(g):
    d, m, W = g.d, g.d.margin, g.width
    g.arc_ring(W * 0.02, W * 0.86, 60, CAP - 60, 40, 320)
    g.bar(W * 0.10, W * 0.70, 300)
    g.bar(W * 0.10, W * 0.70, 420)


def g_sterling(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W * 0.34
    p = Path().move(x, 0)
    p.line(x, CAP * 0.62)
    p.curve(x, CAP * 0.88, W * 0.42, CAP * 0.98, W * 0.56, CAP * 0.97)
    p.curve(W * 0.68, CAP * 0.96, W * 0.74, CAP * 0.90, W * 0.77, CAP * 0.83)
    g.add_path(p)
    g.bar_out(x - 24, W * 0.82, 0)
    g.bar(x - 40, W * 0.72, CAP * 0.38)


def g_yen(g):
    d, m, W = g.d, g.d.margin, g.width
    g.diag((m, CAP), (W / 2.0, 380))
    g.diag((W - m, CAP), (W / 2.0, 380))
    g.stem(W / 2.0, 0, 385)
    g.bar(m + 10, W - m - 10, 300)
    g.bar(m + 10, W - m - 10, 180)


def g_cent(g):
    d, m, W = g.d, g.d.margin, g.width
    g.arc_ring(W * 0.06, W * 0.94, 60, 480, 42, 318)
    g.stem(W / 2.0, -60, 540)


# extended latin-1 / symbols -----------------------------------------------

def g_nbspace(g):
    pass


def g_sfthyphen(g):
    pass


def _rot180(g):
    """Turn a drawn glyph upside-down around the cap-height centre."""
    W = g.width
    g.contours = [[(W - x, CAP - y) for (x, y) in c] for c in g.contours]


def g_exclamdown(g):
    g_exclam(g)
    _rot180(g)


def g_questiondown(g):
    g_question(g)
    _rot180(g)


def g_currency(g):
    d, W = g.d, g.width
    cx, cy = W / 2.0, CAP / 2.0
    r = W * 0.225
    g.oval(cx - r, cx + r, cy - r, cy + r)
    for ang in (45, 135, 225, 315):
        a = math.radians(ang)
        g.diag((cx + (r + 34) * math.cos(a), cy + (r + 34) * math.sin(a)),
               (cx + (r + 96) * math.cos(a), cy + (r + 96) * math.sin(a)))


def g_brokenbar(g):
    d, W = g.d, g.width
    x = W / 2.0
    gap = 74.0
    g.stem(x, 0, CAP / 2.0 - gap / 2.0)
    g.stem(x, CAP / 2.0 + gap / 2.0, CAP)


def g_logicalnot(g):
    d, W = g.d, g.width
    g.bar(60, W - 70, 320)
    g.stem(W - 70, 180, 320)


def g_mu(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xr = m + d.nib.a, W - m - d.nib.a
    g.stem(xl, -165, XH)
    g.stem(xr, 0, XH)
    cy = 150.0
    rx = (xr - xl) / 2.0
    ry = cy + OV - d.nib.b
    p = Path().move(xl, cy)
    p.arc((xl + xr) / 2.0, cy, rx, ry, 180, 360)
    g.add_path(p)


def g_dotlessi(g):
    d, W = g.d, g.width
    g.stem(W / 2.0, 0, XH)


def g_kgreenlandic(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, XH)
    g.diag((x, 255), (W - m, XH))
    g.diag((x + 8, 255), (W - m, 0))


def g_longs(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a + 6
    g.stem(x, 0, 660)
    p = Path().move(W - m - 6, 690)
    p.curve(W * 0.55, 742, x + 36, 742, x, 650)
    g.add_path(p, cap0=0)
    # small tail turning left at the baseline
    q = Path().move(x, 46)
    q.curve(x, 8, x - 34, -14, x - 72, -6)
    g.add_path(q, cap1=90)


def g_florin(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a + 6
    g.stem(x, -150, 660)
    p = Path().move(W - m - 6, 690)
    p.curve(W * 0.55, 742, x + 36, 742, x, 650)
    g.add_path(p, cap0=0)
    g.bar(m - 4, W - m - 10, 498)


# math relations -----------------------------------------------------------

def g_minus(g):
    d, W = g.d, g.width
    g.bar(60, W - 60, 300)


def g_notequal(g):
    d, W = g.d, g.width
    g.bar(70, W - 70, 230)
    g.bar(70, W - 70, 380)
    g.diag((W * 0.34, 130), (W * 0.68, 480))


def g_lessequal(g):
    d, W = g.d, g.width
    p = Path().move(W - 80, 430).line(80, 300).line(W - 80, 170)
    g.add_path(p)
    g.bar(80, W - 80, 80)


def g_greaterequal(g):
    d, W = g.d, g.width
    p = Path().move(80, 430).line(W - 80, 300).line(80, 170)
    g.add_path(p)
    g.bar(80, W - 80, 80)


def g_approxequal(g):
    d, W = g.d, g.width
    for cy in (215, 395):
        p = Path().move(80, cy)
        p.curve(W * 0.30, cy + 74, W * 0.42, cy + 74, W * 0.52, cy)
        p.curve(W * 0.62, cy - 74, W * 0.74, cy - 74, W - 80, cy)
        g.add_path(p)


def g_infinity(g):
    d, W = g.d, g.width
    g.oval(0, W * 0.55, 215, 425)
    g.oval(W * 0.45, W, 215, 425)


# guillemets ---------------------------------------------------------------

def _chevron(g, x_tip, direction, depth):
    ytop, ybot = 470.0, 140.0
    p = Path().move(x_tip + direction * depth, ytop)
    p.line(x_tip, (ytop + ybot) / 2.0)
    p.line(x_tip + direction * depth, ybot)
    g.add_path(p)


def g_guillemotleft(g):
    W = g.width
    _chevron(g, W * 0.10, 1.0, W * 0.20)
    _chevron(g, W * 0.40, 1.0, W * 0.20)


def g_guillemotright(g):
    W = g.width
    _chevron(g, W * 0.90, -1.0, W * 0.20)
    _chevron(g, W * 0.60, -1.0, W * 0.20)


def g_guilsinglleft(g):
    W = g.width
    _chevron(g, W * 0.24, 1.0, W * 0.46)


def g_guilsinglright(g):
    W = g.width
    _chevron(g, W * 0.76, -1.0, W * 0.46)


# arrows -------------------------------------------------------------------

def _arrow(g, mode):
    d, W = g.d, g.width
    cy = 300.0
    if mode in ("right", "left"):
        head = 112
        lo, hi = 60.0, W - 60.0
        if mode == "right":
            tip = hi
            g.bar(lo, tip, cy)
            g.diag((tip - head, cy + head * 0.80), (tip, cy))
            g.diag((tip - head, cy - head * 0.80), (tip, cy))
        else:
            tip = lo
            g.bar(tip, W - lo, cy)
            g.diag((tip + head, cy + head * 0.80), (tip, cy))
            g.diag((tip + head, cy - head * 0.80), (tip, cy))
    elif mode == "up":
        cx = W / 2.0
        g.stem(cx, 10, CAP)
        g.diag((cx - 130, CAP - 130), (cx, CAP))
        g.diag((cx + 130, CAP - 130), (cx, CAP))
    else:
        cx = W / 2.0
        g.stem(cx, CAP, 0)
        g.diag((cx - 130, 130), (cx, 0))
        g.diag((cx + 130, 130), (cx, 0))


def g_arrowright(g):
    _arrow(g, "right")


def g_arrowleft(g):
    _arrow(g, "left")


def g_arrowup(g):
    _arrow(g, "up")


def g_arrowdown(g):
    _arrow(g, "down")


# --------------------------------------------------------------------------
# registry
# --------------------------------------------------------------------------

def _tbl():
    T = {}
    def add(name, w, fn):
        T[name] = (w, fn)

    # caps  (base width = target advance - 24 sidebearing)
    add("A", 700, g_A); add("B", 637, g_B); add("C", 749, g_C); add("D", 721, g_D)
    add("E", 581, g_E); add("F", 564, g_F); add("G", 793, g_G); add("H", 717, g_H)
    add("I", 247, g_I); add("J", 511, g_J); add("K", 631, g_K); add("L", 516, g_L)
    add("M", 874, g_M); add("N", 727, g_N); add("O", 802, g_O); add("P", 607, g_P)
    add("Q", 802, g_Q); add("R", 653, g_R); add("S", 624, g_S); add("T", 589, g_T)
    add("U", 703, g_U); add("V", 705, g_V); add("W", 949, g_W); add("X", 651, g_X)
    add("Y", 664, g_Y); add("Z", 580, g_Z)
    # lowers
    add("a", 538, g_a); add("b", 597, g_b); add("c", 547, g_c); add("d", 597, g_d)
    add("e", 567, g_e); add("f", 313, g_f); add("g", 598, g_g); add("h", 566, g_h)
    add("i", 225, g_i); add("j", 225, g_j); add("k", 532, g_k); add("l", 225, g_l)
    add("m", 914, g_m); add("n", 566, g_n); add("o", 576, g_o); add("p", 597, g_p)
    add("q", 596, g_q); add("r", 340, g_r); add("s", 488, g_s); add("t", 331, g_t)
    add("u", 566, g_u); add("v", 526, g_v); add("w", 801, g_w); add("x", 500, g_x)
    add("y", 546, g_y); add("z", 475, g_z)
    # digits (proportional, matching the reference advances)
    for ch, w, fn in zip(DIGITS,
                         (668, 349, 585, 611, 639, 589, 618, 518, 615, 618),
                         (g_zero, g_one, g_two, g_three, g_four,
                          g_five, g_six, g_seven, g_eight, g_nine)):
        add(ch, w, fn)
    # punctuation
    add("space", 250, g_space)
    add("period", 270, g_period); add("comma", 270, g_comma)
    add("colon", 270, g_colon); add("semicolon", 270, g_semicolon)
    add("exclam", 280, g_exclam); add("question", 520, g_question)
    add("quoteleft", 250, g_quoteleft); add("quoteright", 250, g_quoteright)
    add("quotesingle", 260, g_quotesingle); add("quotedbl", 420, g_quotedbl)
    add("quotedblleft", 440, g_quotedblleft)
    add("quotedblright", 440, g_quotedblright)
    add("hyphen", 350, g_hyphen); add("endash", 500, g_endash)
    add("emdash", 1000, g_emdash); add("underscore", 500, g_underscore)
    add("parenleft", 340, g_parenleft); add("parenright", 340, g_parenright)
    add("bracketleft", 340, g_bracketleft); add("bracketright", 340, g_bracketright)
    add("braceleft", 390, g_braceleft); add("braceright", 390, g_braceright)
    add("slash", 400, g_slash); add("backslash", 400, g_backslash)
    add("bar", 260, g_bar)
    add("asciicircum", 591, g_asciicircum)
    add("asciitilde", 615, g_asciitilde)
    add("at", 960, g_at); add("numbersign", 600, g_hash)
    add("dollar", 600, g_dollar); add("percent", 800, g_percent)
    add("ampersand", 700, g_ampersand); add("asterisk", 420, g_asterisk)
    add("plus", 570, g_plus); add("equal", 570, g_equal)
    add("less", 570, g_less); add("greater", 570, g_greater)
    add("degree", 400, g_degree); add("bullet", 350, g_bullet)
    add("ellipsis", 750, g_ellipsis); add("plusminus", 570, g_plusminus)
    add("multiply", 520, g_multiply); add("divide", 520, g_divide)
    add("copyright", 800, g_copyright); add("registered", 800, g_registered)
    add("section", 560, g_section); add("paragraph", 560, g_paragraph)
    add("dagger", 520, g_dagger); add("daggerdbl", 520, g_daggerdbl)
    add("periodcentered", 270, g_periodcentered)
    add("trademark", 900, g_trademark)
    add("Euro", 620, g_euro); add("sterling", 600, g_sterling)
    add("yen", 600, g_yen); add("cent", 600, g_cent)
    add("arrowright", 800, g_arrowright); add("arrowleft", 800, g_arrowleft)
    add("arrowup", 700, g_arrowup); add("arrowdown", 700, g_arrowdown)
    add("nbspace", 250, g_nbspace); add("sfthyphen", 250, g_sfthyphen)
    add("exclamdown", 280, g_exclamdown); add("questiondown", 520, g_questiondown)
    add("currency", 620, g_currency); add("brokenbar", 260, g_brokenbar)
    add("logicalnot", 570, g_logicalnot); add("mu", 590, g_mu)
    add("dotlessi", 250, g_dotlessi); add("kgreenlandic", 560, g_kgreenlandic)
    add("longs", 380, g_longs); add("florin", 420, g_florin)
    add("minus", 570, g_minus); add("notequal", 570, g_notequal)
    add("lessequal", 570, g_lessequal); add("greaterequal", 570, g_greaterequal)
    add("approxequal", 570, g_approxequal); add("infinity", 800, g_infinity)
    add("guillemotleft", 560, g_guillemotleft)
    add("guillemotright", 560, g_guillemotright)
    add("guilsinglleft", 340, g_guilsinglleft)
    add("guilsinglright", 340, g_guilsinglright)
    return T


TABLE = _tbl()


# --------------------------------------------------------------------------
# metric targets (advance + ink width, in font units)
# --------------------------------------------------------------------------
# These are the *layout* advances and the *visual* ink widths the family aims
# for, taken from the brand reference so that running text has the same colour
# and rhythm.  They are plain numbers, not outlines.
ADV = {
    "A": 716, "B": 661, "C": 773, "D": 745, "E": 605, "F": 588, "G": 817,
    "H": 741, "I": 271, "J": 535, "K": 655, "L": 540, "M": 898, "N": 751,
    "O": 826, "P": 631, "Q": 826, "R": 677, "S": 648, "T": 613, "U": 727,
    "V": 729, "W": 991, "X": 669, "Y": 684, "Z": 604,
    "a": 562, "b": 621, "c": 571, "d": 621, "e": 591, "f": 337, "g": 622,
    "h": 590, "i": 249, "j": 249, "k": 556, "l": 249, "m": 938, "n": 590,
    "o": 600, "p": 621, "q": 620, "r": 364, "s": 512, "t": 355, "u": 590,
    "v": 546, "w": 835, "x": 524, "y": 557, "z": 499,
    "0": 692, "1": 373, "2": 609, "3": 635, "4": 663, "5": 613, "6": 642,
    "7": 542, "8": 639, "9": 642,
}

# Glyphs whose ink spans margin-to-margin, so a target ink width fully
# determines the drawing width.  Diagonal-extreme glyphs (A K V W X Y) are
# left on their design width because their stroke corners flare outward.
INK = {
    "B": 540, "C": 703, "D": 619, "E": 475, "F": 483, "G": 707, "H": 576,
    "I": 105, "J": 448, "L": 450, "M": 733, "N": 586, "O": 742, "P": 528,
    "Q": 791, "R": 577, "S": 579, "T": 599, "U": 575, "Z": 541,
    "a": 476, "b": 510, "c": 505, "d": 511, "e": 518, "f": 302, "g": 511,
    "h": 450, "i": 102, "j": 196, "k": 494, "l": 102, "m": 799, "n": 450,
    "o": 526, "p": 510, "q": 511, "r": 279, "s": 451, "t": 304, "u": 451,
    "z": 433,
    "0": 590, "1": 267, "2": 523, "3": 552, "4": 622, "5": 537, "6": 543,
    "7": 514, "8": 541, "9": 543,
    # symbols / punctuation whose ink spans the drawing box
    "question": 470, "at": 768, "ampersand": 705,
    "parenleft": 217, "parenright": 217,
    "bracketleft": 245, "bracketright": 245,
    "braceleft": 254, "braceright": 254,
    "slash": 407, "backslash": 407, "bar": 93, "underscore": 479,
    "numbersign": 615, "dollar": 579, "percent": 852, "asterisk": 368,
    "plus": 524, "equal": 499, "less": 463, "greater": 463,
    "hyphen": 299,
}


# Left sidebearing of each glyph in the reference, in font units.  Placing
# our ink at the same left sidebearing reproduces the reference's spacing
# rhythm (which is not symmetric for every glyph, e.g. 1 4 7).
LSB = {
    'A': 6, 'B': 83, 'C': 42, 'D': 83, 'E': 83, 'F': 83, 'G': 43, 'H': 83, 'I': 83, 'J': 10, 'K': 83, 'L': 83,
    'M': 83, 'N': 83, 'O': 42, 'P': 83, 'Q': 42, 'R': 83, 'S': 35, 'T': 7, 'U': 76, 'V': 5, 'W': 16, 'X': -1,
    'Y': 9, 'Z': 30, 'a': 35, 'b': 74, 'c': 37, 'd': 37, 'e': 37, 'f': 25, 'g': 39, 'h': 74, 'i': 74, 'j': -20,
    'k': 74, 'l': 74, 'm': 74, 'n': 74, 'o': 37, 'p': 74, 'q': 37, 'r': 74, 's': 30, 't': 17, 'u': 66, 'v': 8,
    'w': 14, 'x': 2, 'y': 6, 'z': 31, '0': 51, '1': 20, '2': 40, '3': 33, '4': 19, '5': 37, '6': 52, '7': 16,
    '8': 49, '9': 62,
}

# Punctuation and symbols: same treatment.  Without these entries the advance
# falls back to "drawing width + 24", which made periods, commas and brackets
# far too loose.
ADV.update({
    'space': 207, 'exclam': 264, 'quotedbl': 411, 'numbersign': 667,
    'dollar': 632, 'percent': 904, 'ampersand': 751, 'quotesingle': 214,
    'parenleft': 281, 'parenright': 281, 'asterisk': 429, 'plus': 627,
    'comma': 238, 'hyphen': 420, 'period': 229, 'slash': 443,
    'colon': 229, 'semicolon': 247, 'less': 581, 'equal': 627,
    'greater': 581, 'question': 526, 'at': 832, 'bracketleft': 345,
    'backslash': 443, 'bracketright': 345, 'underscore': 564,
    'braceleft': 314, 'bar': 257, 'braceright': 314,
    'grave': 304,
})

LSB.update({
    'space': 0, 'exclam': 79, 'quotedbl': 54, 'numbersign': 27,
    'dollar': 26, 'percent': 26, 'ampersand': 35, 'quotesingle': 54,
    'parenleft': 42, 'parenright': 22, 'asterisk': 31, 'plus': 52,
    'comma': 7, 'hyphen': 61, 'period': 60, 'slash': 17,
    'colon': 60, 'semicolon': 7, 'less': 51, 'equal': 64,
    'greater': 67, 'question': 24, 'at': 39, 'bracketleft': 83,
    'backslash': 17, 'bracketright': 18, 'underscore': 42,
    'braceleft': 26, 'bar': 83, 'braceright': 35,
    'grave': 17.6,
})


def build_glyph(d: Design, name):
    if name not in TABLE:
        raise KeyError(name)
    base, fn = TABLE[name]
    g = Glyph(d, name, base)
    if name in INK:
        # Drive the drawing width from the desired ink span.  margin() is the
        # same on both sides, so ink == width - 2*margin for these glyphs.
        # Each glyph grows at its own rate so the heavier weights keep the
        # same relative proportions as the reference family.
        grow = 1.0 + INK_SLOPE.get(name, d.ink_slope) * d.b
        g.width = INK[name] * grow + 2.0 * d.margin
    if name in ADV:
        g.adv = ADV[name] * (1.0 + ADV_SLOPE.get(name, d.adv_slope) * d.b)
    else:
        g.adv = g.width + 24.0
    g.width += d.width_extra.get(name, 0.0)
    fn(g)
    return g.finalize()

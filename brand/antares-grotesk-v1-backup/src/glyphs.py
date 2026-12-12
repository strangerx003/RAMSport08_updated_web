"""Antares Grotesk -- original glyph designs.

Everything here is drawn from scratch on a 1000 unit em with a consistent
neo-grotesque skeleton: tall x-height, sturdy monoline-ish strokes with a
horizontal/vertical contrast (elliptical nib), flat terminals and a
double-storey a / single-storey g.
"""
from __future__ import annotations

import math

from geom import (Path, Nib, stroke, union_contours, contours_to_cubics,
                  ensure_direction, signed_area)

# vertical metrics (font units)
CAP = 730.0
XH = 530.0
ASC = 752.0
DESC = -205.0
OV = 7.0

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
        self.T = 106.0 + 54.0 * b              # vertical stem
        self.H = self.T * 0.80                 # horizontal bar
        self.nib = Nib(self.T / 2.0, self.H / 2.0)
        self.margin = 44.0 - 12.0 * b
        self.slant = 0.0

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

    def quad(self, pts):
        self.contours.append(ensure_direction(list(pts), ccw=True))

    def rect(self, x0, y0, x1, y1):
        self.quad([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])

    # ------------------------------------------------------------------
    def finalize(self, tol=0.45):
        # Fit each stroke outline on its own.  Overlaps are intentional:
        # TrueType fills with the non-zero winding rule, so overlapping
        # solid contours merge visually while staying perfectly smooth.
        out = []
        for c in self.contours:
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
    g.diag((m, 0), (ax, ay), cap1=0)
    g.diag((W - m, 0), (ax, ay), cap1=0)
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


def g_C(g):
    m, W = g.d.margin, g.width
    g.arc_ring(m, W - m, -OV, CAP + OV, 38, 322)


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
    g.arc_ring(m, W - m, -OV, CAP + OV, 34, 322)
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
    d = g.d
    g.stem(g.width / 2.0, 0, CAP)


def g_J(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W - m - d.nib.a
    p = Path().move(x, CAP).line(x, 150)
    p.arc(x - 120, 150, 120, 120, 0, -90)
    g.add_path(p, cap1=90)


def g_K(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    g.diag((x, 300), (W - m, CAP))
    g.diag((x, 300), (W - m, 0))


def g_L(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    g.bar_out(x, W - m, 0)


def g_M(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xr = m + d.nib.a, W - m - d.nib.a
    g.stem(xl, 0, CAP)
    g.stem(xr, 0, CAP)
    g.diag((xl, CAP), (W / 2.0, 0))
    g.diag((xr, CAP), (W / 2.0, 0))


def g_N(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xr = m + d.nib.a, W - m - d.nib.a
    g.stem(xl, 0, CAP)
    g.stem(xr, 0, CAP)
    g.diag((xl, CAP), (xr, 0))


def g_O(g):
    m, W = g.d.margin, g.width
    g.oval(m, W - m, -OV, CAP + OV)


def g_P(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    g.soft_bowl(x, 372, CAP, W - m)


def g_Q(g):
    d, m, W = g.d, g.d.margin, g.width
    g.oval(m, W - m, -OV, CAP + OV)
    g.diag((W * 0.58, 250), (W - 48, -30))


def g_R(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, CAP)
    g.soft_bowl(x, 372, CAP, W - m)
    g.diag((x + 14, 372), (W - m, 0))


def g_S(g):
    d, m, W = g.d, g.d.margin, g.width
    cx = W / 2.0
    rx = (W - 2 * m) / 2.0 - d.nib.a
    wa = 0.50 * CAP                       # waist height
    ry1 = (CAP - d.nib.b - wa) / 2.0      # upper bowl radius
    c1 = wa + ry1
    ry2 = (wa + OV - d.nib.b) / 2.0       # lower bowl radius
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
    ry = cy + OV - d.nib.b
    p = Path().move(xl, cy)
    p.arc((xl + xr) / 2.0, cy, rx, ry, 180, 360)
    g.add_path(p)


def g_V(g):
    m, W = g.d.margin, g.width
    g.diag((m, CAP), (W / 2.0, 0))
    g.diag((W - m, CAP), (W / 2.0, 0))


def g_W(g):
    m, W = g.d.margin, g.width
    q = W / 4.0
    g.diag((m, CAP), (q, 0))
    g.diag((q, 0), (W / 2.0, CAP - 34))
    g.diag((W / 2.0, CAP - 34), (W - q, 0))
    g.diag((W - q, 0), (W - m, CAP))


def g_X(g):
    m, W = g.d.margin, g.width
    g.diag((m, CAP), (W - m, 0))
    g.diag((W - m, CAP), (m, 0))


def g_Y(g):
    m, W = g.d.margin, g.width
    g.diag((m, CAP), (W / 2.0, 315))
    g.diag((W - m, CAP), (W / 2.0, 315))
    g.stem(W / 2.0, 0, 320)


def g_Z(g):
    d, m, W = g.d, g.d.margin, g.width
    g.bar_top(m, W - m, CAP)
    g.bar_out(m, W - m, 0)
    g.diag((W - m, CAP - d.H), (m, d.H))


# --------------------------------------------------------------------------
# lowercase
# --------------------------------------------------------------------------

def g_a(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W - m - d.nib.a
    g.stem(x, 0, XH)
    bx1 = x + d.nib.a
    bx0 = m
    cy = 200.0
    g.oval(bx0, bx1, -OV, 408)
    # arch from the stem top, sweeping left and down into the bowl
    p = Path().move(x, XH)
    p.curve(x - 122, XH, bx0 + 150, 470, bx0 + 62, 352)
    g.add_path(p, cap0=90, cap1=90)


def g_b(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, ASC)
    g.half_bowl(x, 0, XH, W - m)


def g_c(g):
    m, W = g.d.margin, g.width
    g.arc_ring(m, W - m, -OV, XH + OV, 42, 318)


def g_d(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W - m - d.nib.a
    g.stem(x, 0, ASC)
    g.half_bowl(x, 0, XH, m)


def g_e(g):
    d, m, W = g.d, g.d.margin, g.width
    g.arc_ring(m, W - m, -OV, XH + OV, 26, 326)
    g.bar(m + 80, W - m - d.nib.a + 2, 300)


def g_f(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a + 6
    g.stem(x, 0, 660)
    p = Path().move(W - m - 6, 690)
    p.curve(W * 0.55, 742, x + 36, 742, x, 650)
    g.add_path(p, cap0=0)
    g.bar(m - 4, W - m - 10, 498)


def g_g(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W - m - d.nib.a
    g.stem(x, 0, XH)
    g.oval(m, x + d.nib.a, 56, XH + OV)
    # descender + hook
    p = Path().move(x, 0)
    p.line(x, -95)
    p.arc(x - 96, -95, 96, 96, 0, -96)
    g.add_path(p, cap1=90)


def g_h(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xr = m + d.nib.a, W - m - d.nib.a
    g.stem(xl, 0, ASC)
    g.stem(xr, 0, 400)
    ytop = XH - d.nib.b
    r = (xr - xl) / 2.0
    p = Path().move(xl, 400)
    p.curve(xl, 400 + 0.5523 * (ytop - 400), xl + r - 0.5523 * r, ytop, xl + r, ytop)
    p.curve(xl + r + 0.5523 * r, ytop, xr, 400 + 0.5523 * (ytop - 400), xr, 400)
    g.add_path(p)


def g_i(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W / 2.0
    g.stem(x, 0, XH)
    g.dot(x, XH + 96, d.T * 0.52)


def g_j(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W - m - d.nib.a
    p = Path().move(x, XH)
    p.line(x, -108)
    p.arc(x - 88, -108, 88, 88, 0, -96)
    g.add_path(p, cap1=90)
    g.dot(x, XH + 96, d.T * 0.52)


def g_k(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, ASC)
    g.diag((x, 268), (W - m, XH))
    g.diag((x + 8, 268), (W - m, 0))


def g_l(g):
    d, m, W = g.d, g.d.margin, g.width
    g.stem(W / 2.0, 0, ASC)


def g_m(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xm, xr = m + d.nib.a, W / 2.0, W - m - d.nib.a
    g.stem(xl, 0, ASC if False else XH)
    g.stem(xm, 0, 400)
    g.stem(xr, 0, 400)
    ytop = XH - d.nib.b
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
    ytop = XH - d.nib.b
    r = (xr - xl) / 2.0
    p = Path().move(xl, 400)
    p.curve(xl, 400 + 0.5523 * (ytop - 400), xl + r - 0.5523 * r, ytop, xl + r, ytop)
    p.curve(xl + r + 0.5523 * r, ytop, xr, 400 + 0.5523 * (ytop - 400), xr, 400)
    g.add_path(p)


def g_o(g):
    m, W = g.d.margin, g.width
    g.oval(m, W - m, -OV, XH + OV)


def g_p(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, DESC, XH)
    g.half_bowl(x, 0, XH, W - m)


def g_q(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W - m - d.nib.a
    g.stem(x, DESC, XH)
    g.half_bowl(x, 0, XH, m)


def g_r(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.stem(x, 0, XH)
    y = 400.0
    p = Path().move(x, y)
    p.curve(x, y + 78, W * 0.62, 480, W - m, 480)
    g.add_path(p, cap1=90)


def g_s(g):
    d, m, W = g.d, g.d.margin, g.width
    cx = W / 2.0
    rx = (W - 2 * m) / 2.0 - d.nib.a
    wa = 0.50 * XH
    ry1 = (XH - d.nib.b - wa) / 2.0
    c1 = wa + ry1
    ry2 = (wa + OV - d.nib.b) / 2.0
    c2 = wa - ry2
    p = Path().move(cx + rx * math.cos(math.radians(36)),
                    c1 + ry1 * math.sin(math.radians(36)))
    p.arc(cx, c1, rx, ry1, 36, 270)
    p.arc(cx, c2, rx, ry2, 90, -145)
    g.add_path(p)


def g_t(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a + 4
    g.stem(x, 0, 660, cap1=16)
    g.bar(m - 6, W - m, 486)
    # bottom tail
    p = Path().move(x + 74, 10)
    p.curve(x + 70, 66, x + 32, 96, x, 96)
    g.add_path(p, cap0=90)


def g_u(g):
    d, m, W = g.d, g.d.margin, g.width
    xl, xr = m + d.nib.a, W - m - d.nib.a
    g.stem(xl, 150, XH)
    g.stem(xr, 0, XH)
    cy = 150.0
    rx = (xr - xl) / 2.0
    ry = cy + OV - d.nib.b
    p = Path().move(xl, cy)
    p.arc((xl + xr) / 2.0, cy, rx, ry, 180, 360)
    g.add_path(p)


def g_v(g):
    m, W = g.d.margin, g.width
    g.diag((m, XH), (W / 2.0, 0))
    g.diag((W - m, XH), (W / 2.0, 0))


def g_w(g):
    m, W = g.d.margin, g.width
    q = W / 4.0
    g.diag((m, XH), (q, 0))
    g.diag((q, 0), (W / 2.0, XH - 26))
    g.diag((W / 2.0, XH - 26), (W - q, 0))
    g.diag((W - q, 0), (W - m, XH))


def g_x(g):
    m, W = g.d.margin, g.width
    g.diag((m, XH), (W - m, 0))
    g.diag((W - m, XH), (m, 0))


def g_y(g):
    d, m, W = g.d, g.d.margin, g.width
    jx = W / 2.0
    g.diag((m, XH), (jx, 60))
    g.diag((W - m, XH), (jx, 60))
    g.diag((jx, 60), (m + 10, DESC), cap1=0)


def g_z(g):
    d, m, W = g.d, g.d.margin, g.width
    g.bar_top(m, W - m, XH)
    g.bar_out(m, W - m, 0)
    g.diag((W - m, XH - d.H), (m, d.H))


# --------------------------------------------------------------------------
# digits (tabular)
# --------------------------------------------------------------------------

def g_zero(g):
    W = g.width
    g.oval(W * 0.095, W * 0.905, -OV, CAP + OV)


def g_one(g):
    d, W = g.d, g.width
    x = W * 0.585
    g.stem(x, 0, CAP)
    p = Path().move(W * 0.245, CAP - 150)
    p.curve(W * 0.36, CAP - 40, x - 60, CAP, x, CAP)
    g.add_path(p)


def g_two(g):
    d, m, W = g.d, g.d.margin, g.width
    cx = W * 0.5
    rx = W * 0.40 - d.nib.a
    ry = CAP * 0.36 - d.nib.b
    cy = CAP - d.nib.b - ry          # top of the outer curve = CAP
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
    rx = W * 0.42 - d.nib.a
    ury = CAP * 0.30 - d.nib.b
    uy = CAP * 0.70
    lry = CAP * 0.30 - d.nib.b
    ly = CAP * 0.30
    # make the two bowls meet exactly at the waist so there is no spur
    waist = (uy + ly) / 2.0
    a_up = math.degrees(math.asin((waist - uy) / ury))   # negative
    a_lo = math.degrees(math.asin((waist - ly) / lry))   # positive
    p = Path()
    p.arc(cx, uy, rx, ury, 165, a_up)
    p.arc(cx, ly, rx, lry, a_lo, -150)
    g.add_path(p)


def g_four(g):
    d, m, W = g.d, g.d.margin, g.width
    x = W - m - d.nib.a
    g.stem(x, 0, CAP)
    g.diag((x, CAP), (m + d.nib.a, 200))
    g.bar_out(m, x, 200)


def g_five(g):
    d, m, W = g.d, g.d.margin, g.width
    x = m + d.nib.a
    g.bar_top(m, W - m, CAP)
    g.stem(x, CAP * 0.56, CAP - d.H)
    cx = W * 0.5
    rx = W * 0.42 - d.nib.a
    ry = CAP * 0.34 - d.nib.b
    cy = CAP * 0.34
    p = Path()
    p.arc(cx, cy, rx, ry, 140, -150)
    g.add_path(p, cap0=0)


def g_six(g):
    d, m, W = g.d, g.d.margin, g.width
    g.oval(W * 0.10, W * 0.90, -OV, CAP * 0.62)
    cx = W * 0.5
    rx = W * 0.40 - d.nib.a
    cy = CAP * 0.62
    ry = CAP - d.nib.b - cy
    p = Path()
    p.arc(cx, cy, rx, ry, 200, 40)
    g.add_path(p)


def g_seven(g):
    d, m, W = g.d, g.d.margin, g.width
    g.bar_top(m, W - m, CAP)
    g.diag((W - m, CAP - d.H), (W * 0.33, 0))


def g_eight(g):
    W = g.width
    g.oval(W * 0.10, W * 0.90, -OV, CAP * 0.57)
    g.oval(W * 0.075, W * 0.925, CAP * 0.50, CAP + OV)


def _mirror_180(g, fn):
    """Build ``fn`` into a temp glyph and append it rotated 180 degrees."""
    tmp = Glyph(g.d, "_tmp", g.width)
    tmp.width = g.width
    fn(tmp)
    cx, cy = g.width / 2.0, CAP / 2.0
    for c in tmp.contours:
        g.contours.append([(2 * cx - x, 2 * cy - y) for x, y in c])


def g_nine(g):
    _mirror_180(g, g_six)


# --------------------------------------------------------------------------
# punctuation & basic symbols
# --------------------------------------------------------------------------

def g_space(g):
    pass


def g_period(g):
    d, m, W = g.d, g.d.margin, g.width
    g.dot(W / 2.0, d.T * 0.52, d.T * 0.52)


def g_comma(g):
    d, W = g.d, g.width
    r = d.T * 0.52
    cx = W / 2.0
    g.dot(cx, d.T * 0.52, r)
    g.quad([(cx + r * 0.9, r),
            (cx + r * 0.55, -150),
            (cx - r * 0.55, -150),
            (cx - r * 0.2, r)])


def g_colon(g):
    d, W = g.d, g.width
    g.dot(W / 2.0, 380, d.T * 0.5)
    g.dot(W / 2.0, d.T * 0.52, d.T * 0.52)


def g_semicolon(g):
    g_colon(g)
    d, W = g.d, g.width
    r = d.T * 0.52
    cx = W / 2.0
    g.quad([(cx + r * 0.9, r),
            (cx + r * 0.55, -150),
            (cx - r * 0.55, -150),
            (cx - r * 0.2, r)])


def g_exclam(g):
    d, W = g.d, g.width
    x = W / 2.0
    g.stem(x, 175, CAP, cap1=90)
    g.dot(x, d.T * 0.52, d.T * 0.52)


def g_question(g):
    d, m, W = g.d, g.d.margin, g.width
    cx = W / 2.0
    rx = (W - 2 * m) / 2.0 - d.nib.a
    ry = 116.0
    cy = CAP - 116.0
    p = Path().move(cx + rx * math.cos(math.radians(30)),
                    cy + ry * math.sin(math.radians(30)))
    p.arc(cx, cy, rx, ry, 30, 240)
    p.curve(cx - 62, cy - 150, cx, 250, cx, 200)
    g.add_path(p, cap0=0, cap1=90)
    g.dot(cx, d.T * 0.52, d.T * 0.52)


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
    g.quad([(W * 0.30, 680), (W * 0.70, 680), (W * 0.58, 500), (W * 0.40, 500)])


def g_quotedbl(g):
    W = g.width
    g.quad([(W * 0.14, 680), (W * 0.40, 680), (W * 0.33, 500), (W * 0.20, 500)])
    g.quad([(W * 0.56, 680), (W * 0.82, 680), (W * 0.75, 500), (W * 0.62, 500)])


def g_quotedblleft(g):
    W = g.width
    _quote(g, W * 0.06, W * 0.34, 640, 500)
    _quote(g, W * 0.40, W * 0.68, 640, 500)


def g_quotedblright(g):
    W = g.width
    _quote(g, W * 0.32, W * 0.60, 640, 500)
    _quote(g, W * 0.66, W * 0.94, 640, 500)


def g_hyphen(g):
    d, W = g.d, g.width
    g.bar(22, W - 22, 300)


def g_endash(g):
    d, W = g.d, g.width
    g.bar(20, W - 20, 300)


def g_emdash(g):
    d, W = g.d, g.width
    g.bar(20, W - 20, 300)


def g_underscore(g):
    d, W = g.d, g.width
    g.bar(10, W - 10, -60)


def g_parenleft(g):
    m, W = g.d.margin, g.width
    g.arc_ring(W * 0.20, W * 1.70, -120, 850, 118, 242, cap0=None, cap1=None)


def g_parenright(g):
    m, W = g.d.margin, g.width
    g.arc_ring(-W * 0.70, W * 0.80, -120, 850, -62, 62, cap0=None, cap1=None)


def g_bracketleft(g):
    d, W = g.d, g.width
    x0, x1 = 40.0, W - 30.0
    g.stem(x0, -110, 830)
    g.bar(x0, x1, -110)
    g.bar(x0, x1, 830)


def g_bracketright(g):
    d, W = g.d, g.width
    x0, x1 = 30.0, W - 40.0
    g.stem(x1, -110, 830)
    g.bar(x0, x1, -110)
    g.bar(x0, x1, 830)


def _brace(g, opening):
    d, W = g.d, g.width
    if opening:          # '{'
        x_end, x_stem, x_spike = W * 0.88, W * 0.60, W * 0.18
    else:                # '}'
        x_end, x_stem, x_spike = W * 0.12, W * 0.40, W * 0.82
    yt, yb = 820.0, -100.0
    ym = (yt + yb) / 2.0
    p = Path().move(x_end, yt)
    p.curve(x_stem, yt, x_stem, yt - 80, x_stem, yt - 160)
    p.line(x_stem, ym + 34)
    p.line(x_spike, ym)
    p.line(x_stem, ym - 34)
    p.line(x_stem, yb + 160)
    p.curve(x_stem, yb + 80, x_stem, yb, x_end, yb)
    g.add_path(p)


def g_braceleft(g):
    _brace(g, True)


def g_braceright(g):
    _brace(g, False)


def g_slash(g):
    d, W = g.d, g.width
    g.diag((50, -60), (W - 50, 790))


def g_backslash(g):
    d, W = g.d, g.width
    g.diag((50, 790), (W - 50, -60))


def g_bar(g):
    d, W = g.d, g.width
    g.stem(W / 2.0, -170, 800)


def g_at(g):
    d, m, W = g.d, g.d.margin, g.width
    # outer ring, nearly closed: a single opening at the lower right
    g.arc_ring(W * 0.06, W * 0.94, CAP * 0.08, CAP * 0.92, 350, 680,
               cap0=None, cap1=None)
    # inner 'a' bowl
    g.oval(W * 0.24, W * 0.66, CAP * 0.34, CAP * 0.64)
    # stem of the inner 'a' curling out into the tail
    p = Path().move(W * 0.66, CAP * 0.64)
    p.line(W * 0.66, CAP * 0.42)
    p.curve(W * 0.66, CAP * 0.34, W * 0.70, CAP * 0.31, W * 0.74, CAP * 0.34)
    g.add_path(p)


def g_hash(g):
    d, m, W = g.d, g.d.margin, g.width
    for x in (W * 0.38, W * 0.66):
        g.stem(x, 40, 690, cap0=16, cap1=16)
    g.bar(70, W - 60, 250)
    g.bar(70, W - 60, 480)


def g_dollar(g):
    g_S(g)
    cx = g.width / 2.0
    w = g.d.T * 0.52
    g.rect(cx - w / 2.0, -84, cx + w / 2.0, CAP + 84)


def g_percent(g):
    d, m, W = g.d, g.d.margin, g.width
    g.oval(W * 0.06, W * 0.38, CAP * 0.56, CAP)
    g.oval(W * 0.62, W * 0.94, 0, CAP * 0.44)
    g.diag((W * 0.16, 0), (W * 0.84, CAP))


def g_ampersand(g):
    d, W = g.d, g.width
    # upper loop: a closed ring, smaller than the lower bowl
    g.oval(W * 0.15, W * 0.63, CAP * 0.55, CAP)
    # lower bowl: open across the upper right, closed by the leg
    g.arc_ring(W * 0.08, W * 0.70, -OV, CAP * 0.58, 100, 330,
               cap0=None, cap1=None)
    # leg: leaves the upper ring and runs to the baseline
    g.diag((W * 0.63, CAP * 0.78), (W * 0.86, 0.0),
           cap0=None, cap1=None)


def g_asterisk(g):
    d, W = g.d, g.width
    cx, cy = W / 2.0, 620.0
    r = 105.0
    for ang in (90, 30, 150):
        a = math.radians(ang)
        g.diag((cx - r * math.cos(a), cy - r * math.sin(a)),
               (cx + r * math.cos(a), cy + r * math.sin(a)))


def g_plus(g):
    d, W = g.d, g.width
    cx, cy = W / 2.0, 300.0
    g.bar(70, W - 70, cy)
    g.stem(cx, cy - 130, cy + 130)


def g_equal(g):
    d, W = g.d, g.width
    g.bar(70, W - 70, 230)
    g.bar(70, W - 70, 380)


def g_less(g):
    d, W = g.d, g.width
    p = Path().move(W - 80, 440).line(80, 290).line(W - 80, 140)
    g.add_path(p)


def g_greater(g):
    d, W = g.d, g.width
    p = Path().move(80, 440).line(W - 80, 290).line(80, 140)
    g.add_path(p)


def g_degree(g):
    W = g.width
    g.oval(W * 0.22, W * 0.78, CAP - 190, CAP - 20)


def g_bullet(g):
    d, W = g.d, g.width
    g.dot(W / 2.0, 300, d.T * 0.58)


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

    # caps
    add("A", 700, g_A); add("B", 650, g_B); add("C", 690, g_C); add("D", 700, g_D)
    add("E", 610, g_E); add("F", 590, g_F); add("G", 720, g_G); add("H", 730, g_H)
    add("I", 260, g_I); add("J", 520, g_J); add("K", 680, g_K); add("L", 580, g_L)
    add("M", 890, g_M); add("N", 740, g_N); add("O", 750, g_O); add("P", 640, g_P)
    add("Q", 750, g_Q); add("R", 660, g_R); add("S", 640, g_S); add("T", 620, g_T)
    add("U", 720, g_U); add("V", 700, g_V); add("W", 990, g_W); add("X", 690, g_X)
    add("Y", 650, g_Y); add("Z", 620, g_Z)
    # lowers
    add("a", 560, g_a); add("b", 600, g_b); add("c", 540, g_c); add("d", 600, g_d)
    add("e", 570, g_e); add("f", 380, g_f); add("g", 590, g_g); add("h", 590, g_h)
    add("i", 250, g_i); add("j", 260, g_j); add("k", 560, g_k); add("l", 250, g_l)
    add("m", 890, g_m); add("n", 590, g_n); add("o", 600, g_o); add("p", 600, g_p)
    add("q", 600, g_q); add("r", 420, g_r); add("s", 520, g_s); add("t", 390, g_t)
    add("u", 590, g_u); add("v", 540, g_v); add("w", 800, g_w); add("x", 550, g_x)
    add("y", 540, g_y); add("z", 500, g_z)
    # digits
    for ch, fn in zip(DIGITS, (g_zero, g_one, g_two, g_three, g_four,
                               g_five, g_six, g_seven, g_eight, g_nine)):
        add(ch, 590, fn)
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


def build_glyph(d: Design, name):
    if name not in TABLE:
        raise KeyError(name)
    base, fn = TABLE[name]
    g = Glyph(d, name, base)
    fn(g)
    return g.finalize()

"""Geometry engine for Antares Grotesk.

Designs are authored as *centre-line skeletons* stroked with an elliptical nib
(so vertical stems are slightly heavier than horizontal bars, like a
grotesque).  Strokes are merged with a boolean union and the resulting polygon
outlines are re-fitted to cubic Beziers, which keeps the final glyphs clean:
no overlapping contours, no stray points, editable curves.

All coordinates are in font units (1000 upem) with y up.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import pathops

# --------------------------------------------------------------------------
# small helpers
# --------------------------------------------------------------------------

def _norm(x, y):
    L = math.hypot(x, y)
    if L == 0.0:
        return 0.0, 0.0
    return x / L, y / L


def signed_area(pts):
    a = 0.0
    n = len(pts)
    for i in range(n):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % n]
        a += x0 * y1 - x1 * y0
    return a * 0.5


def ensure_direction(pts, ccw=True):
    a = signed_area(pts)
    if (a < 0) == ccw:
        return list(reversed(pts))
    return list(pts)


def dedupe(pts, eps=0.05, closed=False):
    out = []
    for p in pts:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > eps:
            out.append(p)
    if closed and len(out) > 1 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) <= eps:
        out.pop()
    return out


# --------------------------------------------------------------------------
# path builder
# --------------------------------------------------------------------------

class Path:
    """A small cubic path builder (absolute coordinates)."""

    def __init__(self):
        self.segs = []          # ('M', p) ('L', p) ('C', c1, c2, p) ('Z',)
        self.cur = (0.0, 0.0)
        self.start = (0.0, 0.0)

    # -- construction ------------------------------------------------------
    def move(self, x, y):
        self.segs.append(("M", (float(x), float(y))))
        self.cur = self.start = (float(x), float(y))
        return self

    def line(self, x, y):
        self.segs.append(("L", (float(x), float(y))))
        self.cur = (float(x), float(y))
        return self

    def curve(self, x1, y1, x2, y2, x, y):
        self.segs.append(("C", (float(x1), float(y1)),
                          (float(x2), float(y2)), (float(x), float(y))))
        self.cur = (float(x), float(y))
        return self

    def close(self):
        self.segs.append(("Z",))
        self.cur = self.start
        return self

    # -- primitives --------------------------------------------------------
    def arc(self, cx, cy, rx, ry, a0, a1):
        """Elliptical arc from angle a0 to a1 (degrees, signed sweep)."""
        p0 = (cx + rx * math.cos(math.radians(a0)),
              cy + ry * math.sin(math.radians(a0)))
        if not self.segs or self.segs[-1][0] == "Z":
            self.move(*p0)
        else:
            if math.hypot(self.cur[0] - p0[0], self.cur[1] - p0[1]) > 0.75:
                raise ValueError("arc discontinuity %.1f %.1f -> %.1f %.1f"
                                 % (self.cur[0], self.cur[1], p0[0], p0[1]))
        n = max(1, int(math.ceil(abs(a1 - a0) / 90.0)))
        for i in range(n):
            t0 = math.radians(a0 + (a1 - a0) * i / n)
            t1 = math.radians(a0 + (a1 - a0) * (i + 1) / n)
            dt = t1 - t0
            k = 4.0 / 3.0 * math.tan(dt / 4.0)
            p0 = (cx + rx * math.cos(t0), cy + ry * math.sin(t0))
            p1 = (cx + rx * math.cos(t1), cy + ry * math.sin(t1))
            d0 = (-rx * math.sin(t0), ry * math.cos(t0))
            d1 = (-rx * math.sin(t1), ry * math.cos(t1))
            c1 = (p0[0] + k * d0[0], p0[1] + k * d0[1])
            c2 = (p1[0] - k * d1[0], p1[1] - k * d1[1])
            self.segs.append(("C", c1, c2, p1))
            self.cur = p1
        return self

    def quad_to_curve(self, *args):
        raise NotImplementedError

    # -- convenience -------------------------------------------------------
    def line_to(self, pt):
        return self.line(pt[0], pt[1])

    def curve_to(self, c1, c2, pt):
        return self.curve(c1[0], c1[1], c2[0], c2[1], pt[0], pt[1])

    def is_closed(self):
        return bool(self.segs) and self.segs[-1][0] == "Z"

    def transformed(self, fn):
        out = Path()
        for s in self.segs:
            if s[0] == "M":
                out.move(*fn(*s[1]))
            elif s[0] == "L":
                out.line(*fn(*s[1]))
            elif s[0] == "C":
                out.curve(*fn(*s[1]), *fn(*s[2]), *fn(*s[3]))
            else:
                out.close()
        return out


# --------------------------------------------------------------------------
# sampling
# --------------------------------------------------------------------------

@dataclass
class Sample:
    p: tuple
    t: tuple        # unit tangent
    seg_index: int


def _cubic_point(p0, c1, c2, p3, t):
    mt = 1.0 - t
    a = mt * mt * mt
    b = 3 * mt * mt * t
    c = 3 * mt * t * t
    d = t * t * t
    return (a * p0[0] + b * c1[0] + c * c2[0] + d * p3[0],
            a * p0[1] + b * c1[1] + c * c2[1] + d * p3[1])


def _cubic_tangent(p0, c1, c2, p3, t):
    mt = 1.0 - t
    x = 3 * mt * mt * (c1[0] - p0[0]) + 6 * mt * t * (c2[0] - c1[0]) + 3 * t * t * (p3[0] - c2[0])
    y = 3 * mt * mt * (c1[1] - p0[1]) + 6 * mt * t * (c2[1] - c1[1]) + 3 * t * t * (p3[1] - c2[1])
    return _norm(x, y)


def sample_path(path: Path, tol=0.6, max_step=0.08):
    """Return list of Samples with unit tangents.

    Lines contribute their endpoints; cubics are adaptively subsampled.
    The start point's tangent is taken from the first real segment.
    """
    samples = []
    cur = (0.0, 0.0)
    start = (0.0, 0.0)
    pending = None            # start point waiting for a tangent
    prev_t = None

    def flush(p, t):
        nonlocal pending
        if pending is not None and math.hypot(pending[0] - p[0], pending[1] - p[1]) < 1e-9:
            samples.append(Sample(pending, t, len(samples)))
            pending = None

    for seg in path.segs:
        kind = seg[0]
        if kind == "M":
            cur = start = seg[1]
            pending = cur
            prev_t = None
        elif kind == "L":
            p1 = seg[1]
            t = _norm(p1[0] - cur[0], p1[1] - cur[1])
            if t == (0.0, 0.0):
                continue
            flush(cur, t)
            samples.append(Sample(p1, t, len(samples)))
            cur = p1
            prev_t = t
        elif kind == "C":
            c1, c2, p3 = seg[1], seg[2], seg[3]
            p0 = cur
            t_start = _cubic_tangent(p0, c1, c2, p3, 0.0)
            if t_start == (0.0, 0.0):
                t_start = _norm(c1[0] - p0[0], c1[1] - p0[1])
            flush(cur, t_start)
            L = (math.hypot(c1[0] - p0[0], c1[1] - p0[1]) +
                 math.hypot(c2[0] - c1[0], c2[1] - c1[1]) +
                 math.hypot(p3[0] - c2[0], p3[1] - c2[1]))
            n = max(3, int(math.ceil(L / max(tol * 22.0, 1.0))))
            n = min(n, 64)
            for i in range(1, n + 1):
                t = i / n
                p = _cubic_point(p0, c1, c2, p3, t)
                tg = _cubic_tangent(p0, c1, c2, p3, t)
                if tg == (0.0, 0.0):
                    tg = prev_t or t_start
                samples.append(Sample(p, tg, len(samples)))
                prev_t = tg
            cur = p3
        elif kind == "Z":
            if pending is not None:
                t = prev_t or (1.0, 0.0)
                samples.append(Sample(pending, t, len(samples)))
                pending = None
            if math.hypot(cur[0] - start[0], cur[1] - start[1]) > 1e-6:
                samples.append(Sample(start, prev_t or (1.0, 0.0), len(samples)))
            cur = start
    if pending is not None:
        samples.append(Sample(pending, prev_t or (1.0, 0.0), len(samples)))
    # merge duplicated first/last sample for closed paths
    if len(samples) > 2:
        a, b = samples[0].p, samples[-1].p
        if math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6:
            samples.pop()
    return samples


# --------------------------------------------------------------------------
# stroking
# --------------------------------------------------------------------------

class Nib:
    """Elliptical nib.  a = half thickness across vertical stems,
    b = half thickness across horizontal bars."""

    def __init__(self, a, b):
        self.a = a
        self.b = b

    def offset(self, nx, ny):
        return math.hypot(self.a * nx, self.b * ny)

    def __repr__(self):
        return f"Nib(a={self.a:.1f}, b={self.b:.1f})"


def _clip_halfplane(poly, point, out_normal):
    """Keep points with dot(p-point, out_normal) <= 0."""
    ox, oy = out_normal
    px, py = point
    out = []
    n = len(poly)
    for i in range(n):
        a = poly[i]
        b = poly[(i + 1) % n]
        da = (a[0] - px) * ox + (a[1] - py) * oy
        db = (b[0] - px) * ox + (b[1] - py) * oy
        ina = da <= 0.0
        inb = db <= 0.0
        if ina:
            out.append(a)
        if ina != inb:
            # intersection
            denom = da - db
            if abs(denom) > 1e-12:
                t = da / denom
                out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def _cap_clip(poly, point, tangent, outward, angle_deg, keep_pt):
    """Cut a stroke end with a straight facet.

    angle_deg is the angle of the *cut line* (degrees).  ``None`` means a
    perpendicular butt cap.  The half-plane that is retained is the one
    containing ``keep_pt`` (normally the stroke centroid), which keeps the
    operation independent of how the skeleton happens to be traversed.
    """
    if angle_deg is None:
        nx, ny = tangent[0] * outward, tangent[1] * outward
    else:
        a = math.radians(angle_deg)
        dx, dy = math.cos(a), math.sin(a)
        n1 = (-dy, dx)
        n2 = (dy, -dx)
        cx, cy = keep_pt[0] - point[0], keep_pt[1] - point[1]
        # choose the normal that puts keep_pt on the kept (negative) side
        nx, ny = n1 if (n1[0] * cx + n1[1] * cy) <= 0 else n2
    return _clip_halfplane(poly, point, (nx, ny))


def stroke(path: Path, nib: Nib, cap_start=None, cap_end=None, samples=None):
    """Stroke a path.

    cap_* : None -> perpendicular flat cap; number -> angle (degrees) of the
            straight cut across the stroke end.
    Returns list of contours (lists of points).
    """
    if samples is None:
        samples = sample_path(path)
    pts = [s.p for s in samples]
    tans = [s.t for s in samples]
    if len(pts) < 2:
        return []

    # Better tangents: centred differences for smooth joins
    smooth = []
    for i in range(len(pts)):
        if 0 < i < len(pts) - 1:
            dx = pts[i + 1][0] - pts[i - 1][0]
            dy = pts[i + 1][1] - pts[i - 1][1]
            tg = _norm(dx, dy)
            if tg == (0.0, 0.0):
                tg = tans[i]
        else:
            tg = tans[i]
        smooth.append(tg)

    left, right = [], []
    for p, tg in zip(pts, smooth):
        nx, ny = -tg[1], tg[0]          # left normal
        d = nib.offset(nx, ny)
        left.append((p[0] + nx * d, p[1] + ny * d))
        right.append((p[0] - nx * d, p[1] - ny * d))

    closed = path.is_closed()
    if closed:
        # For a CCW path the *left* offset lies toward the interior, so it is
        # the inner (counter) boundary; the right offset is the outer edge.
        # Outer must be CCW and the counter CW for correct non-zero filling.
        outer = ensure_direction(dedupe(right, closed=True), ccw=True)
        inner = ensure_direction(dedupe(left, closed=True), ccw=False)
        return [outer, inner]

    poly = list(left) + list(reversed(right))
    poly = dedupe(poly, closed=True)

    # caps (clip before fitting); keep the side containing the stroke centre
    if not pts:
        return []
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    keep = (cx, cy)
    if cap_end is not None:
        poly = _cap_clip(poly, pts[-1], smooth[-1], 1.0, cap_end, keep)
    if cap_start is not None:
        poly = _cap_clip(poly, pts[0], smooth[0], -1.0, cap_start, keep)

    poly = dedupe(poly, closed=True)
    if len(poly) > 3 and abs(signed_area(poly)) > 1e-3:
        poly = ensure_direction(poly, ccw=True)
    return [poly]


# --------------------------------------------------------------------------
# boolean union
# --------------------------------------------------------------------------

def union_contours(contours):
    """Boolean-union contours (solids CCW, holes CW) and return polygons."""
    p = pathops.Path()
    pen = p.getPen()
    for c in contours:
        if len(c) < 3:
            continue
        pen.moveTo(c[0])
        for pt in c[1:]:
            pen.lineTo(pt)
        pen.closePath()
    p.fillType = pathops.FillType.WINDING
    try:
        u = pathops.simplify(p, fix_winding=True)
    except Exception:
        return contours
    out = []
    for sub in u.contours:
        pts = []
        for verb, args in sub.segments:
            if verb in ("moveTo", "lineTo"):
                pts.append(args[0])
        pts = dedupe(pts, closed=True)
        if len(pts) >= 3:
            out.append(pts)
    return out


def _contours_to_path(contours):
    p = pathops.Path()
    pen = p.getPen()
    for c in contours:
        if len(c) < 3:
            continue
        pen.moveTo(c[0])
        for pt in c[1:]:
            pen.lineTo(pt)
        pen.closePath()
    p.fillType = pathops.FillType.WINDING
    return p


def subtract_contours(solids, cuts):
    """Boolean-difference ``cuts`` from ``solids`` and return polygons."""
    try:
        segs = list(pathops.op(_contours_to_path(solids),
                               _contours_to_path(cuts),
                               pathops.PathOp.DIFFERENCE))
    except Exception:
        return solids
    out = []
    pts = []
    for verb, args in segs:
        if verb == pathops.PathVerb.MOVE:
            if len(pts) >= 3:
                out.append(dedupe(pts, closed=True))
            pts = [args[0]]
        elif verb in (pathops.PathVerb.LINE, pathops.PathVerb.QUAD,
                      pathops.PathVerb.CUBIC):
            pts.append(args[-1])
        elif verb == pathops.PathVerb.CLOSE:
            if len(pts) >= 3:
                out.append(dedupe(pts, closed=True))
            pts = []
    if len(pts) >= 3:
        out.append(dedupe(pts, closed=True))
    return out


# --------------------------------------------------------------------------
# curve fitting (Schneider style)
# --------------------------------------------------------------------------

def _dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def _bez(p0, c1, c2, p3, t):
    return _cubic_point(p0, c1, c2, p3, t)


def _chord_params(pts):
    n = len(pts)
    u = [0.0]
    for i in range(1, n):
        u.append(u[-1] + _dist(pts[i], pts[i - 1]))
    L = u[-1]
    if L <= 0:
        return [i / (n - 1) for i in range(n)]
    return [x / L for x in u]


def _fit_cubic_once(pts, u, t1, t2):
    """Least squares alpha for fixed endpoints/tangents. Returns (c1,c2)."""
    p0 = pts[0]
    p3 = pts[-1]
    n = len(pts)
    # basis
    C00 = C01 = C11 = X0 = X1 = 0.0
    for i in range(n):
        t = u[i]
        mt = 1.0 - t
        b0 = mt * mt * mt
        b1 = 3 * mt * mt * t
        b2 = 3 * mt * t * t
        b3 = t * t * t
        A = (b1 * t1[0], b1 * t1[1])
        B = (-b2 * t2[0], -b2 * t2[1])
        tmp = (pts[i][0] - (b0 + b1) * p0[0] - (b2 + b3) * p3[0],
               pts[i][1] - (b0 + b1) * p0[1] - (b2 + b3) * p3[1])
        C00 += A[0] * A[0] + A[1] * A[1]
        C01 += A[0] * B[0] + A[1] * B[1]
        C11 += B[0] * B[0] + B[1] * B[1]
        X0 += A[0] * tmp[0] + A[1] * tmp[1]
        X1 += B[0] * tmp[0] + B[1] * tmp[1]
    det = C00 * C11 - C01 * C01
    if abs(det) < 1e-9:
        a1 = a2 = _dist(p0, p3) / 3.0
    else:
        a1 = (X0 * C11 - X1 * C01) / det
        a2 = (X1 * C00 - X0 * C01) / det
    a1 = max(a1, 0.0)
    a2 = max(a2, 0.0)
    # avoid wild overshoot
    chord = _dist(p0, p3)
    lim = chord * 1.8 + 1e-6
    a1 = min(a1, lim)
    a2 = min(a2, lim)
    return (p0[0] + a1 * t1[0], p0[1] + a1 * t1[1]), (p3[0] - a2 * t2[0], p3[1] - a2 * t2[1])


def _max_error(pts, u, c1, c2):
    p0, p3 = pts[0], pts[-1]
    worst = 0.0
    idx = 0
    for i, t in enumerate(u):
        p = _bez(p0, c1, c2, p3, t)
        d = _dist(p, pts[i])
        if d > worst:
            worst = d
            idx = i
    return worst, idx


def _reparam(pts, u, c1, c2):
    """One Newton-Raphson step of parameter correction."""
    p0, p3 = pts[0], pts[-1]
    out = list(u)
    for i in range(1, len(pts) - 1):
        t = u[i]
        p = _bez(p0, c1, c2, p3, t)
        mt = 1 - t
        d1 = (3 * mt * mt * (c1[0] - p0[0]) + 6 * mt * t * (c2[0] - c1[0]) + 3 * t * t * (p3[0] - c2[0]),
              3 * mt * mt * (c1[1] - p0[1]) + 6 * mt * t * (c2[1] - c1[1]) + 3 * t * t * (p3[1] - c2[1]))
        d2 = (6 * mt * (c2[0] - 2 * c1[0] + p0[0]) + 6 * t * (p3[0] - 2 * c2[0] + c1[0]),
              6 * mt * (c2[1] - 2 * c1[1] + p0[1]) + 6 * t * (p3[1] - 2 * c2[1] + c1[1]))
        num = (p[0] - pts[i][0]) * d1[0] + (p[1] - pts[i][1]) * d1[1]
        den = d1[0] ** 2 + d1[1] ** 2 + (p[0] - pts[i][0]) * d2[0] + (p[1] - pts[i][1]) * d2[1]
        if abs(den) > 1e-9:
            nt = t - num / den
            if 0.0 < nt < 1.0:
                out[i] = nt
    # keep monotone
    for i in range(1, len(out)):
        if out[i] <= out[i - 1]:
            out[i] = out[i - 1] + 1e-6
    return out


def _fit_run(pts, t1, t2, tol, depth=0):
    """Fit a cubic bezier through pts. Returns list of ('C',c1,c2,p3)."""
    p0, p3 = pts[0], pts[-1]
    if len(pts) == 2 or _dist(p0, p3) < 1e-6:
        return [("L", p3)]
    u = _chord_params(pts)
    c1, c2 = _fit_cubic_once(pts, u, t1, t2)
    for _ in range(2):
        u = _reparam(pts, u, c1, c2)
        c1, c2 = _fit_cubic_once(pts, u, t1, t2)
    err, idx = _max_error(pts, u, c1, c2)
    if err <= tol or depth >= 12 or len(pts) < 4 or idx <= 0 or idx >= len(pts) - 1:
        return [("C", c1, c2, p3)]
    # split
    a = pts[:idx + 1]
    b = pts[idx:]
    # tangent at split from neighbours
    tp = _norm(b[1][0] - a[-2][0], b[1][1] - a[-2][1])
    if tp == (0.0, 0.0):
        tp = t1
    left = _fit_run(a, t1, tp, tol, depth + 1)
    right = _fit_run(b, tp, t2, tol, depth + 1)
    return left + right


def _run_segments(run, tol):
    """Fit one open run of points (between two corners) to segments."""
    run = dedupe(run)
    if len(run) < 2:
        return []
    t0 = _norm(run[1][0] - run[0][0], run[1][1] - run[0][1])
    t1 = _norm(run[-1][0] - run[-2][0], run[-1][1] - run[-2][1])
    return _fit_run(run, t0, t1, tol)


def fit_contour(pts, tol=0.45, corner_angle=38.0):
    """Fit a closed polygon to a single closed cubic subpath.

    Returns a list with at most one entry: [(start_pt, [segments...])].
    A contour is one continuous outline, so all corner runs are joined into
    one subpath (each individual run is *not* a closed contour on its own).
    """
    pts = dedupe(pts, closed=True)
    n = len(pts)
    if n < 3:
        return []
    # Corner detection.  A single window can miss a real 90-degree corner
    # when the two adjoining runs have very different lengths (e.g. the short
    # bottom edge of an f crossbar next to the long stem), so take the widest
    # turn over two window sizes.
    ang = []
    for i in range(n):
        best = 0.0
        for k in (1, 2):
            a = pts[(i - k) % n]
            b = pts[i]
            c = pts[(i + k) % n]
            v1 = _norm(b[0] - a[0], b[1] - a[1])
            v2 = _norm(c[0] - b[0], c[1] - b[1])
            dot = max(-1.0, min(1.0, v1[0] * v2[0] + v1[1] * v2[1]))
            best = max(best, math.degrees(math.acos(dot)))
        ang.append(best)
    corners = []
    for i in range(n):
        if ang[i] > corner_angle:
            corners.append(i)

    if not corners:
        # smooth closed loop: fit as two halves starting at point 0
        run = pts + [pts[0]]
        m = len(run) // 2
        a = run[:m + 1]
        b = run[m:] + [run[0]]
        tmid = _norm(a[-1][0] - a[-2][0], a[-1][1] - a[-2][1])
        t0 = _norm(a[1][0] - a[0][0], a[1][1] - a[0][1])
        segs = _fit_run(a, t0, tmid, tol) + _fit_run(b, tmid, t0, tol)
        return [(run[0], segs)]

    # Walk the polygon from the first corner all the way around, collecting
    # the fitted segments of every run into one continuous subpath.
    start = pts[corners[0]]
    all_segs = []
    for j in range(len(corners)):
        i0 = corners[j]
        i1 = corners[(j + 1) % len(corners)]
        if i1 > i0:
            run = pts[i0:i1 + 1]
        else:
            run = pts[i0:] + pts[:i1 + 1]
        all_segs.extend(_run_segments(run, tol))
    if not all_segs:
        return []
    return [(start, all_segs)]


def contours_to_cubics(contours, tol=0.45):
    out = []
    for c in contours:
        out.extend(fit_contour(c, tol=tol))
    return out

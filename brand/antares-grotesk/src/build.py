"""Build the Antares Grotesk font family (TTF, OTF, WOFF2)."""
from __future__ import annotations

import os
import sys
import math

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.misc.transform import Transform
from fontTools.ttLib import newTable
from fontTools.ttLib.tables._k_e_r_n import KernTable_format_0

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from geom import _cubic_point
import glyphs as G
from weightdata import ADV_SLOPE, INK_REF, INK_SLOPE, LSB_DELTA
from italdata import ITAL_INK, ITAL_INK_SLOPE, ITAL_LSB, ITAL_LSB_DELTA
from boxdata import (BOX, IBOX, ADV as SYM_ADV, LSB as SYM_LSB,
                     LSB_ITAL as SYM_LSB_ITAL)


def _lerp(pair, b):
    a, c = pair
    return a + (c - a) * 3.0 * b


def _box_lerp(pair, b):
    (x0, y0, x1, y1), (X0, Y0, X1, Y1) = pair
    k = 3.0 * b
    return (x0 + (X0 - x0) * k, y0 + (Y0 - y0) * k,
            x1 + (X1 - x1) * k, y1 + (Y1 - y1) * k)

FAMILY = "Antares Grotesk"
VERSION = "1.000"
YEAR = "2026"
COPYRIGHT = ("Copyright 2026 The Antares Grotesk Project Authors. "
             "Antares Grotesk is an original typeface released under the "
             "SIL Open Font License 1.1.")
LICENSE_DESC = ("This Font Software is licensed under the SIL Open Font License, "
                "Version 1.1. This license is available with a FAQ at: "
                "https://openfontlicense.org")

WEIGHTS = [
    # (weight class, style suffix, italic)
    (400, "Regular", False),
    (400, "Italic", True),
    (500, "Medium", False),
    (500, "Medium Italic", True),
    (600, "SemiBold", False),
    (600, "SemiBold Italic", True),
    (700, "Bold", False),
    (700, "Bold Italic", True),
]

STYLES = {"Regular": 400, "Medium": 500, "SemiBold": 600, "Bold": 700}


# --------------------------------------------------------------------------
# outline utilities
# --------------------------------------------------------------------------

def shear_subs(subs, slant_deg):
    if not slant_deg:
        return subs
    t = math.tan(math.radians(slant_deg))
    out = []
    for start, segs in subs:
        s2 = (start[0] + start[1] * t, start[1])
        nsegs = []
        for s in segs:
            if s[0] == "L":
                p = s[1]
                nsegs.append(("L", (p[0] + p[1] * t, p[1])))
            else:
                c1, c2, p = s[1], s[2], s[3]
                nsegs.append(("C",
                              (c1[0] + c1[1] * t, c1[1]),
                              (c2[0] + c2[1] * t, c2[1]),
                              (p[0] + p[1] * t, p[1])))
        out.append((s2, nsegs))
    return out


def scale_subs(subs, ox, oy, sx, sy):
    """Uniformly-ish scale outlines about the point (ox, oy)."""
    def tr(p):
        return (ox + (p[0] - ox) * sx, oy + (p[1] - oy) * sy)

    out = []
    for start, segs in subs:
        s2 = tr(start)
        nsegs = []
        for s in segs:
            if s[0] == "L":
                nsegs.append(("L", tr(s[1])))
            else:
                nsegs.append(("C", tr(s[1]), tr(s[2]), tr(s[3])))
        out.append((s2, nsegs))
    return out


def translate_subs(subs, dx, dy):
    out = []
    for start, segs in subs:
        s2 = (start[0] + dx, start[1] + dy)
        nsegs = []
        for s in segs:
            if s[0] == "L":
                p = s[1]
                nsegs.append(("L", (p[0] + dx, p[1] + dy)))
            else:
                c1, c2, p = s[1], s[2], s[3]
                nsegs.append(("C",
                              (c1[0] + dx, c1[1] + dy),
                              (c2[0] + dx, c2[1] + dy),
                              (p[0] + dx, p[1] + dy)))
        out.append((s2, nsegs))
    return out


def draw_subs(pen, subs):
    for start, segs in subs:
        pen.moveTo(start)
        cur = start
        for s in segs:
            if s[0] == "L":
                pen.lineTo(s[1])
                cur = s[1]
            else:
                pen.curveTo(s[1], s[2], s[3])
                cur = s[3]
        pen.closePath()


def subs_bounds(subs):
    xs, ys = [], []
    for start, segs in subs:
        pts = [start]
        cur = start
        for s in segs:
            if s[0] == "L":
                pts.append(s[1])
                cur = s[1]
            else:
                c1, c2, p = s[1], s[2], s[3]
                for i in range(9):
                    pts.append(_cubic_point(cur, c1, c2, p, i / 8.0))
                cur = p
        for p in pts:
            xs.append(p[0])
            ys.append(p[1])
    return (min(xs), min(ys), max(xs), max(ys)) if xs else (0, 0, 0, 0)


# --------------------------------------------------------------------------
# glyph set
# --------------------------------------------------------------------------

# combining marks / accents are built in marks.py; accented letters are
# composed geometrically there.
from marks import ACCENTS, COMPOSITES, SPECIAL, compose_glyph


def base_glyph_names():
    names = ["space", "period", "comma", "colon", "semicolon", "exclam",
             "question", "quoteleft", "quoteright", "quotesingle", "quotedbl",
             "quotedblleft", "quotedblright", "hyphen", "endash", "emdash", "underscore",
             "parenleft", "parenright", "bracketleft", "bracketright",
             "braceleft", "braceright", "slash", "backslash", "bar", "at",
             "asciicircum", "asciitilde",
             "numbersign", "dollar", "percent", "ampersand", "asterisk",
             "plus", "equal", "less", "greater", "degree", "bullet",
             "ellipsis", "plusminus", "multiply", "divide", "copyright",
             "registered", "section", "paragraph", "trademark", "Euro",
             "sterling", "yen", "cent", "arrowright", "arrowleft",
             "arrowup", "arrowdown", "dagger", "daggerdbl", "periodcentered",
             "nbspace", "sfthyphen", "exclamdown", "questiondown", "currency",
             "brokenbar", "logicalnot", "mu", "dotlessi", "kgreenlandic",
             "longs", "florin", "minus", "notequal", "lessequal",
             "greaterequal", "approxequal", "infinity",
             "guillemotleft", "guillemotright", "guilsinglleft",
             "guilsinglright"]
    return list(G.UPPER) + list(G.LOWER) + list(G.DIGITS) + names


def solve_ink(design, name, italic):
    """Build a glyph and correct its drawing width so the ink lands on the
    reference width for this weight.  Shared by standalone glyphs and by the
    bases of accented composites so both draw identical letterforms."""
    width, subs = G.build_glyph(design, name)
    b = design.b
    if italic:
        tgt = ITAL_INK.get(name)
        if tgt is not None:
            tgt *= 1.0 + ITAL_INK_SLOPE.get(name, design.ink_slope) * b
    else:
        tgt = INK_REF.get(name)
        if tgt is not None:
            tgt *= 1.0 + INK_SLOPE.get(name, design.ink_slope) * b

    slant = 11.5 if italic else 0.0

    def ink_of(ss):
        bb = subs_bounds(shear_subs(ss, slant) if slant else ss)
        return bb[2] - bb[0]

    if tgt is not None:
        got = ink_of(subs)
        if abs(tgt - got) > 1.25:
            start = design.width_extra.get(name, 0.0)
            design.width_extra[name] = start + (tgt - got)
            w2, s2 = G.build_glyph(design, name)
            got2 = ink_of(s2)
            if abs(got2 - got) < 0.45 * abs(tgt - got):
                # Width barely moves this glyph's ink; leave it alone.
                design.width_extra[name] = start
                width, subs = G.build_glyph(design, name)
            else:
                width, subs = w2, s2
                for _ in range(2):
                    if abs(tgt - got2) <= 1.0:
                        break
                    design.width_extra[name] = (
                        design.width_extra[name] + (tgt - got2))
                    width, subs = G.build_glyph(design, name)
                    got2 = ink_of(subs)
    design.width_extra.pop(name, None)
    return width, subs


def make_glyph(design, name, italic):
    slant = 11.5 if italic else 0.0
    if name in G.TABLE:
        width, subs = solve_ink(design, name, italic)
    else:
        width, subs = compose_glyph(design, name)

    b = design.b
    base = COMPOSITES[name][0] if name in COMPOSITES else None

    # Layout advance is set independently of the drawing width so that the
    # ink can sit at the correct optical size while spacing stays on the
    # reference grid.  Accented letters keep their base letter's advance.
    if name in G.ADV:
        adv = G.ADV[name] * (1.0 + ADV_SLOPE.get(name, design.adv_slope) * b)
    elif base is not None and base in G.ADV:
        adv = G.ADV[base] * (1.0 + ADV_SLOPE.get(base, design.adv_slope) * b)
    elif name in SYM_ADV:
        adv = _lerp(SYM_ADV[name], b)
    else:
        adv = width + 24.0

    # The upright sidebearing is where the ink's left edge sits before any
    # oblique shear.  Anchoring before the shear keeps the glyph's baseline
    # alignment correct; anchoring afterwards would cancel the slant.
    x0u = subs_bounds(subs)[0]
    if slant:
        subs = shear_subs(subs, slant)

    # Fit the finished outline to the reference ink box for this weight.  This
    # is what keeps symbols (bullet, currency, degree, maths) and the few
    # glyphs whose width is not driven by INK on the same optical proportions
    # as the reference at every weight.  Deviations are tiny for letters.
    if base is None:
        box = (IBOX if italic else BOX).get(name)
        if box is not None:
            x0, y0, x1, y1 = subs_bounds(subs)
            tx0, ty0, tx1, ty1 = _box_lerp(box, b)
            sx = (tx1 - tx0) / (x1 - x0) if x1 > x0 else 1.0
            sy = (ty1 - ty0) / (y1 - y0) if y1 > y0 else 1.0
            if 0.60 <= sx <= 1.75 and 0.60 <= sy <= 1.75:
                if abs(sx - 1.0) > 0.002 or abs(sy - 1.0) > 0.002:
                    subs = scale_subs(subs, x0, y0, sx, sy)
                    subs = translate_subs(subs, tx0 - x0, ty0 - y0)

    x0, y0, x1, y1 = subs_bounds(subs)
    if name in G.LSB:
        delta = LSB_DELTA.get(name, 0.0) * b
        if italic and name in ITAL_LSB:
            # The reference italic companion was drawn, not sheared, so its
            # glyphs carry their own optical sidebearings.
            dx = (ITAL_LSB[name] + ITAL_LSB_DELTA.get(name, 0.0) * b - x0)
        elif italic and name in IBOX:
            # Spacing accents exist only as drawn italic glyphs in the
            # reference, so anchor them to their measured italic box.
            dx = _box_lerp(IBOX[name], b)[0] - x0
        else:
            # Upright glyphs can use the fitted x directly; the stale pre-fit
            # value would reintroduce the box fit's translation.
            dx = G.LSB[name] + delta - (x0u if italic else x0)
    elif base is not None and base in G.LSB:
        if name in getattr(design, "anchored", ()):
            # compose_glyph already aligned this composite's base with the
            # reference composite box.
            dx = 0.0
        else:
            # Accented letters keep the base letter's sidebearing rather than
            # being centred on the advance (which would shift the letter left).
            # Both are drawn in the same coordinate frame, so the base's shift
            # applies unchanged.
            _, bs = solve_ink(design, base, italic)
            bx_pre = subs_bounds(bs)[0]
            bx_sh = (subs_bounds(shear_subs(bs, slant))[0] if slant else bx_pre)
            if italic and base in ITAL_LSB:
                dx = (ITAL_LSB[base] + ITAL_LSB_DELTA.get(base, 0.0) * b - bx_sh)
            else:
                dx = G.LSB[base] + LSB_DELTA.get(base, 0.0) * b - bx_pre
    elif name in SYM_LSB:
        # Symbols and other non-ASCII glyphs take the reference's own optical
        # sidebearing at this weight.
        table = SYM_LSB_ITAL if italic else SYM_LSB
        target = _lerp(table.get(name, SYM_LSB[name]), b)
        dx = target - x0
    else:
        dx = (adv - (x1 - x0)) / 2.0 - x0
    subs = translate_subs(subs, dx, 0.0)
    return adv, subs


def build_font(weight, style_name, italic, outdir):
    design = G.Design(weight)
    design.slant = 11.5 if italic else 0.0

    glyph_order = [".notdef"]
    glyph_subs = {}
    advances = {}
    cmap = {}

    for name in base_glyph_names():
        w, subs = make_glyph(design, name, italic)
        glyph_subs[name] = subs
        advances[name] = w
        glyph_order.append(name)

    for name in sorted(ACCENTS) + sorted(COMPOSITES) + sorted(SPECIAL):
        w, subs = make_glyph(design, name, italic)
        glyph_subs[name] = subs
        advances[name] = w
        glyph_order.append(name)

    # cmap from unicode names
    cmap = unicode_cmap(glyph_order)

    # .notdef: hollow box
    nd = G.Glyph(design, ".notdef", 520)
    t = design.T
    nd.quad([(60, 0), (460, 0), (460, 690), (60, 690)])
    nd.quad([(60 + t, t), (460 - t, t), (460 - t, 690 - t), (60 + t, 690 - t)])
    nd.contours[1] = list(reversed(nd.contours[1]))
    ndw, ndsubs = nd.finalize()
    glyph_subs[".notdef"] = ndsubs
    advances[".notdef"] = ndw

    # ---- shared font metadata -------------------------------------------
    display = style_name               # Regular, Italic, Medium, ...
    is_ribbi = display in ("Regular", "Italic", "Bold", "Bold Italic")
    if is_ribbi:
        legacy_family = FAMILY
        legacy_style = display
    else:                              # Medium / SemiBold get their own legacy family
        legacy_family = f"{FAMILY} {display.split()[0]}"
        legacy_style = "Italic" if italic else "Regular"
    full_name = FAMILY if display == "Regular" else f"{FAMILY} {display}"
    ps_name = f"{FAMILY.replace(' ', '')}-{display.replace(' ', '')}"
    bold = weight >= 700
    fs_sel = ((0x01 if italic else 0) |
              (0x20 if bold else 0) |
              (0x40 if legacy_style == "Regular" else 0))

    def setup_metrics(fb, lsbs):
        # The left sidebearing in hmtx must equal the outline's xMin, otherwise
        # renderers that trust hmtx (and fontTools' glyph set) shift the glyph.
        fb.setupHorizontalMetrics({n: (round(advances[n]), round(lsbs.get(n, 0.0)))
                                   for n in glyph_order})
        fb.setupHorizontalHeader(ascent=800, descent=-220, lineGap=0)
        fb.setupOS2(
            sTypoAscender=760, sTypoDescender=-240, sTypoLineGap=0,
            usWinAscent=1000, usWinDescent=280,
            sxHeight=530, sCapHeight=730,
            usWeightClass=weight, usWidthClass=5,
            fsSelection=fs_sel,
            achVendID="NONE",
        )
        fb.setupPost(underlinePosition=-120, underlineThickness=60)

    def setup_names(fb):
        fb.setupNameTable({
            "familyName": legacy_family,
            "styleName": legacy_style,
            "uniqueFontIdentifier": f"{ps_name};{VERSION}",
            "fullName": full_name,
            "psName": ps_name,
            "version": VERSION,
            "copyright": COPYRIGHT,
            "licenseDescription": LICENSE_DESC,
            "licenseInfoURL": "https://openfontlicense.org",
            "manufacturer": "The Antares Grotesk Project Authors",
            "designer": "The Antares Grotesk Project Authors",
            "description": ("Antares Grotesk is an original open-source "
                            "neo-grotesque designed for technical and corporate "
                            "documentation."),
        })
        name = fb.font["name"]
        for pid, eid, lid in ((3, 1, 0x409), (1, 0, 0)):
            name.setName(FAMILY, 16, pid, eid, lid)     # typographic family
            name.setName(display, 17, pid, eid, lid)    # typographic subfamily

    def polish_os2(fb):
        os2 = fb.font["OS/2"]
        os2.fsType = 0                                   # installable embedding
        os2.panose.bFamilyType = 2
        os2.panose.bSerifStyle = 11
        os2.panose.bProportion = 4
        os2.panose.bContrast = 4
        os2.panose.bStrokeVariation = 5
        os2.panose.bArmStyle = 2
        os2.panose.bLetterForm = 2
        os2.panose.bMidline = 2
        os2.panose.bXHeight = 4
        head = fb.font["head"]
        head.macStyle = ((0x01 if bold else 0) |
                         (0x02 if italic else 0))

    out_stem = f"{FAMILY.replace(' ', '')}-{display.replace(' ', '')}"
    os.makedirs(outdir, exist_ok=True)

    # ---- TrueType -------------------------------------------------------
    tt_glyphs = {}
    for name in glyph_order:
        pen = TTGlyphPen(None)
        cu2qu = Cu2QuPen(pen, 0.55, reverse_direction=True)
        draw_subs(cu2qu, glyph_subs[name])
        tt_glyphs[name] = pen.glyph()

    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(glyph_order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(tt_glyphs)
    ttf_lsb = {}
    glyf_table = fb.font["glyf"]
    for n, g in tt_glyphs.items():
        if getattr(g, "numberOfContours", 0):
            g.recalcBounds(glyf_table)
            ttf_lsb[n] = g.xMin
        else:
            ttf_lsb[n] = 0
    setup_metrics(fb, ttf_lsb)
    setup_names(fb)
    polish_os2(fb)
    fb.setupMaxp()
    ttf_path = os.path.join(outdir, out_stem + ".ttf")
    fb.save(ttf_path)

    # ---- OpenType / CFF -------------------------------------------------
    charstrings = {}
    for name in glyph_order:
        pen = T2CharStringPen(round(advances[name]), None)
        draw_subs(pen, glyph_subs[name])
        charstrings[name] = pen.getCharString()

    fb2 = FontBuilder(1000, isTTF=False)
    fb2.setupGlyphOrder(glyph_order)
    fb2.setupCharacterMap(cmap)
    fb2.setupCFF(ps_name, {
        "FullName": full_name,
        "FamilyName": legacy_family,
        "Weight": display,
        "Version": VERSION,
        "Notice": COPYRIGHT,
        "isFixedPitch": False,
    }, charstrings, {})
    otf_lsb = {n: subs_bounds(glyph_subs[n])[0] for n in glyph_order}
    setup_metrics(fb2, otf_lsb)
    setup_names(fb2)
    polish_os2(fb2)
    fb2.setupMaxp()
    otf_path = os.path.join(outdir, out_stem + ".otf")
    fb2.save(otf_path)

    # ---- WOFF2 (from the TrueType build) --------------------------------
    from fontTools.ttLib import TTFont
    wf = TTFont(ttf_path)
    wf.flavor = "woff2"
    wf.save(os.path.join(outdir, out_stem + ".woff2"))

    return ttf_path, otf_path


def unicode_cmap(glyph_order):
    from fontTools.agl import AGL2UV
    from mapping import NAME2CP, EXTRA_CP
    cmap = {}
    for name in glyph_order:
        cp = NAME2CP.get(name)
        if cp is None:
            cp = EXTRA_CP.get(name)
        if cp is None:
            cp = AGL2UV.get(name)
        if cp is not None:
            cmap[cp] = name
    return cmap


if __name__ == "__main__":
    outdir = os.path.join(HERE, "..", "fonts")
    for weight, style_name, italic in WEIGHTS:
        print(f"Building {style_name} ({weight}) ...", flush=True)
        ttf, otf = build_font(weight, style_name, italic, outdir)
        print("  ", os.path.basename(ttf), "+", os.path.basename(otf), flush=True)
    print("done")

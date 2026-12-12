import sys, os
sys.path.insert(0, r"C:\Users\SIVA SAI\Desktop\RAMSport\RAMSport08 - updated_new web\brand\antares-grotesk\src")

import glyphs
from glyphs import Design, Glyph
from geom import union_contours, signed_area

for name, fn, base in [("a", glyphs.g_a, 560), ("e", glyphs.g_e, 570),
                       ("g", glyphs.g_g, 590), ("o", glyphs.g_o, 600)]:
    d = Design(400)
    g = Glyph(d, name, base)
    fn(g)
    raw = [c for c in g.contours if len(c) >= 3]
    print("==", name, "raw contours:", len(raw))
    for c in raw:
        print("   len %3d  area %8.1f  dir %s" % (len(c), signed_area(c),
              "CCW" if signed_area(c) > 0 else "CW"))
    u = union_contours(raw)
    print("   unioned:", len(u))
    for c in u:
        print("      len %3d  area %8.1f" % (len(c), signed_area(c)))

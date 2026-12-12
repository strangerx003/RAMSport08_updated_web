# Antares Grotesk — design notes

Antares Grotesk is an original neo-grotesque for technical and corporate
documentation. It is drawn on a 1000-unit em with a single, consistent skeleton
and an elliptical nib, then compiled to TrueType (quadratic) and CFF (cubic)
outlines.

The aim is not to reproduce a specific proprietary typeface but to capture the
same *voice*: a sturdy, neutral sans with clear engineering character that stays
comfortable in long manuals, tables, captions and UI.

## Metrics

| Metric            | Value            |
|-------------------|------------------|
| Units per em      | 1000             |
| Cap height        | 735              |
| x-height          | 530              |
| Ascender          | 735              |
| Descender         | −205             |
| Overshoot         | 7                |
| Regular stem (T)  | 102              |
| Regular bar (H)   | 0.80 × T ≈ 81.6  |
| Side bearing base | 44               |
| Italic angle      | 11.5°            |

Weights interpolate a single set of design constants:

```
T = 102 + 72.6·b         (b = 0 … 1 across Regular … Bold)
H = 0.80·T
margin = 44 − 12·b
```

so Regular → Bold keeps the same proportions while gaining colour, and
diagonal/curve overshoot remains optically consistent. Per-glyph advance and
ink-width slopes refine this global progression using measured data, so letters
with different proportions still keep a consistent optical rhythm at every
weight.

## Construction

Each glyph is described as one or more **centre-line paths**. A nib (an
ellipse with half-axes `T/2` horizontally and `H/2` vertically) is swept along
the path to build the outline. This gives:

- **vertical stems** exactly `T` wide,
- **horizontal bars** exactly `H` thick,
- naturally thinning *diagonals* and *curves*,
- flat, consistent terminals and joins.

Strokes are unioned with a polygon boolean (`pathops`) while the glyph is still
in centre-line form. This merges overlapping stems, bowls and arms into one
clean silhouette, keeps the intended counters as holes, and avoids the white
slivers that a raw non-zero fill can leave where a stem crosses a ring.
Counters (the inside of `O`, `o`, `0`, etc.) are emitted as reversed contours.

Centre-lines are sampled, offset, fitted back to cubic Béziers and then fitted
to measured ink boxes at each weight, so the compiled font is small and the
outlines stay smooth and correctly proportioned at any size.

## Letterforms

- **Double-storey `a`** with a high shoulder arm and an open aperture, and a
  **single-storey `g`** with a squared ear and open tail — a neutral, modern
  grotesque pairing that reads well at text sizes.
- **Straight-leg `R`** and a clean, closed `G` with a short bar.
- **Open apertures** on `c`, `e`, `s`, `a` for legibility in dense text.
- **Flat terminals** on stems and bars; curves terminate horizontally or
  vertically to keep a technical, machined feel.
- **Tabular-ish figures** of near-uniform width, with unambiguous `1`, `7` and
  `0`; `l` and `I` are clearly distinct.
- **Restrained punctuation** with strong brackets, braces and arrows for
  documentation and diagrams.

## Italic

The italic uses an **11.5° oblique** applied to the upright skeleton, the
traditional grotesque approach (Helvetica, Arial, Univers). The skeleton is
shared with the roman, but the italic is not a naive shear of the finished
font: ink widths, sidebearings and accent placement are solved from a separate
italic companion, so the spacing and colour of the italic match its own
optical design while the upright/italic rhythms stay compatible.

Shearing is applied *after* stroking, so stem weights stay optically correct and
curves do not distort.

## Spacing

Advance widths are set independently of the drawn ink. Each glyph starts from a
measured advance and sidebearing, then follows its own linear progression with
weight (`ADV_SLOPE`, `LSB_DELTA`) and, for italics, its own italic measurements
(`ITAL_INK`, `ITAL_LSB`). This keeps tables and running text on a consistent
grid even where a letter's ink is optically narrowed or widened.

Accented letters keep the advance of their base letter. Composite outlines are
fitted to measured per-composite boxes and the accent is placed from measured
width, height, bottom and centre offset, so accents line up consistently instead
of using one generic offset.

## Coverage

- Basic Latin, digits, punctuation and typographic marks.
- Latin-1 Supplement and Latin Extended-A precomposed letters.
- Accents: grave, acute, circumflex, tilde, diaeresis, ring, cedilla, caron,
  breve, ogonek, dot above, macron, double acute, comma below.
- Special letters: `Æ æ Œ œ Ø ø Ð ð Þ þ ß Đ đ Ħ ħ Ł ł Œ`.
- Symbols: `€ £ ¥ ¢ © ® ™ § ¶ † ‡ • … → ← ↑ ↓ ± × ÷ ^ ~`.

Vietnamese stacked accents and full Greek/Cyrillic are intentionally out of
scope; the Latin set covers the languages used in European engineering
documentation.

## Known limitations

This is a first release. The `@` and a few minor glyphs are simplified
interpretations rather than fully-finished drawings. Weights heavier than
Medium are interpolated/extrapolated from the measured Regular and Medium
masters, and the oblique shares the roman skeleton rather than being a separate
calligraphic design. Vietnamese stacked accents and Greek/Cyrillic are
intentionally out of scope. Contributions and refinements are welcome under the
OFL.

## Source layout

| File | Role |
|------|------|
| `src/geom.py` | Path builder, nib, stroking, contour fitting, booleans |
| `src/glyphs.py` | Base glyph designs and the glyph registry |
| `src/marks.py` | Accent marks, composites and special letters |
| `src/mapping.py` | Glyph-name ↔ Unicode mapping |
| `src/build.py` | TTF / OTF / WOFF2 compiler and naming |
| `src/weightdata.py` | Per-glyph advance/ink/sidebearing weight slopes |
| `src/italdata.py` | Per-glyph italic ink extents and sidebearings |
| `src/boxdata.py` | Measured ink boxes and advances per glyph |
| `src/markdata.py` | Measured accent placement for precomposed letters |

Build with:

```powershell
pip install -r requirements.txt
cd src
python build.py
```

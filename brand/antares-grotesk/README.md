# Antares Grotesk

Antares Grotesk is an original, open-source neo-grotesque typeface designed for
technical and corporate documentation. It is a clean, sturdy sans with a tall
x-height, open counters, flat terminals and an 11.5° oblique — the kind of voice
used by engineering and transport organisations for manuals, specifications,
labels and reports.

It is **not** a copy of any commercial or proprietary typeface. All outlines
were drawn from scratch for this project and the fonts are released under the
SIL Open Font License 1.1, so they can be used, modified and embedded freely.

## Highlights

- **8 styles** — Regular, Medium, SemiBold, Bold, each with a matching oblique
  (Italic).
- **Documentation-first** — generous x-height, clear punctuation, unambiguous
  `0/O`, `1/l/I`, `5/S`, `2/Z`, and a full set of technical symbols.
- **Wide language support** — Latin-1 and Latin Extended-A precomposed letters
  (French, German, Spanish, Portuguese, Italian, Dutch, Polish, Czech, Slovak,
  Hungarian, Romanian, Turkish, etc.).
- **Three formats** — `TTF`, `OTF` (CFF) and `WOFF2`.
- **Data-driven weights** — each face's advances, ink widths, sidebearings and
  accent positions are solved from per-glyph measurements and interpolated
  across the family, so the eight styles keep a consistent optical rhythm.
- **Original outlines** — no proprietary data was used; every contour is
  generated from this project's own skeletons and nib.

## Files

```
fonts/
  AntaresGrotesk-Regular.ttf / .otf / .woff2
  AntaresGrotesk-Italic.ttf / .otf / .woff2
  AntaresGrotesk-Medium.ttf / .otf / .woff2
  AntaresGrotesk-MediumItalic.ttf / .otf / .woff2
  AntaresGrotesk-SemiBold.ttf / .otf / .woff2
  AntaresGrotesk-SemiBoldItalic.ttf / .otf / .woff2
  AntaresGrotesk-Bold.ttf / .otf / .woff2
  AntaresGrotesk-BoldItalic.ttf / .otf / .woff2
src/            design + build sources (Python)
specimen.html   interactive specimen (open in a browser)
DESIGN.md       design notes and metrics
OFL.txt         the license
requirements.txt
build.ps1       one-command build on Windows
```

## Install (desktop)

1. Open the `fonts/` folder.
2. Select the `.ttf` (or `.otf`) files you want, right-click → **Install**.
3. The family is available as **Antares Grotesk** with weights 400, 500, 600 and
   700 and an italic for each.

## Use on the web

```css
@font-face {
  font-family: "Antares Grotesk";
  src: url("fonts/AntaresGrotesk-Regular.woff2") format("woff2");
  font-weight: 400; font-style: normal; font-display: swap;
}
@font-face {
  font-family: "Antares Grotesk";
  src: url("fonts/AntaresGrotesk-Italic.woff2") format("woff2");
  font-weight: 400; font-style: italic; font-display: swap;
}
/* repeat for 500 / 600 / 700 */

body {
  font-family: "Antares Grotesk", system-ui, sans-serif;
  font-size: 16px;
  line-height: 1.55;
}
```

Or simply include every face with one loop (see `specimen.html`).

## Build from source

Requires Python 3.9+.

```powershell
pip install -r requirements.txt
cd src
python build.py
```

The build writes all eight styles to `../fonts` as TTF, OTF and WOFF2. On
Windows you can also run `./build.ps1`.

The source is deliberately small and readable:

- `src/geom.py` — a centre-line stroking engine (elliptical nib, contour fitting
  to cubic Béziers, boolean unions via `pathops`).
- `src/glyphs.py` — the design of every base glyph.
- `src/marks.py` — accents and precomposed Latin letters.
- `src/build.py` — compiles TTF/CFF/WOFF2 with `fontTools`.
- `src/mapping.py` — Unicode mapping.
- `src/weightdata.py`, `src/italdata.py` — per-glyph weight/italic progressions.
- `src/boxdata.py`, `src/markdata.py` — measured ink boxes and accent placement.

## Character set

Basic Latin, Latin-1 Supplement, Latin Extended-A, common punctuation and
typographic marks (`– — ‘ ’ “ ” … † ‡ § ¶ • ^ ~`), currency (`€ £ ¥ ¢`), mathematics
(`± × ÷ ≠`-style operators), arrows (`← ↑ → ↓`), copyright/registered/trademark,
and the usual accented forms of the supported languages, including the modern
Romanian comma-below letters (`Ș ș Ț ț`).

## License

Released under the **SIL Open Font License, Version 1.1**. See `OFL.txt`.

The fonts may be used freely in documents, applications and on the web,
including commercially. Modified versions may be distributed under the same
license; please do not use the reserved name *Antares Grotesk* for modified
versions without permission.

## Disclaimer

Antares Grotesk is an independent project. It is **not** affiliated with,
endorsed by, or derived from Alstom or any of its typefaces. The design is an
original interpretation of the broad neo-grotesque style used across corporate
and technical documentation.

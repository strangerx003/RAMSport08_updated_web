"""Glyph name <-> Unicode mapping."""

NAME2CP = {}

_PUNCT = {
    "space": 0x20, "exclam": 0x21, "quotedbl": 0x22, "numbersign": 0x23,
    "dollar": 0x24, "percent": 0x25, "ampersand": 0x26, "quotesingle": 0x27,
    "parenleft": 0x28, "parenright": 0x29, "asterisk": 0x2A, "plus": 0x2B,
    "comma": 0x2C, "hyphen": 0x2D, "period": 0x2E, "slash": 0x2F,
    "colon": 0x3A, "semicolon": 0x3B, "less": 0x3C, "equal": 0x3D,
    "greater": 0x3E, "question": 0x3F, "at": 0x40,
    "bracketleft": 0x5B, "backslash": 0x5C, "bracketright": 0x5D,
    "asciicircum": 0x5E, "underscore": 0x5F, "braceleft": 0x7B, "bar": 0x7C,
    "braceright": 0x7D, "asciitilde": 0x7E,
    "quoteleft": 0x2018, "quoteright": 0x2019,
    "quotedblleft": 0x201C, "quotedblright": 0x201D,
    "endash": 0x2013, "emdash": 0x2014, "bullet": 0x2022,
    "ellipsis": 0x2026, "trademark": 0x2122, "Euro": 0x20AC,
    "arrowright": 0x2192, "arrowleft": 0x2190,
    "arrowup": 0x2191, "arrowdown": 0x2193,
    "degree": 0xB0, "plusminus": 0xB1, "multiply": 0xD7, "divide": 0xF7,
    "copyright": 0xA9, "registered": 0xAE, "section": 0xA7,
    "paragraph": 0xB6, "sterling": 0xA3, "yen": 0xA5, "cent": 0xA2,
    "nbspace": 0xA0, "figuredash": 0x2012, "dagger": 0x2020,
    "daggerdbl": 0x2021, "perthousand": 0x2030,
    "guillemotleft": 0xAB, "guillemotright": 0xBB,
    "guilsinglleft": 0x2039, "guilsinglright": 0x203A,
    "florin": 0x192, "minus": 0x2212,
    "periodcentered": 0xB7,
    "exclamdown": 0xA1, "questiondown": 0xBF, "currency": 0xA4,
    "brokenbar": 0xA6, "logicalnot": 0xAC, "mu": 0xB5,
    "sfthyphen": 0xAD, "onequarter": 0xBC, "onehalf": 0xBD,
    "threequarters": 0xBE, "notequal": 0x2260, "lessequal": 0x2264,
    "greaterequal": 0x2265, "approxequal": 0x2248, "infinity": 0x221E,
}

for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789":
    NAME2CP[c] = ord(c)
NAME2CP["zero"] = 0x30  # not used; digits named by char
NAME2CP.update(_PUNCT)

# Latin-1 / Latin Extended-A precomposed glyphs: name -> (base, accent)
ACCENTED = {
    # grave
    "Agrave": ("A", "grave"), "Egrave": ("E", "grave"), "Igrave": ("I", "grave"),
    "Ograve": ("O", "grave"), "Ugrave": ("U", "grave"),
    "agrave": ("a", "grave"), "egrave": ("e", "grave"), "igrave": ("i", "grave"),
    "ograve": ("o", "grave"), "ugrave": ("u", "grave"),
    # acute
    "Aacute": ("A", "acute"), "Eacute": ("E", "acute"), "Iacute": ("I", "acute"),
    "Oacute": ("O", "acute"), "Uacute": ("U", "acute"), "Yacute": ("Y", "acute"),
    "aacute": ("a", "acute"), "eacute": ("e", "acute"), "iacute": ("i", "acute"),
    "oacute": ("o", "acute"), "uacute": ("u", "acute"), "yacute": ("y", "acute"),
    # circumflex
    "Acircumflex": ("A", "circumflex"), "Ecircumflex": ("E", "circumflex"),
    "Icircumflex": ("I", "circumflex"), "Ocircumflex": ("O", "circumflex"),
    "Ucircumflex": ("U", "circumflex"),
    "acircumflex": ("a", "circumflex"), "ecircumflex": ("e", "circumflex"),
    "icircumflex": ("i", "circumflex"), "ocircumflex": ("o", "circumflex"),
    "ucircumflex": ("u", "circumflex"),
    # tilde
    "Atilde": ("A", "tilde"), "Ntilde": ("N", "tilde"), "Otilde": ("O", "tilde"),
    "atilde": ("a", "tilde"), "ntilde": ("n", "tilde"), "otilde": ("o", "tilde"),
    # diaeresis
    "Adieresis": ("A", "dieresis"), "Edieresis": ("E", "dieresis"),
    "Idieresis": ("I", "dieresis"), "Odieresis": ("O", "dieresis"),
    "Udieresis": ("U", "dieresis"),
    "adieresis": ("a", "dieresis"), "edieresis": ("e", "dieresis"),
    "idieresis": ("i", "dieresis"), "odieresis": ("o", "dieresis"),
    "udieresis": ("u", "dieresis"), "ydieresis": ("y", "dieresis"),
    # ring
    "Aring": ("A", "ring"), "aring": ("a", "ring"),
    # cedilla
    "Ccedilla": ("C", "cedilla"), "ccedilla": ("c", "cedilla"),
    # caron / breve / ogonek / dotaccent / macron / hungarumlaut
    "Scaron": ("S", "caron"), "scaron": ("s", "caron"),
    "Zcaron": ("Z", "caron"), "zcaron": ("z", "caron"),
    "Ccaron": ("C", "caron"), "ccaron": ("c", "caron"),
    "Rcaron": ("R", "caron"), "rcaron": ("r", "caron"),
    "Ecaron": ("E", "caron"), "ecaron": ("e", "caron"),
    "Ncaron": ("N", "caron"), "ncaron": ("n", "caron"),
    "Dcaron": ("D", "caron"), "dcaron": ("d", "caron"),
    "Tcaron": ("T", "caron"), "tcaron": ("t", "caron"),
    "Abreve": ("A", "breve"), "abreve": ("a", "breve"),
    "Ebreve": ("E", "breve"), "ebreve": ("e", "breve"),
    "Ibreve": ("I", "breve"), "ibreve": ("i", "breve"),
    "Obreve": ("O", "breve"), "obreve": ("o", "breve"),
    "Ubreve": ("U", "breve"), "ubreve": ("u", "breve"),
    "Gbreve": ("G", "breve"), "gbreve": ("g", "breve"),
    "Aogonek": ("A", "ogonek"), "aogonek": ("a", "ogonek"),
    "Eogonek": ("E", "ogonek"), "eogonek": ("e", "ogonek"),
    "Iogonek": ("I", "ogonek"), "iogonek": ("i", "ogonek"),
    "Uogonek": ("U", "ogonek"), "uogonek": ("u", "ogonek"),
    "Zdotaccent": ("Z", "dotaccent"), "zdotaccent": ("z", "dotaccent"),
    "Idotaccent": ("I", "dotaccent"), "Cdotaccent": ("C", "dotaccent"),
    "cdotaccent": ("c", "dotaccent"), "Gdotaccent": ("G", "dotaccent"),
    "gdotaccent": ("g", "dotaccent"),
    "Amacron": ("A", "macron"), "amacron": ("a", "macron"),
    "Emacron": ("E", "macron"), "emacron": ("e", "macron"),
    "Imacron": ("I", "macron"), "imacron": ("i", "macron"),
    "Omacron": ("O", "macron"), "omacron": ("o", "macron"),
    "Umacron": ("U", "macron"), "umacron": ("u", "macron"),
    "Ohungarumlaut": ("O", "hungarumlaut"), "ohungarumlaut": ("o", "hungarumlaut"),
    "Uhungarumlaut": ("U", "hungarumlaut"), "uhungarumlaut": ("u", "hungarumlaut"),
    "Lacute": ("L", "acute"), "lacute": ("l", "acute"),
    "Racute": ("R", "acute"), "racute": ("r", "acute"),
    "Sacute": ("S", "acute"), "sacute": ("s", "acute"),
    "Zacute": ("Z", "acute"), "zacute": ("z", "acute"),
    "Cacute": ("C", "acute"), "cacute": ("c", "acute"),
    "Nacute": ("N", "acute"), "nacute": ("n", "acute"),
    "Scedilla": ("S", "cedilla"), "scedilla": ("s", "cedilla"),
    "Tcedilla": ("T", "cedilla"), "tcedilla": ("t", "cedilla"),
    "Gcommaaccent": ("G", "commaaccent"), "gcommaaccent": ("g", "commaaccent"),
    "Kcommaaccent": ("K", "commaaccent"), "kcommaaccent": ("k", "commaaccent"),
    "Lcommaaccent": ("L", "commaaccent"), "lcommaaccent": ("l", "commaaccent"),
    "Ncommaaccent": ("N", "commaaccent"), "ncommaaccent": ("n", "commaaccent"),
    "Rcommaaccent": ("R", "commaaccent"), "rcommaaccent": ("r", "commaaccent"),
    "Scommaaccent": ("S", "commaaccent"), "scommaaccent": ("s", "commaaccent"),
    "Tcommaaccent": ("T", "commaaccent"), "tcommaaccent": ("t", "commaaccent"),
    "Dcroat": ("D", "stroke"), "dcroat": ("d", "stroke"),
    "Hbar": ("H", "bar"), "hbar": ("h", "bar"),
    "Lslash": ("L", "slash"), "lslash": ("l", "slash"),
    "Oslash": ("O", "oslash"), "oslash": ("o", "oslash"),
    "AE": ("A", "AE"), "ae": ("a", "ae"),
    "OE": ("O", "OE"), "oe": ("o", "oe"),
    "IJ": ("I", "IJ"), "ij": ("i", "ij"),
    "Germandbls": ("longs", "ss"),
    "Thorn": ("P", "thorn"), "thorn": ("p", "thorn"),
    "Eth": ("D", "eth"), "eth": ("d", "eth"),
    "Eng": ("N", "eng"), "eng": ("n", "eng"),
    "napostrophe": ("n", "apostrophe"),
    "ordfeminine": ("a", "ord"),
    "ordmasculine": ("o", "ord"),
    "germandbls": ("longs", "ss"),
}

# names whose unicode cannot be derived from the above
EXTRA_CP = {
    "AE": 0xC6, "ae": 0xE6, "OE": 0x152, "oe": 0x153, "IJ": 0x132, "ij": 0x133,
    "Germandbls": 0x1E9E, "germandbls": 0xDF, "Thorn": 0xDE, "thorn": 0xFE,
    "Eth": 0xD0, "eth": 0xF0, "Eng": 0x14A, "eng": 0x14B,
    "Dcroat": 0x110, "dcroat": 0x111, "Hbar": 0x126, "hbar": 0x127,
    "Lslash": 0x141, "lslash": 0x142, "Oslash": 0xD8, "oslash": 0xF8,
    "napostrophe": 0x149, "ordfeminine": 0xAA, "ordmasculine": 0xBA,
    "Ldot": 0x13F, "ldot": 0x140,
    "Tcedilla": 0x162, "tcedilla": 0x163,
    "Gcommaaccent": 0x122, "gcommaaccent": 0x123,
    "Kcommaaccent": 0x136, "kcommaaccent": 0x137,
    "Lcommaaccent": 0x13B, "lcommaaccent": 0x13C,
    "Ncommaaccent": 0x145, "ncommaaccent": 0x146,
    "Rcommaaccent": 0x156, "rcommaaccent": 0x157,
    "Scommaaccent": 0x218, "scommaaccent": 0x219,
    "Tcommaaccent": 0x21A, "tcommaaccent": 0x21B,
    "onesuperior": 0xB9, "twosuperior": 0xB2, "threesuperior": 0xB3,
    "Tbar": 0x166, "tbar": 0x167,
}

for _n, _v in ACCENTED.items():
    if _v[1] in ("AE", "OE", "IJ", "thorn", "eth", "eng", "oslash", "stroke",
                 "bar", "slash", "ss", "apostrophe", "ord"):
        continue
    # computed in marks.py from unicode composition

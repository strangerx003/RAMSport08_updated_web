# FMECA Blank Template Rows Implementation - Transfer Documentation

## Overview
Implemented the FMECA worksheet to open with **blank template rows** consistent with the reference image (`new-ref-0.png`), where rows after the heading are visually empty/blank with colored column tones continuing down, row numbering, and zero-formula computed values — rather than auto-syncing populated Data Register items on load.

## What Was Completed

### Core Functionality
- **Blank template rows**: Worksheet now opens with 9 blank rows (matching default Data Register asset count) with:
  - Colored column backgrounds continuing down body rows: Failure ID `#caedfb`, Subsystem `#ffc000`, Component `#ffe599`, Failure Mode `#daf2d0`, Failure Cause `#f2ceef`
  - Row numbers `1,2,3,4...` in first column
  - Computed columns show `0.00E+00` / `0.0` when blank
  - Management/effect/cause cells are blank
  - Dashed/dotted spreadsheet grid lines
- **Data Register sync preserved**: Sync/register import still works, but converts legacy seeded placeholder rows to blank templates, preserving any engineer-entered data
- **Add item/manual entry**: Works on blank template rows, generates sequential failure IDs
- **Persistence**: Edited rows persist across reloads; cleanup (clear + sync) restores blank template state

### Key Files Modified (31 files, +1556/-420 lines)

#### Engine (`src/engine/fmeca.ts`)
- `isBlankFmecaMode()` - detects blank template rows (no mode/cause/detection, S3 severity, remote probability, zero alpha/beta/lambdaP)
- `analyzeFmeca()` - filters blank rows from criticality calculations and mode counts
- Blank rows don't count as "recorded modes" in summary cards

#### Workbench Component (`src/components/fmeca/FmecaWorkbench.tsx`)
- `blankModeRecord(index)` - creates empty mode with `failureId: String(index)`
- `blankItemRecord(assetId, index)` - creates item with blank mode
- `seedFromAsset(asset, index)` - now uses blank templates instead of defaultFmecaItem placeholders
- `isUntouchedRegisterSeed()` - identifies legacy seeded rows that should be preserved
- `normalizeMode()` - resets imported modes to blank template state
- `useEffect` auto-sync - converts touched register seeds to blank templates while preserving engineer-entered data
- `mergeRegisterItems()` - seeds from register now produce blank template rows
- Body rendering (tbody) - each mode row gets `fmeca-mode-row` with `fmeca-blank-row` class for blank templates
- Tone background colors persist down body rows
- Computed columns show `0.00E+00` / `0.0` when blank
- Severity/frequency selectors show blank/default when template
- Risk level cell shows null/empty for blank rows

#### Body CSS (`src/styles/fmeca.css`)
- Tone backgrounds extended to tbody rows with `!important` specificity
- Dark theme equivalents added
- Dashed row grid lines (`border-bottom:1px dashed`)
- Dotted column borders (`border-right:1px dotted`)
- Transparent inputs so template tones show through
- Blank row class (`fmeca-blank-row`) for targeted styling
- Computed cells show default zero values

#### API Validation (`src/server/api.ts`)
- `optionalString()` function for reference/item fields (accepts empty/blank)
- `validateFmecaItems()` uses `optionalString()` instead of `nonEmptyString()`

#### Verification (`scripts/verify-workbench.mjs`)
- New assertions for blank mode records
- `isBlankFmecaMode` engine function check
- Spreadsheet default value display
- Blank row class presence
- Tone colors in body
- API optional string acceptance

## What Remains Intact (Preserved Invariants)
- ✅ Grouped two-row header (completed earlier)
- ✅ 25 displayed columns preserved
- ✅ Filter/sort/resize functionality
- ✅ Export/report hooks
- ✅ Persistence/storage invariants
- ✅ Test user `test` keeps all engineering modules
- ✅ Redis cache / filesystem/PostgreSQL fallback
- ✅ All 10 API security checks pass
- ✅ `test` user keeps all engineering modules

## Verification Results
- `npm run typecheck` - clean (no TypeScript errors)
- `npm run test:workbench` - Server-backed workbench regression checks passed
- `npm run test:security` - Security regression checks passed
- `npm run test:api` - 10/10 passed (GET /api/health, auth endpoints, etc.)
- `npm run build` - 25 routes generated successfully

## Visual Behavior (Probed)
- **Light theme**: 9 blank rows with row numbers, tone-colored columns, zero-formula computed cells, dashed grid lines
- **Dark theme**: Equivalent tone backgrounds with dark surface colors, same structure
- After manual entry + sync + reload: persistence works, blank rows maintained
- After cleanup (clear + sync): 9 blank rows restored
- Sort (Z-A on Failure ID): works correctly
- Filter (Failure Mode → none): hides rows, clearing restores
- Resize first col: works (128px → 188px demonstrated)

## Next AI Reference (Updated)
This document serves as the transfer reference. The implementation includes:

**Completed:**
- Blank template rows on worksheet open (9 rows matching default Data Register asset count)
- Colored column backgrounds continuing down body rows (tone palette: #caedfb, #ffc000, #ffe599, #daf2d0, #f2ceef light theme / dark theme equivalents)
- Row numbers 1,2,3... in first column
- Computed columns show 0.00E+00 / 0.0 when blank
- Dashed/dotted spreadsheet grid lines
- Data Register sync preserved (converts legacy seeded placeholder rows to blank templates)
- Add item/manual entry generates sequential failure IDs
- Persistence: edited rows persist across reloads; cleanup (clear + sync) restores blank template state

**Key Behaviours:**
- `isBlankFmecaMode()` engine function detects blank template rows (no mode/cause/detection, S3 severity, remote probability, zero alpha/beta/lambdaP)
- Blank rows don't count as "recorded modes" in summary cards
- `analyzeFmeca()` filters blank rows from criticality calculations and mode counts

**CSS Changes:**
- Tone background colors applied to table cells without `!important` specificity, allowing override while retaining the visual palette
- Dark theme equivalents added for all tone colors
- Dashed row grid lines (`border-bottom:1px dashed`)
- Dotted column borders (`border-right:1px dotted`)
- Transparent inputs so template tones show through
- Blank row class (`fmeca-blank-row`) for targeted styling
- Computed cells show default zero values

**API Validation:**
- `optionalString()` function for reference/item fields (accepts empty/blank)
- `validateFmecaItems()` uses `optionalString()` instead of `nonEmptyString()`

**All existing functionality preserved:**
- ✅ Grouped two-row header
- ✅ 25 displayed columns preserved
- ✅ Filter/sort/resize functionality
- ✅ Export/report hooks
- ✅ Persistence/storage invariants
- ✅ Test user `test` keeps all engineering modules
- ✅ Redis cache / filesystem/PostgreSQL fallback
- ✅ All 10 API security checks pass
- ✅ `test` user keeps all engineering modules

**Visual Behavior:**
- Light theme: 9 blank rows with row numbers, tone-colored columns (without !important forcing), zero-formula computed cells, dashed grid lines
- Dark theme: Equivalent tone backgrounds with dark surface colors, same structure
- After manual entry + sync + reload: persistence works, blank rows maintained
- After cleanup (clear + sync): 9 blank rows restored
- Sort (Z-A on Failure ID): works correctly
- Filter (Failure Mode → none): hides rows, clearing restores
- Resize first col: works (128px → 188px demonstrated)

## Core Requirement
Worksheet opens with **blank template rows**, not auto-sync populated items. The `isBlankFmecaMode()` engine function and blank template row logic are the key new behaviors. CSS tone fills and dashed grid are the visual indicators of the blank template implementation.
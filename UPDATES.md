# RAMSport — Update Log

Running record of changes made to the app. Newest first. This file is a
working log, not a release note: it lists what changed, where, and how it was
verified.

> **Deployment status:** this log is committed with the release that ships to
> GitHub and `ramsport08.vercel.app`.

---

## 2026-12-22 — UI/function recheck and documentation alignment

| Area | Change | File |
| --- | --- | --- |
| Shared rate display | Added consistent λ scientific notation (`1.200E-05`) with a toggle to three-decimal normal numbers, formatted editable inputs, fixed FPMH display and disabled mixed-rate controls across the engineering workbenches. | `src/lib/rate-format.ts`, `src/components/ui/rate-format-toggle.tsx`, workbench components |
| FMECA worksheet | Aligned the page and workbench to the current 21-column model; retained Failure Effect and Risk Level groups, removed obsolete management/after-mitigation columns, kept the Failure ID column sticky and aligned export/filter values with the active rate mode. | `src/components/fmeca/FmecaWorkbench.tsx`, `src/app/(workspace)/fmeca/page.tsx` |
| Activity logging | Added optional Supabase `public.user_activity_logs` persistence for authentication, file, profile, admin and export events, with administrator tracker reads and local-audit fallback. | `src/server/activity-log.ts`, `src/server/supabase.ts`, `supabase/migrations/20261222170000_user_activity_logs.sql` |
| Central Drive | Built-in administrator and development test accounts route to separate central Google Drive folders; ordinary subscribers retain their own connected cloud storage. | `src/server/central-drive.ts`, `src/server/cloud-files.ts` |
| Authentication and exports | Restricted password login to built-in accounts and added `report.export` audit events after successful report downloads. | `src/server/api.ts`, `src/components/reporting/ExportDialog.tsx` |
| Documentation | Updated root manuals, environment/authentication/deployment/checklist/product-quality docs and the function catalogue to match verified code. | `README.md`, `functions.md`, `RAMSport_*Manual.md`, `docs/` |

### Verification

- `npm.cmd run typecheck` passed.
- `npm.cmd run test:workbench` passed.
- `npm.cmd run test:security` passed.
- `npm.cmd run test:api` passed with the local app running.
- `npm.cmd run build` passed.

---

## 2026-12-20 — Documentation consolidation and unused skill cleanup

| Area | Change | File |
| --- | --- | --- |
| Skill cleanup | Removed the unused design/UI skill set under `.agents/skills/` and the security skill set under `.opencode/skills/`, plus `skills-lock.json`. Kept the `decepticon.md` security audit report. | `.agents/`, `.opencode/`, `skills-lock.json` |
| Duplicate documentation | Removed the duplicate `Documents/` documentation set and consolidated maintained documentation under `docs/`. Moved the unique n8n workflow guide into `docs/operations/` and corrected it to reference the configured host and session-cookie authentication. | `Documents/`, `docs/operations/N8N_WORKFLOW_FMECA.md` |
| Stale storage statements | Rechecked and updated maintained docs to match the code: PostgreSQL + optional Redis server records, and Google Drive / Microsoft OneDrive cloud project files via delegated OAuth. Removed MongoDB references, the removed `user` account, and the outdated Next.js 16.4.2 version. | `README.md`, `docs/operations/*.md`, `docs/specifications/README.md`, `docs/DEPLOYMENT_READINESS.md` |
| Module status | Documented LCC-PM, LCC-CM and Spare Parts Analysis as released Beta modules; RCIL and SCIL remain under-development screens. | `README.md`, `docs/operations/PRODUCT_STATUS.md`, `docs/operations/MANUAL.md`, `docs/operations/TRACEABILITY.md` |
| Gate status | Recorded the earlier gate results; the 22 December recheck subsequently updated the workbench assertions and produced a green verification pass. | `docs/DEPLOYMENT_READINESS.md`, `docs/operations/PRODUCT_QUALITY.md`, `docs/operations/QUALITY_PLAN.md` |
| Cloud sign-in guides | Extended the root user and administrator manuals to cover Microsoft OneDrive alongside Google Drive. | `RAMSport_User_Manual.md`, `RAMSport_Admin_Manual.md` |
| Backup file | Removed the untracked editor backup `FmecaWorkbench.tsx.bak`. | `src/components/fmeca/FmecaWorkbench.tsx.bak` |

### Verification

- `npm run typecheck` passed.
- `npm run build` passed (Next.js 16.4.6).
- `npm run test:security` passed.
- The 20 December snapshot recorded a then-failing FMECA assertion; it was corrected in the 22 December recheck.
- All relative links across 44 Markdown documents resolve.
- `.agents/`, `.opencode/`, `Documents/`, `skills-lock.json` and `FmecaWorkbench.tsx.bak` are absent.

---

## 2026-12-20 — FMECA selection/reflash fix and row-height UX

| Area | Change | File |
| --- | --- | --- |
| Page reflash on severity/frequency select | Root cause identified: `useEffect` in `FmecaWorkbench.tsx` called `setAnalysis(null)` on every `record.items` change (including severity/frequency edits), then debounced a recalculation with `setAnalysis(null)` reset. This remounted the entire table after 60ms, causing a full-page flash. Fix: removed `setAnalysis(null)` from the effect, retained prior analysis during recalculation, and rendered a table skeleton (not a full-section placeholder) while analysis loads. This prevents DOM replacement on severity/frequency selection. | `src/components/fmeca/FmecaWorkbench.tsx` |
| Content-driven row heights | FMECA rows now size to content matching Data Register behavior: single-line rows are compact, two-line rows expand only as needed. Added `TextCell` component with self-sizing textarea (`scrollHeight` + `ResizeObserver`), matching Data Register's `TextCell`/`.sheet-wrap` behavior. CSS overrides ensure wrapped text is never clipped. | `src/components/fmeca/TextCell.tsx`, `src/styles/enterprise.css`, `src/styles/fmeca.css` |
| n8n workflow | Created n8n workflow file `Documents/15-n8n-workflow-fmeca.md` for RAMSport FMECA calculations, referencing `/api/calculate/fmeca` endpoint and workspace flows. | `Documents/15-n8n-workflow-fmeca.md` |

### Verification

- `npm run typecheck` and `npm run build` pass.
- Playwright wide/dark/mobile 390×844: FMECA selection (S1→S2) no longer causes page reflash; table DOM and focus preserved; row heights match Data Register (41px single-line, 47px two-line); light/dark themes render correctly; mobile sidebar at 64px width functional.
- The 20 December snapshot recorded an FMECA assertion failure; the assertion was aligned with the current worksheet on 22 December.

---

## 2026-12-20 — Removed unused repository screenshots and image assets

| Area | Change | File |
| --- | --- | --- |
| Stray screenshots | Removed tracked root captures `fmeca-current.png` and `marketing-gates-verified.png`, plus the ignored local `screenshots/` captures. `verify-marketing-gates.mjs` no longer writes a root screenshot; the stale deploy/docker ignore entries were removed. | `fmeca-current.png`, `marketing-gates-verified.png`, `screenshots/`, `scripts/verify-marketing-gates.mjs`, `scripts/deploy-hf.ps1`, `.dockerignore` |
| Unused public images | Removed the unreferenced cursor image `public/hand-stop-cursor-64.png` and orphaned `public/website/brand-mark.svg`. Every remaining image in `public/` is referenced by the app, layout metadata, avatars, or the website assets. | `public/hand-stop-cursor-64.png`, `public/website/brand-mark.svg` |

### Verification

- Repository-wide image scan confirms only referenced assets remain: brand logo, eight avatar SVGs, and the website icons/logo/OG images used by `layout.tsx`, `BrandLogo.tsx`, `avatar-art.ts`, the website HTML, and `site.webmanifest`.
- `node --check scripts/verify-marketing-gates.mjs` passes and no application references to the deleted image filenames remain in source or public assets.

---

## 2026-12-20 — FMECA before/after-mitigation headers, rate labels, nav order

| Area | Change | File |
| --- | --- | --- |
| Safety criticality groups | Reordered the FMECA worksheet so the safety columns read like the reference: **Safety criticality (before mitigation)** spans Hazard severity, Hazard frequency and Safety risk index; **Failure identification / detection** and **Preventive and compensating measures** each span their column; **Safety criticality (after mitigation)** spans the after-mitigation Hazard severity, Hazard frequency and Safety risk index. Before group is tinted warm and after group calm green in light and dark themes. Added editable `severityAfterMitigation` / `frequencyAfterMitigation` fields with the derived after-mitigation risk index; older saved documents normalize to before-mitigation defaults. Export columns include the before/after keys and labels. | `src/components/fmeca/FmecaWorkbench.tsx`, `src/engine/fmeca.ts`, `src/app/(workspace)/fmeca/page.tsx`, `src/styles/enterprise.css`, `src/styles/fmeca.css` |
| Rate headers | Failure rate header reads “Failure rate (λ)” (two lines only where needed) with the λ / FPMH unit toggle; total header reads “Total failure rate” above “(λ × Qty)” or “(FPMH × Qty)” and never wraps or clips oddly. Filters, sorting and aria labels keep the full formula names. | `src/components/fmeca/FmecaWorkbench.tsx`, `src/styles/fmeca.css` |
| Data Register label | Failure-rate column and export label use `Failure rate (λ)` (parentheses retained). | `src/app/(workspace)/data-register/page.tsx` |
| Navigation order | FMECA now appears before RBD in the workspace sidebar. | `src/components/layout/AppShell.tsx` |
| Removed task file | Deleted the obsolete AI task-transfer file `transferfmeca.md`. | `transferfmeca.md` |

### Verification

- `npm run typecheck` and `npm run build` pass.
- Playwright 1440 × 900 light/dark and 390 × 844: header tree shows 24 table columns; group row has 3 grouped bands + 15 double-height headers, subheader row has 9 cells; no header title/text overflows; before/after group backgrounds resolve to warm/green tokens in dark theme; rate titles read `Failure rate` / `(λ)` and `Total failure rate` / `(λ × Qty)`, switching the toggle to FPMH updates both headers and the total formula to `(FPMH × Qty)` without opening the filter menu; no page errors.
- `POST /api/calculate/fmeca` with S1/Frequent before and S4/Remote after returns `riskLevel: "intolerable"`, `riskLevelAfterMitigation: "tolerable"`, with both after fields preserved.
- The 20 December snapshot still recorded the earlier FMECA assertion failure; it is now resolved.

---

## 2026-12-20 — FTA single-output connectors and routing, slide-out alerts

| Area | Change | File |
| --- | --- | --- |
| FTA connector routing | `routeFtaConnection` now adds both endpoint glyphs to the obstacle map with tight bounds and routes between stubs that sit outside those bounds. Previously the gate's bottom stub fell inside its own padded obstacle, so the router fell back to a perimeter path that ran through the cause block/gate glyph (the horizontal line seen at the gate's side). Connectors now leave the cause's top dot going up, stay 10 px clear of the gate glyph, and enter the parent's bottom dot vertically from below. | `src/engine/rbd-routing.ts` |
| One block per gate output | FTA connections reject any second outgoing link from a gate with a clear message naming the block it already feeds; an event's single-parent rule still applies. Legacy saved/imported FTA diagrams are normalized on load and on undo/redo so only the first outgoing edge per item survives, and the sanitized state is what gets saved. RBD logic gates likewise reject/sanitize a second outgoing edge. | `src/components/fta/FTAEditor.tsx`, `src/components/rbd/DiagramEditor.tsx` |
| Slide-out alerts | Bell alerts can be swiped (touch) or dragged (mouse) sideways; past ~34% of the row width they slide out and the dismissal is persisted. `Delete`/`Backspace` on a focused alert also dismisses it. Dismissed or read alerts stay out of the bell list and unread count for 30 minutes, then return if the finding is unresolved; sign-out/sign-in clears the marks immediately so unresolved alerts reappear on the next login. Alerts are rebuilt from live workspace records, so resolved findings never return. | `src/components/layout/AppShell.tsx`, `src/data/alerts.ts`, `src/styles/enterprise.css` |

### Verification

- `npm run typecheck` and `npm run build` pass.
- FTA browser check with the screenshot geometry (`SIG-CBI-001`, `COM-RAD-014`, `AND` gate, `PSD-CTL-022`, `TRK-AXC-031`): the `COM-RAD-014 → gate` connector leaves the top dot upward, passes 10 px left of the gate glyph and enters the bottom dot from below; the gate output leaves the top dot upward to `SIG-CBI-001`; no path crosses a block or gate body.
- Dragging the gate's top output to a second block shows “A gate output can connect to only one block.” and leaves the rendered and saved edge count unchanged. A legacy diagram seeded with a second gate output (`4→6`) loads and saves with only `4→1`.
- Alerts light/dark: dragging the first alert left past the threshold slides it out and removes it from the list; the `ramsport-alerts-read` cookie records the dismissal, reload keeps it hidden, session clear deletes the cookie, and after the next login all four unresolved alerts are back.
- The 20 December snapshot still recorded the earlier FMECA assertion failure; it is now resolved.

---

## 2026-12-20 — Data Register cells and resizing, toast close button, RBD/FTA workspace

| Area | Change | File |
| --- | --- | --- |
| Independent column resizing | **Strict rule:** resizing one column never moves or resizes any other column. The register now ends with a width-less filler column that absorbs the spare pane width (or the table grows and scrolls inside the pane when columns exceed it). `.register-table` is forced to `table-layout: fixed; width: 100%` with the filler excluded from resize handles. | `src/app/(workspace)/data-register/page.tsx`, `src/styles/enterprise.css` |
| Wrapped cell height | Text cells use a self-sizing textarea (`scrollHeight` measurement plus a `ResizeObserver` on the cell) and the 7.2em `max-height` cap is removed, so two-line descriptions grow the row and are never clipped, including after a column resize. | `src/app/(workspace)/data-register/page.tsx`, `src/styles/enterprise.css` |
| Cell alignment | Every body cell — text, numeric, computed, input, select and wrapped textarea — is left-aligned horizontally and vertically centred; the filler column is borderless and matches the table surface. | `src/styles/enterprise.css` |
| Number formats | Failure rate λ is always engineering/scientific notation (e.g. `1.2000E-06`); Qty is a plain whole number; MTTR is a plain number in hr (2 decimals); Mission time is a plain number of hours; Availability stays a percentage. Only λ uses E-notation. | `src/app/(workspace)/data-register/page.tsx` |
| Toast close button | The close button on error/status toasts is a 28 px circle on the right edge (10 px inset), vertically centred in the toast, with light and dark palettes; the toast reserves right padding so the message never overlaps it. | `src/styles/enterprise.css` |
| RBD/FTA library cards | Desktop library cards are 66 px tall (down from 98 px) with tighter type and a single-line ellipsis title; no content overflows, drag/drop is unchanged, and the ≤ 760 px horizontal card strip keeps its own layout. | `src/styles/enterprise.css` |
| RBD/FTA workbench height | On desktop widths the shell is `100dvh` and the workbench flexes to fill all space below the header, with or without the KPI strip. Narrow desktop windows keep the horizontal shell scroll so the right column stays reachable; mobile is untouched. | `src/styles/enterprise.css` |

### Verification

- `npm run typecheck` and `npm run build` pass.
- Browser (Chrome via Playwright), Data Register 1440 × 900 light and dark: all cells report `text-align: left` / `vertical-align: middle`; wrapped descriptions measure 47 px rows with equal top/bottom gaps and `scrollHeight <= clientHeight`; values read `1.2000E-06`, `2`, `2.50`, `8,760`, `99.9997%`.
- Resize matrix: dragging each of the 9 data columns by +40 px changed only that column (+40) and the filler (−40); every other data column delta was 0. Shrinking a column past the pane width makes the pane scroll horizontally.
- Toast light/dark: 56 px toast, 28 × 28 button, 11 px right gap, 0 px vertical centre offset, dark palette applied.
- RBD/FTA: at 1440 × 900 the workbench runs from the header (158 px) to 888 px (viewport 900); at 1920 × 1080 to 1068 px; at 1024 × 768 the shell scrolls horizontally instead of clipping. All 9 library cards measure 66 px with 0 overflowing elements; no page errors in any run.
- The 20 December snapshot recorded the earlier FMECA assertion failure; the current workbench regression passes.

---

## 2026-12-03 — Column header control spacing

The Data Register pinned each column's filter button to the far right of the
header cell, so short labels left a wide dead gap (Description measured ~116 px
between the label and the ▼). The filter control now sits immediately after the
column label in every column, while the resize handle stays on the trailing
edge. Only the Data Register has per-column filter controls; the other tables
were rechecked and have no equivalent gap.

| Area | Change | File |
| --- | --- | --- |
| Filter button | `.register-filter` is now an inline 20 px control with a 3 px lead-in instead of an absolutely positioned 22 px button at `right: 8px`. Labels reserve `calc(100% - 32px)` so the button never wraps or overlaps, including the 28 px touch size at ≤ 760 px. | `src/styles/globals.css`, `src/styles/register.css` |
| Menu | The popover still anchors to the header cell's trailing edge and stays inside the viewport. | `src/app/(workspace)/data-register/page.tsx` (unchanged) |

### Verification

- `probe-header-spacing.mjs`: every Data Register column now measures a **3 px**
  gap between label and filter button (previously 8–116 px).
- `probe-header-mobile.mjs`: 390 px light and 1440 px dark; buttons stay inside
  their header cells with a 3 px gap and do not wrap.
- `probe-header-menu.mjs`: the filter menu opens fully inside 390 × 844 and
  1440 × 900.
- `ramsport-audit.mjs`: **84 route/viewport checks, 0 findings**.
- `probe-resize-matrix.mjs`: **0 findings**.

---

## 2026-12-03 — Files refinement pass

Follow-up to the Windows 11 Explorer rebuild: the module now matches Explorer's
open gesture and drops chrome that did not belong to the application.

### Behaviour and layout

| Area | Change | File |
| --- | --- | --- |
| Opening | Single click only selects a row or card (so the preview pane can follow it). Folders and documents open on **double-click**, matching Windows Explorer; Enter and the context-menu Open action still work for the keyboard. The checkbox cell swallows double-clicks so ticking a box never navigates. | `src/components/files/FileBrowser.tsx` |
| Columns | Details columns are proportional instead of letting Name absorb the row: `28px / 1.5fr Name / 1fr Date modified / 0.55fr Type / 0.42fr Size` (at 1440 px this measured 28 / 381 / 254 / 140 / 107). Type is now a narrow, content-appropriate column. At ≤ 900 px the list keeps checkbox + Name + Type; at ≤ 760 px it keeps Name only. | `src/styles/files-explorer.css` |
| Tabs | Removed the decorative location tab strip (and its close/new-tab buttons) from both the component and the stylesheet. | `src/components/files/FileManager.tsx`, `src/styles/files-explorer.css` |
| Navigation | Removed the This PC block. The pane is now Quick access (Home, Recent) + Projects only. When there is no project, the Projects section reads **Empty**; when projects exist, their names are listed. | `src/components/files/FileManager.tsx` |
| App-file size | Replaced the provider-style storage card (and its quota bar) with the size occupied by RAMSport's own files. Shown only on Home and a project's main folder; it reflects the selected file or folder, otherwise the whole project/home. Subfolders and search/recent results do not show it. | `src/components/files/FileManager.tsx` |
| Empty states | Removed “Browse all files” wording. Empty Recent, Home and folder locations now say **Empty** with one short supporting line. | `src/components/files/FileManager.tsx` |

### Verification

- `npm run typecheck` passes.
- `probe-files-refinements.mjs`: single click stays on Home (`singleClickStayed:
  true`), double-click opens the project, size summary reads `This project` on
  the project root and `File selected` for a selected document, and a subfolder
  hides the summary while showing the `Empty` state.
- `probe-files-responsive.mjs` at 390 / 768 / 1024 / 1440 px: `overflowX: 0`,
  32 px rows, no tab strip, and the expected columns at each breakpoint
  (390: Name only; 768: check + Name + Type; 1024/1440: all five).
- `ramsport-audit.mjs`: **84 route/viewport checks, 0 findings**.
- `probe-resize-matrix.mjs`: **0 findings** across every table.

---

## 2026-12-03 — Independent review fixes and release verification

Two independent reviewers audited the release (Files/errors/tooltips, and
column resizing/tagline/responsive layout); a third adjudicator compared their
reports, rejected one false positive, and ruled on what had to change before
deploy. Both requirement violations it found are fixed below.

### Adjudicated must-fix items

| Area | Change | File |
| --- | --- | --- |
| Data Register scrolling | Removed the `@container (min-width:1060px) { overflow-x: clip }` rule that clipped a user-widened column at desktop width. The pane keeps `overflow-x: auto`, so the table scrolls in place. Verified by dragging a column +240 px: pane `scrollWidth 1267 > clientWidth 1124`, document overflow 0. | `src/styles/register.css` |
| Workbench errors | Save failures in Weibull, FMECA, LCC-PM, LCC-CM and Spare Parts now call `notifyError` instead of writing into the status bar. "Data Register still loading / empty" import guards toast too. Success messages stay in the status bar. | `src/components/{weibull,fmeca,lcc,spares}/*.tsx` |
| CSV import errors | Data Register's `showNotice(..., "error")` now routes to `notifyError`; the inline notice bar is success-only and announces via `role="status"`. | `src/app/(workspace)/data-register/page.tsx` |
| Action columns | Empty delete/action headers in LCC-PM, LCC-CM and Spare Parts are marked `data-no-resize`, so the generic enhancer no longer puts a drag handle on a 34 px action cell. | `src/components/{lcc,spares}/*.tsx` |

### Files module review fixes

- Preview failures now raise **one** Sonner toast per file and leave the pane in a
  neutral state; the inline `.file-preview-warning` branch is gone.
- Tooltip policy corrected: removed tooltips from the labelled Rename / Share /
  Delete buttons, removed the duplicate native title on New tab, added Radix
  tooltips to Close tab and More actions. Verified in Chrome: "Close tab"
  tooltip renders at 29 px and More actions still opens its menu.
- Space toggles the focused row's checkbox (Windows Explorer behaviour); sort
  headers expose `aria-pressed` with descriptive labels; command/status bars are
  `role="status" aria-live="polite"`; admin revoke/remove buttons gained
  `aria-label`.
- Sharing a file now copies a link to its containing folder instead of an
  invalid `?folder=<file>` URL.
- Removed unused `notifySuccess`, `allFolderPaths` and `countMatchingEntries`
  helpers flagged by the reviewer.

### Adjudicator false positives / accepted risks

- The suspected `workspace-theme.css` grid override is **not** a defect: the
  Files rule has four class-equivalents against three, so the five-column
  Explorer grid wins on specificity.
- Remaining "should" items are logged, not blockers: the tab strip is a single
  functional location (New/Close reset to Home), icon tiles are not thumbnails,
  and three tables rely on the runtime `min-width:0` injection rather than an
  explicit filler column. Each is cosmetic and the resize matrix passes.

### Verification

- `npm run typecheck` passes.
- `ramsport-audit.mjs`: **84 route/viewport checks, 0 findings**.
- `probe-resize-matrix.mjs`: **0 findings** across every table, both directions.
- `probe-register-scroll.mjs`: in-pane scrolling confirmed after widening.
- Landing tagline: 3 lines at 360/390/430, document overflow 0.

---

## 2026-12-02 — Error toasts, hover tooltips, Windows 11 Files explorer

### Error feedback

All operational errors now surface as Sonner toasts instead of inline banners,
using the supplied toast surface and motion, with **no undo action**. Errors
report what failed; success confirmations stay in the existing status bars.

| Area | Change | File |
| --- | --- | --- |
| Shared helper | `notifyError(message, description?)` wraps `toast.error` with the app duration (5.2 s) and no action button. | `src/lib/notify.ts` |
| Toaster | One `<Toaster position="bottom-right">` at the root, themed from the current `data-theme`, with the close button and `ramsport-toast` class. | `src/app/layout.tsx` |
| Sign-in | Wrong credentials, missing fields and connection failures toast; the `?error=` redirect message also toasts. | `src/components/auth/LoginScreen.tsx` |
| Save dialog | Workspace read, folder/project creation and save failures toast; field-level validation remains inline so the message stays next to the input. | `src/components/documents/SaveDialog.tsx` |
| Export dialog | Preview and generation failures toast with the next step in the description. | `src/components/reporting/ExportDialog.tsx` |
| Profile | Load/save/photo errors toast; “Profile saved.” remains a status message. | `src/app/(workspace)/profile/page.tsx` |
| Admin | Directory, create/remove user and subscriber errors toast; success notices remain. | `src/app/(workspace)/admin/page.tsx` |

### Hover tooltips

Icon-only controls in the Files module (back / forward / up / refresh, tab
controls, New/Rename/Share/Delete/Sort/View/More, view toggles, preview close
and the pane resizer) use the Radix `Tooltip` pattern: a short label plus the
keyboard shortcut where one exists. Tooltips are not added to labelled buttons,
so the pattern stays purposeful rather than noisy.

### Files module — Windows 11 Explorer

The module is rebuilt as a native-feeling Explorer surface while keeping the
server-backed file operations:

- **Tab strip** with the current location, close button and new-tab action.
- **Command bar** — New (project / folder / document), Rename, Share, Delete,
  Sort, View and a More menu (refresh, copy path, select all, clear selection).
- **Address bar** with Home breadcrumb, clickable path segments and a search
  box.
- **Navigation pane** — Quick access (Home, Recent), Projects, This PC and a
  flat storage summary.
- **Details list** — checkbox column, Name / Date modified / Type / Size
  headers, sortable columns, 32 px rows, Windows selection tint and row hover.
- **Status bar** — item and selection counts, contextual message, Details /
  Large icons / Preview toggles.
- Light and dark palettes follow the Windows system colours rather than the
  marketing palette; the workspace-theme `!important` rules are overridden
  only inside `.fb-explorer`.

Phones drop the checkbox column (16 px is not a comfortable touch target) and
keep single-column Name rows; the command bar collapses to icons at ≤ 1040 px.

Files: `src/components/files/FileManager.tsx`,
`src/components/files/FileBrowser.tsx`, `src/components/files/file-types.ts`,
`src/styles/files-explorer.css` (imported last from `globals.css`).

### Verification

- `npm run typecheck` passes.
- `ramsport-audit.mjs`: **84 route/viewport checks, 0 findings** (phone tap
  targets in Files fixed by hiding the checkbox column and enlarging the tab
  close / status view buttons at ≤ 760 px).
- `probe-resize-matrix.mjs`: **0 findings** across every table, both drag
  directions.
- Files screenshots at 1440 / 1024 / 390, light and dark: toolbar rows 44 px,
  details header 30 px, rows 32 px, header and row columns aligned
  (`28 / 1fr / 150 / 130 / 90`), document `overflowX: 0`.
- Toast captured at 1280 px in both themes: error type, no undo action.
- Tooltip captured over Back: dark surface, 29 px high, positioned above the
  control.

---

## 2026-12-02 — Excel-style column resizing + tagline in metadata/footer

### Column resizing

Dragging a column boundary now changes **only that column**, the way a
spreadsheet behaves. Neighbouring columns keep their pixel width. Spare width
is absorbed by an invisible trailing filler column where the table defines one;
once the filler is used up, the table grows and scrolls inside its own pane
instead of squeezing anything else.

| Area | Change | File |
| --- | --- | --- |
| Generic resizer | Tables without a filler column now drop `min-width:100%` and use `width:fit-content` when enhanced, so a compressed column shrinks the sheet rather than forcing Chrome to spread the difference across every neighbour. `fit-content` (rather than `max-content`) is deliberate: max-content lets long nowrap text impose a minimum width and the column then refuses to compress. The minimum column width was lowered from 56 px to 28 px so narrow numeric/icon columns can also be compressed. | `src/components/ui/resizable-tables.tsx`, `src/styles/globals.css` |
| Duplicate handles | FMECA and Weibull render their own resize handles. The generic enhancer now recognises those classes and no longer adds a second handle that fought over the same column. | `src/components/ui/resizable-tables.tsx` |
| Weibull - material life | Added a trailing filler column, made the explicit LRU column widths authoritative (`fit-content` + `min-width:100%`), and moved the custom handle inside the header edge (`right:0`) so it is reliably hittable. Resizing left/right now moves only the target column and the filler. | `src/components/weibull/WeibullWorkbench.tsx`, `src/styles/weibull.css` |
| MIL-HDBK-217F — parts | Replaced percentage header widths with a pixel `colgroup` plus a trailing filler column. Widening or narrowing Reference / Model / Qty / λp no longer resizes the other columns. | `src/components/mil217f/Mil217fWorkbench.tsx`, `src/styles/mil217f.css` |
| Data Register | The filler column opts out of the generic width lock, so compressing a column grows the filler instead of squeezing the neighbouring columns. | `src/app/(workspace)/data-register/page.tsx` |
| FMECA | Custom handle moved inside the header edge and the duplicate generic handle removed; columns now resize cleanly. | `src/styles/fmeca.css` |

Verified with Playwright drag probes on Data Register, Weibull, MIL-217F,
FMECA, LCC-PM, LCC-CM and Spare Parts at 1440 px: a +60 / −40 px drag (and
larger +300 / +500 px drags) changes the target column (plus the invisible
filler) only; every other content column keeps its width. The full matrix
probe (`probe-resize-matrix.mjs`) reports **0 findings**. `npm run typecheck`
passes and the 84-check responsive audit still reports 0 findings.

### Tagline

The quote **“Prove reliability. Defend availability. Sign off safety.”** is now
used in three places:

- the landing hero (three lines, third line emphasised);
- the landing page metadata title and description (`src/app/page.tsx`);
- the footer strapline (`src/components/marketing/LandingPage.tsx`).

---

## 2026-12-01 — Responsive alignment pass (phones → desktop) + landing refresh

### 1. Landing page

| Area | Change | File |
| --- | --- | --- |
| Hero headline | Replaced with the three-line tagline **"Prove reliability. Defend availability. Sign off safety."** (third line emphasised). Responsive sizing with a small-phone override; stays on three lines from 360px to desktop. | `src/components/marketing/LandingPage.tsx`, `src/styles/landing.css` |
| Secondary CTA | “Contact availability” → **“Talk to our team”**. The old label read like a status flag rather than an action. | `src/components/marketing/LandingPage.tsx` |
| Contact copy | Clarified what the form is for: *“Contact us about application access, subscriptions, demonstrations or project workflows.”* | `src/components/marketing/LandingPage.tsx` |
| Contact form | The “(optional)” hint on *Organisation* forced its own grid row, so that field started lower than *Name*. Labels are now flex rows with the hint inline, and every input starts at the same height. | `src/styles/landing.css` |
| Mobile nav | The hamburger used to sit directly beside the wordmark on phones. The bar now uses `justify-content: space-between`, so the logo is left and the menu button is right. | `src/styles/landing.css` |
| Tablet nav | Between 761 and 1180 px the full link row collided with the wordmark (brand wrapped to three lines, “Contact” ran into “Sign in”). The nav now collapses to the menu button at ≤ 1180 px, and on tablets the menu opens as a 320 px card anchored under the header instead of a full-width sheet. | `src/styles/landing.css` |
| Module list | LCC-PM and LCC-CM added to the workspace list; summary counts now read 9 connected tools / 2 specialist modules in development (11 entries). | `src/components/marketing/LandingPage.tsx` |

Verified at 360 / 390 / 430 px: no horizontal overflow, headline renders on
exactly three lines at every width, nav items aligned.

### 2. Workspace modules — the mobile/tablet alignment fixes

The core fault: module shells reserved a **fixed 44 px toolbar row**, but
toolbars are allowed to wrap. Wherever a toolbar wrapped, its second row was
painted over the panel beneath it (clearest on MIL-HDBK-217F and RBD at
390 px, and on MIL-HDBK-217F at 768 / 1024 px).

| # | Fix | Where |
| --- | --- | --- |
| a | Module shells now use `grid-template-rows: auto minmax(0,1fr)` (plus the status-bar and register variants), so the toolbar row grows to the height of a wrapped toolbar at **all widths**, not just phones. | `src/styles/workspace-theme.css` |
| b | Shells are pinned to a single `minmax(0,1fr)` column. Previously the implicit `auto` column grew to the widest child (a long select, a wide table) and pushed the whole module past the viewport. | `src/styles/workspace-theme.css` |
| c | Below 1200 px the per-module shell minimum widths (940 / 980 / 880 / 780 / 760 px) are dropped (`--wb-min-width: 0`). Tablet portrait and small-laptop windows no longer scroll the entire workspace sideways; each table keeps its own scrollbar and each toolbar wraps. | `src/styles/workspace-theme.css` |
| d | Toolbar children and inline fields may shrink (`min-width:0; max-width:100%`), and their selects/inputs flex instead of forcing an overflow. | `src/styles/workspace-theme.css` |
| e | **FMECA** on phones: the shell stops being a fixed-height grid and flows in the page; KPI cards become a 2-column grid, result values wrap instead of ellipsing, and the worksheet keeps a usable 340 px scroll height instead of collapsing to a few pixels. | `src/styles/workspace-theme.css` |
| f | **MIL-HDBK-217F** on phones: parts panel and results stack; panel headings grow with their copy (`auto` header row, 240 px parts table, auto footnote). | `src/styles/workspace-theme.css` |
| g | **Weibull** material heading stacks into one column on phones instead of squeezing the title and horizon into two narrow columns. | `src/styles/workspace-theme.css` |
| h | **RBD / FTA** body drops to one column on phones so the diagram canvas owns its own panning. | `src/styles/workspace-theme.css` |

Wide data tables (Data Register, FMECA worksheet, Weibull LRU table,
MIL-217F parts, LCC-PM/LCC-CM, Spares) intentionally keep horizontal
scrolling **inside their own pane**; that is the correct pattern for editable
spreadsheets and was confirmed reachable by swipe.

### 3. Touch targets (phones)

Raised to a comfortable size without changing desktop density:

- account menu trigger 30 → 36 px square;
- breadcrumb links get a 30 px hit area;
- RBD/FTA zoom `−` / `+` buttons 18×22 → 30×30; slider 24 px tall;
- register filter 22 → 28 px;
- every toolbar button / select / text input in the module toolbars is at
  least 32 px tall;
- Files toolbar buttons, search and breadcrumbs ≥ 32 px.

Files: `src/styles/workspace-theme.css`.

### 4. First-paint skeleton

`.app-loading-shell` got a phone layout (64 px rail, warm palette, single
column, shorter skeletons) in both themes, replacing the legacy blue shell
that flashed before hydration.

File: `src/styles/workspace-theme.css`.

### 5. Dev-server config

Added `allowedDevOrigins: ["127.0.0.1", "localhost"]` so the Playwright audit
can hydrate the workspace against `next dev`.

File: `next.config.ts`.

### 6. Diagnostics tooling (local only)

New scripts under `scripts/diagnostics/` (not imported by the app):

| Script | Purpose |
| --- | --- |
| `ramsport-audit.mjs` | 14 routes × 6 viewports (360/390/430/768/1024/1440). Reports document overflow, header/topbar collisions, elements painted past the edge or clipped by an unscrollable pane, small tap targets, KPI strip scrolling, plus landing/login overflow and screenshots. Writes `rows.json`. |
| `snap-mobile.mjs` | Dark + light phone screenshots of the key routes (width is an argument). |
| `snap-wide.mjs` | Tablet/desktop screenshots at chosen widths. |
| `snap-landing.mjs` | Section-by-section landing screenshots at a chosen width. |
| `probe.mjs` / `probe-768.mjs` | Box-model probes for a route at a width (rects, grid tracks, overflow). |
| `probe-resize.mjs` / `probe-resize-matrix.mjs` | Drag a column boundary and report which columns changed; the matrix version runs every table on the data-heavy routes in both directions and flags neighbour movement. |
| `probe-mil217f.mjs` | Focused 390 px measurement of the MIL-217F shell. |

### Verification

- `ramsport-audit.mjs` against `http://localhost:3000`: **84 route/viewport
  checks, 0 findings** (no document-level horizontal overflow, no overlapping
  header/toolbar items, no unreachable clipped controls, no undersized tap
  targets).
- Landing headline: three lines, `overflow: 0` at 360 / 390 / 430.
- Landing navigation: brand and menu button aligned at 360 / 390 / 768 / 1024;
  menu card opens correctly; no overflow at 360–1440.
- Screenshot review: landing (hero, modules, contact, footer), Dashboard,
  Data Register, RBD, FTA, Weibull, MIL-STD-217F, FMECA, LCC-PM, LCC-CM,
  Spare Parts — at 360, 390, 768, 1024, 1440, dark and light.
- `npm run typecheck` passes.

---

## Earlier in the same cycle

- Light theme: replaced washed-out slate/teal ink with readable charcoal/clay
  values across the workspace; contrast audit clean in dark and light.
- Module toolbars were allowed to wrap and the header KPI strip was given its
  own row so long values are never clipped.
- Sidebar navigation highlight now tracks the active route.
- `src/styles/workspace-theme.css` is the single override layer for these
  adjustments; module stylesheets keep their own internal layout rules.

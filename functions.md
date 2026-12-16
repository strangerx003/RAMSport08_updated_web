# RAMSport implemented functions

This catalogue is generated from the TypeScript/TSX source under `src/`. It lists every named function, arrow/function-valued variable, class/object method and accessor implemented in the RAMSport application. Line numbers refer to the source files at generation time.

**Coverage:** 1200 named functions across 138 source files.

## Key implementation areas

- **FTA & RBD connector routing:** `lockedPortPoint`, `ftaPortPoint`, `resolveRbdConnectionSides`, `lockRbdConnectionPorts`, `routeRbdConnection`, `routeFtaConnection`, plus the obstacle-aware helpers `pathClear`, `segmentCrossesRectangle`, `orthogonalRoute`, `perimeterRoute`, `simplify` and `outsidePort`. Endpoints land on the rendered dot centres (blocks in RBD/FTA and FTA gate glyph ports), lines are kept orthogonal outside the drafting cone, straight inside it, and tested against every other block. Connector paths paint beneath blocks and ports; `.edge-handle` bend controls stay interactive.
- **Lazy loading & CDN:** `assetUrl`, `assetSrcSet`, `cdnEnabled`, `cdnOrigin` in `src/lib/cdn.ts`; `LazyImage` (native `loading="lazy"`, async decoding, optional `priority`); the FTA, RBD, FMECA, MIL-217F, Weibull, LCC-PM, LCC-CM, Spare Parts and Files workbenches are imported directly into their route pages so navigation renders without a lazy loading placeholder; marketing HTML eager/lazy image attributes; optional `NEXT_PUBLIC_CDN_URL` prefix for Next chunks (`assetPrefix`) and static landing assets with CSP widened only for that one trusted origin.
- **Admin external subscribers:** the Active Subscribers Directory renders above the grant-access form with expandable module chips, Excel-style column filters and search.
- **Application shell and dialogs:** role-aware navigation, breadcrumbs, theme handling, shared confirmation/prompt dialogs, profile/avatar controls, files explorer panes and save dialogs.
- **Engineering analysis engines:** FTA, RBD, Weibull, MIL-HDBK-217F, FMEA/FMECA, LCC preventive/corrective maintenance, spares, reliability helpers and validation in `src/engine/` and `src/server/`.
- **Reporting and persistence:** vector diagram capture, PDF/XLSX/PPTX/DOCX export, server-backed accounts/sessions, document storage, project register, contact enquiries and admin tracker.

## Function index by file

Each table row gives the symbol, implementation kind, source line, whether it is exported and a short description taken from an adjacent JSDoc/comment where available.

### `src/app/(workspace)/admin/page.tsx`

_22 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `formatCreated(value: string)` | function | 14 | no |  |
| `formatDate(value: string)` | function | 19 | no |  |
| `providerLabel(provider?: "google" \| "microsoft")` | function | 24 | no |  |
| `durationExpiry(amountText: string, unit: string)` | function | 35 | no |  |
| `remainingAccess(expiresAt: string, now: number)` | function | 42 | no |  |
| `AdminPage()` | function | 50 | yes |  |
| `AdminContent()` | function | 56 | no |  |
| `refresh()` | arrow function | 82 | no |  |
| `addUser [async](event: FormEvent)` | function | 112 | no |  |
| `deleteUser [async](target: StoredUser)` | function | 130 | no |  |
| `toggleBuiltIn [async](target: StoredUser)` | function | 149 | no |  |
| `authorizeCloudSubscriber [async](event: FormEvent)` | function | 154 | no |  |
| `revokeCloudSubscriber [async](target: SubscriberAccess)` | function | 170 | no |  |
| `resetSubscriberForm()` | function | 180 | no |  |
| `editCloudSubscriber [async](target: SubscriberAccess)` | function | 187 | no |  |
| `approveEnquiry [async](target: ContactEnquiry)` | function | 200 | no |  |
| `resendEnquiryInvite [async](target: ContactEnquiry)` | function | 222 | no |  |
| `rejectEnquiry [async](target: ContactEnquiry)` | function | 235 | no |  |
| `subscriberModulesText(subscriber: SubscriberAccess)` | function | 250 | no |  |
| `subscriberValidityText(subscriber: SubscriberAccess)` | function | 255 | no |  |
| `subscriberIsExpired(subscriber: SubscriberAccess)` | function | 258 | no |  |
| `toggle()` | arrow function | 319 | no |  |

### `src/app/(workspace)/dashboard/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Dashboard()` | function | 13 | yes |  |

### `src/app/(workspace)/data-register/page.tsx`

_16 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `parseCsvLine(line: string)` | function | 54 | no |  |
| `numberFormatFor(key: ColumnKey, format: CellFormat)` | function | 80 | no | Representation used for a numeric column. Failure rate is engineering |
| `NumberCell({ value, format, style, decimals, onCommit }: { value: number; format: CellFormat; style: CellFormat["style...)` | function | 90 | no | Editable numeric cell: shows the formatted value, switches to the raw |
| `TextCell({ value, wrap, onCommit }: { value: string; wrap: boolean; onCommit: (next: string) => void })` | function | 118 | no | Editable text cell. With wrap text on it becomes a self-sizing textarea, |
| `DataRegister()` | function | 132 | yes |  |
| `beginColumnResize(key: ColumnKey, event: ReactMouseEvent<HTMLSpanElement>)` | function | 155 | no |  |
| `onMove(move: MouseEvent)` | arrow function | 161 | no |  |
| `onUp()` | arrow function | 167 | no |  |
| `resetColumnWidth(key: ColumnKey)` | function | 177 | no |  |
| `autoFitColumn(key: ColumnKey)` | function | 183 | no |  |
| `valueFor(row: Asset, key: ColumnKey)` | function | 239 | no |  |
| `update(rowIndex: number, key: keyof Asset, value: string)` | function | 253 | no |  |
| `addRow()` | function | 263 | no |  |
| `deleteSelected()` | function | 268 | no |  |
| `showNotice(message: string, kind: "success" \| "error" = "success")` | function | 275 | no |  |
| `importCsv [async](event: ChangeEvent<HTMLInputElement>)` | function | 283 | no |  |

### `src/app/(workspace)/fmeca/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Fmeca()` | function | 46 | yes |  |

### `src/app/(workspace)/fta/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `FTA()` | function | 34 | yes |  |

### `src/app/(workspace)/layout.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `WorkspaceLayout [async]({ children }: Readonly<{ children: React.ReactNode }>)` | function | 7 | yes |  |

### `src/app/(workspace)/lcc-cm/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `LccCm()` | function | 32 | yes |  |

### `src/app/(workspace)/lcc-pm/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `LccPm()` | function | 32 | yes |  |

### `src/app/(workspace)/lcc/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `LccPage()` | function | 6 | yes |  |

### `src/app/(workspace)/mil-std-217f/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Mil217f()` | function | 32 | yes |  |

### `src/app/(workspace)/profile/page.tsx`

_6 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ProfilePage()` | function | 30 | yes |  |
| `choosePhoto(event: ChangeEvent<HTMLInputElement>)` | function | 69 | no |  |
| `chooseStock(id: string)` | function | 82 | no |  |
| `clearPhoto()` | function | 90 | no |  |
| `cancelPhoto()` | function | 98 | no |  |
| `save [async](event: FormEvent)` | function | 106 | no |  |

### `src/app/(workspace)/rbd/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `RBD()` | function | 33 | yes |  |

### `src/app/(workspace)/rcil/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `RcilPage()` | function | 3 | yes |  |

### `src/app/(workspace)/scil/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ScilPage()` | function | 3 | yes |  |

### `src/app/(workspace)/spare-parts/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `SpareParts()` | function | 34 | yes |  |

### `src/app/(workspace)/tracker/page.tsx`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `date(value?: string \| null)` | arrow function | 17 | no |  |
| `TrackerPage()` | function | 19 | yes |  |

### `src/app/(workspace)/weibull/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Weibull()` | function | 35 | yes |  |

### `src/app/api/[...path]/route.ts`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `dispatch [async](request: Request, context: RouteContext)` | function | 17 | no |  |

### `src/app/global-error.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void })` | function | 3 | yes |  |

### `src/app/layout.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `RootLayout [async]({ children }: Readonly<{ children: React.ReactNode }>)` | function | 21 | yes |  |

### `src/app/login/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `LoginPage()` | function | 10 | yes |  |

### `src/app/not-found.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `NotFound()` | function | 3 | yes |  |

### `src/app/privacy/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `PrivacyPage()` | function | 5 | yes |  |

### `src/app/robots.ts`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `robots()` | function | 3 | yes |  |

### `src/app/route.ts`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `GET [async]()` | function | 7 | yes |  |

### `src/app/sitemap.ts`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `sitemap()` | function | 3 | yes |  |

### `src/app/terms/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `TermsPage()` | function | 5 | yes |  |

### `src/app/unauthorized/page.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `UnauthorizedPage [async]({ searchParams }: { searchParams: Promise<{ email?: string }> })` | function | 5 | yes |  |

### `src/components/auth/LoginScreen.tsx`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `LoginScreen()` | function | 14 | yes |  |
| `submit [async](event: FormEvent)` | function | 30 | no |  |

### `src/components/brand/BrandLogo.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `BrandLogo({ className = "", alt = "RAMSport", src, loading = "eager", decoding = "async", ...props }: ImgHTMLAttribut...)` | function | 7 | yes | The approved RAMSport mark. Keep this component as the single source for |

### `src/components/dashboard/DashboardStatus.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `DashboardStatus()` | function | 9 | yes |  |

### `src/components/data-table1.tsx`

_3 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `useDataTable(options: UseDataTableOptions<TData>)` | function | 34 | yes |  |
| `DataTableColumnHeader({ column, title, }: DataTableColumnHeaderProps<TData, TValue>)` | arrow function | 61 | yes |  |
| `DataTable1({ className }: { className?: string })` | arrow function | 280 | yes |  |

### `src/components/documents/SaveDialog.tsx`

_9 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `withExtension(value: string, kind: SaveDialogKind)` | function | 36 | no |  |
| `readJson [async](response: Response)` | function | 44 | no |  |
| `SaveDialog({ open, kind, defaultFolder = "", defaultName, data, onClose, onSaved }: Props)` | function | 55 | yes | Windows-style "Save as" window: browse the application's project folders, |
| `onKeyDown(event: KeyboardEvent)` | arrow function | 99 | no |  |
| `chooseFile(entry: FileEntry)` | function | 116 | no |  |
| `reloadEntries [async](preferredFolder?: string)` | function | 120 | no |  |
| `createFolder [async]()` | function | 128 | no |  |
| `createProject [async]()` | function | 151 | no |  |
| `save [async]()` | function | 167 | no |  |

### `src/components/files/DiagramPreview.tsx`

_7 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `isGate(node: DiagramNode)` | function | 27 | no |  |
| `gateLabel(node: DiagramNode)` | function | 31 | no |  |
| `nodeSize(node: DiagramNode)` | function | 35 | no |  |
| `clip(text: string, max: number)` | function | 39 | no |  |
| `edgePath(edge: DiagramEdge, nodes: DiagramNode[], kind: DiagramPreviewProps["kind"])` | function | 45 | no | Connectors use the same geometry as the editors, without any editing. |
| `metricLine(node: DiagramNode)` | function | 58 | no |  |
| `DiagramPreview({ kind, state }: DiagramPreviewProps)` | function | 71 | yes | Read-only rendering of a saved RBD or FTA document, used by the file-manager |

### `src/components/files/FileBrowser.tsx`

_9 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `entryIcon(entry: FileEntry)` | function | 38 | no |  |
| `FileBrowser({ entries, selectedPath, checkedPaths, onToggleChecked, editing, onSelect, onOpen, onRename, onDelete, onCr...)` | function | 52 | yes |  |
| `focusRow(path: string)` | function | 138 | no |  |
| `handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, entry: FileEntry)` | function | 147 | no |  |
| `renderMenu(entry: FileEntry, folder: boolean)` | function | 211 | no |  |
| `renameInput(entry: FileEntry)` | function | 232 | no |  |
| `checkCell(entry: FileEntry)` | function | 258 | no |  |
| `row(entry: FileEntry, index: number)` | function | 279 | no |  |
| `card(entry: FileEntry, index: number)` | function | 337 | no |  |

### `src/components/files/FileManager.tsx`

_41 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `sortEntries(entries: FileEntry[], sort: SortMode)` | function | 68 | no |  |
| `entryBytes(entry: FileEntry)` | function | 83 | no | Total bytes for one entry, summing a folder's descendants. |
| `totalBytes(entries: FileEntry[])` | function | 88 | no |  |
| `readPayload [async](response: Response)` | function | 92 | no |  |
| `entryIcon(type: FileEntry["type"])` | function | 98 | no |  |
| `formatCell(value: unknown)` | function | 111 | no |  |
| `previewTable(rows: unknown[])` | function | 117 | no |  |
| `weibullPreview(points: { time: number; quantity: number; suspended: boolean }[])` | function | 134 | no |  |
| `mil217fPreview(document: Mil217fDocument)` | function | 155 | no |  |
| `fmecaPreview(document: FmecaDocument)` | function | 177 | no |  |
| `truncateJson(value: string, max = 1600)` | function | 199 | no |  |
| `FileManager()` | function | 203 | yes |  |
| `handleShortcut(event: KeyboardEvent)` | function | 323 | no |  |
| `toggleChecked(path: string)` | function | 414 | no |  |
| `toggleAllChecked()` | function | 418 | no |  |
| `mutate [async](request: () => Promise<Response>, message: string)` | function | 461 | no |  |
| `siblingsOf(parent: string)` | function | 479 | no |  |
| `uniqueName(parent: string, base: string, extension = "")` | function | 484 | no |  |
| `beginEditing(path: string, originalName: string, selectBase: boolean)` | function | 493 | no |  |
| `updateEditingValue(value: string)` | function | 499 | no |  |
| `cancelEditing()` | function | 508 | no |  |
| `createProjectInline [async]()` | function | 517 | no | Explorer-style creation: the entry is created with a unique default name |
| `createFolderInline [async](parent = currentFolder)` | function | 529 | no |  |
| `createDocumentInline [async](kind: DocumentKind, parent = currentFolder)` | function | 545 | no |  |
| `beginRename(entry: FileEntry)` | function | 563 | no |  |
| `beginRenameCurrentFolder()` | function | 570 | no |  |
| `commitEditing [async](rawValue: string)` | function | 578 | no |  |
| `removeEntry [async](entry: FileEntry)` | function | 616 | no |  |
| `activateEntry(entry: FileEntry)` | function | 642 | no |  |
| `selectEntry(entry: FileEntry)` | function | 655 | no |  |
| `goUp()` | function | 664 | no |  |
| `jumpTo(path: string)` | function | 669 | no |  |
| `renameSelected()` | function | 673 | no |  |
| `deleteSelected()` | function | 681 | no |  |
| `copyPath [async]()` | function | 689 | no |  |
| `shareSelected [async]()` | function | 703 | no |  |
| `startPreviewResize(event: React.PointerEvent<HTMLDivElement>)` | function | 728 | no | Drag the divider to resize the preview pane, as in Windows Explorer. |
| `move(moveEvent: PointerEvent)` | arrow function | 739 | no |  |
| `stop()` | arrow function | 743 | no |  |
| `resizePreviewByKeyboard(event: React.KeyboardEvent<HTMLDivElement>)` | function | 756 | no |  |
| `emptyState()` | function | 898 | no |  |

### `src/components/files/file-types.ts`

_7 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `isFolderEntry(entry: FileEntry)` | function | 40 | yes |  |
| `formatFileSize(entry: FileEntry)` | function | 45 | yes | Explorer-style size label. Folders report no size. |
| `formatBytes(bytes: number)` | function | 58 | yes |  |
| `flattenEntries(entries: FileEntry[])` | function | 65 | yes | Depth-first list of every entry, used by search results. |
| `parentPath(value: string)` | function | 69 | yes |  |
| `findEntry(entries: FileEntry[], path: string)` | function | 74 | yes |  |
| `remapPath(value: string, previousPath: string, nextPath: string)` | function | 86 | yes |  |

### `src/components/fmeca/FmecaWorkbench.tsx`

_32 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ResizableHeader({ children, className, index, width, onResize, ariaLabel }: ResizableHeaderProps)` | function | 61 | no |  |
| `startResize(event: React.PointerEvent<HTMLSpanElement>)` | function | 62 | no |  |
| `move(pointerEvent: PointerEvent)` | arrow function | 67 | no |  |
| `stop()` | arrow function | 71 | no |  |
| `defaultDocument()` | function | 101 | no |  |
| `newManualItem()` | function | 105 | no |  |
| `seedFromAsset(asset: Asset)` | function | 115 | no |  |
| `severityLabel(value: FmecaSeverity)` | function | 120 | no |  |
| `frequencyLabel(value: FmecaFrequency)` | function | 124 | no |  |
| `riskLabel(value: En50126RiskLevel)` | function | 128 | no |  |
| `FmecaWorkbench({ documentPath, onReportChange, onModeChange }: Props)` | function | 138 | yes |  |
| `apply(next: FmecaDocument)` | arrow function | 162 | no |  |
| `applyRegister(assets: Asset[], source: string)` | arrow function | 209 | no |  |
| `refresh(event?: Event)` | arrow function | 214 | no |  |
| `mergeRegisterItems(current: FmecaDocument, assets: Asset[])` | function | 229 | no |  |
| `snapshot()` | function | 261 | no |  |
| `updateOptions(patch: Partial<FmecaDocument["options"]>)` | function | 308 | no |  |
| `updateItem(id: string, patch: Partial<FmecaItemRecord>)` | function | 312 | no |  |
| `addItem()` | function | 316 | no |  |
| `removeItem(id: string)` | function | 320 | no |  |
| `addMode(itemId: string)` | function | 324 | no |  |
| `removeMode(itemId: string, modeId: string)` | function | 331 | no |  |
| `updateMode(itemId: string, modeId: string, patch: Partial<FmecaModeRecord>)` | function | 338 | no |  |
| `importRegister()` | function | 347 | no |  |
| `syncRegister()` | function | 354 | no |  |
| `saveNow [async]()` | function | 361 | no |  |
| `handleSaved(path: string)` | function | 370 | no |  |
| `fmecaModeValue(mode: FmecaModeRecord, key: string)` | function | 385 | no |  |
| `modeMatches(mode: FmecaModeRecord)` | function | 394 | no |  |
| `visibleModes(result: (typeof visibleResults)[number])` | function | 399 | no | Filters the modes of one item and, when a mode column is being sorted, |
| `fmecaHeaderFilter(index: number, header: string)` | function | 417 | no |  |
| `resizeColumn(visibleIndex: number, width: number)` | arrow function | 444 | no |  |

### `src/components/fta/FTAEditor.tsx`

_60 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `isGate(node?: DiagramNode)` | function | 30 | no |  |
| `gateLabel(type: string)` | function | 31 | no |  |
| `formatProbability(value: number)` | function | 32 | no |  |
| `GateGraphic({ type, id, probability, calculated = false }: { type: string; id: string; probability?: number; calculated...)` | function | 34 | no |  |
| `StandardEventGraphic({ type, title, description, repeated, probability }: { type: EventType; title: string; description: string;...)` | function | 43 | no |  |
| `reportRows(nodes: DiagramNode[], edges: DiagramEdge[], assets: Asset[])` | function | 58 | no |  |
| `FTAEditor({ documentPath, onReportChange }: { documentPath?: string; onReportChange?: (rows: ExportRow[]) => void })` | function | 76 | yes |  |
| `refresh(event: Event)` | arrow function | 169 | no |  |
| `handler(event: KeyboardEvent)` | arrow function | 188 | no |  |
| `saveNow [async]()` | function | 201 | no |  |
| `handleSaved(path: string)` | function | 210 | no |  |
| `clearTree [async]()` | function | 220 | no |  |
| `remember()` | function | 233 | no |  |
| `restore(state: DiagramState)` | function | 238 | no |  |
| `undo()` | function | 239 | no |  |
| `redo()` | function | 240 | no |  |
| `invalidateAnalysis()` | function | 241 | no |  |
| `nodeSize(node: DiagramNode)` | function | 243 | no |  |
| `blocksOverlap(nodes: DiagramNode[])` | function | 244 | no |  |
| `separateOverlappingNode(nodes: DiagramNode[], id: number)` | function | 252 | no |  |
| `overlaps(other: DiagramNode)` | arrow function | 257 | no |  |
| `nextPosition()` | function | 266 | no |  |
| `addAsset(asset: Asset, position?: { x: number; y: number }, select = true)` | function | 274 | no |  |
| `beginLibraryDrag(event: ReactDragEvent<HTMLButtonElement>, asset: Asset)` | function | 284 | no |  |
| `endLibraryDrag()` | function | 299 | no |  |
| `resizeLibrary(event: ReactPointerEvent<HTMLButtonElement>)` | function | 300 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 303 | no |  |
| `up()` | arrow function | 304 | no |  |
| `drop(event: ReactDragEvent<HTMLDivElement>)` | function | 307 | no |  |
| `dragNode(event: ReactPointerEvent, node: DiagramNode)` | function | 319 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 323 | no |  |
| `up()` | arrow function | 327 | no |  |
| `startPortDrag(event: ReactPointerEvent, node: DiagramNode, side: PortSide)` | function | 349 | no |  |
| `cursor(x: number, y: number)` | arrow function | 352 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 354 | no |  |
| `up(pointer: PointerEvent)` | arrow function | 355 | no |  |
| `addEdge(from: number, to: number)` | function | 367 | no |  |
| `parentOf(id: number)` | function | 371 | no |  |
| `isAncestor(candidate: number, nodeId: number)` | function | 372 | no |  |
| `connect(firstId: number, firstSide: PortSide, secondId: number, secondSide: PortSide)` | function | 392 | no | Connect two nodes the way IEC 61025 defines a fault tree: the child leaves |
| `connectTopLevelItems()` | function | 422 | no |  |
| `confirmGate(type: GateType)` | function | 450 | no |  |
| `changeGate(nodeId: number, type: GateType)` | function | 476 | no |  |
| `changeEvent(nodeId: number, type: EventType)` | function | 477 | no |  |
| `removeSelected()` | function | 488 | no |  |
| `removeSelectedEdge()` | function | 489 | no |  |
| `edgeHandle(edge: DiagramEdge)` | function | 491 | no |  |
| `dragEdgeHandle(event: ReactPointerEvent, index: number)` | function | 498 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 501 | no |  |
| `up()` | arrow function | 505 | no |  |
| `startPan(event: ReactPointerEvent<HTMLDivElement>)` | function | 508 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 513 | no |  |
| `up()` | arrow function | 514 | no |  |
| `wheelZoom(event: ReactWheelEvent<HTMLDivElement>)` | function | 518 | no |  |
| `edgePath(edge: DiagramEdge)` | function | 526 | no |  |
| `edgePoints(edge: DiagramEdge)` | function | 530 | no |  |
| `edgeArrow(edge: DiagramEdge)` | function | 537 | no |  |
| `checkTree()` | function | 552 | no | IEC 61025 structure checks. A fault tree has exactly one top event, every |
| `names(list: DiagramNode[])` | arrow function | 555 | no |  |
| `runAnalysis [async]()` | function | 585 | no |  |

### `src/components/layout/AppShell.tsx`

_6 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `AppShell({ children, title, documentName, document, eyebrow, actions, pathRoot, hideHeader }: AppShellProps)` | function | 71 | yes |  |
| `markAlertsRead(ids: string[])` | function | 136 | no |  |
| `toggleDarkMode(nextDark: boolean)` | function | 143 | no |  |
| `refresh()` | arrow function | 180 | no |  |
| `shortcut(event: KeyboardEvent)` | arrow function | 189 | no |  |
| `logout [async]()` | function | 212 | no |  |

### `src/components/layout/UnderDevelopmentModule.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `UnderDevelopmentModule({ name }: { name: string })` | function | 5 | yes |  |

### `src/components/layout/header-kpis.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ModuleKpis({ metrics, action, ariaLabel, className }: ModuleKpisProps)` | function | 39 | yes | Headline results live in the application header band, next to the module |

### `src/components/lcc/lcc-cm-workbench.tsx`

_18 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `defaultDocument()` | function | 37 | no |  |
| `numberValue(value: string, minimum = 0)` | function | 41 | no |  |
| `LccCmWorkbench({ documentPath, onReportChange }: { documentPath?: string; onReportChange?: (rows: ExportRow[]) => void })` | function | 57 | yes |  |
| `apply(next: LccCmDocument)` | arrow function | 81 | no |  |
| `snapshot()` | function | 172 | no |  |
| `updateOptions(patch: Partial<LccInputs>)` | function | 176 | no |  |
| `updateAsset(id: string, patch: Partial<LccCmAsset>)` | function | 180 | no |  |
| `updateProfile(id: string, patch: Partial<LccCmProfile>)` | function | 187 | no |  |
| `updateWorksheet(id: string, patch: Partial<LccCmWorksheet>)` | function | 194 | no |  |
| `addAsset()` | function | 201 | no |  |
| `removeAsset(id: string)` | function | 208 | no |  |
| `importRegister()` | function | 212 | no |  |
| `saveNow [async]()` | function | 239 | no |  |
| `handleSaved(path: string)` | function | 248 | no |  |
| `cmColumnValue(asset: LccCmAsset, key: string)` | function | 259 | no |  |
| `cmHeader(key: string, label: string, numeric = false)` | function | 297 | no |  |
| `formatValue(value: number, digits = 2)` | function | 314 | no |  |
| `formatCurrency(value: number)` | function | 322 | no |  |

### `src/components/lcc/lcc-pm-workbench.tsx`

_21 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `defaultDocument()` | function | 38 | no |  |
| `numberValue(value: string, minimum = 0)` | function | 42 | no |  |
| `pmTaskSortValue(task: LccPmTask, key: string)` | function | 56 | no |  |
| `LccPmWorkbench({ documentPath, onReportChange }: { documentPath?: string; onReportChange?: (rows: ExportRow[]) => void })` | function | 71 | yes |  |
| `apply(next: LccPmDocument)` | arrow function | 104 | no |  |
| `snapshot()` | function | 195 | no |  |
| `updateOptions(patch: Partial<LccInputs>)` | function | 199 | no |  |
| `updateAsset(id: string, patch: Partial<LccPmAsset>)` | function | 203 | no |  |
| `updateTask(assetId: string, taskId: string, patch: Partial<LccPmTask>)` | function | 210 | no |  |
| `updateTaskWorksheet(assetId: string, taskId: string, patch: Partial<LccPmWorksheet>)` | function | 219 | no |  |
| `addTask(assetId: string)` | function | 228 | no |  |
| `removeTask(assetId: string, taskId: string)` | function | 237 | no |  |
| `addAsset()` | function | 246 | no |  |
| `removeAsset(id: string)` | function | 253 | no |  |
| `importRegister()` | function | 257 | no |  |
| `saveNow [async]()` | function | 284 | no |  |
| `handleSaved(path: string)` | function | 293 | no |  |
| `assetSortValue(asset: LccPmAsset, key: string)` | function | 304 | no |  |
| `visibleTasksFor(asset: LccPmAsset)` | function | 332 | no |  |
| `formatValue(value: number, digits = 2)` | function | 352 | no |  |
| `formatCurrency(value: number)` | function | 360 | no |  |

### `src/components/marketing/LandingPage.tsx`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `LandingPage()` | function | 37 | yes |  |
| `submitEnquiry [async](event: FormEvent<HTMLFormElement>)` | function | 41 | no |  |

### `src/components/mil217f/Mil217fWorkbench.tsx`

_19 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `defaultDocument()` | function | 32 | no |  |
| `guessModelId(description: string, system = "")` | function | 37 | no | Best-effort map from a Data Register description to a handbook part family. |
| `createPart(asset: Asset)` | function | 69 | no |  |
| `newManualPart()` | function | 83 | no |  |
| `formatFit(value: number)` | function | 95 | no |  |
| `formatMtbf(hours: number)` | function | 103 | no |  |
| `Mil217fWorkbench({ documentPath, onReportChange }: Props)` | function | 116 | yes |  |
| `apply(next: Mil217fDocument)` | arrow function | 143 | no |  |
| `snapshot()` | function | 221 | no |  |
| `updateOptions(patch: Partial<Mil217fOptions>)` | function | 249 | no |  |
| `updatePart(id: string, patch: Partial<Mil217fPart>)` | function | 253 | no |  |
| `updateModel(id: string, modelId: string)` | function | 257 | no |  |
| `updateFactor(id: string, key: string, value: string \| number)` | function | 263 | no |  |
| `addPart()` | function | 270 | no |  |
| `removePart(id: string)` | function | 276 | no |  |
| `importRegister()` | function | 280 | no |  |
| `syncRegister()` | function | 296 | no |  |
| `saveNow [async]()` | function | 312 | no |  |
| `handleSaved(path: string)` | function | 321 | no |  |

### `src/components/profile/Avatar.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Avatar({ name, src, alt = "", className }: AvatarProps)` | function | 23 | yes | Renders the uploaded account photo, or a deterministic generated avatar |

### `src/components/rbd/DiagramEditor.tsx`

_66 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `engineeringNumber(value: number)` | function | 25 | no |  |
| `configurationNumbers(configuration = "")` | function | 30 | no |  |
| `createDiagramReportRows(mode: Mode, nodes: DiagramNode[], assets: Asset[] = starterAssets, groups: RbdGroup[] = [])` | function | 35 | yes |  |
| `isGate(node?: DiagramNode)` | function | 64 | no |  |
| `gateLabel(type: string)` | function | 65 | no |  |
| `separateOverlappingNodes(nodes: DiagramNode[], movingIds: number[])` | function | 66 | no |  |
| `overlaps(other: DiagramNode)` | arrow function | 72 | no |  |
| `blocksOverlap(nodes: DiagramNode[])` | function | 79 | no |  |
| `DiagramEditor({ mode, documentPath, onReportChange }: { mode: Mode; documentPath?: string; onReportChange?: (rows: Diagra...)` | function | 87 | yes |  |
| `refresh(event: Event)` | arrow function | 187 | no |  |
| `refreshGroups(event: Event)` | arrow function | 192 | no |  |
| `keyHandler(event: KeyboardEvent)` | arrow function | 213 | no |  |
| `remember()` | function | 227 | no |  |
| `restore(state: DiagramState)` | function | 228 | no |  |
| `undo()` | function | 229 | no |  |
| `redo()` | function | 230 | no |  |
| `nodeMetrics(node: DiagramNode)` | function | 232 | no |  |
| `configureRedundancy [async](node: DiagramNode)` | function | 240 | no |  |
| `rbdComponents(sourceNodes = nodes)` | function | 266 | no |  |
| `runAnalysis [async]()` | function | 270 | no |  |
| `nextPosition()` | function | 292 | no |  |
| `invalidateAnalysis()` | function | 293 | no |  |
| `saveNow [async]()` | function | 295 | no |  |
| `handleSaved(path: string)` | function | 304 | no |  |
| `clearDiagram [async]()` | function | 314 | no |  |
| `selectOnly(id: number)` | function | 327 | no |  |
| `addAsset(asset: Asset, position = nextPosition(), select = true)` | function | 328 | no |  |
| `addGroup(group: RbdGroup, position = nextPosition(), select = true)` | function | 329 | no |  |
| `beginLibraryDrag(event: ReactDragEvent<HTMLButtonElement>, payload: object, label: string)` | function | 330 | no |  |
| `endLibraryDrag()` | function | 348 | no |  |
| `resizeLibrary(event: ReactPointerEvent<HTMLButtonElement>)` | function | 349 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 352 | no |  |
| `up()` | arrow function | 353 | no |  |
| `drop(event: ReactDragEvent<HTMLDivElement>)` | function | 356 | no |  |
| `dragNode(event: ReactPointerEvent, node: DiagramNode)` | function | 368 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 384 | no |  |
| `up()` | arrow function | 397 | no |  |
| `portPoint(node: DiagramNode, side: PortSide)` | function | 401 | no |  |
| `startPortDrag(event: ReactPointerEvent, node: DiagramNode, side: PortSide)` | function | 402 | no |  |
| `point(x: number, y: number)` | arrow function | 405 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 407 | no |  |
| `up(pointer: PointerEvent)` | arrow function | 408 | no |  |
| `addEdge(from: number, to: number, fromSide?: PortSide, toSide?: PortSide)` | function | 412 | no |  |
| `connect(from: number, to: number, fromSide?: PortSide, toSide?: PortSide)` | function | 422 | no |  |
| `confirmGate(type: GateType \| "direct")` | function | 423 | no |  |
| `changeGate(nodeId: number, type: GateType)` | function | 432 | no |  |
| `removeSelected()` | function | 433 | no |  |
| `removeSelectedEdge()` | function | 434 | no |  |
| `edgeHandle(edge: DiagramEdge)` | function | 436 | no |  |
| `edgeArrow(edge: DiagramEdge)` | function | 449 | no |  |
| `dragEdgeHandle(event: ReactPointerEvent, index: number)` | function | 462 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 465 | no |  |
| `up()` | arrow function | 469 | no |  |
| `openGroupDialog()` | function | 473 | no |  |
| `createGroup()` | function | 477 | no |  |
| `renameGroup [async](node: DiagramNode)` | function | 516 | no |  |
| `ungroupNode(node: DiagramNode)` | function | 526 | no |  |
| `startCanvasInteraction(event: ReactPointerEvent<HTMLDivElement>)` | function | 540 | no |  |
| `point(clientX: number, clientY: number)` | arrow function | 546 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 548 | no |  |
| `up(pointer: PointerEvent)` | arrow function | 549 | no |  |
| `startPan(event: ReactPointerEvent<HTMLDivElement>)` | function | 564 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 569 | no |  |
| `up()` | arrow function | 574 | no |  |
| `wheelZoom(event: ReactWheelEvent<HTMLDivElement>)` | function | 582 | no |  |
| `edgePath(edge: DiagramEdge)` | function | 590 | no |  |

### `src/components/reporting/ExportDialog.tsx`

_25 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ExportDialog({ title, subtitle, columns, rows, buttonLabel = "Export report", captureSelector, explanation = [] }: Props)` | function | 26 | yes |  |
| `captureWorkspace [async]()` | function | 51 | no |  |
| `imageDimensions [async](dataUrl: string)` | function | 59 | no |  |
| `escapeXml(value: string)` | function | 68 | no |  |
| `diagramSvg(vector: VectorDiagram)` | function | 70 | no |  |
| `svgDataUrl(vector: VectorDiagram)` | function | 88 | no |  |
| `renderDiagramPng [async](vector: VectorDiagram, targetWidth = 1800)` | function | 90 | no |  |
| `dataUrlBytes(dataUrl: string)` | function | 102 | no |  |
| `pathPoints(path: string)` | function | 107 | no |  |
| `middleArrow(points: { x: number; y: number }[])` | function | 121 | no |  |
| `collectVectorDiagram()` | function | 129 | no |  |
| `resolvedOrientation(diagram: VectorDiagram \| null)` | function | 144 | no |  |
| `flowExplanation(diagram: VectorDiagram \| null)` | function | 150 | no |  |
| `nodeName(id: number)` | arrow function | 153 | no |  |
| `completeExplanation(diagram: VectorDiagram \| null = null)` | function | 170 | no |  |
| `generate [async]()` | function | 175 | no |  |
| `exportPdf [async]()` | function | 194 | no |  |
| `exportExcel [async]()` | function | 278 | no |  |
| `setupSheet(sheet: any)` | arrow function | 290 | no |  |
| `sectionTitle(sheet: any, row: number, label: string)` | arrow function | 295 | no |  |
| `bordered(cell: any)` | arrow function | 298 | no |  |
| `exportPowerPoint [async]()` | function | 356 | no |  |
| `exportWord [async]()` | function | 438 | no |  |
| `controlRow(label: string, value: string)` | arrow function | 456 | no |  |
| `downloadBlob(blob: Blob, name: string)` | function | 498 | no |  |

### `src/components/spares/spares-workbench.tsx`

_16 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `defaultDocument()` | function | 23 | no |  |
| `numberValue(value: string, minimum = 0)` | function | 27 | no |  |
| `itemFromRegister(asset: Asset, inputs: SparesInputs)` | function | 32 | no |  |
| `SparesWorkbench({ documentPath, onReportChange }: { documentPath?: string; onReportChange?: (rows: ExportRow[]) => void })` | function | 36 | yes |  |
| `apply(next: SparesDocument)` | arrow function | 69 | no |  |
| `snapshot()` | function | 157 | no |  |
| `updateOptions(patch: Partial<SparesInputs>)` | function | 165 | no |  |
| `updateItem(id: string, patch: Partial<SpareItem>)` | function | 169 | no |  |
| `addItem()` | function | 176 | no |  |
| `removeItem(id: string)` | function | 183 | no |  |
| `importRegister()` | function | 187 | no |  |
| `saveNow [async]()` | function | 214 | no |  |
| `handleSaved(path: string)` | function | 223 | no |  |
| `spareSortValue(item: SpareItem, key: string)` | function | 234 | no |  |
| `formatValue(value: number, digits = 2)` | function | 272 | no |  |
| `formatCurrency(value: number)` | function | 280 | no |  |

### `src/components/ui/app-dialog.tsx`

_5 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `AppDialogProvider({ children }: { children: React.ReactNode })` | function | 44 | yes | Application dialogs replace the browser's alert/prompt/confirm windows. |
| `close(next: boolean \| string \| null)` | arrow function | 75 | no |  |
| `onKeyDown(event: KeyboardEvent)` | arrow function | 79 | no |  |
| `submitPrompt()` | function | 96 | no |  |
| `useAppDialog()` | function | 150 | yes |  |

### `src/components/ui/auth-05.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Auth5({ brandName = "Nucleus", submitLabel = "Sign in", onSubmit, signUpHref = "#", forgotPasswordHref = "#", }: ...)` | function | 39 | yes |  |

### `src/components/ui/avatar.tsx`

_6 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Avatar({ className, size = "default", ...props }: React.ComponentProps<typeof AvatarPrimitive.Root> & { size?: "de...)` | function | 7 | no |  |
| `AvatarImage({ className, ...props }: React.ComponentProps<typeof AvatarPrimitive.Image>)` | function | 27 | no |  |
| `AvatarFallback({ className, ...props }: React.ComponentProps<typeof AvatarPrimitive.Fallback>)` | function | 40 | no |  |
| `AvatarBadge({ className, ...props }: React.ComponentProps<"span">)` | function | 56 | no |  |
| `AvatarGroup({ className, ...props }: React.ComponentProps<"div">)` | function | 72 | no |  |
| `AvatarGroupCount({ className, ...props }: React.ComponentProps<"div">)` | function | 85 | no |  |

### `src/components/ui/badge.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Badge({ className, variant = "default", asChild = false, ...props }: React.ComponentProps<"span"> & VariantProps<...)` | function | 28 | no |  |

### `src/components/ui/breadcrumb.tsx`

_7 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Breadcrumb({ className, ...props }: React.ComponentProps<"nav">)` | function | 11 | no | shadcn-style breadcrumb built on the project's Radix stack. |
| `BreadcrumbList({ className, ...props }: React.ComponentProps<"ol">)` | function | 15 | no |  |
| `BreadcrumbItem({ className, ...props }: React.ComponentProps<"li">)` | function | 19 | no |  |
| `BreadcrumbLink({ asChild, className, ...props }: BreadcrumbLinkProps)` | function | 28 | no |  |
| `BreadcrumbPage({ className, ...props }: React.ComponentProps<"span">)` | function | 33 | no |  |
| `BreadcrumbSeparator({ children = "/", className, ...props }: React.ComponentProps<"li">)` | function | 37 | no |  |
| `BreadcrumbEllipsis({ className, ...props }: React.ComponentProps<"span">)` | function | 46 | no | Collapsed crumb that opens an overflow menu of the hidden locations. |

### `src/components/ui/button.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Button({ className, variant = "default", size = "default", asChild = false, ...props }: React.ComponentProps<"butt...)` | function | 40 | no |  |

### `src/components/ui/card.tsx`

_7 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Card({ className, ...props }: React.ComponentProps<"div">)` | function | 4 | no |  |
| `CardHeader({ className, ...props }: React.ComponentProps<"div">)` | function | 17 | no |  |
| `CardTitle({ className, ...props }: React.ComponentProps<"div">)` | function | 30 | no |  |
| `CardDescription({ className, ...props }: React.ComponentProps<"div">)` | function | 40 | no |  |
| `CardAction({ className, ...props }: React.ComponentProps<"div">)` | function | 50 | no |  |
| `CardContent({ className, ...props }: React.ComponentProps<"div">)` | function | 63 | no |  |
| `CardFooter({ className, ...props }: React.ComponentProps<"div">)` | function | 73 | no |  |

### `src/components/ui/checkbox.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>)` | function | 8 | no |  |

### `src/components/ui/context-menu.tsx`

_15 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ContextMenu({ ...props }: React.ComponentProps<typeof ContextMenuPrimitive.Root>)` | function | 8 | no |  |
| `ContextMenuTrigger({ ...props }: React.ComponentProps<typeof ContextMenuPrimitive.Trigger>)` | function | 14 | no |  |
| `ContextMenuGroup({ ...props }: React.ComponentProps<typeof ContextMenuPrimitive.Group>)` | function | 22 | no |  |
| `ContextMenuPortal({ ...props }: React.ComponentProps<typeof ContextMenuPrimitive.Portal>)` | function | 30 | no |  |
| `ContextMenuSub({ ...props }: React.ComponentProps<typeof ContextMenuPrimitive.Sub>)` | function | 38 | no |  |
| `ContextMenuRadioGroup({ ...props }: React.ComponentProps<typeof ContextMenuPrimitive.RadioGroup>)` | function | 44 | no |  |
| `ContextMenuSubTrigger({ className, inset, children, ...props }: React.ComponentProps<typeof ContextMenuPrimitive.SubTrigger> & { ...)` | function | 55 | no |  |
| `ContextMenuSubContent({ className, ...props }: React.ComponentProps<typeof ContextMenuPrimitive.SubContent>)` | function | 79 | no |  |
| `ContextMenuContent({ className, ...props }: React.ComponentProps<typeof ContextMenuPrimitive.Content>)` | function | 95 | no |  |
| `ContextMenuItem({ className, inset, variant = "default", ...props }: React.ComponentProps<typeof ContextMenuPrimitive.Item>...)` | function | 113 | no |  |
| `ContextMenuCheckboxItem({ className, children, checked, ...props }: React.ComponentProps<typeof ContextMenuPrimitive.CheckboxItem>)` | function | 136 | no |  |
| `ContextMenuRadioItem({ className, children, ...props }: React.ComponentProps<typeof ContextMenuPrimitive.RadioItem>)` | function | 162 | no |  |
| `ContextMenuLabel({ className, inset, ...props }: React.ComponentProps<typeof ContextMenuPrimitive.Label> & { inset?: boolean })` | function | 186 | no |  |
| `ContextMenuSeparator({ className, ...props }: React.ComponentProps<typeof ContextMenuPrimitive.Separator>)` | function | 206 | no |  |
| `ContextMenuShortcut({ className, ...props }: React.ComponentProps<"span">)` | function | 219 | no |  |

### `src/components/ui/dropdown-menu.tsx`

_15 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `DropdownMenu({ ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Root>)` | function | 8 | no |  |
| `DropdownMenuPortal({ ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Portal>)` | function | 14 | no |  |
| `DropdownMenuTrigger({ ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>)` | function | 22 | no |  |
| `DropdownMenuContent({ className, sideOffset = 4, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Content>)` | function | 33 | no |  |
| `DropdownMenuGroup({ ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Group>)` | function | 53 | no |  |
| `DropdownMenuItem({ className, inset, variant = "default", ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Item...)` | function | 61 | no |  |
| `DropdownMenuCheckboxItem({ className, children, checked, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem>)` | function | 84 | no |  |
| `DropdownMenuRadioGroup({ ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.RadioGroup>)` | function | 110 | no |  |
| `DropdownMenuRadioItem({ className, children, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem>)` | function | 121 | no |  |
| `DropdownMenuLabel({ className, inset, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Label> & { inset?: boolean })` | function | 145 | no |  |
| `DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>)` | function | 165 | no |  |
| `DropdownMenuShortcut({ className, ...props }: React.ComponentProps<"span">)` | function | 178 | no |  |
| `DropdownMenuSub({ ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Sub>)` | function | 194 | no |  |
| `DropdownMenuSubTrigger({ className, inset, children, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.SubTrigger> & {...)` | function | 200 | no |  |
| `DropdownMenuSubContent({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.SubContent>)` | function | 224 | no |  |

### `src/components/ui/empty.tsx`

_6 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Empty({ className, ...props }: React.ComponentProps<"div">)` | function | 9 | no | shadcn-style empty state (No Projects Yet, no recent files, ?). |
| `EmptyHeader({ className, ...props }: React.ComponentProps<"div">)` | function | 13 | no |  |
| `EmptyMedia({ variant = "default", className, ...props }: EmptyMediaProps)` | function | 21 | no |  |
| `EmptyTitle({ className, ...props }: React.ComponentProps<"p">)` | function | 25 | no |  |
| `EmptyDescription({ className, ...props }: React.ComponentProps<"p">)` | function | 29 | no |  |
| `EmptyContent({ className, ...props }: React.ComponentProps<"div">)` | function | 33 | no |  |

### `src/components/ui/excel-column-filter.tsx`

_12 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `decodeExcelFilter(value: string)` | function | 15 | yes | Decode the value stored by ExcelColumnFilter into the selected raw values. |
| `encodeExcelFilter(values: Iterable<string>)` | function | 20 | yes | Encode one or more selected values for any column filter state. |
| `excelFilterMatches(filter: string, cell: unknown)` | function | 25 | yes | True when a cell value is part of the column's Excel filter selection. |
| `sortRowsBy(rows: T[], sort: ExcelSortState, valueOf: (row: T, key: string) => string \| number \| null \| undefined)` | function | 33 | yes | Shared comparator used by the column sort items. It understands plain |
| `numericValue(value: string \| number \| null \| undefined)` | function | 57 | no |  |
| `ExcelColumnFilter({ label, values, value, onChange, onSort, numeric, }: ExcelColumnFilterProps)` | function | 73 | yes |  |
| `openMenu()` | function | 113 | no |  |
| `close(event: MouseEvent)` | arrow function | 133 | no |  |
| `escape(event: KeyboardEvent)` | arrow function | 140 | no |  |
| `toggleValue(option: string)` | function | 151 | no |  |
| `toggleAll()` | function | 160 | no |  |
| `apply()` | function | 172 | no |  |

### `src/components/ui/input-group.tsx`

_6 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `InputGroup({ className, ...props }: React.ComponentProps<"div">)` | function | 11 | no |  |
| `InputGroupAddon({ className, align = "inline-start", ...props }: React.ComponentProps<"div"> & VariantProps<typeof inputGro...)` | function | 60 | no |  |
| `InputGroupButton({ className, type = "button", variant = "ghost", size = "xs", ...props }: Omit<React.ComponentProps<typeof ...)` | function | 100 | no |  |
| `InputGroupText({ className, ...props }: React.ComponentProps<"span">)` | function | 119 | no |  |
| `InputGroupInput({ className, ...props }: React.ComponentProps<"input">)` | function | 131 | no |  |
| `InputGroupTextarea({ className, ...props }: React.ComponentProps<"textarea">)` | function | 147 | no |  |

### `src/components/ui/input.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Input({ className, type, ...props }: React.ComponentProps<"input">)` | function | 4 | no |  |

### `src/components/ui/label.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>)` | function | 7 | no |  |

### `src/components/ui/lazy-image.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `LazyImage({ src, srcSet, priority = false, loading, decoding, fetchPriority, ...props }: LazyImageProps)` | function | 18 | yes | Image primitive that resolves its source through the optional CDN and asks |

### `src/components/ui/native-select.tsx`

_3 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `NativeSelect({ className, size = "default", ...props }: Omit<React.ComponentProps<"select">, "size"> & { size?: "sm" \| "...)` | function | 5 | no |  |
| `NativeSelectOption({ className, ...props }: React.ComponentProps<"option">)` | function | 35 | no |  |
| `NativeSelectOptGroup({ className, ...props }: React.ComponentProps<"optgroup">)` | function | 48 | no |  |

### `src/components/ui/navigation-menu.tsx`

_8 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `NavigationMenu({ className, children, viewport = true, ...props }: React.ComponentProps<typeof NavigationMenuPrimitive.Roo...)` | function | 7 | no |  |
| `NavigationMenuList({ className, ...props }: React.ComponentProps<typeof NavigationMenuPrimitive.List>)` | function | 31 | no |  |
| `NavigationMenuItem({ className, ...props }: React.ComponentProps<typeof NavigationMenuPrimitive.Item>)` | function | 47 | no |  |
| `NavigationMenuTrigger({ className, children, ...props }: React.ComponentProps<typeof NavigationMenuPrimitive.Trigger>)` | function | 64 | no |  |
| `NavigationMenuContent({ className, ...props }: React.ComponentProps<typeof NavigationMenuPrimitive.Content>)` | function | 84 | no |  |
| `NavigationMenuViewport({ className, ...props }: React.ComponentProps<typeof NavigationMenuPrimitive.Viewport>)` | function | 101 | no |  |
| `NavigationMenuLink({ className, ...props }: React.ComponentProps<typeof NavigationMenuPrimitive.Link>)` | function | 123 | no |  |
| `NavigationMenuIndicator({ className, ...props }: React.ComponentProps<typeof NavigationMenuPrimitive.Indicator>)` | function | 139 | no |  |

### `src/components/ui/resizable-tables.tsx`

_13 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `clamp(value: number, minimum: number, maximum: number)` | function | 9 | no |  |
| `enhanceTable(table: HTMLTableElement)` | function | 13 | no |  |
| `setWidth(width: number)` | arrow function | 49 | no |  |
| `fitContent()` | arrow function | 54 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 66 | no |  |
| `end()` | arrow function | 67 | no |  |
| `setHeight(height: number)` | arrow function | 112 | no |  |
| `move(pointer: PointerEvent)` | arrow function | 123 | no |  |
| `end()` | arrow function | 124 | no |  |
| `ResizableTables()` | function | 152 | yes |  |
| `flush()` | arrow function | 156 | no |  |
| `queueTable(table: HTMLTableElement)` | arrow function | 157 | no |  |
| `queueNode(node: Node)` | arrow function | 161 | no |  |

### `src/components/ui/separator.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Separator({ className, orientation = "horizontal", decorative = true, ...props }: React.ComponentProps<typeof Separat...)` | function | 7 | no |  |

### `src/components/ui/sheet-format-bar.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `SheetFormatBar({ compact = false }: { compact?: boolean })` | function | 11 | yes | Excel-style "Number" group for a worksheet toolbar: wrap text, number |

### `src/components/ui/sheet.tsx`

_10 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>)` | function | 8 | no |  |
| `SheetTrigger({ ...props }: React.ComponentProps<typeof SheetPrimitive.Trigger>)` | function | 12 | no |  |
| `SheetClose({ ...props }: React.ComponentProps<typeof SheetPrimitive.Close>)` | function | 18 | no |  |
| `SheetPortal({ ...props }: React.ComponentProps<typeof SheetPrimitive.Portal>)` | function | 24 | no |  |
| `SheetOverlay({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Overlay>)` | function | 30 | no |  |
| `SheetContent({ className, children, side = "right", showCloseButton = true, ...props }: React.ComponentProps<typeof Shee...)` | function | 46 | no |  |
| `SheetHeader({ className, ...props }: React.ComponentProps<"div">)` | function | 87 | no |  |
| `SheetFooter({ className, ...props }: React.ComponentProps<"div">)` | function | 97 | no |  |
| `SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>)` | function | 107 | no |  |
| `SheetDescription({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Description>)` | function | 120 | no |  |

### `src/components/ui/sidebar.tsx`

_25 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `useSidebar()` | function | 47 | no |  |
| `SidebarProvider({ defaultOpen = true, open: openProp, onOpenChange: setOpenProp, className, style, children, ...props }: Re...)` | function | 56 | no |  |
| `handleKeyDown(event: KeyboardEvent)` | arrow function | 98 | no |  |
| `Sidebar({ side = "left", variant = "sidebar", collapsible = "offcanvas", className, children, ...props }: React.Com...)` | function | 154 | no |  |
| `SidebarTrigger({ className, onClick, ...props }: React.ComponentProps<typeof Button>)` | function | 256 | no |  |
| `SidebarRail({ className, ...props }: React.ComponentProps<"button">)` | function | 282 | no |  |
| `SidebarInset({ className, ...props }: React.ComponentProps<"main">)` | function | 307 | no |  |
| `SidebarInput({ className, ...props }: React.ComponentProps<typeof Input>)` | function | 321 | no |  |
| `SidebarHeader({ className, ...props }: React.ComponentProps<"div">)` | function | 335 | no |  |
| `SidebarFooter({ className, ...props }: React.ComponentProps<"div">)` | function | 346 | no |  |
| `SidebarSeparator({ className, ...props }: React.ComponentProps<typeof Separator>)` | function | 357 | no |  |
| `SidebarContent({ className, ...props }: React.ComponentProps<"div">)` | function | 371 | no |  |
| `SidebarGroup({ className, ...props }: React.ComponentProps<"div">)` | function | 385 | no |  |
| `SidebarGroupLabel({ className, asChild = false, ...props }: React.ComponentProps<"div"> & { asChild?: boolean })` | function | 396 | no |  |
| `SidebarGroupAction({ className, asChild = false, ...props }: React.ComponentProps<"button"> & { asChild?: boolean })` | function | 417 | no |  |
| `SidebarGroupContent({ className, ...props }: React.ComponentProps<"div">)` | function | 440 | no |  |
| `SidebarMenu({ className, ...props }: React.ComponentProps<"ul">)` | function | 454 | no |  |
| `SidebarMenuItem({ className, ...props }: React.ComponentProps<"li">)` | function | 465 | no |  |
| `SidebarMenuButton({ asChild = false, isActive = false, variant = "default", size = "default", tooltip, className, ...props }:...)` | function | 498 | no |  |
| `SidebarMenuAction({ className, asChild = false, showOnHover = false, ...props }: React.ComponentProps<"button"> & { asChild?:...)` | function | 548 | no |  |
| `SidebarMenuBadge({ className, ...props }: React.ComponentProps<"div">)` | function | 580 | no |  |
| `SidebarMenuSkeleton({ className, showIcon = false, ...props }: React.ComponentProps<"div"> & { showIcon?: boolean })` | function | 602 | no |  |
| `SidebarMenuSub({ className, ...props }: React.ComponentProps<"ul">)` | function | 640 | no |  |
| `SidebarMenuSubItem({ className, ...props }: React.ComponentProps<"li">)` | function | 655 | no |  |
| `SidebarMenuSubButton({ asChild = false, size = "md", isActive = false, className, ...props }: React.ComponentProps<"a"> & { asCh...)` | function | 669 | no |  |

### `src/components/ui/skeleton.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Skeleton({ className, ...props }: React.ComponentProps<"div">)` | function | 3 | no |  |

### `src/components/ui/spinner.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Spinner({ className, ...props }: React.ComponentProps<"svg">)` | function | 4 | no |  |

### `src/components/ui/table-filter-bar.tsx`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `TableFilterBar({ search, onSearchChange, searchPlaceholder = "Filter rows...", selects = [], totalCount, filteredCount, on...)` | function | 32 | yes |  |
| `handleReset()` | arrow function | 47 | no |  |

### `src/components/ui/table.tsx`

_8 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Table({ className, ...props }: React.ComponentProps<"table">)` | function | 6 | no |  |
| `TableHeader({ className, ...props }: React.ComponentProps<"thead">)` | function | 21 | no |  |
| `TableBody({ className, ...props }: React.ComponentProps<"tbody">)` | function | 31 | no |  |
| `TableFooter({ className, ...props }: React.ComponentProps<"tfoot">)` | function | 41 | no |  |
| `TableRow({ className, ...props }: React.ComponentProps<"tr">)` | function | 54 | no |  |
| `TableHead({ className, ...props }: React.ComponentProps<"th">)` | function | 67 | no |  |
| `TableCell({ className, ...props }: React.ComponentProps<"td">)` | function | 80 | no |  |
| `TableCaption({ className, ...props }: React.ComponentProps<"caption">)` | function | 93 | no |  |

### `src/components/ui/textarea.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Textarea({ className, ...props }: React.ComponentProps<"textarea">)` | function | 4 | no |  |

### `src/components/ui/tooltip.tsx`

_4 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `TooltipProvider({ delayDuration = 0, ...props }: React.ComponentProps<typeof TooltipPrimitive.Provider>)` | function | 7 | no |  |
| `Tooltip({ ...props }: React.ComponentProps<typeof TooltipPrimitive.Root>)` | function | 20 | no |  |
| `TooltipTrigger({ ...props }: React.ComponentProps<typeof TooltipPrimitive.Trigger>)` | function | 26 | no |  |
| `TooltipContent({ className, sideOffset = 0, children, ...props }: React.ComponentProps<typeof TooltipPrimitive.Content>)` | function | 32 | no |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/classification-content.tsx`

_5 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ClassificationContent()` | function | 49 | yes |  |
| `setFilter(value: StatusFilter)` | arrow function | 89 | no |  |
| `ClassificationRowItem({ row }: { row: ClassificationRow })` | function | 294 | no |  |
| `PageItem({ item, currentPage, onSelect, }: { item: number \| "ellipsis"; currentPage: number; onSelect: (page: number...)` | function | 313 | no |  |
| `getPageItems(current: number, total: number)` | function | 346 | no |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/dashboard-content.tsx`

_6 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `DashboardContent()` | function | 40 | yes |  |
| `OverviewSection()` | function | 50 | no |  |
| `MetricCardItem({ metric }: { metric: MetricCard })` | function | 116 | no |  |
| `PipelineSection()` | function | 163 | no |  |
| `StreamSection()` | function | 231 | no |  |
| `StreamRow({ row }: { row: ClassificationRow })` | function | 276 | no |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/icons.tsx`

_20 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `HomeIcon({ className, ...props }: IconProps)` | function | 5 | yes |  |
| `ClassificationIcon({ className, ...props }: IconProps)` | function | 24 | yes |  |
| `ReportsIcon({ className, ...props }: IconProps)` | function | 43 | yes |  |
| `IntegrationIcon({ className, ...props }: IconProps)` | function | 60 | yes |  |
| `ComplianceIcon({ className, ...props }: IconProps)` | function | 77 | yes |  |
| `SettingsIcon({ className, ...props }: IconProps)` | function | 96 | yes |  |
| `SidebarToggleIcon({ className, ...props }: IconProps)` | function | 115 | yes |  |
| `SearchIcon({ className, ...props }: IconProps)` | function | 132 | yes |  |
| `CmdIcon({ className, ...props }: IconProps)` | function | 152 | yes |  |
| `BellIcon({ className, ...props }: IconProps)` | function | 171 | yes |  |
| `ImportProductIcon({ className, ...props }: IconProps)` | function | 198 | yes |  |
| `CalendarIcon({ className, ...props }: IconProps)` | function | 215 | yes |  |
| `ChevronDownIcon({ className, ...props }: IconProps)` | function | 234 | yes |  |
| `ChevronRightIcon({ className, ...props }: IconProps)` | function | 254 | yes |  |
| `ExportIcon({ className, ...props }: IconProps)` | function | 274 | yes |  |
| `MetricCubeIcon({ className, ...props }: IconProps)` | function | 293 | yes |  |
| `TrendingUpIcon({ className, ...props }: IconProps)` | function | 312 | yes |  |
| `CheckCircleIcon({ className, ...props }: IconProps)` | function | 329 | yes |  |
| `WarningCircleIcon({ className, ...props }: IconProps)` | function | 346 | yes |  |
| `FullscreenIcon({ className, ...props }: IconProps)` | function | 363 | yes |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/logo.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `AstrixLogo({ className, ...props }: SVGProps<SVGSVGElement>)` | function | 4 | yes |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/navigation.tsx`

_4 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `DashboardNavigationProvider({ children, }: { children: ReactNode; })` | function | 22 | yes |  |
| `useDashboardNavigation()` | function | 38 | yes |  |
| `DashboardLink({ href, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string })` | function | 50 | yes |  |
| `handleClick(event: MouseEvent<HTMLAnchorElement>)` | function | 57 | no |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/pipeline-sample.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `PipelineSample({ className, ...props }: SVGProps<SVGSVGElement>)` | function | 4 | yes |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/reports-content.tsx`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ReportsContent()` | function | 70 | yes |  |
| `ReportRowItem({ report }: { report: GeneratedReport })` | function | 343 | no |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/shared.tsx`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ClassificationStatusBadge({ status, }: { status: ClassificationStatus; })` | function | 36 | yes |  |
| `ReportStatusBadge({ status }: { status: ReportStatus })` | function | 54 | yes |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/sidebar.tsx`

_3 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `NavItem({ item }: { item: NavigationItem })` | function | 42 | no |  |
| `DashboardSidebar()` | function | 87 | yes |  |
| `logout [async]()` | function | 104 | no |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/theme-provider.tsx`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ThemeProvider({ children, defaultTheme = "light", }: ThemeProviderProps)` | function | 26 | yes |  |
| `useTheme()` | function | 60 | yes |  |

### `src/components/watermelon/astrix-dashboard/components/astrix/topbar.tsx`

_4 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `DashboardTopbar()` | function | 23 | yes |  |
| `openMobileSearch()` | arrow function | 29 | no |  |
| `closeMobileSearch()` | arrow function | 36 | no |  |
| `handleKeyDown(event: KeyboardEvent)` | arrow function | 41 | no |  |

### `src/components/watermelon/astrix-dashboard/dashboard-layout.tsx`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `DashboardLayout({ children }: DashboardLayoutProps)` | function | 11 | yes |  |

### `src/components/watermelon/astrix-dashboard/data.tsx`

_3 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `seededUnit(seed: number)` | function | 220 | no |  |
| `formatSubmitted(daysAgo: number, hour: number, minute: number)` | function | 225 | no |  |
| `buildClassificationQueue(count: number)` | function | 248 | no |  |

### `src/components/watermelon/astrix-dashboard/demo.tsx`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `DashboardRoute()` | function | 12 | no |  |
| `AstrixDashboardDemo()` | function | 32 | yes |  |

### `src/components/weibull/WeibullPlot.tsx`

_8 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `transform(probability: number)` | function | 14 | no |  |
| `clampProbability(value: number)` | function | 18 | no |  |
| `niceTicks(minimum: number, maximum: number, count = 7)` | function | 22 | no |  |
| `tickLabel(value: number)` | function | 34 | no |  |
| `WeibullPlot({ analysis, suspendedTimes = [] }: Props)` | function | 54 | yes | Weibull probability plot: x = ln(t - t0), y = ln[-ln(1 - F(t))]. |
| `x(value: number)` | arrow function | 77 | no |  |
| `y(value: number)` | arrow function | 78 | no |  |
| `timeX(time: number)` | arrow function | 79 | no |  |

### `src/components/weibull/WeibullWorkbench.tsx`

_27 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `ResizableWeibullHeader({ children, index, width, defaultWidth, onResize, className, ariaLabel, filter }: { children?: ReactNode; i...)` | function | 69 | no |  |
| `startResize(event: React.PointerEvent<HTMLSpanElement>)` | function | 79 | no |  |
| `move(pointerEvent: PointerEvent)` | arrow function | 84 | no |  |
| `stop()` | arrow function | 85 | no |  |
| `defaultDocument()` | function | 109 | no |  |
| `parseMissionTimes(input: string)` | function | 119 | no |  |
| `formatValue(value: number, digits = 4)` | function | 126 | no |  |
| `formatInterval(interval: [number, number] \| null, confidence: number, oneSided = false)` | function | 134 | no |  |
| `suspendedTimesOf(points: WeibullDataPoint[])` | function | 142 | no |  |
| `WeibullWorkbench({ documentPath, onReportChange }: Props)` | function | 156 | yes |  |
| `libraryColumnValue(entry: (typeof WEIBULL_MATERIAL_LIBRARY)[number], key: string)` | function | 176 | no |  |
| `apply(next: WeibullDocument)` | arrow function | 224 | no |  |
| `snapshot()` | function | 284 | no |  |
| `updateOptions(patch: Partial<WeibullOptions>)` | function | 315 | no |  |
| `updatePoint(id: string, patch: Partial<WeibullDataPoint>)` | function | 319 | no |  |
| `addPoint()` | function | 323 | no |  |
| `removePoint(id: string)` | function | 331 | no |  |
| `materialColumnValue(row: MaterialRow, key: string)` | function | 345 | no |  |
| `updateMaterial(patch: Partial<{ lrus: WeibullLru[]; horizonYears: number }>)` | function | 377 | no |  |
| `updateLru(id: string, patch: Partial<WeibullLru>)` | function | 380 | no |  |
| `selectMaterial(id: string, materialKey: string)` | function | 383 | no |  |
| `addLru()` | function | 387 | no |  |
| `removeLru(id: string)` | function | 391 | no |  |
| `loadMaterialExample()` | function | 394 | no |  |
| `loadExample(kind: "annexB" \| "annexE" \| "weibayes")` | function | 399 | no |  |
| `saveNow [async]()` | function | 412 | no |  |
| `handleSaved(path: string)` | function | 421 | no |  |

### `src/data/alerts.ts`

_6 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `alertHrefAllowed(href: string, scope?: AlertScope)` | function | 52 | yes |  |
| `readAlertReadIds()` | function | 58 | yes |  |
| `writeAlertReadIds(ids: string[])` | function | 72 | yes |  |
| `plural(count: number, singular: string, pluralForm = '${singular}s')` | function | 82 | no |  |
| `loadAlerts [async](scope?: AlertScope)` | function | 86 | yes |  |
| `allow(href: string)` | arrow function | 87 | no |  |

### `src/data/workspace.ts`

_34 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `workspaceKey(resource: string, scope?: string)` | function | 83 | no | Documents are scoped by their project-relative path so two projects (or an |
| `readWorkspace [async](resource: string, scope: string \| undefined, isValid: (value: unknown) => value is T)` | function | 87 | no |  |
| `writeWorkspace [async](resource: string, scope: string \| undefined, value: unknown)` | function | 103 | no |  |
| `notify(name: string, detail: unknown)` | function | 116 | no |  |
| `isDiagramState(value: unknown)` | function | 120 | yes |  |
| `isAssetList(value: unknown)` | function | 126 | yes |  |
| `isWeibullDocument(value: unknown)` | function | 153 | yes |  |
| `readWeibull(scope?: string)` | function | 162 | yes |  |
| `saveWeibull [async](record: WeibullDocument, scope?: string)` | function | 166 | yes |  |
| `isMil217fDocument(value: unknown)` | function | 185 | yes |  |
| `readMil217f(scope?: string)` | function | 194 | yes |  |
| `saveMil217f [async](record: Mil217fDocument, scope?: string)` | function | 198 | yes |  |
| `isFmecaDocument(value: unknown)` | function | 214 | yes |  |
| `readFmeca(scope?: string)` | function | 223 | yes |  |
| `saveFmeca [async](record: FmecaDocument, scope?: string)` | function | 227 | yes |  |
| `isLccPmDocument(value: unknown)` | function | 246 | yes |  |
| `isLccCmDocument(value: unknown)` | function | 255 | yes |  |
| `readLccPm(scope?: string)` | function | 264 | yes |  |
| `saveLccPm [async](record: LccPmDocument, scope?: string)` | function | 268 | yes |  |
| `readLccCm(scope?: string)` | function | 273 | yes |  |
| `saveLccCm [async](record: LccCmDocument, scope?: string)` | function | 277 | yes |  |
| `isSparesDocument(value: unknown)` | function | 289 | yes |  |
| `readSpares(scope?: string)` | function | 298 | yes |  |
| `saveSpares [async](record: SparesDocument, scope?: string)` | function | 302 | yes |  |
| `readAssets [async](scope?: string)` | function | 315 | yes |  |
| `readAssetsIfPresent(scope?: string)` | function | 324 | yes | Like 'readAssets' but returns 'null' when this scope has no saved register, |
| `saveAssets [async](assets: Asset[], scope?: string)` | function | 328 | yes |  |
| `isRbdGroupList(value: unknown)` | function | 333 | yes |  |
| `readRbdGroups [async](scope?: string)` | function | 337 | yes |  |
| `saveRbdGroups [async](groups: RbdGroup[], scope?: string)` | function | 341 | yes |  |
| `readDiagram(mode: "rbd" \| "fta", fallback: DiagramState, scope?: string)` | function | 346 | yes |  |
| `saveDiagram [async](mode: "rbd" \| "fta", diagram: DiagramState, scope?: string)` | function | 350 | yes |  |
| `queueDiagramSave(mode: "rbd" \| "fta", diagram: DiagramState, scope?: string)` | function | 365 | yes | Debounced scratchpad write for the diagram editors. |
| `flushDiagramSaves()` | function | 379 | yes | Write every queued diagram now (leaving the page, explicit save). |

### `src/engine/canvas-zoom.ts`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `canvasGridMetrics(zoom: number, pan: CanvasPoint)` | function | 8 | yes |  |
| `zoomCanvasAtPointer(currentZoom: number, pan: CanvasPoint, pointer: CanvasPoint, deltaY: number)` | function | 13 | yes |  |

### `src/engine/en50126.ts`

_9 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `en50126FrequencyDef(value: En50126Frequency)` | function | 228 | yes |  |
| `en50126SeverityDef(value: En50126Severity)` | function | 232 | yes |  |
| `en50126RiskLevelDef(value: En50126RiskLevel)` | function | 236 | yes |  |
| `en50126RiskLevel(severity: En50126Severity, frequency: En50126Frequency)` | function | 241 | yes | Resolve the EN 50126 risk tier for one severity/frequency pair. |
| `en50126RiskRank(level: En50126RiskLevel)` | function | 245 | yes |  |
| `en50126IsAcceptable(level: En50126RiskLevel)` | function | 250 | yes | Tolerable and negligible are acceptable without further mandatory reduction. |
| `en50126FrequencyFromRate(ratePerHour: number)` | function | 255 | yes | Classify a per-hour frequency into the EN 50126 qualitative category. |
| `en50126WorstRisk(levels: En50126RiskLevel[])` | function | 265 | yes |  |
| `en50126SeverityRank(value: En50126Severity)` | function | 274 | yes | Convenience for the UI: severity rank, 0 = S1 (worst). |

### `src/engine/fmeca.ts`

_8 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `normalizeSeverity(value: string)` | function | 146 | yes | Accept current EN 50126 codes and translate legacy MIL-STD-1629A values. |
| `normalizeFrequency(value: string)` | function | 152 | yes | Accept current EN 50126 codes and translate legacy A?E probability levels. |
| `defaultFmecaMode(index = 1)` | function | 157 | yes |  |
| `defaultFmecaItem(asset: FmecaAssetSeed, index = 1)` | function | 178 | yes |  |
| `severityRank(value: FmecaSeverity)` | function | 194 | yes |  |
| `worstSeverityOf(modes: FmecaModeRecord[])` | function | 198 | no |  |
| `analyzeFmeca(items: FmecaItemRecord[], options: FmecaOptions)` | function | 207 | yes |  |
| `formatCriticality(value: number)` | function | 309 | yes |  |

### `src/engine/fta.ts`

_3 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `basicEventProbability(lambda: number, missionTime: number)` | function | 3 | yes |  |
| `evaluateGate(type: FtaGateType \| string, inputs: number[])` | function | 9 | yes |  |
| `gateFormula(type?: FtaGateType \| string)` | function | 20 | yes |  |

### `src/engine/lcc.ts`

_26 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `rate(value: number)` | function | 262 | no | -------------------------------------------------------------------------- |
| `recurringPresentValue(annual: number, years: number, discount: number, escalation: number)` | function | 267 | yes | Present value of an annual amount paid at the end of each year. |
| `recurringNominal(annual: number, years: number, escalation: number)` | function | 283 | yes | Undiscounted (but escalated) sum of an annual amount over the horizon. |
| `discountFactor(discount: number, years: number)` | function | 293 | yes |  |
| `equivalentAnnualCost(npv: number, years: number, discount: number)` | function | 297 | no |  |
| `safe(value: number, fallback = 0)` | function | 303 | no |  |
| `nonNegative(value: number)` | function | 307 | no |  |
| `defaultLccInputs()` | function | 315 | yes | -------------------------------------------------------------------------- |
| `defaultPmTask(inputs: LccInputs)` | function | 319 | yes |  |
| `defaultCmProfile(inputs: LccInputs)` | function | 334 | yes |  |
| `newId(prefix: string)` | function | 349 | no |  |
| `baseFromRegister(asset: LccRegisterAsset)` | function | 353 | no |  |
| `pmAssetFromRegister(asset: LccRegisterAsset, inputs: LccInputs)` | function | 371 | yes |  |
| `cmAssetFromRegister(asset: LccRegisterAsset, inputs: LccInputs)` | function | 375 | yes |  |
| `emptyPmAsset(inputs: LccInputs)` | function | 379 | yes |  |
| `emptyCmAsset(inputs: LccInputs)` | function | 386 | yes |  |
| `overheadOf(inputs: LccInputs, labour: number, material: number)` | function | 412 | no |  |
| `pmAnnual(asset: LccPmAsset, inputs: LccInputs)` | function | 416 | no |  |
| `cmAnnual(asset: LccCmAsset, inputs: LccInputs)` | function | 453 | no |  |
| `recurringOf(costs: AnnualCosts, inputs: LccInputs)` | function | 484 | no |  |
| `horizonYears(inputs: LccInputs, key: LccPeriodKey)` | function | 488 | no |  |
| `periodResult(inputs: LccInputs, acquisition: number, disposal: number, recurring: number, years: number, key: LccPeriodK...)` | function | 493 | no |  |
| `analyzeLcc(document: LccDocument, mode: LccMode, selectedKey: LccPeriodKey = "year")` | function | 518 | yes | -------------------------------------------------------------------------- |
| `npvWith(patch: { labour?: number; material?: number; support?: number; downtime?: number; residual?: number; discou...)` | function | 630 | no |  |
| `emptyResult(mode: LccMode, inputs: LccInputs, selectedKey: LccPeriodKey, error: string)` | function | 688 | no |  |
| `lccPeriodYears(inputs: LccInputs, key: LccPeriodKey)` | function | 711 | yes | Period length for a key, used by the workbench's selector. |

### `src/engine/mil217f.ts`

_13 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `arrheniusPiT(temperatureC: number, activationEnergy: number)` | function | 144 | yes | ?T = exp[-Ea/k ? (1/Tj ? 1/298.15)] with Tj in kelvin. |
| `mil217fEnvironment(value: string)` | function | 149 | yes |  |
| `factorValue(values: Mil217fValues, def: Mil217fFactorDef)` | function | 361 | no |  |
| `standardCompute(baseRate: number, activationEnergy: number, factors: Mil217fFactorDef[], exponents: Record<string, number> ...)` | function | 374 | no |  |
| `standardModel(config: { id: string; category: string; name: string; section: string; equation: string; description: strin...)` | function | 389 | no |  |
| `cDef(key: "c1" \| "c2", label: string, value: number)` | function | 408 | no |  |
| `microcircuitModel(id: string, name: string, section: string, description: string, c1: number, c2: number)` | function | 412 | no |  |
| `mil217fModel(id: string)` | function | 828 | yes |  |
| `defaultMil217fInputs(model: Mil217fModelDef)` | function | 832 | yes |  |
| `mil217fFactorResults(model: Mil217fModelDef, values: Mil217fValues)` | function | 838 | yes |  |
| `countRate(model: Mil217fModelDef, values: Mil217fValues, context: Mil217fContext)` | function | 853 | no |  |
| `analyzeMil217f(parts: Mil217fPart[], options: Mil217fOptions)` | function | 860 | yes |  |
| `formatMil217fRate(value: number)` | function | 941 | yes |  |

### `src/engine/rbd-routing.ts`

_20 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `nodeSize(node: DiagramNode)` | function | 10 | no |  |
| `lockedPortPoint(node: DiagramNode, side: PortSide)` | function | 14 | yes |  |
| `resolveRbdConnectionSides(from: DiagramNode, to: DiagramNode)` | function | 26 | yes |  |
| `lockRbdConnectionPorts(nodes: DiagramNode[], edges: DiagramEdge[])` | function | 35 | yes | Normalise saved RBD edges too, so older top/bottom connectors are repaired. |
| `pathFor(points: Point[])` | function | 53 | no |  |
| `outsidePort(point: Point, side: PortSide)` | function | 57 | no |  |
| `obstacle(node: DiagramNode)` | function | 64 | no |  |
| `inside(point: Point, rectangle: Rectangle)` | function | 69 | no |  |
| `segmentClear(first: Point, second: Point, obstacles: Rectangle[])` | function | 73 | no |  |
| `segmentCrossesRectangle(first: Point, second: Point, rectangle: Rectangle)` | function | 90 | no | True when a (possibly diagonal) segment crosses a block's interior. |
| `clip(numerator: number, denominator: number)` | arrow function | 95 | no |  |
| `pathClear(points: Point[], obstacles: Rectangle[])` | function | 114 | no |  |
| `simplify(points: Point[])` | function | 118 | no |  |
| `perimeterRoute(start: Point, end: Point, obstacles: Rectangle[], padding: number)` | function | 127 | no |  |
| `orthogonalRoute(start: Point, end: Point, obstacles: Rectangle[], waypoint?: Point)` | function | 142 | no |  |
| `addLink(a: number, b: number, direction: Exclude<Direction, "start">)` | arrow function | 161 | no |  |
| `routeRbdConnection(nodes: DiagramNode[], edge: DiagramEdge)` | function | 199 | yes |  |
| `ftaNodeSize(node: DiagramNode)` | function | 225 | no |  |
| `ftaPortPoint(node: DiagramNode, side: "top" \| "bottom")` | function | 239 | yes | Rendered centre of an FTA connection dot. |
| `routeFtaConnection(nodes: DiagramNode[], edge: DiagramEdge)` | function | 254 | yes | FTA connectors leave a cause from its top dot and enter the parent's bottom |

### `src/engine/reliability.ts`

_5 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `componentAvailability({ lambda, mttr }: ReliabilityInput)` | function | 3 | yes |  |
| `componentAvailabilityPercent(input: ReliabilityInput)` | function | 7 | yes |  |
| `meanTimeBetweenFailures(lambda: number)` | function | 11 | yes |  |
| `failuresInTime(lambda: number)` | function | 15 | yes |  |
| `seriesAvailability(inputs: ReliabilityInput[])` | function | 19 | yes |  |

### `src/engine/spares.ts`

_16 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `logFactorial(n: number)` | function | 170 | no |  |
| `poissonPmf(k: number, mean: number)` | function | 182 | yes |  |
| `poissonCdf(k: number, mean: number)` | function | 188 | yes |  |
| `poissonQuantile(serviceLevel: number, mean: number)` | function | 202 | yes | Smallest stock S with P(X ? S) ? serviceLevel. |
| `poissonExpectedBackorders(stock: number, mean: number)` | function | 220 | yes | Expected backorders E[(X ? S)?]. |
| `normalPdf(z: number)` | function | 234 | no |  |
| `normalCdf(z: number)` | function | 238 | no |  |
| `inverseNormal(p: number)` | function | 248 | no | Peter Acklam's inverse normal CDF approximation. |
| `newId(prefix: string)` | function | 274 | no | -------------------------------------------------------------------------- |
| `nonNegative(value: number)` | function | 278 | no |  |
| `clampServiceLevel(value: number)` | function | 282 | no |  |
| `spareFromRegister(asset: SpareRegisterAsset, inputs: SparesInputs)` | function | 287 | yes |  |
| `emptySpare(inputs: SparesInputs)` | function | 312 | yes |  |
| `recommendedServiceLevel(criticality: string)` | function | 337 | yes | Suggested service level for an engineer who elects to use a stricter target. |
| `itemResult(item: SpareItem, inputs: SparesInputs, selectedKey: LccPeriodKey)` | function | 348 | no | -------------------------------------------------------------------------- |
| `analyzeSpares(document: SparesDocument, selectedKey: LccPeriodKey = "year")` | function | 454 | yes |  |

### `src/engine/weibull.ts`

_40 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `gammaFn(value: number)` | function | 126 | yes | Lanczos approximation of the Gamma function (Annex D.1 uses ?(1 + 1/?)). |
| `lnGamma(value: number)` | function | 144 | no |  |
| `normalQuantile(probability: number)` | function | 149 | yes | Inverse standard-normal CDF (Acklam's rational approximation). |
| `chiSquareQuantile(probability: number, degrees: number)` | function | 170 | yes | Wilson-Hilferty approximation of the chi-square p-fractile (Annex D.2). |
| `continuedFractionBeta(a: number, b: number, x: number)` | function | 177 | no |  |
| `incompleteBeta(x: number, a: number, b: number)` | function | 212 | yes | Regularized incomplete beta function I_x(a, b). |
| `betaQuantile(probability: number, a: number, b: number)` | function | 222 | yes | Quantile of the Beta(a, b) distribution ? exact median-rank tables (Annex C). |
| `mean(values: number[])` | function | 234 | no |  |
| `round(value: number, digits = 6)` | function | 238 | no |  |
| `weibullCdf(time: number, beta: number, eta: number, t0 = 0)` | function | 247 | yes | -------------------------------------------------------------------------- |
| `weibullReliability(time: number, beta: number, eta: number, t0 = 0)` | function | 252 | yes |  |
| `weibullPdf(time: number, beta: number, eta: number, t0 = 0)` | function | 257 | yes |  |
| `weibullHazard(time: number, beta: number, eta: number, t0 = 0)` | function | 264 | yes | Instantaneous failure rate / hazard, Eq. 3. |
| `weibullCumulativeHazard(time: number, beta: number, eta: number, t0 = 0)` | function | 269 | yes |  |
| `weibullBLife(p: number, beta: number, eta: number, t0 = 0)` | function | 275 | yes | B_p life / L percentile, Eq. 20. |
| `weibullMttf(beta: number, eta: number, t0 = 0)` | function | 280 | yes | Mean time to failure, Eq. 19. |
| `expandObservations(points: WeibullDataPoint[])` | function | 288 | yes | -------------------------------------------------------------------------- |
| `benardRank(rank: number, sampleSize: number)` | function | 307 | yes | Benard's median-rank approximation, Eq. 6. |
| `adjustedRanks(observations: WeibullObservation[])` | function | 315 | yes | Adjusted ranks for multiple suspended items, Eq. 7. |
| `regress(xs: number[], ys: number[])` | function | 350 | no |  |
| `transformRankPoints(ranks: WeibullRankPoint[], t0: number)` | function | 378 | no |  |
| `fitMrr(ranks: WeibullRankPoint[], regression: WeibullRegression, t0: number)` | function | 393 | no |  |
| `solveMleShape(failures: number[], suspended: number, stopTime: number)` | function | 413 | no | Solve the MLE shape equation (Eq. 17) with a bracketing bisection. |
| `equation(beta: number)` | arrow function | 422 | no |  |
| `fitMle(observations: WeibullObservation[], t0: number)` | function | 465 | no |  |
| `fitWeiBayes(observations: WeibullObservation[], beta: number, t0: number, confidence: number)` | function | 485 | no | WeiBayes with a known shape parameter, Eq. 48. |
| `confidenceDenominator(confidence: number)` | function | 503 | yes | Fictitious failure denominator for zero-failure WeiBayes, Clause 12.3. |
| `estimateT0(points: WeibullDataPoint[], regression: WeibullRegression)` | function | 512 | yes | Choose t0 by maximising the linearity of the MRR plot (Clause 8.5/Annex H). |
| `evaluate(candidate: number)` | arrow function | 518 | no |  |
| `fisherInterval(failures: number[], suspended: number, stopTime: number, beta: number, eta: number, confidence: number)` | function | 549 | no | -------------------------------------------------------------------------- |
| `logLikelihood(shape: number, location: number)` | arrow function | 553 | no |  |
| `regressionInterval(fit: Fit, regression: WeibullRegression, confidence: number)` | function | 583 | no |  |
| `describeRegime(beta: number, betaCi: [number, number] \| null)` | function | 617 | no | -------------------------------------------------------------------------- |
| `analyzeWeibull(points: WeibullDataPoint[], options: WeibullOptions, missionTimes: number[] = [])` | function | 643 | yes |  |
| `empty(error: string)` | arrow function | 644 | no |  |
| `evaluateMaterialLife(eta: number, beta: number, horizonYears: number, replaceAt: number)` | function | 862 | yes | Evaluate one LRU at the given life horizon (years). |
| `weibullMaterialExample()` | function | 881 | yes | Starter LRU list: the indoor railway application in the source workbook. |
| `materialByKey(key: string)` | function | 907 | yes |  |
| `weibullExample(kind: "annexB" \| "annexE" \| "weibayes")` | function | 912 | yes |  |
| `make(time: number, quantity = 1, suspended = false)` | arrow function | 914 | no |  |

### `src/lib/avatar-art.ts`

_4 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `stockAvatarPath(id: string \| null \| undefined)` | function | 39 | yes | Resolves a stored stock-avatar id to its bundled file, or null when unknown. |
| `isStockAvatarSrc(src: string \| null \| undefined)` | function | 48 | yes | True when a picture is one of the bundled illustrations. Uploaded photos are |
| `hash(value: string)` | function | 52 | no |  |
| `avatarArt(name: string)` | function | 62 | yes | Returns the bundled illustration used as the default picture for a name. |

### `src/lib/base-path.ts`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `withBasePath(path: string)` | function | 17 | yes | Prefix an app-relative path (for metadata assets that Next does not rewrite). |
| `stripBasePath(pathname: string)` | function | 26 | yes | Normalise a pathname for route comparison: drop the base path and the |

### `src/lib/cdn.ts`

_6 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `normaliseCdnBase(rawValue: string \| undefined)` | function | 15 | no | Optional CDN for public assets. |
| `cdnOrigin()` | function | 31 | yes | The configured CDN origin (scheme + host + port), or an empty string. |
| `cdnEnabled()` | function | 40 | yes |  |
| `isAbsoluteAsset(path: string)` | function | 44 | no |  |
| `assetUrl(path: string)` | function | 53 | yes | Resolve a public asset path such as '/brand/ramsport-logo.png' or |
| `assetSrcSet(srcSet: string \| undefined)` | function | 64 | yes | Resolve a responsive 'srcset' string while preserving each candidate's |

### `src/lib/cell-format.ts`

_13 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `clampDecimals(value: number)` | function | 35 | yes |  |
| `toScientific(value: number, decimals: number)` | function | 41 | yes | 1.2e-5 → "1.2000E-05" — the engineering notation used in the handbooks. |
| `toPlainNumber(value: number, decimals: number)` | function | 50 | no |  |
| `toGeneral(value: number, decimals: number)` | function | 59 | no | General keeps the shortest readable form and falls back to scientific for |
| `toCustomPattern(value: number, pattern: string)` | function | 67 | yes | Minimal custom-pattern support: "#,##0.0000", "0.00E+00", "0.0". |
| `formatNumberValue(value: number \| string \| null \| undefined, format: CellFormat, override?: { style?: NumberStyle; decimals?:...)` | function | 80 | yes |  |
| `rateStyle(format: CellFormat)` | function | 99 | yes | Failure rates are always shown in engineering notation unless the analyst |
| `hydrate()` | function | 114 | no |  |
| `snapshot()` | function | 136 | no |  |
| `subscribe(listener: () => void)` | function | 141 | no |  |
| `onStorage(event: StorageEvent)` | arrow function | 143 | no |  |
| `setCellFormat(patch: Partial<CellFormat>)` | function | 156 | yes |  |
| `useCellFormat()` | function | 174 | yes |  |

### `src/lib/document-context.ts`

_8 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `documentKindForPath(filePath: string)` | function | 22 | yes |  |
| `documentKindForType(type: string)` | function | 27 | yes |  |
| `documentRoute(kind: DocumentKind)` | function | 31 | yes |  |
| `documentHref(path: string)` | function | 40 | yes |  |
| `folderHref(folderPath: string)` | function | 48 | yes |  |
| `parseDocumentContext(search: string)` | function | 53 | yes |  |
| `useDocumentContext(expected?: DocumentKind)` | function | 75 | yes | Reads the open-document context from the address bar. Using 'window.location' |
| `read()` | arrow function | 78 | no |  |

### `src/lib/document-kinds.ts`

_3 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `documentKindDef(kind: DocumentKind)` | function | 88 | yes |  |
| `documentKindForExtension(extension: string)` | function | 92 | yes |  |
| `withDocumentExtension(value: string, kind: DocumentKind)` | function | 102 | yes | Normalise a user-supplied file name for a document type: strips any known |

### `src/lib/format.ts`

_3 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `formatBytes(bytes = 0)` | function | 1 | yes |  |
| `formatModified(value?: string \| null)` | function | 8 | yes |  |
| `initials(value: string, fallback = "RS")` | function | 20 | yes |  |

### `src/lib/icons.tsx`

_38 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `Icon({ children, ...props }: IconProps)` | function | 5 | no |  |
| `Icons.grid(p: IconProps)` | arrow property | 10 | yes |  |
| `Icons.folder(p: IconProps)` | arrow property | 11 | yes |  |
| `Icons.file(p: IconProps)` | arrow property | 12 | yes |  |
| `Icons.clock(p: IconProps)` | arrow property | 13 | yes |  |
| `Icons.table(p: IconProps)` | arrow property | 14 | yes |  |
| `Icons.rbd(p: IconProps)` | arrow property | 15 | yes |  |
| `Icons.fta(p: IconProps)` | arrow property | 16 | yes |  |
| `Icons.weibull(p: IconProps)` | arrow property | 17 | yes |  |
| `Icons.chip(p: IconProps)` | arrow property | 18 | yes |  |
| `Icons.matrix(p: IconProps)` | arrow property | 19 | yes |  |
| `Icons.shield(p: IconProps)` | arrow property | 20 | yes |  |
| `Icons.check(p: IconProps)` | arrow property | 21 | yes |  |
| `Icons.users(p: IconProps)` | arrow property | 22 | yes |  |
| `Icons.search(p: IconProps)` | arrow property | 23 | yes |  |
| `Icons.bell(p: IconProps)` | arrow property | 24 | yes |  |
| `Icons.plus(p: IconProps)` | arrow property | 25 | yes |  |
| `Icons.upload(p: IconProps)` | arrow property | 26 | yes |  |
| `Icons.download(p: IconProps)` | arrow property | 27 | yes |  |
| `Icons.save(p: IconProps)` | arrow property | 28 | yes |  |
| `Icons.chevron(p: IconProps)` | arrow property | 29 | yes |  |
| `Icons.more(p: IconProps)` | arrow property | 30 | yes |  |
| `Icons.logout(p: IconProps)` | arrow property | 31 | yes |  |
| `Icons.pointer(p: IconProps)` | arrow property | 32 | yes |  |
| `Icons.pan(p: IconProps)` | arrow property | 33 | yes |  |
| `Icons.block(p: IconProps)` | arrow property | 34 | yes |  |
| `Icons.link(p: IconProps)` | arrow property | 35 | yes |  |
| `Icons.line(p: IconProps)` | arrow property | 36 | yes |  |
| `Icons.elbow(p: IconProps)` | arrow property | 37 | yes |  |
| `Icons.undo(p: IconProps)` | arrow property | 38 | yes |  |
| `Icons.redo(p: IconProps)` | arrow property | 39 | yes |  |
| `Icons.align(p: IconProps)` | arrow property | 40 | yes |  |
| `Icons.distribute(p: IconProps)` | arrow property | 41 | yes |  |
| `Icons.play(p: IconProps)` | arrow property | 42 | yes |  |
| `Icons.camera(p: IconProps)` | arrow property | 43 | yes |  |
| `Icons.trash(p: IconProps)` | arrow property | 44 | yes |  |
| `Icons.sun(p: IconProps)` | arrow property | 45 | yes |  |
| `Icons.moon(p: IconProps)` | arrow property | 46 | yes |  |

### `src/lib/notify.ts`

_1 function_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `notifyError(message: string, description?: string)` | function | 13 | yes | Error feedback for the whole app. |

### `src/lib/rbd-core.ts`

_12 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `positive(value: number \| undefined)` | function | 48 | no |  |
| `seriesEquivalentMetrics(components: RbdComponent[])` | function | 52 | yes |  |
| `kOutOfNEquivalentMetrics(channels: RbdComponent[], k: number)` | function | 56 | yes |  |
| `adjacency(components: RbdComponent[], links: RbdLink[])` | function | 60 | no |  |
| `listPaths(graph: Map<number, number[]>, start: number, end: number, limit = 100)` | function | 70 | no |  |
| `walk(current: number, path: number[], visited: Set<number>)` | arrow function | 72 | no |  |
| `openResult(note: string)` | function | 85 | no |  |
| `analyzeRbd(components: RbdComponent[], links: RbdLink[])` | function | 100 | yes |  |
| `createRbdBlock(id: number, x: number, y: number, options: Partial<RbdComponent> = {})` | function | 191 | yes |  |
| `createRbdLink(from: number, to: number)` | function | 202 | yes |  |
| `getBlockById(blocks: RbdComponent[], id: number)` | function | 206 | yes |  |
| `validateConnection(blocks: RbdComponent[], from: number, to: number)` | function | 210 | yes |  |

### `src/lib/rbd-formulas.ts`

_5 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `positive(value: number \| undefined)` | function | 21 | yes |  |
| `factorial(value: number)` | function | 25 | yes |  |
| `seriesFormulas(components: Array<FormulaInput & { failureRate?: number; mttr?: number }>)` | function | 40 | yes | Series equations (from approved formula sheet): |
| `kOutOfNFormulas(channels: Array<FormulaInput & { failureRate?: number; mttr?: number }>, k: number)` | function | 63 | yes | K-out-of-N (r-out-of-n) equations (from attached-sheet): |
| `singleBlockFormulas(component: FormulaInput & { failureRate?: number; mttr?: number })` | function | 87 | yes |  |

### `src/lib/rbd-workspace.ts`

_8 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `createBlock(id: number, x: number, y: number, data: Partial<DiagramNode> = {})` | function | 70 | yes |  |
| `createConnection(from: number, to: number, style: "straight" \| "elbow" = "elbow")` | function | 86 | yes |  |
| `isBlock(node: DiagramNode)` | function | 90 | yes |  |
| `isGate(node: DiagramNode)` | function | 94 | yes |  |
| `getNodeById(nodes: DiagramNode[], id: number)` | function | 98 | yes |  |
| `getConnectedNodes(nodes: DiagramNode[], edges: DiagramEdge[], nodeId: number)` | function | 102 | yes |  |
| `removeNode(nodes: DiagramNode[], edges: DiagramEdge[], nodeId: number)` | function | 111 | yes |  |
| `removeConnection(edges: DiagramEdge[], from: number, to: number)` | function | 118 | yes |  |

### `src/lib/use-mobile.ts`

_2 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `useIsMobile()` | function | 5 | yes |  |
| `onChange()` | arrow function | 10 | no |  |

### `src/server/api.ts`

_89 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `json(payload: unknown, status = 200, headers?: Record<string, string>)` | function | 61 | no |  |
| `errorResponse(error: unknown)` | function | 72 | no |  |
| `badRequest(message: string)` | function | 79 | no |  |
| `calculateRbdEndpoint [async](request: Request)` | function | 83 | no |  |
| `calculateFtaEndpoint [async](request: Request)` | function | 88 | no |  |
| `calculationJson(payload: unknown, status = 200)` | function | 93 | no |  |
| `isFiniteNumber(value: unknown)` | function | 97 | no |  |
| `boundedNumber(value: unknown, label: string, min: number, max: number)` | function | 101 | no |  |
| `calculationBody [async](request: Request)` | function | 106 | no |  |
| `calculateWeibull [async](request: Request)` | function | 117 | no |  |
| `calculateMil217f [async](request: Request)` | function | 149 | no |  |
| `isRecord(value: unknown)` | function | 171 | no |  |
| `boundedArray(value: unknown, name: string, max: number)` | function | 175 | no |  |
| `finiteNumber(value: unknown, name: string, min = -Infinity, max = Infinity)` | function | 181 | no |  |
| `nonEmptyString(value: unknown, name: string, max = 500)` | function | 186 | no |  |
| `validateFmecaItems(value: unknown)` | function | 191 | no |  |
| `validateCalculationDocument(value: unknown, name: string)` | function | 211 | no |  |
| `calculateFmeca [async](request: Request)` | function | 216 | no |  |
| `calculateLcc [async](request: Request, mode: LccMode)` | function | 226 | no |  |
| `calculateSpares [async](request: Request)` | function | 235 | no |  |
| `ownerAccountId(accountId: string)` | function | 251 | no | The only account id a request may act on is the one bound to the session. |
| `rowKey(resource: string, accountId: string)` | function | 258 | no |  |
| `requireUser [async](request: Request, administrator = false)` | function | 262 | no |  |
| `pruneLoginAttempts()` | function | 277 | no |  |
| `enforceLoginLimit(key: string)` | function | 297 | no |  |
| `recordLoginFailure(key: string)` | function | 309 | no |  |
| `requestContext(request?: Request)` | function | 325 | no |  |
| `appendAudit [async](user: StoredUser, action: string, resource: string, outcome = "success", request?: Request)` | function | 334 | no |  |
| `validName(name: string)` | function | 364 | no |  |
| `nowIso()` | function | 419 | no |  |
| `byteLength(value: string)` | function | 423 | no |  |
| `safeName(value: string \| null \| undefined)` | function | 427 | no |  |
| `normalisePath(value: string \| null \| undefined)` | function | 435 | no |  |
| `extensionOf(name: string)` | function | 445 | no |  |
| `fileType(name: string)` | function | 450 | no |  |
| `parentOf(path: string)` | function | 464 | no |  |
| `siblingNameTaken(map: FileMap, parent: string, name: string, ignore?: string)` | function | 472 | no | Windows-style name check: two entries in the same folder may not differ only |
| `isStoredFile(value: unknown)` | function | 485 | no |  |
| `sanitiseFileMap(value: unknown)` | function | 493 | no |  |
| `loadFiles [async](accountId: string)` | function | 502 | no |  |
| `updateFiles [async](accountId: string, mutate: (map: FileMap) => T \| Promise<T>)` | function | 507 | no | Atomic read-modify-write of one account's file map. |
| `touchParents(map: FileMap, path: string, modified: string)` | function | 518 | no |  |
| `buildTree(map: FileMap)` | function | 527 | no |  |
| `sortNodes(nodes: FileNode[])` | function | 555 | no |  |
| `flattenFiles(nodes: FileNode[])` | function | 565 | no |  |
| `visit(items: FileNode[])` | arrow function | 567 | no |  |
| `storageStats(map: FileMap)` | function | 577 | no |  |
| `loadProfile [async](accountId: string, username: string)` | function | 605 | no |  |
| `profileDto(user: StoredUser, profile: ProfileRecord)` | function | 615 | no |  |
| `sanitiseSaveLocations(value: unknown)` | function | 631 | no |  |
| `loadSaveLocations [async](accountId: string)` | function | 645 | no |  |
| `rewriteSaveLocations [async](accountId: string, source: string, target: string \| null)` | function | 654 | no | Keeps remembered save locations consistent when a document or folder is |
| `login [async](request: Request)` | function | 674 | no | -------------------------------------------------------------------------- |
| `redirect(path: string, request: Request, cookie?: string)` | function | 718 | no |  |
| `startCloudLogin [async](request: Request, provider: CloudProvider, connectUser?: StoredUser)` | function | 722 | no |  |
| `finishCloudLogin [async](request: Request, provider: CloudProvider)` | function | 733 | no |  |
| `parseEmails(value: unknown, fallback?: string)` | function | 764 | no | Splits a comma/space separated list into validated, de-duplicated emails. |
| `approvalMessage(name: string, inviteUrl: string, expiresAt: string)` | function | 776 | no |  |
| `grantEnquiryAccess [async](request: Request, user: StoredUser, enquiry: ContactEnquiry, emails: string[])` | function | 803 | no | Authorises each email, issues a fresh one-time invitation and emails the |
| `approveEnquiry [async](request: Request, user: StoredUser, id: string)` | function | 832 | no |  |
| `rejectEnquiry [async](request: Request, user: StoredUser, id: string)` | function | 865 | no |  |
| `resendEnquiryInvites [async](request: Request, user: StoredUser, id: string)` | function | 886 | no |  |
| `sendInvitation [async](request: Request, user: StoredUser)` | function | 899 | no |  |
| `manageSubscriber [async](request: Request, user: StoredUser)` | function | 917 | no |  |
| `logout [async](request: Request, user: StoredUser)` | function | 946 | no |  |
| `requiredModuleForPath(path: string)` | function | 951 | no |  |
| `tracker [async](request: Request, actor: StoredUser)` | function | 965 | no |  |
| `listFiles [async](user: StoredUser)` | function | 988 | no |  |
| `requireCloudStorage [async](accountId: string)` | function | 997 | no |  |
| `createEntry [async](request: Request, user: StoredUser)` | function | 1003 | no |  |
| `renameEntry [async](request: Request, user: StoredUser)` | function | 1068 | no |  |
| `deleteEntry [async](request: Request, user: StoredUser)` | function | 1113 | no |  |
| `readDocument [async](request: Request, user: StoredUser)` | function | 1132 | no |  |
| `writeDocument [async](request: Request, user: StoredUser)` | function | 1158 | no |  |
| `getProfile [async](user: StoredUser)` | function | 1182 | no |  |
| `saveProfile [async](request: Request, user: StoredUser)` | function | 1186 | no |  |
| `removePhoto [async](user: StoredUser)` | function | 1222 | no |  |
| `profileImage [async](user: StoredUser)` | function | 1234 | no |  |
| `getSaveLocations [async](user: StoredUser)` | function | 1250 | no |  |
| `setSaveLocation [async](request: Request, user: StoredUser)` | function | 1254 | no |  |
| `recordAudit [async](request: Request, user: StoredUser)` | function | 1271 | no |  |
| `normaliseWorkspaceKey(value: string \| null \| undefined)` | function | 1289 | no |  |
| `workspaceRecordKey(accountId: string, key: string)` | function | 1295 | no |  |
| `readWorkspace [async](request: Request, user: StoredUser)` | function | 1299 | no |  |
| `writeWorkspace [async](request: Request, user: StoredUser)` | function | 1305 | no |  |
| `listUsers [async]()` | function | 1318 | no | -------------------------------------------------------------------------- |
| `createUser [async](request: Request, actor: StoredUser)` | function | 1333 | no |  |
| `deleteUser [async](accountId: string, actor: StoredUser)` | function | 1383 | no |  |
| `handleApi [async](request: Request, segments: string[])` | function | 1405 | yes | -------------------------------------------------------------------------- |

### `src/server/calculations/rbd-fta.ts`

_10 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `finite(value: unknown)` | function | 11 | no |  |
| `finiteOptional(value: unknown, label: string)` | function | 12 | no |  |
| `boundedArray(value: unknown, label: string, max: number)` | function | 15 | no |  |
| `validateRbdPayload(payload: unknown)` | function | 20 | yes |  |
| `calculateRbd(payload: unknown)` | function | 47 | yes |  |
| `validateFtaPayload(payload: unknown)` | function | 52 | yes |  |
| `calculateFta(payload: unknown)` | function | 91 | yes |  |
| `isGate(node?: FtaNode)` | arrow function | 95 | no |  |
| `evaluate(id: number, visiting = new Set<number>())` | arrow function | 96 | no |  |
| `minimalCutSets(id: number, visiting = new Set<number>())` | arrow function | 105 | no |  |

### `src/server/cloud-auth.ts`

_24 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `connectionKey(accountId: string)` | arrow function | 37 | no |  |
| `encryptionKey()` | function | 38 | no |  |
| `seal(value: string)` | function | 46 | no |  |
| `open(value: string)` | function | 51 | no |  |
| `oauthConfigured(provider: CloudProvider)` | function | 59 | yes |  |
| `providerLabel(provider: CloudProvider)` | function | 68 | yes |  |
| `makeInvitationToken()` | function | 69 | yes |  |
| `hashInvitationToken(token: string)` | function | 70 | yes |  |
| `adminEmails()` | function | 77 | no |  |
| `active(access: SubscriberAccess)` | function | 80 | no |  |
| `accessTarget(value: string)` | function | 83 | no |  |
| `detectCloudProvider [async](email: string)` | function | 91 | yes |  |
| `authorizeSubscriber [async](email: string, createdBy: string, expiresAt?: string, modules?: string[])` | function | 103 | yes |  |
| `listSubscribers [async]()` | function | 117 | yes |  |
| `isSubscriberAuthorized [async](email: string)` | function | 121 | yes |  |
| `subscriberModules [async](email: string)` | function | 127 | yes |  |
| `revokeSubscriber [async](email: string)` | function | 133 | yes |  |
| `updateSubscriberAccess [async](email: string, modules: string[], expiresAt?: string)` | function | 138 | yes |  |
| `createInvitation [async](email: string, invitedBy: string, expiresAt?: string, modules?: string[])` | function | 156 | yes |  |
| `validateInvitation [async](token: string \| null, email?: string)` | function | 168 | yes |  |
| `acceptInvitation [async](token: string)` | function | 176 | yes |  |
| `saveCloudConnection [async](accountId: string, connection: CloudConnection)` | function | 179 | yes |  |
| `loadCloudConnection [async](accountId: string)` | function | 183 | yes |  |
| `cloudStatus [async](accountId: string)` | function | 188 | yes |  |

### `src/server/cloud-files.ts`

_14 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `refreshConnection [async](connection: CloudConnection)` | function | 12 | no |  |
| `request [async](connection: CloudConnection, url: string, init: RequestInit = {})` | function | 27 | no |  |
| `run()` | arrow function | 29 | no |  |
| `api(connection: CloudConnection, path: string)` | function | 35 | no |  |
| `children [async](connection: CloudConnection, parentId: string)` | function | 37 | no |  |
| `createFolder [async](connection: CloudConnection, parentId: string, name: string)` | function | 46 | no |  |
| `findPath [async](connection: CloudConnection, path: string[], createFolders = false)` | function | 50 | no |  |
| `listCloudFiles [async](connection: CloudConnection)` | function | 60 | yes |  |
| `fileItem [async](connection: CloudConnection, path: string)` | function | 82 | no |  |
| `createCloudFolder [async](connection: CloudConnection, path: string)` | function | 86 | yes |  |
| `readCloudFile [async](connection: CloudConnection, path: string)` | function | 87 | yes |  |
| `writeCloudFile [async](connection: CloudConnection, path: string, content: string)` | function | 88 | yes |  |
| `deleteCloudEntry [async](connection: CloudConnection, path: string)` | function | 95 | yes |  |
| `renameCloudEntry [async](connection: CloudConnection, path: string, name: string)` | function | 96 | yes |  |

### `src/server/cloud-provider.ts`

_9 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `callbackUrl(request: Request, provider: CloudProvider)` | function | 8 | yes |  |
| `authoriseUrl(request: Request, provider: CloudProvider, state: string, challenge: string)` | function | 9 | yes |  |
| `token [async](url: string, body: Record<string, string>)` | function | 19 | no |  |
| `exchangeCode [async](request: Request, provider: CloudProvider, code: string, verifier: string)` | function | 24 | yes |  |
| `refreshCloudTokens [async](connection: CloudConnection)` | function | 31 | yes |  |
| `googleProfile [async](accessToken: string)` | function | 46 | no |  |
| `microsoftProfile [async](accessToken: string)` | function | 57 | no |  |
| `cloudAccountEmail [async](provider: CloudProvider, accessToken: string)` | function | 67 | yes |  |
| `cloudIdentity [async](provider: CloudProvider, tokens: { accessToken: string; refreshToken: string; expiresAt: number })` | function | 80 | yes |  |

### `src/server/contact.ts`

_3 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `contactBadRequest(message: string)` | function | 14 | no |  |
| `rememberContactAttempt(key: string, at: number)` | function | 35 | no |  |
| `submitContact [async](request: Request)` | function | 45 | yes |  |

### `src/server/crypto.ts`

_5 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `derive(password: string, salt: Buffer)` | function | 14 | no |  |
| `hashPassword [async](password: string, saltBase64: string)` | function | 23 | yes |  |
| `createPassword [async](password: string)` | function | 27 | yes |  |
| `verifyHash [async](password: string, saltBase64: string, expectedBase64: string)` | function | 33 | yes | Compares two base64 digests without leaking the first differing byte. |
| `newAccountId()` | function | 49 | yes | A random identifier that fits the API's '[A-Za-z0-9_-]{1,80}' rule. |

### `src/server/mail.ts`

_13 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `resendMail()` | function | 26 | no |  |
| `senderAddress()` | function | 32 | yes |  |
| `contactRecipient()` | function | 37 | yes | Where public contact-form enquiries are delivered. |
| `internalRecipient(role: "admin" \| "contact" \| "ceo" \| "dev" \| "support" \| "finance" \| "security")` | function | 47 | yes | Internal role addresses are routing labels, not real mailboxes. They are |
| `routeInternalRecipient(to: string, subject: string)` | function | 51 | no |  |
| `oauthMail()` | function | 58 | no |  |
| `appPassword()` | function | 68 | no |  |
| `mailConfigured()` | function | 73 | yes |  |
| `sendViaResend [async](auth: ResendMail, to: string, subject: string, text: string, replyTo?: string)` | function | 77 | no |  |
| `accessToken [async](auth: OAuthMail)` | function | 96 | no |  |
| `sendViaGmailApi [async](auth: OAuthMail, to: string, subject: string, text: string, replyTo?: string)` | function | 123 | no |  |
| `sendViaSmtp [async](password: string, to: string, subject: string, text: string, replyTo?: string)` | function | 149 | no | -------------------------------------------------------------------------- |
| `sendMail [async](to: string, subject: string, text: string, replyTo?: string)` | function | 163 | yes | -------------------------------------------------------------------------- |

### `src/server/session.ts`

_12 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `sign(body: string, secret: string)` | function | 36 | no |  |
| `createSessionToken [async](session: AccountSession)` | function | 40 | yes |  |
| `verifySessionToken [async](token: string \| null \| undefined)` | function | 53 | yes |  |
| `readCookie(request: Request, name: string)` | function | 80 | yes |  |
| `readSessionFromRequest [async](request: Request)` | function | 99 | yes |  |
| `isSecureRequest(request: Request)` | function | 103 | yes |  |
| `cookie(name: string, value: string, maxAge: number, secure: boolean)` | function | 118 | no |  |
| `transientCookie(name: string, value: string, request: Request, maxAge = 600)` | function | 130 | yes | Short-lived HttpOnly cookie for OAuth PKCE state; never used as a session. |
| `sessionCookie(token: string, request: Request)` | function | 134 | yes |  |
| `clearSessionCookie(request: Request)` | function | 138 | yes |  |
| `requestHost(request: Request)` | function | 149 | no | The host the browser actually addressed. 'X-Forwarded-Host' is deliberately |
| `isSameOriginRequest(request: Request)` | function | 165 | yes | Rejects cross-site state changes. The session cookie is SameSite=Lax already; |

### `src/server/store.ts`

_13 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `warnIfNotDurable()` | function | 43 | no |  |
| `postgres [async]()` | function | 61 | no |  |
| `withFileLock(key: string, task: () => Promise<T>)` | function | 116 | no |  |
| `recordPath(key: string)` | function | 129 | no |  |
| `readFileDocument [async](key: string)` | function | 134 | no |  |
| `writeFileDocument [async](key: string, value: unknown, version: number)` | function | 150 | no |  |
| `usingPostgres()` | function | 173 | yes | -------------------------------------------------------------------------- |
| `storageDescription()` | function | 177 | yes |  |
| `readRecord [async](key: string)` | function | 181 | yes |  |
| `writeRecord [async](key: string, value: unknown)` | function | 191 | yes |  |
| `mutateRecord [async](key: string, mutate: (current: unknown) => T \| Promise<T>)` | function | 208 | yes | Atomically reads a record, lets 'mutate' change it, and writes the result. |
| `removeRecord [async](key: string)` | function | 239 | yes |  |
| `getSessionSecret()` | function | 264 | yes | A stable signing secret for session cookies. 'RAMSPORT_SESSION_SECRET' wins; |

### `src/server/supabase.ts`

_8 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `baseUrl()` | arrow function | 15 | no |  |
| `serviceKey()` | arrow function | 16 | no |  |
| `supabaseConfigured()` | function | 17 | yes |  |
| `supabaseFetch [async](path: string, init: RequestInit = {})` | function | 19 | no |  |
| `createSupabaseAccessRequest [async](input: { name: string; organisation: string; email: string; reason: string })` | function | 33 | yes |  |
| `listSupabaseAccessRequests [async]()` | function | 43 | yes |  |
| `approveSupabaseAccessRequest [async](email: string, adminUsername: string)` | function | 50 | yes |  |
| `rejectSupabaseAccessRequest [async](email: string, adminUsername: string)` | function | 80 | yes |  |

### `src/server/users.ts`

_12 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `devAccountsEnabled()` | function | 34 | yes | The test login remains available for local verification, but the ordinary |
| `builtInSeeds()` | function | 73 | no | Development-only accounts. They keep the original verifiers so the |
| `isStoredUser(value: unknown)` | function | 77 | no |  |
| `sanitiseUsers(value: unknown)` | function | 87 | no |  |
| `withBuiltIns(users: StoredUser[])` | function | 91 | no |  |
| `ensureSeeded [async]()` | function | 112 | no | Adds any missing built-in account exactly once per process. |
| `loadUsers [async]()` | function | 118 | yes |  |
| `updateUsers [async](mutate: (users: StoredUser[]) => T \| Promise<T>)` | function | 124 | yes | Atomically reads, changes and writes the user directory. |
| `findUserByUsername [async](username: string)` | function | 137 | yes |  |
| `findUserByAccountId [async](accountId: string)` | function | 143 | yes |  |
| `upsertCloudUser [async](email: string, provider: "google" \| "microsoft", modules?: string[])` | function | 148 | yes |  |
| `setBuiltInAccountActive [async](accountId: string, active: boolean)` | function | 163 | yes |  |

### `src/services/auth/session.ts`

_7 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `activateTabSession()` | function | 30 | no |  |
| `consumeOAuthTabActivation()` | function | 35 | no |  |
| `hasActiveTabSession()` | function | 45 | no |  |
| `getCachedAccountSession()` | function | 51 | yes | Synchronous snapshot for the first render, so a returning visit has no flash. |
| `getAccountSession [async]()` | function | 56 | yes |  |
| `clearAccountSessionCache()` | function | 97 | yes |  |
| `primeAccountSession(session: AccountSession)` | function | 111 | yes | Records the session returned by a successful sign-in. |

### `src/services/auth/users.ts`

_7 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `readJson [async](response: Response)` | function | 26 | no |  |
| `notifyUsersChanged()` | function | 32 | no |  |
| `listUsers [async]()` | function | 37 | yes | Reads the account directory from the authenticated API. |
| `createUser [async]({ username, password }: NewUserInput)` | function | 53 | yes |  |
| `removeUser [async](id: string, actorId?: string)` | function | 74 | yes |  |
| `setUserActive [async](id: string, active: boolean)` | function | 81 | yes |  |
| `isBuiltInAccount(user: StoredUser)` | function | 95 | yes | Only the bootstrap administrator is protected from accidental self-removal. |

### `src/services/documents/client.ts`

_5 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `endpoint(documentPath: string)` | function | 6 | no |  |
| `loadDocument [async](documentPath: string)` | function | 10 | yes |  |
| `saveDocument [async](documentPath: string, data: unknown, keepalive = false)` | function | 21 | yes |  |
| `queueDocumentSave(documentPath: string, data: unknown)` | function | 41 | yes | Debounced write-through so rapid diagram edits produce one file write. |
| `flushDocumentSaves()` | function | 51 | yes |  |

### `src/services/documents/project-register.ts`

_7 functions_

| Function | Kind | Line | Exported | Summary |
| --- | --- | ---: | :---: | --- |
| `projectOf(modulePath?: string)` | function | 27 | no |  |
| `readRegisterFile [async](path: string)` | function | 31 | no |  |
| `isDataEntry(entry: ListedEntry)` | function | 36 | no |  |
| `findDataFile(entries: ListedEntry[], project: string)` | function | 40 | no |  |
| `visit(entry: ListedEntry)` | arrow function | 45 | no |  |
| `listRegisterPath [async](project: string)` | function | 59 | no |  |
| `loadProjectRegister [async](modulePath?: string)` | function | 70 | yes |  |

## Maintenance

When functions are added, renamed or removed, regenerate or update this file alongside the change. The regression suite in `scripts/verify-workbench.mjs` checks that this catalogue exists and includes the connector, CDN and lazy-loading symbols.

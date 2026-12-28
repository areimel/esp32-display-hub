# Studio UX Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace saved "screens" with saved widgets and playlist pages (library version 2), and rebuild the studio's Devices, Add Device, Widgets and Playlists pages around that model.

**Architecture:** `packages/core` gets the new model, a pure v1 to v2 migration, and a resolved `Scene` value that the engine and renderer share. The studio renderer draws a `Scene` with a theme per cell. The studio pages, the desktop IPC/CLI and the docs are rewritten against the new `HubApi`; the old model is deleted, not kept behind flags.

**Tech Stack:** TypeScript, zod 4, React 19, Tailwind 4, shadcn/radix, Vitest, Playwright, Electron. pnpm workspace.

**Spec:** `docs/superpowers/specs/2026-12-28-studio-ux-overhaul-design.md`. Read it with this plan.

## Global Constraints

- Every rule in `CLAUDE.md`. In particular: `core/src` has no DOM, Node or Electron; the studio reaches the engine only through `HubApi`; only `studio/src/render` draws; library edits replace objects, never mutate.
- Every source file at or under 300 lines. Anything repeated three times becomes a shared helper or component.
- Every studio colour is a token from `packages/studio/src/styles.css`; it must work in light and dark. No fixed colours except display bezels.
- No firmware, protocol or simulator-only change. No new widget types or options.
- The word "screen" for content does not survive in code names, UI text, `dhub` or docs. "Screen" for the physical panel stays.
- Parallel workers edit only the files their task owns, and never run `git add`, `git commit` or `git stash`. The coordinator commits.
- No dependency is added or bumped.
- Fixture data is invented: no real WiFi names, coordinates or tokens.

## Review Focus

1. A version 1 `library.json` on desktop: it must migrate, not be set aside as `.bad` and replaced by the starter library. Test in Task 4 (`platform.test.ts`).
2. Deleting a widget that a display shows directly, or that is the only filled cell of a page: the display goes blank, the page goes, nothing throws. Tests in Task 1 (`edits.test.ts`, `runner.test.ts`).
3. An unrelated library edit (renaming another widget) must not redraw a display. Test in Task 1 (`runner.test.ts`).
4. All cells one theme: rendered bytes identical to before the change. Test in Task 2 (existing render matrix and replica tests pass unchanged apart from input shape).
5. A playlist with one page, or with only empty pages: never advances, never divides by zero, previous/next disabled. Tests in Task 1 (`player.test.ts`) and Task 8.

---

## Wave 1

### Task 1: Core model, migration and engine (`packages/core`)

**Files:**
- Rename: `src/model/screen.ts` to `src/model/widget.ts` (layouts, clock faces, `widgetSchema`, `themeIds`, `defaultWidget`; add `savedWidgetSchema`). Remove `screenSchema`, `withLayout`, `redrawMs` from it.
- Create: `src/model/scene.ts`, `src/model/migrate.ts`
- Rewrite: `src/model/library.ts`, `src/model/draft.ts`, `src/model/playlist.ts`, `src/engine/edits.ts`, `src/engine/player.ts`, `src/engine/frameInputs.ts`
- Modify: `src/engine/deviceRunner.ts`, `src/engine/hub.ts`, `src/engine/store.ts`, `src/data/sources.ts`, `src/api.ts`, `src/ports.ts`, `src/index.ts`
- Tests: update everything under `tests/`; create `tests/model/migrate.test.ts`, `tests/model/scene.test.ts`, `tests/engine/edits.test.ts`

**Produces (exported from `@display-hub/core`; later tasks rely on these exact names):**

```ts
// model/widget.ts
savedWidgetSchema  // { id: string(min 1), name: string trimmed 1..60, widget: widgetSchema }
type SavedWidget
defaultWidgetName(widget: Widget): string
// clock: basic faces "<label> clock" except word -> "Word clock"; replicas their label.
// weather "Weather", news "Headlines", date "Date", text "Text", image "Picture".

// model/library.ts
cellSchema      // { widgetId: string(min 1), theme: enum(themeIds).default("dark") } | null
pageSchema      // { id, layout: enum(layoutIds), seconds: int 5..86400, cells: cellSchema[] (max 4) }, refine cells.length === LAYOUTS[layout].cells
playlistSchema  // { id, name, pages: pageSchema[] (max 100) }
showSchema      // { kind: "playlist", id } | { kind: "widget", id, theme } | null
deviceSchema    // as today, `playlistId` replaced by `show: showSchema.default(null)`
librarySchema   // { version: 2, widgets: SavedWidget[], playlists, devices, settings }
type PageCell, Page, Playlist, Show, Device, Library   // PlaylistItem is gone

// model/scene.ts
sceneSchema     // { layout, cells: ({ widget: widgetSchema, theme } | null)[] }, same refine
type Scene, SceneCell
widgetScene(widget: Widget, theme: ThemeId): Scene            // layout "full"
pageScene(library: Pick<Library, "widgets">, page: Page): Scene // a missing widget is a null cell
shownScene(library: Library, device: Device, status?: Pick<DeviceStatus, "pageId" | "pageIndex">): Scene | null
// playlist: the page with status.pageId, else pages[status.pageIndex], else the first playable page
redrawMs(scene: Scene | null | undefined, mono: boolean): number
sceneParts(scene: Scene | null): unknown[]  // [layout, widget0, theme0, widget1, theme1, ...]; stable by reference

// model/draft.ts
newWidget(id: string, type: WidgetType, taken: readonly string[]): SavedWidget  // name uniqueName(defaultWidgetName(default))
copyWidget(saved: SavedWidget, id: string, taken: readonly string[]): SavedWidget
uniqueName(base: string, taken: readonly string[]): string   // unchanged
sameValue(a: unknown, b: unknown): boolean                   // unchanged
widgetProblems(saved: SavedWidget): Record<string, string>   // keys "name" or "widget.<option>"; same sentences as today, "widget" for "screen"
interface WidgetUses { playlists: { playlist: Playlist; pages: number[] }[]; devices: Device[] }  // pages are 0-based; devices showing it directly
widgetUses(library: Library, widgetId: string): WidgetUses

// model/playlist.ts (duration helpers unchanged)
MAX_PAGES = 100                               // replaces MAX_ITEMS
newPage(id: string, layout?: LayoutId): Page  // "full", 30 s, null cells
widgetPages(widgetIds: readonly string[], makeId: () => string, seconds?: number): Page[]  // one full dark page each
addPages(playlist: Playlist, pages: readonly Page[]): Playlist  // capped at MAX_PAGES
setPageLayout(page: Page, layout: LayoutId): Page  // order kept, extras dropped, gaps null
setPageCell(page: Page, index: number, cell: PageCell): Page
pageTheme(page: Page): ThemeId                // first filled cell's theme, else "dark"
isPlayable(page: Page): boolean               // at least one filled cell
pageLabel(library: Pick<Library, "widgets">, page: Page): string  // "Empty page", the widget's name, or "3 widgets"
loopSeconds(playlist): number                 // playable pages only
copyPlaylist(playlist, name, makeId): Playlist
devicesPlaying(devices, playlistId): Device[]
showLabel(library: Library, show: Show): string | null  // the playlist's or widget's name

// model/migrate.ts
migrateLibrary(raw: unknown): unknown  // a valid version 1 document becomes version 2; anything else is returned as it is

// api.ts
DeviceStatus: `screenId` -> `pageId: string | null`, `itemIndex` -> `pageIndex: number`
HubApi: saveWidget(widget: SavedWidget), deleteWidget(id) replace saveScreen/deleteScreen;
        updateDevice(id, patch: Partial<Pick<Device, "name" | "brightness" | "show">>)

// ports.ts
RenderJob = { scene: Scene; panel; settings; data; now }
```

**Decisions the signatures do not settle:**

- `migrate.ts` keeps its own private version 1 zod schema (copied from today's `screenSchema`, `playlistSchema`, `deviceSchema`) so the old shape lives nowhere else.
- Migration order: one-cell screens first, in library order, then cells of multi-cell screens. A cell whose options equal (by `sameValue`) an already migrated widget reuses it. Ids: a one-cell screen's widget takes the screen id; others `"<screenId>-<cell number from 1>"`. Names: one-cell screen name; others `uniqueName(defaultWidgetName(widget), taken)`.
- Each playlist item becomes a page with the item's id and seconds, its screen's layout, and every filled cell `{ widgetId, theme: screen.theme }`. An item whose screen is missing is dropped.
- A multi-cell screen used by no playlist becomes a playlist `{ id: screen.id (suffix "-playlist" if taken), name: uniqueName(screen.name, playlist names), pages: [one page, id "<screenId>-page", 30 s] }`. An all-empty screen used by no playlist is dropped.
- `playlistId` becomes `show`. Settings and everything else on devices are carried over untouched.
- `Store.load` runs `migrateLibrary` before `librarySchema.safeParse`.
- `edits.deleteWidget`: cells using it become null; pages left with no filled cell are removed; devices showing it directly get `show: null`. `edits.savePlaylist` rejects duplicate page ids and cells naming a widget that does not exist. `edits.updateDevice` rejects a `show` whose playlist or widget does not exist. `deletePlaylist` sets `show: null` on devices playing it.
- `player.ts`: `PlayerState = { pageId, index, since }`; `sync`, `step`, `endsAt`, `advance` take `(state, playlist, now)` with no id set; playable pages are `isPlayable`.
- `DeviceRunner`: for `show.kind === "widget"` there is no player, `pageId` is null, `step` does nothing, and the scene is `widgetScene`. For a playlist the scene is `pageScene` of the player's page. `frameInputs(scene, settings, data)` returns `[...sceneParts(scene), settings, ...data used]`, so nothing needs memoising.
- `Sources.configure({ settings, widgets: Widget[] })`; the hub passes `library.widgets.map((w) => w.widget)`.
- A newly paired device defaults to `show: { kind: "playlist", id: first playlist }` or null.

- [ ] Write `tests/model/migrate.test.ts`: (a) the version 1 starter fixture (inline copy of today's `starterLibrary()` output shape, 11 screens, 2 playlists) gives 9 widgets (digital, analog, binary, word, c3551, c3299, c3437, weather, headlines) plus "Weather 2" for Morning's `detail: "simple"` cell, 3 playlists (Clocks, Morning, Desk), and Morning's first page is `hero` with three dark cells whose first is the `digital-clock` widget; (b) `pageScene` of every migrated page deep-equals `{ layout, cells: screen.cells.map(w => w && { widget: w, theme }) }` of the screen it came from; (c) a light screen gives light cells; (d) `playlistId: "clocks"` becomes `show: { kind: "playlist", id: "clocks" }`, null stays null; (e) an item pointing at a missing screen is dropped; (f) a version 2 document and `null` and `{ version: 7 }` are returned unchanged; (g) the result passes `librarySchema`.
- [ ] Write `tests/model/scene.test.ts`, `tests/engine/edits.test.ts` and update `player`, `runner`, `store`, `draft`, `playlist`, `redraw`, `sources` tests for the list of decisions above, including Review Focus 2, 3 and 5.
- [ ] Run `pnpm --filter @display-hub/core test`; expect failures for missing exports.
- [ ] Implement. Run `pnpm --filter @display-hub/core typecheck` and `test`; both pass. Run `pnpm --filter @display-hub/simulator typecheck` and `test`; fix type fallout there only.
- [ ] Report the final exported names if any differ from this plan.

## Wave 2 (parallel; each owns its files)

### Task 2: Renderer and starter (`packages/studio/src/render`, `packages/studio/tests/render`)

**Files:** `render/render.ts`, `render/images.ts`, `render/starter.ts`, `render/index.ts`, `render/layout.ts` if needed, `tests/render/*`, `tests/app/palette.test.ts` if it breaks. Also `apps/desktop/renderer/frame.ts` and `apps/desktop/electron/renderQueue.ts` (type changes only).

**Produces:** `renderScene(ctx, input: { scene: Scene; panel; settings; data; now; images? }, registry?)`, `loadImages(scene: Scene)`, `starterLibrary(): Library` (version 2), `cellBoxes` unchanged.

- Per-cell themes exactly as the spec's "Rendering per-cell themes". The `Painter` takes one palette, so make one painter per theme in use.
- `starterLibrary()` must equal `librarySchema.parse(migrateLibrary(<today's version 1 starter>))` in what it shows; write it out directly in version 2 (ids as the migration would give them) and add a test that every starter page's scene matches the old starter screens.
- [ ] Before changing `render.ts`, capture reference bytes: add a test helper that renders each case in `tests/render/cases.ts` and stores a hash; after the change the hashes for uniform themes must be identical. If the suite already pins pixels (replica tests do), that is enough for those cases; add the hash check for the rest in `matrix.test.ts`.
- [ ] Add mixed-theme tests: a `columns` scene with dark left and light right has the left cell's centre background pixel equal to the dark palette `bg` and the right equal to light `bg`, on a rectangular, a round and a mono panel; no divider pixels of the fg colour on the seam.
- [ ] `pnpm --filter @display-hub/studio exec vitest run tests/render` passes.

### Task 3: Studio shell and shared pieces (`packages/studio/src/app`, `components`, `dev`)

**Files:**
- Modify: `app/nav.tsx`, `app/App.tsx`, `dev/mockApi.ts`, `dev/mockData.ts`, `components/PageHeader.tsx` if needed
- Rename: `components/ScreenPreview.tsx` to `components/ScenePreview.tsx`
- Create: `components/ThemeToggle.tsx`, `components/ShowingSelect.tsx`, `components/ShowOnDialog.tsx`, `components/WidgetPickerDialog.tsx`, `components/LayoutPicker.tsx`, `components/FilterSidebar.tsx`, `components/OverflowMenu.tsx`, `components/widgetMeta.ts` (moved from `pages/screens/widgetMeta.ts`), `pages/widgets/session.ts`
- Delete: `components/PlaylistSelect.tsx`
- Tests: `tests/app/mockApi.test.ts`, `tests/app/nav.test.ts`

**Produces:**

```ts
// app/nav.tsx
pages: devices "Devices", add "Add Device", widgets "Widgets", playlists "Playlists", settings "Settings"
pageFromHash(hash): PageId   // "#screens" -> "widgets"; unknown -> "devices"
navigate(page: PageId): void // sets location.hash

// app/App.tsx
interface PairHelp { found: FoundDevice[]; pair(target: { host: string; port: number; label: string }): void }
interface AppExtras { boardSetup?: (help: PairHelp) => ReactNode; settings?: ReactNode }  // replaces wifiSetup

// components
<ScenePreview scene={Scene | null} label={string} panel maxWidth? maxHeight? className? />  // redraws when sceneParts change, not on object identity
<ThemeToggle value={ThemeId} onChange label={string} />
<ShowingSelect value={Show} onChange={(show: Show) => void} label className? />
// grouped: "Nothing", Playlists, Widgets. Choosing a widget gives { kind: "widget", id, theme: "dark" } (or keeps the current theme)
<ShowOnDialog open onOpenChange target={{ kind: "playlist" | "widget"; id: string }} />
// lists every paired display with what it shows now and a button "Show here" / "Replace <name>"; calls api.updateDevice
<WidgetPickerDialog open onOpenChange title onPick={(widgetId: string) => void} multiple? panel />
// search, category chips, previews; "New widget" goes to the widget editor (session below)
<LayoutPicker value={LayoutId} onChange panel label />
<FilterSidebar> children </FilterSidebar> with <FilterGroup label> and <FilterOption selected count onSelect>  // a row above the content when narrow
<OverflowMenu label items={{ label; icon?; destructive?; disabled?; onSelect }[]} />
widgetMeta: Record<WidgetType, { label: string; plural: string; icon: LucideIcon }>, widgetTypes order: clock, weather, news, text, image, date

// pages/widgets/session.ts  (a small store, like today's pages/screens/session.ts)
type WidgetSession = { draft: SavedWidget; isNew: boolean; mode: "view" | "edit"; dirty: boolean } | null
useWidgetSession(): WidgetSession; setWidgetSession(next: WidgetSession): void
openWidget(widget: SavedWidget, mode?: "view" | "edit"): void   // sets the session and navigates to "widgets"
createWidget(type: WidgetType, taken: readonly string[]): void  // newWidget(...), mode "edit", isNew, navigates
```

- `App.tsx` routes `add` to `AddDevicePage` (`@/pages/add/AddDevicePage`, props `{ boardSetup }`), `widgets` to `WidgetsPage` (`@/pages/widgets/WidgetsPage`), `devices` to `DevicesPage` (no props). Those files come from Wave 3; leave the imports in place.
- Mock data: three devices as today with `show` values (Desk plays Clocks, Hallway shows the Weather widget directly in dark, Kitchen e-ink plays Clocks and is offline), the version 2 starter library, the same two found displays.
- [ ] Tests: `pageFromHash("#screens") === "widgets"`; mock `saveWidget`, `deleteWidget` (cells emptied, direct display blanked), `updateDevice({ show })`.
- [ ] `pnpm --filter @display-hub/studio exec vitest run tests/app` passes. A full studio typecheck is expected to fail until Wave 3 lands; your own files must have no errors (`tsc --noEmit 2>&1 | grep -E "src/(app|components|dev)/|pages/widgets/session"` prints nothing).

### Task 4: Desktop host (`apps/desktop/electron`, `apps/desktop/renderer/api.ts`)

**Files:** `electron/platform/index.ts`, `electron/platform/files.ts` if needed, `electron/ipc/methods.ts`, `electron/cli/calls.ts`, `electron/cli/wire.ts`, `electron/cli/index.ts` (host `preview`), `renderer/api.ts`; tests `tests/platform.test.ts`, `tests/ipc.test.ts`, `tests/files.test.ts`, `tests/cliServer.test.ts`.

- `loadLibrary`: read the JSON, run `migrateLibrary`, then `librarySchema.parse`. When the raw document was version 1 and the migrated one parses, copy the file to `library.v1.json` beside it (once; do not overwrite an existing backup) before returning.
- `methods`: `saveWidget: [savedWidgetSchema]`, `deleteWidget: [id]`; `devicePatch.show: showSchema.optional()` (strict). `needs`: both `full`.
- Host `preview(scene, panel)` validates with `sceneSchema`.
- [ ] Tests: a version 1 file loads as version 2 and leaves `library.v1.json`; a corrupt file still becomes `.bad`; IPC rejects an unknown `show.kind`; `saveScreen` is "not available".
- [ ] `pnpm --filter @display-hub/desktop exec vitest run tests/platform.test.ts tests/ipc.test.ts tests/files.test.ts tests/cliServer.test.ts` passes.

### Task 5: `dhub` (`apps/desktop/cli`)

**Files:** `cli/commands/screens.ts` becomes `cli/commands/widgets.ts`; `cli/commands/playlists.ts`, `displays.ts`, `displayReport.ts`, `preview.ts`, `general.ts`, `cli/find.ts`, `cli/widget.ts`, `cli/output.ts`, `cli/table.ts`, `cli/guide.md`; tests `tests/cliCommands.test.ts`, `cliEditing.test.ts`, `cliDocs.test.ts`, `cliHostile.test.ts`, `cliRig.ts`.

Commands (existing style: plural group, verbs, `--yes` for deletes, positions from 1):

- `widgets list | show <widget> | create <type> [--name <name>] [--option key=value ...] [--file <picture>] | set <widget> [--option ...] [--file ...] | save <file|-> | rename <widget> <name> | duplicate <widget> [--name] | delete <widget> --yes | preview <widget> --out <file.png> [--theme dark|light] [--display | --size ...]`
- `playlists`: keep every existing verb that still makes sense, working on pages. Adding widgets by name adds one full page per widget (as adding screens did). New: `playlists page <playlist> [--layout <layout>] [--seconds n]` (add an empty page), `playlists layout <playlist> <page> <layout>`, `playlists cell <playlist> <page> <cell> <widget|empty> [--theme dark|light]`, `playlists preview <playlist> <page> --out <file.png> ...`.
- `displays`: the existing command that assigns a playlist takes a playlist, or `--widget <widget> [--theme dark|light]`, or nothing to clear. Reports say "Showing" with the playlist or widget name.
- `delete` confirmations name the playlists, pages and displays affected (`widgetUses`).
- `guide.md` is rewritten for the new commands and explains the model in three sentences: a widget is one saved item; a playlist is a list of pages, each with a layout and one widget per cell; a display shows a playlist or one widget. No `dhub screen` text remains.
- [ ] Update the tests to the new commands; add: creating a clock widget and showing it directly on a display; building a two-cell page with a light cell; deleting a widget in use lists what it affects.
- [ ] `pnpm --filter @display-hub/desktop exec vitest run tests/cliCommands.test.ts tests/cliEditing.test.ts tests/cliDocs.test.ts tests/cliHostile.test.ts` passes; `grep -rn "screen" apps/desktop/cli` shows only the physical-panel sense, if any.

## Wave 3 (parallel, after Tasks 1 to 3)

### Task 6: Devices and Add Device (`packages/studio/src/pages/devices`, `pages/add`, `apps/desktop/renderer/board/BoardFlow.tsx`, `apps/desktop/renderer/main.tsx`)

- `pages/devices/`: `DevicesPage.tsx` (header with "Add device", `FoundBanner`, card grid, empty state pointing at Add Device), `DeviceCard.tsx` (replaces `DeviceTile.tsx`; `rounded-lg border bg-card p-4`, grid `gap-4`), `DeviceControls.tsx` (label "Showing" / "Showing when it returns" + `ShowingSelect`; playlist: previous, "2 of 7", next; widget: `ThemeToggle`; label "Brightness"), `FoundBanner.tsx`, `RenameDialog.tsx`, `format.ts` (drop `shownScreen`; use core `shownScene`; one status line: link words, model and panel, then battery when present, else WiFi words).
- `pages/add/`: `AddDevicePage.tsx` (two bordered sections; the USB one only when `boardSetup` is given), `FoundList.tsx`, `AddByAddress.tsx` (collapsed under "Don't see it? Add it by address"), `PairingDialog.tsx`, `PairingSteps.tsx` (last step: name and `ShowingSelect`), `usePairing.ts`, `SetupSteps.tsx` (the numbered list: 1 Plug it in and choose its port, 2 Install Display Hub, 3 Join your WiFi, 4 Pair it).
- `BoardFlow` takes `PairHelp`; in the `joined` stage it finds the found display whose host matches `flow.joined.url` and shows a "Pair" button, else "It will appear in the list on this page shortly." `main.tsx` passes `extras={{ boardSetup: (help) => <BoardFlow {...help} />, settings }}`. `BoardFlow` reports its stage so `SetupSteps` can mark the current step (prop or the existing `useFlow` store, your call; no new IPC).
- Move the existing files with `git mv` so history follows.
- [ ] Tests in `packages/studio/tests/app/devices.test.ts` for `format.ts`; keep `parseTarget` tests.
- [ ] No type errors in the owned files.

### Task 7: Widgets directory and widget page (`packages/studio/src/pages/widgets`; delete `pages/screens`)

- `WidgetsPage.tsx` (session null: `Directory`; else `WidgetView` or `WidgetEditor`), `Directory.tsx` (sidebar: search, Category with counts, Preview on, Used: All / In use / Unused; grid grouped under category headings in `widgetTypes` order, empty groups hidden), `WidgetCard.tsx` (preview button opens view mode; name; "In Clocks, Morning", "On Hallway" or "Not used"; `OverflowMenu`: Show on..., Duplicate, Delete), `NewWidgetDialog.tsx` (six category tiles, then `createWidget`), `WidgetView.tsx` (back, name, "Show on...", "Edit widget", large preview, "Preview on", `ThemeToggle` not saved, uses line), `WidgetEditor.tsx` (name field, options, live preview, status, Cancel, Save, "Save as a copy" when `widgetUses` is non-empty, leave guard), `DeleteWidgetDialog.tsx` (names playlists, pages removed and displays blanked), `options/*` (moved from `pages/screens/editor/options`; `ClockOptions` becomes one "Face" grid with a "Watches" subheading), `downscale.ts`, `imageSize.ts`.
- Delete `pages/screens/` entirely (`cells.ts`, `HitAreas.tsx`, `Stage.tsx`, `CellPanel.tsx`, `Editor.tsx`, `Gallery.tsx`, `LayoutDiagram.tsx`, `Segmented.tsx`, `NewScreenDialog.tsx`, `ScreensPage.tsx`, `session.ts`) once nothing imports it. `LayoutDiagram` and `Segmented` live on only through Task 3's `LayoutPicker` and `ThemeToggle`.
- Pure helper `pages/widgets/filter.ts`: `filterWidgets(library, { query, type, used }): SavedWidget[]` and `groupByType(widgets): { type; widgets }[]`.
- [ ] Tests `packages/studio/tests/pages/widgetFilter.test.ts`: query matches name case-insensitively; type filter; used / unused via `widgetUses`; grouping order.
- [ ] No type errors in the owned files.

### Task 8: Playlists (`packages/studio/src/pages/playlists`)

- `PlaylistsPage.tsx` (list on the left as today; rows say "On Desk, Kitchen e-ink" and the loop time), `PlaylistEditor.tsx` (name, `OverflowMenu`: Duplicate, Delete; "Show on..." via `ShowOnDialog`; subtitle "Repeats every 3 min" or "Stays on one page"), `PageList.tsx` (replaces `ItemList.tsx`: drag or arrows, thumbnail `ScenePreview`, `pageLabel`, "Show for" `DurationControl` hidden while the playlist has one page, remove, "Add page" (empty full page) and "Add widgets" (`WidgetPickerDialog multiple`, `widgetPages`)), `PageEditor.tsx` (for the selected page: `LayoutPicker`, large preview with clickable cells drawn over `cellBoxes`, "Preview on" the first display playing it else the first panel), `CellPanel.tsx` (cell name from position; widget name and category; "Change..." / "Choose a widget", "Edit widget" via `openWidget(w, "edit")`, `ThemeToggle`, "Clear cell"; a newly filled cell takes `pageTheme(page)`).
- Delete `DisplayAssignments.tsx`, `AddScreensDialog.tsx`, `ItemList.tsx`.
- Changing layout uses `setPageLayout`; if it would drop filled cells, confirm first ("This layout has 2 cells. Headlines will be removed from the page.").
- Cell click targets reuse the approach of the old `pages/screens/editor/HitAreas.tsx` and `cells.ts` (cell names); move what you need into `pages/playlists/` before Task 7 deletes them.
- [ ] Tests `packages/studio/tests/pages/pageEditing.test.ts` for any pure helper you add (cell names for each layout).
- [ ] No type errors in the owned files.

## Wave 4

### Task 9: Integration (coordinator)

- [ ] `pnpm check` passes (typecheck, test, build). Fix seams between tasks.
- [ ] `apps/mobile` compiles against the new studio props.
- [ ] Update `apps/desktop/e2e/*.spec.ts` for the new navigation and wording; `pnpm test:e2e` passes.
- [ ] Look at every page in the dev studio in dark and light, wide and 420 px; fix what is wrong.
- [ ] Contact sheets: `cd packages/studio && SHEETS=<folder> ZOOM=2 pnpm exec vitest run tests/render/sheets.test.ts`; look at them.
- [ ] A simulated display in a separate profile (`docs/cli-runbooks.md`, runbook 11) shows a playlist, then a direct widget, then a mixed-theme page.

### Task 10: Docs

**Files:** `README.md`, `docs/cli.md`, `docs/cli-runbooks.md`, `docs/getting-started.md`, `docs/testing.md`, `docs/configuration.md`, `docs/modules.md` (content sense of "screen" only), `CLAUDE.md` and `AGENTS.md` (same edits in both: the "Widget" and "`HubApi` call" recipes, the sources-of-truth rows for `core/src/model/widget.ts` and the starter, `renderScene`, the page list).

- [ ] `grep -rniE "dhub screens?|saveScreen|ScreenPreview|renderScreen" --include=*.md --include=*.ts --include=*.tsx . --exclude-dir=node_modules --exclude-dir=docs/superpowers` prints nothing.
- [ ] `apps/desktop/tests/cliDocs.test.ts` passes.

### Task 11: Review

- [ ] Three reviewers in parallel (simplicity and DRY; correctness; project rules), findings triaged and fixed.
- [ ] `pnpm check` and `pnpm test:e2e` pass again.

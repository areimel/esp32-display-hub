# Studio UX overhaul: widgets, pages and a clearer dashboard

Date: 2026-12-28. Branch: `feat/app-redsign`. Status: awaiting approval.

## Intent

The desktop app was built in one pass together with the firmware, and its UI never got its own design
round. The Devices page mixes four jobs in one scroll, and the Screens editor shows every option at
once. The owner wants a device management dashboard that a first-time user can follow, and clearer
names: the clock, weather and news items are **widgets**; a widget lives on its own or inside a
**page** of a playlist.

## Goals

- Devices shows only paired displays, each in a bordered `DeviceCard`.
- A separate Add Device page for flashing a board and pairing a display.
- A Widgets directory with a search and filter sidebar, grouped by category.
- A widget page that is a preview first; options appear after "Edit widget".
- Layout (full, halves, quarters and so on) belongs to a playlist page, not to the widget.
- A display can show a playlist, or one widget directly with no playlist.
- The word "screen" for content is gone from the app, `dhub`, the API and the docs.

## Non-goals

- No firmware or protocol change. Displays still receive pixels only.
- No new widget types, no new widget options, no change to how a widget is drawn inside its box.
- No change to pairing, flashing or WiFi logic; only where their UI sits and how it is framed.
- `display::Screen` in firmware and "screen" meaning the physical panel keep their names.
- The mobile shell gets whatever the shared studio gives it; no mobile-specific work.

## Anti-goals

- A display that shows something different after the update than before it.
- A user losing a saved clock, text or picture in the migration.
- An abstraction with flags to serve both old screens and new pages. The old model is removed.

## What the review found

Three reviewers looked at the current UI: the author of this document, a second model, and Codex
(two one-shot prompts; its sandbox could not read the source, so its findings come from screenshots).
The findings they agree on, most harmful first:

1. A new user's first steps (flash, find, pair) are at the bottom of Devices, below every paired display.
2. The USB flow ends with "appears under found displays shortly" and leaves the user to find Pair.
3. Nothing in the editor or gallery says how to put the thing on a display.
4. The editor shows layout, theme, seven type tiles, two face groups and six panel previews at once.
5. "Face" and "Watches" look like two settings; one is always blank.
6. The "Play on" switch on a playlist silently replaces what a display was showing.
7. Gallery cards repeat "Full" and carry Duplicate and Delete on every card.
8. Device card controls have no labels; the arrows do not say what they step through.
9. "2 of 3 online" appears twice; "devices", "displays" and "board" are used loosely.

Risks they raised about the new model, and the answer in this design:

- **"Widget" means two things** (a saved item and a kind). Here: "widget" is a saved item; "category"
  is its kind in the UI; `type` stays in the code.
- **Editing a shared widget changes every place it is used.** The widget page says where it is used,
  and the editor offers "Save as a copy" when it is in use.
- **Many clicks to get "clock beside weather".** The page editor's widget picker has a "New widget"
  shortcut, and a one-page playlist needs no duration.
- **A separate Add Device page is rarely visited.** The owner asked for the page, so it stays in the
  navigation. Devices also gets an "Add device" button and a banner when new displays are found.
- **Per-cell dark/light can look like a fault.** Owner's decision stands. A new cell takes the theme
  of the page's first filled cell, so a page is uniform unless someone chooses otherwise.

## Approaches

**A. New wording only.** Rename Screens to Widgets in the UI and keep the saved model. Cheapest, but
a "widget" would still contain a layout and up to four widgets, which is the confusion the owner
wants gone, and layout could not move to the playlist.

**B. New model, old one removed (chosen).** Saved widgets replace screens; playlists hold pages with
a layout and cells; the library moves to version 2 with a one-way migration. Touches core, engine,
API, CLI, studio and docs, but each ends up simpler: the widget editor loses layout, cells and theme.

**C. Both models side by side.** Keep screens and add widgets and pages. No migration risk, but two
ways to do everything, in the UI and the code. Rejected.

The owner's decisions (direct widget on a display, theme per cell set in the playlist, clean break
for `dhub`) all presuppose B.

## The model (library version 2)

Names below are the builder's to refine; the shapes are fixed.

```ts
// A saved widget. `widget` is today's options union, unchanged (clock, date, weather, news, text, image).
SavedWidget = { id, name, widget: Widget }

// One cell of a page: which saved widget, and its colours.
Cell = { widgetId, theme: "dark" | "light" } | null

// One page of a playlist. cells.length === LAYOUTS[layout].cells.
Page = { id, layout: LayoutId, seconds, cells: Cell[] }

Playlist = { id, name, pages: Page[] }          // max 100 pages, as items today

// What a display shows.
Device.show = { kind: "playlist", id } | { kind: "widget", id, theme } | null   // replaces playlistId

Library = { version: 2, widgets: SavedWidget[], playlists, devices, settings }
```

What the renderer draws is a resolved value with no ids, built by one pure core function from the
library: `Scene = { layout, cells: ({ widget, theme } | null)[] }`. A direct widget is a `full` scene
with one cell. `renderScreen` becomes `renderScene`; `redrawMs` and `frameInputs` take a scene.
The scene object must be memoised or compared by its parts so that an unrelated library edit does not
redraw a display (redraw is by reference, see CLAUDE.md).

Rules:

- Deleting a widget empties the cells that used it. A page left with no filled cell is removed. A
  display showing that widget directly is left with nothing to show. The confirm dialog names all three.
- A display with nothing to show draws nothing, as a display with no playlist does today.
- A page with at least one filled cell is playable. `DeviceStatus.screenId` becomes `pageId`.
- Previous/next and durations apply to playlists only. A one-page playlist never advances.
- Widget names are unique in the library, as screen names are today.

### Migration, version 1 to 2

A pure, tested function in `core`, run on the raw document before it is checked against the
version 2 schema. On desktop that is inside `loadLibrary` (`apps/desktop/electron/platform/index.ts`),
which today parses the file itself and would otherwise set a version 1 file aside as unreadable and
start from the starter library. The store applies the same function, so every host migrates.

- Each filled cell of each screen becomes a saved widget. Cells with equal options (key order
  ignored) share one widget.
- Name: a one-cell screen gives its name to its widget. In a multi-cell screen the widget is named
  from its options ("Digital clock", "Weather", "Headlines"), made unique with a number.
- Each playlist item becomes a page with its screen's layout, its seconds, and cells pointing at the
  migrated widgets, every cell carrying the screen's theme.
- `playlistId` becomes `show: { kind: "playlist", id }` or `null`.
- A multi-cell screen that no playlist uses becomes a one-page playlist with the screen's name
  (made unique), so its arrangement is kept. (Author's call.)
- A screen with every cell empty migrates to an empty page, which is not playable and is skipped.
  Today it plays as a blank picture; this rare case is the one accepted difference, with a test.
- The desktop host copies the version 1 file to a backup beside it before the first version 2 save.

The starter library (`studio/src/render/starter.ts`) is rewritten in version 2 and shows the same
pictures as today. Its "Desk" arrangement (clock beside weather, in no playlist today) becomes a
one-page "Desk" playlist, which also shows new users that a playlist can be a single page.

### Rendering per-cell themes

Today one palette covers the whole picture. With a theme per cell:

- The panel background, and anything outside the cells on a round panel, takes the first filled
  cell's theme.
- Each cell is filled with its own background, extended to the middle of the gutters and to the
  panel edge, then drawn with its own palette.
- A divider is drawn only between two cells of the same theme; where themes differ the colour change
  is the divider.
- When all cells share a theme the output must be byte-identical to today's. The existing render
  cases and contact sheets are the check.

## API, CLI and docs

`HubApi`: `saveWidget`, `deleteWidget` replace the screen calls; `savePlaylist` takes pages;
`updateDevice` takes `show` in place of `playlistId`; `stepDevice` is unchanged. Every place in the
"`HubApi` call" list in CLAUDE.md changes together.

`dhub`: `dhub widget ...` replaces `dhub screen ...` with no alias. Playlist commands work on pages
(add a page with a layout, set a cell's widget and theme, set seconds, move, remove). Display
commands assign a playlist or a widget. `dhub preview` takes a widget or a playlist page. Exact verbs
follow the existing command style and are the builder's call.

Docs that change in the same branch: `apps/desktop/cli/guide.md`, `docs/cli.md`,
`docs/cli-runbooks.md`, `docs/getting-started.md`, README, CLAUDE.md and AGENTS.md (together), and
the `display-hub` agent skill if it lives in this repository. A final search must find no
`dhub screen` and no "screen" meaning content.

## The pages

Mockups: `.superpowers/brainstorm/469424-1798473589/content/overhaul-v1.html` (not committed).

**Navigation.** Devices, Add Device, Widgets, Playlists. Settings stays in the title bar (and in the
bottom bar at phone width). Old `#screens` links land on Widgets.

**Devices.** Header with an "Add device" button. A banner when unpaired displays are on the network,
leading to Add Device. A grid of `DeviceCard`s: thin border, padding, gap between cards. A card has
the preview; name with a "..." menu (Identify, Rename, Remove); one status line (link state, model
and panel, battery or WiFi only when worth saying); a labelled "Showing" picker with two groups,
Playlists and Widgets; for a playlist, previous/next with "2 of 7"; for a widget, a Dark/Light
choice; labelled brightness, or "E-ink, no backlight". An offline card says "Showing when it returns".
A rejected card offers "Pair again". The empty state points at Add Device.

**Add Device.** Two bordered sections side by side (stacked when narrow). "Pair a display on your
network": the found list, with "Don't see it? Add it by address" collapsed beneath. "Set up a new
board over USB": the existing `BoardFlow`, passed in by the desktop host as today, framed by a
numbered step list (port, install, WiFi, pair). When the flow reports the board joined, the matching
found display is highlighted and offered for pairing in place. Without a host (dev page, mobile)
the USB section is not shown. The pairing dialog's last step offers a playlist or a widget.

**Widgets.** Left sidebar: search by name, category filter with counts (All, Clock, Weather, News,
Text, Image, Date), "Preview on" display picker, and an In use / Unused filter. It becomes a row of
controls above the grid when narrow. The grid is grouped under category headings; a card has the
preview, the name, where it is used, and a "..." menu (Show on..., Duplicate, Delete). "New widget"
asks for a category, then opens the widget page in edit mode.

**Widget page.** Preview mode: back link, name, "Show on...", "Edit widget", a large preview, a
"Preview on" picker and a Dark/Light preview toggle (not saved), and a line saying where it is used.
Edit mode: name field, the options for that category beside a live preview, Save / Cancel, "Save as
a copy" when in use, and the leave-without-saving guard. A widget's category cannot change after it
is created. Clock faces become one "Face" grid with the watch replicas under a subheading.

**Playlists.** The list of playlists stays on the left as today. The editor for one playlist has:
name and "..." (Duplicate, Delete) with "Show on..." replacing the silent "Play on" switches (it
names what it replaces); a page list (thumbnail, what is on it, "Show for", drag or arrows to
reorder, remove, "Add page"); and for the selected page a layout picker above a large preview with
clickable cells, plus a side panel for the selected cell: its widget with "Change..." (a picker of
saved widgets with search and a "New widget" shortcut) and "Edit widget", Dark/Light, and "Clear
cell". Durations are hidden while a playlist has one page. Changes save as they are made, as today.

**Shared pieces.** `DeviceCard`; a filter sidebar; a layout picker (from today's `LayoutDiagram` and
`Segmented`); a widget picker dialog (used by the page editor, pairing and "Show on..."); a "Showing"
picker (used by `DeviceCard` and pairing); `ScenePreview` (today's `ScreenPreview`). Every source
file stays at or under 300 lines, and every colour comes from the tokens in `styles.css`.

## Constraints

- All the rules in CLAUDE.md, in particular: `core` stays pure; the studio reaches the engine only
  through `HubApi`; only `studio/src/render` draws; library edits replace objects and never mutate.
- The simulator uses the real protocol and needs no change beyond types.
- Light and dark must both work. The review's light screenshots came out dark (a capture fault, not
  yet shown to be an app fault), so light mode is checked by eye during the build.

## Left to the builder

Exact type and function names; `dhub` verbs; how the scene is memoised; component boundaries inside
each page; test layout. Hardware behaviour stays pending until observed on a real display.

## Checks

`pnpm check`; `pnpm test:e2e`; `pio test -e native` is not needed (no protocol or firmware change);
contact sheets compared before and after for uniform themes, and looked at for mixed themes on round
and mono panels; a simulated display paired in a separate profile (`DISPLAY_HUB_DATA_DIR`) showing a
playlist and a direct widget; a version 1 library migrated and compared picture for picture.

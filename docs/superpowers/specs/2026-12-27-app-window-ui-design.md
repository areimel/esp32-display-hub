# In-app title bar, app menu and light theme: design

Date: 2026-12-27. Status: approved.

## Context

The desktop window uses the system title bar above an app that has its own look. The owner wants one unified bar, as in Project Ops, that saves space and gives somewhere to put new buttons, starting with light/dark. Display Hub is dark-only today, so the light theme has to be built too.

**Owner decisions:** build the light theme now; keep the left rail; the bar holds an app menu, a Settings button (moved from the rail) and a live display status, along with Appearance and the window buttons.

**Approach:** frameless window with our own buttons, copied from Project Ops (`electron/window.ts`, `shared/windowActions.ts`, `renderer/shell/{TitleBar,WindowControls}.tsx`, `hooks/useWindowState.ts`). Rejected: `titleBarOverlay` (the OS draws the buttons, we only pick colours), and keeping the system frame while hiding the menu (still two bars).

## Design

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Display Hub          (drag area)     ● 2 of 3 online   [☾] [≡] [⚙] │ ─  ▢  ✕ │
├──────┬───────────────────────────────────────────────────────────────────────┤
│ Dev. │  Devices                                                               │
│ Scr. │  ...                                                                   │
│ Play.│                                                                        │
```

- 44 px high, `bg-card` like the rail, so bar and rail read as one frame around the page. Wordmark in Barlow Condensed. Icons are the existing `lucide-react`; tokens only.
- Window buttons are 46 px wide, full height and flush right, after a divider. Close fills with the destructive colour on hover. Maximize becomes Restore. They are dimmed when the window is unfocused and hidden in full screen.
- **Status:** "2 of 3 online" or "No displays". Opens Devices.
- **Appearance:** a menu with System, Light and Dark; the icon shows the choice. The same choice also gets a Settings row, because phone widths have no top bar.
- **App menu:** Undo, Redo, Cut, Copy, Paste, Select all; Zoom in, Zoom out, Actual size, Full screen; Quit. Reload and developer tools in dev builds only.

My calls, easy to change:
- Existing users stay on Dark until they choose otherwise.
- No page name in the bar, since each page already has a heading right below it.
- No command search, since Display Hub has no command system.
- macOS keeps its native traffic lights (`hiddenInset`); untested, as we only package for Linux.
- A display's own light/dark screen setting is separate and does not change.

### Light palette

The light counterpart already exists: the displays' own light palette in `studio/src/render/painter.ts` (`#f6f3ea`, ink `#1b1a16`, dim `#6d685b`, line `#cfcabb`, accent `#d9430a`). Use it as the base and derive card, popover, secondary and input from it. A test checks text contrast (4.5:1) in both themes; tune the values until it passes.

## Implementation

### 1. Desktop main process (`apps/desktop/electron`)
- **New `ipc/windowActions.ts`** (pure): the action list, labels, accelerators, dev-only actions, `actionAllowed`, and the `WindowState` type. It feeds both the native menu and the in-app menu.
- **New `appearance.ts`:** `appearance.json` in the data folder, `{ mode: system | light | dark }`, default dark, invalid values fall back to dark. Read before the window opens; saved with `writeAtomic` (`platform/files.ts`). It sets `nativeTheme.themeSource` and the window background, so there is no wrong-colour flash and native dialogs match. It is not a `HubApi` setting: `dhub` has no use for it.
- **`window.ts`:** `frame: false` (mac `hiddenInset`), background from the theme, and state events for maximize, full screen and focus.
- **New `menu.ts`:** the application menu built from the action table. It is not drawn on a frameless window, but it keeps the keyboard shortcuts working.
- **New `ipc/windowBridge.ts`:** channels for run action, read state, state changed, and get/set appearance. Uses the `fromStudio` check and zod validation like `cliBridge.ts`. Close and Quit go through the existing `quit.ts` paths, so hide-to-tray and the unsaved-draft question still work.
- Extend `channels.ts`, `preload.ts` and `main.ts`.

### 2. Studio (`packages/studio/src`)
- **New `app/shellHost.ts`:** an optional `ShellHost` interface passed to `App`. The desktop implements it in a new `renderer/shellHost.ts`. The browser dev page and mobile have no host: no window buttons or app menu, and appearance goes to `localStorage`.
- **New `app/titlebar/`:** `TitleBar`, `WindowControls`, `AppMenu`, `AppearanceMenu`, `DisplayStatus`. Reuse `ui/dropdown-menu`, `ui/button`, `ui/tooltip`.
- **New `app/appearance.ts`:** pure `resolveTheme(mode, systemDark)` and a hook that sets the `dark` class on `<html>`.
- **`App.tsx`, `hub.tsx`:** the bar sits outside the loading gate, and a small error boundary wraps the pages, so the window can still be moved and closed if the hub fails to start or a page crashes. The start screen changes from `h-dvh` to filling its parent.
- **`nav.tsx`:** Settings leaves the rail but stays in the bottom bar at phone widths.
- **`SettingsPage.tsx`:** an Appearance row using the existing `Choice`.
- **`styles.css`:** light tokens on `:root`, dark on `.dark`, plus tokens for the preview backdrop and the online dot.
- **Hard-coded dark spots to fix:** `ui/sonner.tsx`, `Gallery.tsx`, `Stage.tsx`, `DeviceTile.tsx`, `PairingSteps.tsx`, `ScreenPreview.tsx` shadow, and `class="dark"` in the HTML files. Display bezels stay black.

### Traps a frameless window adds
- **Open dialogs** cover the bar and block clicks outside them. The window buttons must stay above the overlay and clickable, without dismissing the dialog.
- **Toasts** appear top-centre, over the bar. Offset them below it.
- **Drag areas swallow clicks:** every control, menu and dialog overlapping the bar must be `no-drag`.
- **Zoom** can push an 800 px window under the phone breakpoint. With a `ShellHost`, the bar always shows.
- **Paste from the menu** must return focus to the field that had it before the menu opened.

### 3. Docs
`CLAUDE.md` and `AGENTS.md` (sources of truth: `appearance.json`, window actions; the `ShellHost` seam), `docs/modules.md`, `docs/testing.md`, and `TODO.md` for the checks still pending on a real desktop.

## Branch, commits and team

- `git switch -c feat/app-window-ui main`. Local `main` equals `origin/main` and already contains the current branch's work. The untracked `apps/desktop/e2e/zz-tryout.spec.ts` is not part of this and stays untouched and uncommitted.
- About 5 commits, tagged `[electron-custom-window-ui]`, each passing typecheck and tests:
  1. Design doc in `docs/superpowers/specs/2026-12-27-app-window-ui-design.md`
  2. Light theme, appearance setting and `ShellHost`
  3. Frameless window, actions, native menu and bridge, together with the title bar and window buttons (never a commit with no way to close the window)
  4. App menu, display status and the Settings move
  5. E2E specs, docs and review fixes

## Verification

1. `pnpm check` (typecheck, tests, build).
2. New unit tests: action table and dev gating, `appearance.json` fallback, bridge refusing unknown senders and actions, `resolveTheme`, status text, palette contrast.
3. E2E: update `goTo` in `e2e/app.ts` (Settings is now in the bar), then run every spec except the tryout file. New `titlebar.spec.ts` covers:
   - minimize, maximize and restore, and close hiding to the tray
   - Quit from the menu still asking about an unsaved draft
   - window buttons working while a dialog is open
   - theme choice surviving a restart, with no flash
   - Paste landing in the right field; the bar present at high zoom
4. Look at screenshots of every page, the editor and the dialogs in both themes, at 1280 and 800 px wide, plus the mobile shell at phone width.
5. **Needs you, on your real GNOME Wayland desktop:** drag, double-click to maximize, edge resize, snapping and window shadow. Headless tests cannot prove these, so they stay listed as pending in `TODO.md` until you have tried them.

## As built

- The mobile shell also needed work: `apps/mobile/src/systemBars.ts` keeps the phone's status bar icons readable in the light theme.
- The light accent and dim text are darker than the displays' own palette (`#b53706`, `#625d51`) to reach 4.5:1.
- Bar buttons use the browser's own tooltip. `ui/tooltip` reopens when a closing menu hands focus back.
- Two dark-theme contrasts that predate this fall short and were left alone: input borders (1.85:1) and the highlighted Remove menu item (under 4.5:1).

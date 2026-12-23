# Website update for the new boards: design

Date: 2026-12-18. Status: approved.

## Context

`feature/more-boards` added six boards (four CYD-style, M5Stack StopWatch, XTEINK X4), touch zones, microSD storage and a host screenshot simulator. The site in `web/` still describes the original four boards. With the next package its picker grows from 4 to 9 near-identical text cards. The four CYD-style boards would all read "ESP32 · 2 buttons · display", and ESP Web Tools checks only the chip family, so picking the wrong one is easy. The X4 would not be mentioned at all.

**Outcome:** a visitor recognises their board by its screen shape and family, can tell the CYD variants apart, installs the right image, and sees honestly what has and has not been tested.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Device-led refresh (chosen by user)** | Rebuilds the hero and board section around simulated screens; keeps colours and type, which the firmware's `Theme.h` mirrors |
| Content update only | Smallest, but nine similar text cards stay hard to scan |
| Full redesign | Most distinctive, but breaks the match with the firmware's own screens |

## Design

Tokens in `tokens.css` keep their values. The one bold element is the hero line-up; everything else stays quiet.

```
ESP32 Starter                              Source
-------------------------------------------------
ESP32 Starter
A starting point for ESP32 firmware projects

[stick] [ CYD ] (StopWatch) [   X4 e-ink      ]
Simulated status screens, sized by pixel count.

Choose your board
 M5Stack          (o) [screen] Stick-S3      ( ) (screen) StopWatch
 Cheap Yellow Display
   Check the USB ports and the model number on the back first.
   ( ) [screen] CYD          one micro-USB port
   ( ) [screen] CYD 2-USB    micro-USB and USB-C
   ( ) [screen] CYD USB-C    USB-C only
   ( ) [screen] JC2432W328   USB-C only, JC2432W328 on the back
 Dev boards       ( ) ESP32-S3   ( ) ESP32-C3   ( ) ESP32
 XTEINK X4        [screen] Build it yourself: backup warning, guide link

Install panel (appears once a board is chosen)
```

- **Hero:** Stick-S3, CYD 2-USB, StopWatch and X4 at one shared pixel scale. The StopWatch is clipped to a circle, which hides the simulator's grey mask. On phones the X4 takes its own row.
- **Picker:** native radio inputs in one group, one `fieldset` per family. **Nothing is preselected**, so nobody installs the default by accident. Boards without a screen get a text-only card, not a fake picture.
- **Card facts:** chip, screen size and type, touch, buttons or touch zones, SD slot, battery.
- **Status:** Stick-S3 says it has been seen to boot; every other board says it compiles but is untested on hardware. A board with no entry defaults to untested.
- **X4:** no install button. States why, warns to check the USB lock and take a full 16 MB backup, and links to the guide when a repository URL is known.

### Where facts live

- **`index.json` carries the board facts.** `display` becomes `false` or `{width, height, round, mono}`. New fields: `touch` (bool), `touchZones` (int), `sd` (bool, meaning the board has a slot). `schemaVersion` goes from 2 to 3, so a stale local package fails with a clear error.
- **`site.ts` carries editorial copy only:** family grouping, how to identify each board, observed status, and the X4 entry. Boards not listed in a family fall into "Other boards", so forks work without edits.
- **The X4 stays out of `index.json` and manifests.** Its existing test is unchanged.
- **Screens have one home:** `docs/hardware/screens/<id>-status.png`, loaded with `import.meta.glob`. Add the missing `cyd`, `cydusbc` and `jc2432w328` renders. A missing PNG means a text-only card, not a build failure.

## Work, as commits

Medium size: 3 to 5+ commits on the existing `feature/more-boards` branch, using the `[session-slug]` tag and the required trailers. Stage files by name; do not push.

1. **Design doc.** Save this design to `docs/superpowers/specs/2026-12-18-website-boards-design.md`.
2. **Packager and index schema.**
   - `scripts/package_firmware.py`: extend `record` in `board_build()`, bump `SCHEMA_VERSION`. Keep `button_count()` for the total.
   - `scripts/tests/test_packaging.py`: cover a colour, round, touch-zone and screenless record.
   - `web/src/lib/project.ts`: types, `validateIndex()`, `boardSummary()`.
   - `web/tests/`: update the fixture (add a CYD and the StopWatch) and the rejection cases.
3. **Screens and picker.**
   - New `web/src/lib/boards.ts`: pure `groupBoards()`, with tests for unlisted boards and empty families.
   - New `web/src/lib/screens.ts`: the PNG lookup.
   - New components `DeviceScreen.astro` (shared by hero, cards and X4), `BoardCard.astro` and `ManualBoard.astro`; rewrite `BoardPicker.astro`.
   - `web/astro.config.mjs`: let the dev server read `docs/hardware/screens`.
   - Put the new styles in `web/src/styles/boards.css`.
4. **Hero, copy and page.**
   - `Hero.astro`, `index.astro`, and `InstallCard.astro` (repeat the identifying detail beside the Install button).
   - `site.ts`: features gain touch, SD and e-ink, plus the simulator. Add FAQ entries for "Which CYD do I have?", "The screen is blank or the colours are wrong", and "Why can't I install on the X4 here?".
   - With no release packaged, still show the hero screens and the X4 entry.
5. **Docs.** `docs/flashing-and-ota.md` (schema 3 and fields), `docs/boards.md` (add-a-board: commit a screen PNG, add site copy), `docs/new-project-checklist.md` (re-render screens after renaming), `docs/testing.md`, and the site row in `AGENTS.md`.

Reuse `Section`, `Panel`, `KeyValue`, `Disclosure`, `withBase()` and `scripts/sim.py`. Keep every source file at or under 300 lines.

### Copy limits

- Label screens as simulated. Make no claim about panel colour, battery life or working hardware.
- Present `cydusbc` as a best guess at the board's identity, as `docs/hardware/cyd.md` does.
- The SD module is off by default, so "SD slot" describes the board, not the released firmware.

## Verification

1. **Render the missing screens first:** `.venv/bin/python scripts/sim.py --check-baseline`, then copy the three PNGs.
2. **Package locally** from the existing `.pio/build` outputs to `web/public/firmware` (gitignored). Rebuild only envs the packager reports as stale. Expect 9 boards and no X4.
3. **Independent checks, run at the same time:** the Python tests (`unittest discover -s scripts/tests`) and, in `web/`, `npm run check` and `npm test`. Run `npm run build` after packaging finishes, since it reads that output. Finish with one full `bash scripts/check.sh`.
4. **Build both site states:** with the package, and without it using a temporary copy of `web/`, so the local package is not moved.
5. **Look at it in a browser** at desktop and phone widths, in light and dark. Check keyboard selection, that each board shows the right install panel and manifest, that nothing is preselected, a subpath `BASE_PATH`, and the console.
6. **Not covered:** flashing from the site needs a real device. It stays pending in `TODO.md`.

When done, show the commit timeline and ask about pushing and opening a PR.

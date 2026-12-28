# Clock replicas

A replica is a clock face that recreates a real watch or clock.

| Folder | In the app | Design |
|---|---|---|
| [c3551](c3551/index.ts) | C-3551 | [C-3551](../../../../../../../docs/superpowers/specs/2026-12-27-c3551-face-design.md) |
| [c3299](c3299/index.ts) | World Time v1 | [World Time](../../../../../../../docs/superpowers/specs/2026-12-27-world-time-faces-design.md) |
| [c3437](c3437/index.ts) | World Time v2 | the same |

## Naming rule

Replicas never show a maker's name, logo or badge text: not in the art, not in code names, not in the app.
Use a model-style name of our own (`C-3551`, not the product's name). This lowers the trademark risk. It is
not legal clearance: a product's overall look can be protected too, so check before shipping a new one.

## Folder pattern

- `replicas/<name>/` holds one replica. `<name>` is our model-style name in lower case.
- `replicas/shared/` holds only what is brand-neutral and really used by replicas: LCD segments, the
  time row, the day row, window shapes and print, and the world map. Anything else stays in its own folder until a second replica needs the same thing.

## World map

`shared/worldmap/map.ts` draws the land and lights one time zone, chosen by its standard UTC offset in minutes.
`world.generated.ts` is built from Natural Earth data; do not edit it. To rebuild it, run
`node scripts/worldmap.mjs` in `packages/studio`; the script says what to do if Node's time zone rules are too old. Add `--svg <file>` for a layered SVG of the same map.

## How to add a replica

1. **Research and design doc.** Write `docs/superpowers/specs/<date>-<name>-face-design.md`. Record the real
   product: what each part of the display means, how the seconds or other states change, and what you
   observed in the manual or a photo. Record the decisions and what is still open.
2. **Folder.** Create `replicas/<name>/` with `index.ts` exporting `draw<Name>` as a `DrawFace`.
3. **Core row.** Add a row to `CLOCK_FACES` in `packages/core/src/model/widget.ts` with `label`, `group: "replica"`,
   `seconds`, and `world` (true if it can show other cities). The studio picks it up in the Watches choices with no other change.
4. **Clock index.** Add the face to the `faces` map in `clock/index.ts`.
5. **Test panels.** Add a line to `WIDGETS` in `packages/studio/tests/render/cases.ts` so the replica runs on
   every test panel.
6. **Look at it.** Run `SHEETS=<folder> ZOOM=2 pnpm exec vitest run tests/render/sheets.test.ts` in
   `packages/studio` and check the contact sheets for every panel size. Then `pnpm typecheck` and `pnpm test`.

A render is not hardware evidence. Record any display check in `TODO.md`.

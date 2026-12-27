# Clock replicas

A replica is a clock face that recreates a real watch or clock. The first one is
[c3551](c3551/index.ts), with its design in
[the C-3551 design doc](../../../../../../../docs/superpowers/specs/2026-12-27-c3551-face-design.md).

## Naming rule

Replicas never show a maker's name, logo or badge text: not in the art, not in code names, not in the app.
Use a model-style name of our own (`C-3551`, not the product's name). This lowers the trademark risk. It is
not legal clearance: a product's overall look can be protected too, so check before shipping a new one.

## Folder pattern

- `replicas/<name>/` holds one replica. `<name>` is our model-style name in lower case.
- `replicas/shared/` holds only what is brand-neutral and really used by replicas. Today that is the LCD
  segment drawing. Anything else stays in its own folder until a second replica needs the same thing.

## How to add a replica

1. **Research and design doc.** Write `docs/superpowers/specs/<date>-<name>-face-design.md`. Record the real
   product: what each part of the display means, how the seconds or other states change, and what you
   observed in the manual or a photo. Record the decisions and what is still open.
2. **Folder.** Create `replicas/<name>/` with `index.ts` exporting `draw<Name>` as a `DrawFace`.
3. **Core row.** Add a row to `CLOCK_FACES` in `packages/core/src/model/screen.ts` with `label`, `group: "replica"`
   and `seconds`. The studio picks it up in the Watches choices with no other change.
4. **Clock index.** Add the face to the `faces` map in `clock/index.ts`.
5. **Test panels.** Add a line to `WIDGETS` in `packages/studio/tests/render/cases.ts` so the replica runs on
   every test panel.
6. **Look at it.** Run `SHEETS=<folder> ZOOM=2 pnpm exec vitest run tests/render/sheets.test.ts` in
   `packages/studio` and check the contact sheets for every panel size. Then `pnpm typecheck` and `pnpm test`.

A render is not hardware evidence. Record any display check in `TODO.md`.

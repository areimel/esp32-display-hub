# 3D device models

`npm run models [id...]` (from `web/`) turns each `models/<id>/model.yaml` and its
mesh files into `public/models/<id>.glb`. The GLB is committed. Downloaded meshes
are cached by sha256 in `models/.cache/`, which is gitignored. Builds are
deterministic: the same inputs give a byte-identical GLB.

    npm run models stopwatch                    # build one model (no id: all)
    npm run models -- --inspect <id|file|url>   # measure a mesh

## Add a device

Works for any vendor that publishes a mesh (M5Stack, LILYGO, Waveshare, a
community model, your own CAD). No code change.

1. Get the mesh as an STL (see Formats). Either a URL (M5Stack publishes them in
   `M5_Hardware`, `Products/<code>/Structures/`) or a file you place in
   `models/<id>/`. Note its licence, author and page.
2. Copy `models/stopwatch/` to `models/<id>/` and fill in `sources` and `name`.
   Use `sha256sum` for `sha256`, or run step 3 on the URL or file first: it
   prints the sha256.
3. Measure: `npm run models -- --inspect <url|path|id>`. It prints, per file, the
   overall bounding box and every connected component (index, triangles, min, max,
   centre), largest first, capped at about 40 lines. Use it to choose:
   - `keep`: a box that drops stray or exploded copies;
   - `parts`: which component is the body, a button, a key;
   - `orient`: which source axis is the front and which is up;
   - the centre and size of the display opening for `discs` or `rects`.
   Once `models/<id>/model.yaml` exists, `--inspect <id>` shows the same numbers
   after each source's `offset`/`rotate`, which is what the rest of the yaml uses.
4. Run `npm run models <id>`. It prints triangles per part, the total before and
   after `simplify`, and the size. If kept components are not claimed by a part, the
   error lists each with its file, index, box and triangle count (source
   coordinates), so you can write the missing `parts`.
5. Check the orientation on the site's `/three-js-test` page.
6. Add a credit line for each mesh to `CREDITS.md` at the repo root.

Every key is explained in the comments of `stopwatch/model.yaml`; unknown keys are
errors reported with their path.

## Schema at a glance

`name`, `sources`, `units`, `orient {front, up}`, `keep`, `parts`, `discs?`,
`rects?`, `smooth`, `simplify {ratio, error}?`, `maxKiB?`, `compress?`, `screen {pixels, round?,
mono?}`. A key marked `?` is optional.

## Several files and local files

`sources` is a list. Each entry has `url` or `path` (exactly one; `path` is relative
to the model's folder), `sha256`, `licence`, `author`, `page`, an optional `name`
(default: file name without extension, unique) and optional `offset: [x, y, z]` and
`rotate: [rx, ry, rz]` in degrees. Rotation runs about X, then Y, then Z, then the
offset is added, in source units, before anything else. Use them to assemble
separate files (case, keyboard, screen) into one device. `keep`, `near`, and the
`center` of discs and rects use these placed coordinates.

A part picks from all files, or only one with `file: <source name>`. `pick: all`
takes every component still unclaimed (in that file), merged into one mesh. This
suits keyboards made of many tiny shells. Parts with `largest` or `near` are
assigned first, `all` last.

## Discs and rects

Generated flat shapes: one node and one material slot each, facing the display
(`front`) or away (`back`). `uv: true` maps the bounding box to 0..1 as seen from
the side the shape faces (u left to right, v bottom to top).

- `discs`: `center`, `radius`, optional `segments` (64).
- `rects`: `center`, `width` (along the output's right axis), `height` (along up),
  optional corner `radius` (0) and `segments` per corner (8).

Both lists are optional. They are exact: `simplify` never touches them. The
Stopwatch nodes are `body`, `key-a`, `key-b`, `power`, `screen`, `mask` (opaque
black under the glass), `glass` and `interior` (a dark back wall behind the
openings).

## simplify, maxKiB, compress, screen

- `simplify: {ratio, error}` welds each part and simplifies it with meshoptimizer
  (`ratio`: share of vertices to keep, above 0 up to 1; `error`: largest deviation
  as a fraction of the part's size). Creased normals are computed afterwards, so
  hard edges stay hard. Start with `ratio: 0.5, error: 0.001` and check the shape.
- `maxKiB` fails the build when the GLB is larger. Use it as a budget.
- `compress: true|false` (default `true`) quantizes the geometry (positions and UVs at
  14 bits, which is about 0.006 mm on a 100 mm part and under 0.06 px on an 800 px
  texture) and compresses it with `EXT_meshopt_compression`. Normals are octahedral
  8-bit, and hard edges stay hard because creased vertices are separate. Node and
  material names are unchanged; the viewer registers the meshopt decoder. `false`
  writes plain quantized buffers, which other tools may read more easily. The GLB is
  still deterministic.
- `screen: {pixels: [w, h], round?, mono?}` is the display in pixels. The pipeline
  only validates it; the site reads it. Match `firmware/boards/boards.yaml`.

## Formats

Only STL (binary or ASCII) is read. For STEP, OBJ or 3MF, export to STL first
(FreeCAD, Fusion, MeshLab, Blender). To read another format, add its extension
and parser to `LOADERS` in `scripts/models/mesh.ts` (`parseMesh`); the parser
returns a triangle soup, 9 floats per triangle, and nothing else changes.

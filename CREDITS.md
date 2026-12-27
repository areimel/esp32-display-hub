# Credits

Third-party material that ships in this repository or in the site built from it.
This repository's own licence is in [LICENSE](LICENSE).

## 3D models

The device models in `web/public/models/` are built from vendor meshes by the
pipeline in [web/models/README.md](web/models/README.md) (cleaned, simplified,
compressed, with generated screen planes). The models are derived works of the
files below. The licence and source of each mesh are also in its
`web/models/<id>/model.yaml`. See [docs/hardware/3d-models.md](docs/hardware/3d-models.md).

All files are from M5Stack's `M5_Hardware` repository, https://github.com/m5stack/M5_Hardware, under the MIT licence.

| Model id | Device | Source file in `M5_Hardware` |
|---|---|---|
| `stopwatch` | M5Stack StopWatch | `Products/C152_StopWatch/Structures/StopWatch.stl` |
| `sticks3` | M5Stack StickS3 | `Products/K150_StickS3/Structures/StickS3.stl` |
| `cardputer` | M5Stack Cardputer-Adv | `Products/K132-Adv_Cardputer-Adv/Structures/Cardputer-Adv.stl` |
| `papermono` | M5Stack PaperMono | `Products/C153_PaperMono/Structures/PaperMono.stl` |
| `stackchan` | M5Stack StackChan | `Products/K151_StackChan/Structures/StackChan-ServoBody.stl` |
| `stackchan` | M5Stack StackChan | `Products/K151_StackChan/Structures/StackChan-ServoSideCover.stl` |
| `stackchan` | M5Stack StackChan | `Products/K151_StackChan/Structures/StackChan-Base.stl` |
| `stackchan` | M5Stack StackChan | `Products/K151_StackChan/Structures/StackChan-BaseCover.stl` |
| `stackchan` | M5Stack StackChan | `Products/K151_StackChan/Structures/StackChan-MainBody.stl` |
| `stackchan` | M5Stack StackChan | `Products/K151_StackChan/Structures/StackChan-LightGuideBar-A.stl` |
| `stackchan` | M5Stack StackChan | `Products/K151_StackChan/Structures/StackChan-LightGuideBar-B.stl` |
| `stackchan` | M5Stack CoreS3 (display frame only) | `Products/K128_CoreS3/Structures/CoreS3.stl` |

M5Stack's licence text, from `LICENSE` in that repository:

> MIT License
>
> Copyright (c) 2021 M5Stack
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

When you add a model, add its source file, author and licence here, and check
that the licence allows redistributing a modified copy.

## Libraries

Used by the site's 3D viewer and model pipeline. Each is MIT licensed; their
licence files are in `web/node_modules/<package>/` after `npm ci`.

- [three.js](https://threejs.org/) by mrdoob and contributors: the viewer.
- [glTF-Transform](https://gltf-transform.dev/) by Don McCurdy: builds and
  writes the GLB files.
- [meshoptimizer](https://github.com/zeux/meshoptimizer) by Arseny Kapoulkine:
  simplifies the meshes and compresses the GLBs.

## Desktop app, studio and simulator

Runtime dependencies that ship in the desktop app or the studio. Licences are
as declared in each package's `package.json`; the full texts are in
`node_modules/<package>/` after `pnpm install`.

- [Electron](https://www.electronjs.org/), MIT: the desktop shell.
- [React](https://react.dev/), MIT, and [Radix UI](https://www.radix-ui.com/), MIT:
  the studio's interface.
- [Tailwind CSS](https://tailwindcss.com/), MIT, with `tw-animate-css` (MIT).
- [lucide-react](https://lucide.dev/), ISC: icons.
- [sonner](https://sonner.emilkowal.ski/), MIT: notifications.
- [clsx](https://github.com/lukeed/clsx) (MIT), [tailwind-merge](https://github.com/dcastil/tailwind-merge)
  (MIT) and [class-variance-authority](https://cva.style/) (Apache-2.0): class helpers.
- [zod](https://zod.dev/), MIT: models and validation.
- [ws](https://github.com/websockets/ws), MIT: display sockets.
- [bonjour-service](https://github.com/onlxltd/bonjour-service), MIT: mDNS discovery.
- [fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser), MIT:
  news feeds.
- [@noble/hashes](https://github.com/paulmillr/noble-hashes), MIT: pairing proofs.
- [esptool-js](https://github.com/espressif/esptool-js), Apache-2.0, by Espressif
  Systems: flashing boards over Web Serial.
- [@improv-wifi/serial-sdk](https://github.com/improv-wifi/sdk-serial-js),
  Apache-2.0: WiFi setup over USB.
- [Capacitor](https://capacitorjs.com/), MIT: the Android shell.
- Fonts: Barlow and Barlow Condensed, via `@fontsource/barlow` and
  `@fontsource/barlow-condensed`, under the SIL Open Font License 1.1.

Data from outside the app:

- Weather and place search use the [Open-Meteo](https://open-meteo.com/) API.
  Check its terms for attribution and use.
- The default news feed is the BBC World RSS feed. Its content belongs to the
  publisher.

## World map

The map on the World Time clock faces is built by `packages/studio/scripts/worldmap.mjs` from
[Natural Earth](https://www.naturalearthdata.com/) country and time zone data, which is in the public domain. The
script runs [mapshaper](https://github.com/mbloch/mapshaper) (MPL-2.0), which does not ship with the app.

## Firmware

- [M5Unified](https://github.com/m5stack/M5Unified) and
  [M5GFX](https://github.com/m5stack/M5GFX) by M5Stack: board support and the
  display library.
- [ArduinoJson](https://arduinojson.org/) by Benoit Blanchon (desk clock
  example).
- `firmware/lib/board/src/Touch_XPT2046.h` and `Panel_ILI9341.h` follow the
  upstream [LovyanGFX](https://github.com/lovyan03/LovyanGFX) code, under the
  FreeBSD licence. The file headers say so.

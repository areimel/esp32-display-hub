// Draws the app and tray icons: a small display glyph, safety orange on charcoal. No dependencies.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { crc32, deflateSync } from "node:zlib";

const CHARCOAL = [0x14, 0x13, 0x10];
const ORANGE = [0xff, 0x5b, 0x1a];
const build = join(dirname(import.meta.dirname), "build");

// Shapes on a 32x32 grid: [x, y, width, height, corner radius, colour]; later ones paint over earlier ones.
const shapes = [
  [0, 0, 32, 32, 6, CHARCOAL],
  [4, 6, 24, 17, 3, ORANGE],
  [7, 9, 18, 11, 1, CHARCOAL],
  [9, 11, 8, 4, 0, ORANGE],
  [9, 17, 14, 1, 0, ORANGE],
  [13, 23, 6, 3, 0, ORANGE],
  [10, 25, 12, 2, 1, ORANGE],
];

const inside = (px, py, [x, y, w, h, r]) => {
  if (px < x || py < y || px > x + w || py > y + h) return false;
  const dx = Math.max(x + r - px, px - (x + w - r), 0);
  const dy = Math.max(y + r - py, py - (y + h - r), 0);
  return dx * dx + dy * dy <= r * r;
};

/** RGBA pixels, each averaged from 4x4 samples for smooth edges. */
function draw(size) {
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      let hits = 0;
      for (let s = 0; s < 16; s++) {
        const px = ((x + (s % 4 + 0.5) / 4) * 32) / size;
        const py = ((y + (Math.floor(s / 4) + 0.5) / 4) * 32) / size;
        const top = shapes.findLast((shape) => inside(px, py, shape));
        if (!top) continue;
        hits++;
        top[5].forEach((c, i) => { sum[i] += c; });
      }
      pixels.set([...sum.map((c) => (hits ? Math.round(c / hits) : 0)), Math.round((hits * 255) / 16)], (y * size + x) * 4);
    }
  }
  return pixels;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size) {
  const pixels = draw(size);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.concat(Array.from({ length: size }, (_, y) => Buffer.concat([Buffer.alloc(1), pixels.subarray(y * size * 4, (y + 1) * size * 4)])));
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

mkdirSync(join(build, "icons"), { recursive: true });
for (const size of [16, 32, 48, 64, 128, 256, 512]) writeFileSync(join(build, "icons", `${size}x${size}.png`), png(size));
writeFileSync(join(build, "icon.png"), png(512));
writeFileSync(join(build, "tray.png"), png(22));
writeFileSync(join(build, "tray@2x.png"), png(44));

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { z } from "zod";
import { HANDOVER_BYTES } from "./handover.ts";
import type { FirmwareBoard } from "./types.ts";

const SECTOR = 0x1000;

/** The part of the packager's index.json used here (firmware/scripts/package_firmware.py). */
const indexSchema = z.object({
  schemaVersion: z.literal(3),
  version: z.string(),
  boards: z.array(z.object({
    id: z.string(),
    label: z.string(),
    chip: z.string(),
    parts: z.array(z.object({
      path: z.string(), offset: z.number().int().min(0), size: z.number().int().min(1), sha256: z.string().regex(/^[0-9a-f]{64}$/),
    })).min(1),
  })),
});

export interface BoardImage {
  chip: string;
  label: string;
  version: string;
  /** Flash the board must have. */
  needs: number;
  parts: { offset: number; data: Uint8Array }[];
  /** Where the board takes a WiFi network; null when it cannot. */
  handover: number | null;
}

interface Partition { type: number; subtype: number; offset: number; size: number }

/** ESP-IDF's table: 32-byte entries that start with 0xAA 0x50. */
export function partitions(table: Buffer): Partition[] {
  const found: Partition[] = [];
  for (let at = 0; at + 32 <= table.length && table.readUInt16LE(at) === 0x50aa; at += 32) {
    found.push({ type: table[at + 2]!, subtype: table[at + 3]!, offset: table.readUInt32LE(at + 4), size: table.readUInt32LE(at + 8) });
  }
  return found;
}

/** The firmware that came with the app. Everything is checked again when it is read: a damaged file must not reach a board. */
export function createFirmware(dir: string) {
  const index = async () => {
    let raw: string;
    try {
      raw = await readFile(join(dir, "index.json"), "utf8");
    } catch {
      return null;
    }
    const parsed = indexSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) throw new Error("The firmware that came with this app cannot be read.");
    return parsed.data;
  };

  return {
    async boards(): Promise<FirmwareBoard[]> {
      const found = await index();
      return found?.boards.map(({ id, label, chip }) => ({ id, label, chip, version: found.version })) ?? [];
    },
    async load(id: string): Promise<BoardImage> {
      const found = await index();
      if (!found) throw new Error("This copy of the app came without firmware.");
      const board = found.boards.find((b) => b.id === id);
      if (!board) throw new Error(`There is no firmware for "${id}".`);
      const parts = await Promise.all(board.parts.map(async ({ path, offset, size, sha256 }) => {
        const file = resolve(dir, path);
        if (!file.startsWith(resolve(dir) + sep)) throw new Error("The firmware that came with this app cannot be read.");
        const data = await readFile(file);
        if (data.length !== size || createHash("sha256").update(data).digest("hex") !== sha256) {
          throw new Error(`The firmware for ${board.label} is damaged. Install the app again.`);
        }
        return { path, offset, data };
      }));
      const table = partitions(parts.find((p) => p.path.endsWith("partitions.bin"))?.data ?? Buffer.alloc(0));
      const saved = table.find((p) => p.type === 1 && p.subtype === 2); // data, nvs
      if (!saved) throw new Error(`The firmware for ${board.label} is damaged. Install the app again.`);
      // Flash is erased by whole sectors, so a part reaches to the end of its last one.
      const touches = (from: number, size: number) => parts.some((p) => p.offset < from + size && Math.ceil((p.offset + p.data.length) / SECTOR) * SECTOR > from);
      if (touches(saved.offset, saved.size)) throw new Error("Refused: this firmware would overwrite the settings saved on the board.");
      const spare = table.find((p) => p.type === 1 && p.subtype === 0x82); // data, spiffs: nothing mounts it
      return {
        handover: spare && spare.size >= HANDOVER_BYTES && !touches(spare.offset, HANDOVER_BYTES) ? spare.offset : null,
        chip: board.chip, label: board.label, version: found.version,
        needs: Math.max(...table.map((p) => p.offset + p.size)),
        parts: parts.map(({ offset, data }) => ({ offset, data: new Uint8Array(data) })),
      };
    },
  };
}

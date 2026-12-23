/** Build-time data for the /three-js-test workbench: one record per registered device. */
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { DEVICE_IDS, deviceFor } from "../../lib/device3d/devices";
import type { DeviceLook } from "../../lib/device3d/types";
import { withBase } from "../../lib/project";
import { screenFor } from "../../lib/screens";

const WEB = process.cwd();

export interface ModelSource {
  name: string;
  author: string;
  licence: string;
  page: string;
}

export interface ModelFacts {
  /** False when models/<id>/model.yaml could not be read; the rest is then empty. */
  found: boolean;
  name: string;
  sources: ModelSource[];
  parts: string[];
  screenPixels?: [number, number];
  glbBytes?: number;
}

export interface LabDevice {
  look: DeviceLook;
  /** In firmware/boards/boards.yaml, so a real board of this firmware; else a preview-only model. */
  isBoard: boolean;
  screenUrl?: string;
  facts: ModelFacts;
}

const read = (path: string) => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
};

/** Board ids from firmware/boards/boards.yaml (beside web/). */
function boardIds(): Set<string> {
  const text = read(resolve(WEB, "../firmware/boards/boards.yaml"));
  return new Set(Object.keys((text && parse(text)) || {}));
}

function modelFacts(id: string): ModelFacts {
  const text = read(resolve(WEB, `models/${id}/model.yaml`));
  let glbBytes: number | undefined;
  try {
    glbBytes = statSync(resolve(WEB, `public/models/${id}.glb`)).size;
  } catch {}
  try {
    const y = text ? parse(text) : undefined;
    if (!y) return { found: false, name: id, sources: [], parts: [], glbBytes };
    const names = (list: unknown) => (Array.isArray(list) ? list.map((p: { name: string }) => p.name) : []);
    return {
      found: true,
      name: String(y.name ?? id),
      sources: (y.sources ?? []).map((s: Record<string, string>) => ({
        name: s.name ?? (s.url ?? s.path ?? "").split("/").pop() ?? "",
        author: s.author,
        licence: s.licence,
        page: s.page,
      })),
      parts: [...names(y.parts), ...names(y.discs), ...names(y.rects)],
      screenPixels: y.screen?.pixels,
      glbBytes,
    };
  } catch {
    return { found: false, name: id, sources: [], parts: [], glbBytes };
  }
}

export function labDevices(): LabDevice[] {
  const boards = boardIds();
  return DEVICE_IDS.map((id) => {
    const look = deviceFor(id);
    return { look, isBoard: boards.has(id), screenUrl: screenFor(id)?.src, facts: modelFacts(id) };
  });
}

/** What the page script needs per device, as JSON. URLs have the site base applied. */
export function clientData(devices: LabDevice[]) {
  return devices.map(({ look, screenUrl }) => ({
    id: look.id,
    name: look.name,
    glb: withBase(look.glb),
    aspect: look.aspect,
    screen: screenUrl ?? "",
    pixels: look.screen.pixels,
    scale: look.screen.scale,
    round: !!look.screen.round,
    label: look.label(screenUrl ? "its simulated status screen" : undefined),
    views: Object.fromEntries(Object.entries(look.views).map(([k, v]) => [k, v.note])),
  }));
}

export const kib = (bytes: number) => `${(bytes / 1024).toFixed(0)} KiB`;

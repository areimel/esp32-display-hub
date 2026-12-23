import type { HubState, Panel } from "@display-hub/core";

export interface PreviewPanel { id: string; label: string; panel: Panel }

const sample = (id: string, label: string, w: number, h: number, extra: Partial<Panel> = {}): PreviewPanel =>
  ({ id, label, panel: { w, h, round: false, mono: false, ...extra } });

export const samplePanels: PreviewPanel[] = [
  sample("cyd", "CYD", 320, 240),
  sample("sticks3", "Stick-S3", 240, 135),
  sample("nmtv", "NM-TV", 240, 240),
  sample("nerdstick", "NerdMiner Stick", 320, 170),
  sample("stopwatch", "StopWatch", 466, 466, { round: true }),
  sample("x4", "XTEINK X4", 800, 480, { mono: true }),
];

export const panelKey = (p: Panel): string => `${p.w}x${p.h}${p.round ? "r" : ""}${p.mono ? "m" : ""}`;

/** "320×240", with "round" and "black and white" where they apply. */
export const describePanel = (p: Panel): string =>
  [`${p.w}×${p.h}`, p.round && "round", p.mono && "black and white"].filter(Boolean).join(", ");

/** Paired devices' panels first, then the samples; one entry per geometry. */
export function previewPanels(state: HubState): PreviewPanel[] {
  const paired = state.library.devices.map((d) => ({ id: d.id, label: d.name, panel: d.panel }));
  const seen = new Set<string>();
  return [...paired, ...samplePanels].filter(({ panel }) => {
    const key = panelKey(panel);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

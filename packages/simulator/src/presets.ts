import type { Panel } from "@display-hub/core";

export interface Preset {
  model: string;
  panel: Panel;
  /** Buttons the board can report, touch zones and pads included. */
  buttons: number;
  battery: boolean;
}

const preset = (model: string, w: number, h: number, buttons: number, extra: { round?: boolean; mono?: boolean; battery?: boolean } = {}): Preset => ({
  model,
  panel: { w, h, round: extra.round ?? false, mono: extra.mono ?? false },
  buttons,
  battery: extra.battery ?? false,
});

/** Geometry and button counts from firmware/boards/boards.yaml. */
export const presets = {
  cyd: preset("CYD", 320, 240, 2),
  sticks3: preset("M5 Stick-S3", 240, 135, 2, { battery: true }),
  nmtv: preset("NM-TV", 240, 240, 1),
  nerdstick: preset("NerdMiner Stick", 320, 170, 2),
  stopwatch: preset("StopWatch", 466, 466, 2, { round: true, battery: true }),
  x4: preset("X4", 800, 480, 7, { mono: true, battery: true }),
} satisfies Record<string, Preset>;

export type PresetName = keyof typeof presets;

export const isPresetName = (name: string): name is PresetName => Object.hasOwn(presets, name);

/** A locally administered MAC per preset, so ids stay the same between runs. */
export const presetId = (name: PresetName): string => `02d15b0000${(Object.keys(presets).indexOf(name) + 1).toString(16).padStart(2, "0")}`;

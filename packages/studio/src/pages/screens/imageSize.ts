export const MAX_EDGE = 1024;
/** The schema's limit on an image data URL. */
export const MAX_DATA_URL = 4_000_000;

/** Scales (w, h) down so neither side passes `max`; never scales up. */
export function fitWithin(w: number, h: number, max = MAX_EDGE): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

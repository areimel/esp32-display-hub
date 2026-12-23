import type { ImageMetadata } from "astro";

/** Simulated status screens, rendered by firmware/scripts/sim.py and shared with the docs. */
const files = import.meta.glob<{ default: ImageMetadata }>(
  "../../../docs/hardware/screens/*-status.png",
  { eager: true },
);

/** The board's screen render, or undefined when none is committed. */
export function screenFor(id: string): ImageMetadata | undefined {
  return files[`../../../docs/hardware/screens/${id}-status.png`]?.default;
}

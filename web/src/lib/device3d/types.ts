import type { CameraPreset, MaterialLook, ViewName } from "./look";
import type { ScreenFeed } from "./screenFeed";

/** One device as plain data: a GLB plus how to dress and frame it. Add one in devices/<id>.ts. */
export interface DeviceLook {
  id: string;
  name: string;
  /** GLB path relative to the site base, e.g. "models/stopwatch.glb". */
  glb: string;
  /** Width over height of the viewer box. */
  aspect: number;
  /** Spoken description; `screen` says what the screen shows, when anything. */
  label(screen?: string): string;
  /** Material by GLB slot name (the material name in the file). A slot named `screen` is the unlit screen. */
  materials: Record<string, MaterialLook>;
  /** Slots drawn after the screen and without writing depth: additive or see-through glass. */
  glassSlots?: string[];
  views: Record<ViewName, CameraPreset>;
  /** The soft pool under the device: height of the floor, edge length, opacity. */
  shadow: { y: number; size: number; opacity: number };
  screen: {
    /** The firmware panel in pixels. */
    pixels: [number, number];
    /** Canvas pixels per panel pixel. */
    scale: number;
    /** 1-bit / e-ink: no smoothing when the image is minified. */
    mono?: boolean;
    /** The 2D fallback is drawn as a circle. */
    round?: boolean;
  };
}

/** What the Astro component puts in data attributes, parsed. */
export interface ViewerConfig {
  /** A device or its id in devices/index.ts. */
  device: DeviceLook | string;
  /** Final URL of the screen image; absent means a dark, switched-off panel. */
  screenUrl?: string;
  /** Final URL of the GLB (the site base applied). */
  glb: string;
  view: ViewName;
  label: string;
}

/** The viewer's public API; the test page and any page script use it. */
export interface Device3DViewer {
  readonly view: ViewName;
  /** The canvas the screen texture is made from. */
  readonly screenCanvas: HTMLCanvasElement;
  setView(view: ViewName): void;
  /** Turns the idle sway on or off. */
  setIdle(on: boolean): void;
  /** Swaps the screen's source live. The viewer owns the feed from now on and disposes it. */
  setScreen(feed: ScreenFeed): void;
  /** Called after each time the screen canvas has changed. Returns an unsubscribe function. */
  onScreen(callback: (canvas: HTMLCanvasElement) => void): () => void;
  /** Safe to call twice. */
  dispose(): void;
}

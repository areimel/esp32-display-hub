import type { Library, Panel, Settings } from "./model/library.ts";
import type { Screen } from "./model/screen.ts";
import type { FetchText, WidgetData } from "./data/types.ts";

/** One open link to a display. `onClose` fires once, for any reason. */
export interface Socket {
  send(data: string | Uint8Array): void;
  close(): void;
  onMessage: (data: string) => void;
  onClose: (reason: string) => void;
}

export interface FoundService { id: string; host: string; port: number }

export interface RenderJob { screen: Screen; panel: Panel; settings: Settings; data: WidgetData; now: number }
/** RGBA, `panel.w * panel.h * 4` bytes. */
export type RenderFrame = (job: RenderJob) => Promise<Uint8ClampedArray>;

/** What the engine needs from its platform (Electron main now, Android later). */
export interface Platform {
  loadLibrary(): Promise<unknown>; // null on first run; the engine validates
  saveLibrary(library: Library): Promise<void>;
  loadTokens(): Promise<Record<string, string>>; // device id -> token
  saveTokens(tokens: Record<string, string>): Promise<void>;
  connect(host: string, port: number): Promise<Socket>;
  /** Calls back with the current full list whenever it changes. Returns stop. */
  discover(onChange: (services: FoundService[]) => void): () => void;
  fetchText: FetchText;
  render: RenderFrame;
  now(): number;
  log(message: string): void;
}

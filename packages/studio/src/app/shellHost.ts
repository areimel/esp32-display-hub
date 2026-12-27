import type { AppearanceStore } from "./appearance";

export interface WindowState { maximized: boolean; fullscreen: boolean; focused: boolean }

/** One line of the app menu. The host names the action; the studio only shows it and runs it. */
export interface MenuEntry { id: string; label: string; shortcut?: string }

/** The three the title bar's own buttons run. Every host has them. */
export type WindowButton = "minimize" | "toggle-maximize" | "close";

/**
 * The window around the studio, when the host has one with no title bar of its own. A browser page
 * and the mobile shell have none, so they get no window buttons and no app menu.
 */
export interface ShellHost {
  /** The system draws the window buttons over the start of our bar (macOS). */
  nativeButtons: boolean;
  /** Groups of entries, shown with a line between them. */
  menu: readonly (readonly MenuEntry[])[];
  /** Runs a window button or a menu entry, by id. */
  run(id: WindowButton | (string & {})): Promise<void>;
  windowState(): Promise<WindowState>;
  onWindowState(listener: (state: WindowState) => void): () => void;
  appearance: AppearanceStore;
}

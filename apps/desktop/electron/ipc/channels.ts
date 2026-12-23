/** Names and shapes shared by main, the preloads and the renderer. No imports from Electron or Node. */
import type { CliStatus } from "../cli/index.ts";
import type { CliSettings } from "../cli/settings.ts";
import type { Progress } from "../setup/types.ts";

export const HUB_INVOKE = "hub:invoke";
export const HUB_STATE = "hub:state";
export const SETUP_CALL = "setup:call";
export const SETUP_CURRENT = "setup:current";
export const SETUP_PROGRESS = "setup:progress";
export const FRAME_READY = "frame:ready";
export const FRAME_JOB = "frame:job";
export const FRAME_DONE = "frame:done";
// The command line's own channels. Not HubApi calls: what the command line can call must not change its access.
export const CLI_STATUS = "cli:status";
export const CLI_CONFIGURE = "cli:configure";
export const CLI_COPY = "cli:copy";

export type Reply = { ok: true; value: unknown } | { ok: false; message: string };

/** The two lines Settings offers to copy. */
export type CliCommand = "setup" | "agent";
export interface CliView extends CliStatus { commands: Record<CliCommand, string> }

export interface CliBridge {
  /** A CliView, in a Reply. */
  status(): Promise<Reply>;
  /** The new CliView, in a Reply. */
  configure(settings: CliSettings): Promise<Reply>;
  /** Main puts one of its own two lines on the clipboard; the page cannot choose the text. */
  copy(command: CliCommand): Promise<Reply>;
}

/** `window.displayHub`. */
export interface Bridge {
  invoke(method: string, args: unknown[]): Promise<Reply>;
  onState(listener: (state: unknown) => void): () => void;
  /** Preparing a board over USB: a BoardSetup call, answered like `invoke`. */
  setup(method: string, args: unknown[]): Promise<Reply>;
  /** Each step of the board job that is running, whoever started it; null when it ends. Starts with the step a running job is on. */
  onSetupProgress(listener: (progress: Progress | null) => void): () => void;
  cli: CliBridge;
}

/** `window.frameHost`, in the hidden drawing page only. */
export interface FrameHost {
  onJob(listener: (id: number, job: unknown) => void): void;
  done(reply: { id: number; rgba: Uint8ClampedArray } | { id: number; error: string }): void;
  ready(): void;
}

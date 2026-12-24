import type { PageEvent, PageJob, PageReply } from "./types.ts";

export const SETUP_JOB = "setup:job";
export const SETUP_TELL = "setup:tell";
export const SETUP_DONE = "setup:done";

/** `window.setupHost`, in the hidden setup page only. */
export interface SetupHost {
  onJob(listener: (job: PageJob) => void): void;
  /** Resolves once main has dealt with it; rejects when a backup could not be saved. */
  tell(event: PageEvent): Promise<void>;
  done(reply: PageReply): Promise<void>;
}

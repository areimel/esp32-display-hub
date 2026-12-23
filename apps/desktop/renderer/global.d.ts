import type { Bridge, FrameHost } from "../electron/ipc/channels.ts";

declare global {
  interface Window {
    displayHub: Bridge;
    frameHost: FrameHost;
  }
}

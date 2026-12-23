import type { Bridge, FrameHost } from "../electron/ipc/channels.ts";
import type { SetupHost } from "../electron/setup/channels.ts";

declare global {
  interface Window {
    displayHub: Bridge;
    frameHost: FrameHost;
    /** In the hidden setup page only, with the function main calls to give that page a port. */
    setupHost: SetupHost;
    requestSetupPort: () => Promise<boolean>;
  }
}

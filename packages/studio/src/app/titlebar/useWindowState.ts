import { useEffect, useState } from "react";
import type { ShellHost, WindowState } from "@/app/shellHost";

const UNKNOWN: WindowState = { maximized: false, fullscreen: false, focused: true };

/** The window's state: read once, then pushed. A push that beats the read is newer, so it wins. */
export function useWindowState(shell: ShellHost | undefined): WindowState {
  const [state, setState] = useState(UNKNOWN);
  useEffect(() => {
    if (!shell) return;
    let live = true;
    let pushed = false;
    const stop = shell.onWindowState((next) => {
      pushed = true;
      if (live) setState(next);
    });
    shell.windowState().then((first) => { if (live && !pushed) setState(first); }, () => undefined);
    return () => { live = false; stop(); };
  }, [shell]);
  return state;
}

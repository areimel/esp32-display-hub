import { SystemBars, SystemBarsStyle } from "@capacitor/core";

/** Keeps the phone's status and navigation icons readable: the studio marks its dark theme on the root element. */
export function followTheme(): void {
  const root = document.documentElement;
  const apply = () => {
    const style = root.classList.contains("dark") ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
    SystemBars.setStyle({ style }).catch(() => undefined); // a browser has no system bars
  };
  new MutationObserver(apply).observe(root, { attributeFilter: ["class"] });
  apply();
}

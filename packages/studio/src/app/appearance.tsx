import { createContext, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { messageOf } from "@/app/hub";

/** How the app itself looks. Not a screen's own theme, which is part of the screen. */
export const appearanceModes = ["system", "light", "dark"] as const;
export type AppearanceMode = (typeof appearanceModes)[number];
export const DEFAULT_MODE: AppearanceMode = "dark";
export const modeLabels: Record<AppearanceMode, string> = { system: "System", light: "Light", dark: "Dark" };

export const isAppearanceMode = (value: unknown): value is AppearanceMode => appearanceModes.some((mode) => mode === value);

/** Where the choice is kept. `initial` is null when it has to be loaded first. */
export interface AppearanceStore {
  initial: AppearanceMode | null;
  load(): Promise<AppearanceMode>;
  save(mode: AppearanceMode): Promise<void>;
}

/** Until the choice is known the system's answer is used: the desktop app has already set that to match. */
export const resolveTheme = (mode: AppearanceMode | null, systemDark: boolean): "light" | "dark" =>
  mode === "light" || mode === "dark" ? mode : systemDark ? "dark" : "light";

const KEY = "display-hub-appearance";

/** For a host with nowhere better: the browser's own storage. */
export function createBrowserAppearance(): AppearanceStore {
  const read = (): AppearanceMode => {
    try {
      const saved = window.localStorage.getItem(KEY);
      return isAppearanceMode(saved) ? saved : DEFAULT_MODE;
    } catch {
      return DEFAULT_MODE; // storage can be blocked
    }
  };
  return {
    initial: read(),
    load: () => Promise.resolve(read()),
    save: async (mode) => window.localStorage.setItem(KEY, mode),
  };
}

const DARK = "(prefers-color-scheme: dark)";
const subscribe = (changed: () => void) => {
  const query = window.matchMedia(DARK);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};
const systemIsDark = () => window.matchMedia(DARK).matches;

interface Appearance { mode: AppearanceMode | null; theme: "light" | "dark"; choose: (mode: AppearanceMode) => void }
const AppearanceContext = createContext<Appearance | null>(null);

/** Keeps the page in the chosen theme. Dialogs and menus are portalled to the body, so the class sits on the root element. */
export function AppearanceProvider({ store, children }: { store: AppearanceStore; children: ReactNode }) {
  const [mode, setMode] = useState(store.initial);
  const theme = resolveTheme(mode, useSyncExternalStore(subscribe, systemIsDark));

  useEffect(() => {
    let live = true;
    // A choice made while this loads wins.
    store.load().then((saved) => { if (live) setMode((now) => now ?? saved); }, () => undefined);
    return () => { live = false; };
  }, [store]);
  useLayoutEffect(() => { document.documentElement.classList.toggle("dark", theme === "dark"); }, [theme]);

  const choose = useCallback((next: AppearanceMode) => {
    setMode(next);
    store.save(next).catch((error: unknown) => toast.error(messageOf(error)));
  }, [store]);
  const value = useMemo(() => ({ mode, theme, choose }), [mode, theme, choose]);
  return <AppearanceContext value={value}>{children}</AppearanceContext>;
}

export function useAppearance(): Appearance {
  const appearance = useContext(AppearanceContext);
  if (!appearance) throw new Error("useAppearance needs an AppearanceProvider above it");
  return appearance;
}

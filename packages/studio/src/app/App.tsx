import { type ReactNode, useEffect, useState } from "react";
import type { Device, FoundDevice, HubApi } from "@display-hub/core";
import { AppearanceProvider, createBrowserAppearance } from "@/app/appearance";
import { HubGate, HubProvider } from "@/app/hub";
import { Nav, navigate, pageFromHash, type PageId } from "@/app/nav";
import { PageBoundary } from "@/app/PageBoundary";
import type { ShellHost } from "@/app/shellHost";
import { TitleBar } from "@/app/titlebar/TitleBar";
import { AddDevicePage } from "@/pages/add/AddDevicePage";
import { DevicesPage } from "@/pages/devices/DevicesPage";
import { PlaylistsPage } from "@/pages/playlists/PlaylistsPage";
import { SettingsPage } from "@/pages/settings/SettingsPage";
import { DiscardDialog } from "@/pages/widgets/DiscardDialog";
import { WidgetsPage } from "@/pages/widgets/WidgetsPage";
import { Toaster } from "@/ui/sonner";
import { TooltipProvider } from "@/ui/tooltip";

/** What the Add Device page gives board setup, so a board that has just joined can be paired in place. */
export interface PairHelp {
  found: FoundDevice[];
  /** The displays paired so far; one of them leaves `found`. */
  paired: Device[];
  pair(target: { host: string; port: number; label: string }): void;
  showDevices(): void;
}

/** Things only the app behind the studio can offer. */
export interface AppExtras {
  boardSetup?: (help: PairHelp) => ReactNode;
  /** Rows added after the settings every host has. */
  settings?: ReactNode;
}

/** The current page, kept in the address so reload and back work. */
function usePage(): [PageId, (page: PageId) => void] {
  const [page, setPage] = useState(() => pageFromHash(window.location.hash));
  useEffect(() => {
    const onHash = () => setPage(pageFromHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return [page, (next) => { navigate(next); setPage(next); }];
}

// Clears the title bar, which toasts would otherwise cover.
const BELOW_BAR = { top: 56 };

export function App({ api, extras, shell }: { api: HubApi; extras?: AppExtras; shell?: ShellHost }) {
  const [page, setPage] = usePage();
  const [appearance] = useState(() => shell?.appearance ?? createBrowserAppearance());

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <AppearanceProvider store={appearance}>
        <TooltipProvider>
          <HubProvider api={api}>
            <TitleBar shell={shell} page={page} onNavigate={setPage} />
            <div className="min-h-0 flex-1">
              <HubGate>
                <div className="flex h-full flex-col-reverse sm:flex-row">
                  <Nav current={page} onSelect={setPage} />
                  {/* Relative, so hidden text placed inside scrolls here and not the whole window. */}
                  <main className="relative min-h-0 min-w-0 flex-1 overflow-y-auto">
                    <PageBoundary key={page}>
                      {page === "devices" && <DevicesPage />}
                      {page === "add" && <AddDevicePage boardSetup={extras?.boardSetup} />}
                      {page === "widgets" && <WidgetsPage />}
                      {page === "playlists" && <PlaylistsPage />}
                      {page === "settings" && <SettingsPage extraRows={extras?.settings} />}
                    </PageBoundary>
                  </main>
                </div>
                <DiscardDialog />
              </HubGate>
            </div>
          </HubProvider>
          {/* Without a shell there is no bar at phone widths, so the usual offset stays there. */}
          <Toaster position="top-center" offset={BELOW_BAR} mobileOffset={shell ? BELOW_BAR : undefined} />
        </TooltipProvider>
      </AppearanceProvider>
    </div>
  );
}

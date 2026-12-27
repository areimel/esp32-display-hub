import { type ReactNode, useEffect, useState } from "react";
import type { HubApi } from "@display-hub/core";
import { AppearanceProvider, createBrowserAppearance } from "@/app/appearance";
import { Nav, pageFromHash, type PageId } from "@/app/nav";
import { HubProvider } from "@/app/hub";
import { DevicesPage } from "@/pages/devices/DevicesPage";
import { PlaylistsPage } from "@/pages/playlists/PlaylistsPage";
import { ScreensPage } from "@/pages/screens/ScreensPage";
import { SettingsPage } from "@/pages/settings/SettingsPage";
import { Toaster } from "@/ui/sonner";
import { TooltipProvider } from "@/ui/tooltip";

/** Things only the app behind the studio can offer. */
export interface AppExtras {
  wifiSetup?: ReactNode;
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
  return [page, (next) => { window.location.hash = next; setPage(next); }];
}

export function App({ api, extras }: { api: HubApi; extras?: AppExtras }) {
  const [page, setPage] = usePage();
  const [appearance] = useState(createBrowserAppearance);

  return (
    <div className="h-dvh bg-background text-foreground">
      <AppearanceProvider store={appearance}><TooltipProvider>
        <HubProvider api={api}>
          <div className="flex h-full flex-col-reverse sm:flex-row">
            <Nav current={page} onSelect={setPage} />
            <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
              {page === "devices" && <DevicesPage wifiSetup={extras?.wifiSetup} />}
              {page === "screens" && <ScreensPage />}
              {page === "playlists" && <PlaylistsPage />}
              {page === "settings" && <SettingsPage extraRows={extras?.settings} />}
            </main>
          </div>
        </HubProvider>
        <Toaster position="top-center" />
      </TooltipProvider></AppearanceProvider>
    </div>
  );
}

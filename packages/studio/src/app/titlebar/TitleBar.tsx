import { Settings } from "lucide-react";
import type { PageId } from "@/app/nav";
import type { ShellHost } from "@/app/shellHost";
import { AppearanceMenu } from "@/app/titlebar/AppearanceMenu";
import { AppMenu } from "@/app/titlebar/AppMenu";
import { BarButton } from "@/app/titlebar/BarButton";
import { DisplayStatus } from "@/app/titlebar/DisplayStatus";
import { useWindowState } from "@/app/titlebar/useWindowState";
import { WindowControls } from "@/app/titlebar/WindowControls";
import { cn } from "@/lib/utils";

interface Props { shell?: ShellHost; page: PageId; onNavigate: (page: PageId) => void }

/** The bar across the top, and the window's title bar when there is a shell. */
export function TitleBar({ shell, page, onNavigate }: Props) {
  const state = useWindowState(shell);
  return (
    <header
      className={cn(
        "titlebar h-11 shrink-0 items-stretch justify-between gap-2 border-b bg-card pl-4 select-none",
        // With a shell it shows at every width: zoom can reach phone widths, and it holds the close button.
        shell ? "flex" : "hidden pr-2 sm:flex",
        shell?.nativeButtons && "pl-[78px] pr-2",
      )}
    >
      <span className={cn("min-w-0 self-center truncate font-display text-lg font-semibold max-[359px]:invisible", !state.focused && "text-muted-foreground")}>Display Hub</span>
      <div className="flex shrink-0 items-center gap-1">
        <DisplayStatus onOpen={() => onNavigate("devices")} />
        <AppearanceMenu />
        {shell && <AppMenu shell={shell} />}
        <BarButton label="Settings" aria-current={page === "settings" ? "page" : undefined} onClick={() => onNavigate("settings")}>
          <Settings aria-hidden />
        </BarButton>
        {shell && <WindowControls shell={shell} state={state} />}
      </div>
    </header>
  );
}

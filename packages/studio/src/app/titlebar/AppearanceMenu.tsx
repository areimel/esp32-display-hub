import { Monitor, Moon, Sun } from "lucide-react";
import { appearanceModes, isAppearanceMode, modeLabels, useAppearance } from "@/app/appearance";
import { BarButton } from "@/app/titlebar/BarButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/ui/dropdown-menu";

const icons = { system: Monitor, light: Sun, dark: Moon };

export function AppearanceMenu() {
  const { mode, choose } = useAppearance();
  const Icon = icons[mode ?? "system"];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <BarButton label="Appearance"><Icon aria-hidden /></BarButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="motion-reduce:animate-none">
        <DropdownMenuRadioGroup value={mode ?? ""} onValueChange={(next) => { if (isAppearanceMode(next)) choose(next); }}>
          {appearanceModes.map((each) => <DropdownMenuRadioItem key={each} value={each}>{modeLabels[each]}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

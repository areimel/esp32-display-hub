import { themeIds, type ThemeId } from "@display-hub/core";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import { cn } from "@/lib/utils";

const NAMES: Record<ThemeId, string> = { dark: "Dark", light: "Light" };

/** Dark or light, as joined buttons. Arrow keys move between them. */
export function ThemeToggle({ value, onChange, label, className }:
  { value: ThemeId; onChange: (theme: ThemeId) => void; label: string; className?: string }) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-label={label}
      value={value}
      onValueChange={(next) => { if (next) onChange(next as ThemeId); }}
      className={cn(className)}
    >
      {themeIds.map((id) => (
        <ToggleGroupItem key={id} value={id} className="flex-1 px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
          {NAMES[id]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

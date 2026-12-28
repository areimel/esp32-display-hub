import { themeIds, type ThemeId } from "@display-hub/core";
import { cn } from "@/lib/utils";
import { Segmented } from "./Segmented";

const NAMES: Record<ThemeId, string> = { dark: "Dark", light: "Light" };
const CHOICES = themeIds.map((id) => ({ value: id, label: NAMES[id] }));

/** Dark or light. */
export function ThemeToggle({ value, onChange, label, className }:
  { value: ThemeId; onChange: (theme: ThemeId) => void; label: string; className?: string }) {
  return <Segmented label={label} value={value} choices={CHOICES} onChange={onChange} className={cn("w-fit", className)} />;
}

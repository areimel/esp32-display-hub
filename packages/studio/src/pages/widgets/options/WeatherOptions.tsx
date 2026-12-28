import { Segmented } from "@/components/Segmented";
import type { OptionsProps } from "./types";

export function WeatherOptions({ widget, onChange }: OptionsProps<"weather">) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">Detail</p>
      <Segmented
        label="Weather detail"
        value={widget.detail}
        choices={[{ value: "simple", label: "Simple" }, { value: "full", label: "Full" }]}
        onChange={(detail) => onChange({ ...widget, detail })}
      />
      <p className="text-sm text-muted-foreground">The place is set in Settings.</p>
    </div>
  );
}

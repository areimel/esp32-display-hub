import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";

/** A pair of options where one is always on. */
export function Choice({ label, value, options, onChange, disabled }:
  { label: string; value: string; options: [string, string][]; onChange: (value: string) => void; disabled?: boolean }) {
  return (
    <ToggleGroup type="single" variant="outline" aria-label={label} disabled={disabled} value={value} onValueChange={(v) => v && onChange(v)}>
      {options.map(([id, text]) => (
        <ToggleGroupItem key={id} value={id} className="px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
          {text}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

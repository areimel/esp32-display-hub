import type { ReactNode } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import { cn } from "@/lib/utils";

export interface Choice<T extends string> { value: T; label: ReactNode; name?: string }

/** One choice out of a few, as joined buttons. Arrow keys move between them. */
export function Segmented<T extends string>({ label, value, choices, onChange, className }:
  { label: string; value: T; choices: readonly Choice<T>[]; onChange: (value: T) => void; className?: string }) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-label={label}
      value={value}
      onValueChange={(next) => { if (next) onChange(next as T); }}
      className={cn("w-full", className)}
    >
      {choices.map((choice) => (
        <ToggleGroupItem
          key={choice.value}
          value={choice.value}
          aria-label={choice.name}
          className="flex-1 px-2 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
        >
          {choice.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

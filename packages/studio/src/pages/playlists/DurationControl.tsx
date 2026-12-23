import { useEffect, useState } from "react";
import { formatDuration, parseDuration, PRESET_SECONDS, splitDuration, type DurationUnit } from "@display-hub/core";
import { Input } from "@/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";

/** How long one screen stays up: a few ready-made times, or any other from 5 seconds. */
export function DurationControl({ seconds, label, onChange }: { seconds: number; label: string; onChange: (seconds: number) => void }) {
  const preset = (PRESET_SECONDS as readonly number[]).includes(seconds);
  const [custom, setCustom] = useState(!preset);
  const [text, setText] = useState("");
  const [unit, setUnit] = useState<DurationUnit>("seconds");
  useEffect(() => {
    const split = splitDuration(seconds);
    setText(String(split.value));
    setUnit(split.unit);
  }, [seconds]);

  const commit = (nextUnit = unit) => {
    const next = parseDuration(text, nextUnit);
    if (next === null) setText(String(splitDuration(seconds).value));
    else {
      const split = splitDuration(next);
      setText(String(split.value));
      setUnit(split.unit);
      if (next !== seconds) onChange(next);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Select
        value={custom ? "custom" : String(seconds)}
        onValueChange={(value) => {
          setCustom(value === "custom");
          if (value !== "custom") onChange(Number(value));
        }}
      >
        <SelectTrigger size="sm" aria-label={`Time on screen for ${label}`} className="w-28 max-sm:w-[5.75rem] max-sm:px-2"><SelectValue /></SelectTrigger>
        <SelectContent>
          {PRESET_SECONDS.map((s) => <SelectItem key={s} value={String(s)}>{formatDuration(s)}</SelectItem>)}
          <SelectItem value="custom">Custom</SelectItem>
        </SelectContent>
      </Select>
      {custom && (
        <>
          <Input type="number" min={unit === "seconds" ? 5 : 1} aria-label={`Custom time for ${label}, at least 5 seconds`}
            className="h-8 w-16 shrink-0 px-2 max-sm:w-12" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => commit()}
            onKeyDown={(e) => { if (e.key === "Enter") commit(); }} />
          <Select value={unit} onValueChange={(value) => { setUnit(value as DurationUnit); commit(value as DurationUnit); }}>
            <SelectTrigger size="sm" aria-label={`Unit of time for ${label}`} className="w-20 max-sm:w-[4.25rem] max-sm:px-2"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="seconds">sec</SelectItem>
              <SelectItem value="minutes">min</SelectItem>
            </SelectContent>
          </Select>
        </>
      )}
    </div>
  );
}

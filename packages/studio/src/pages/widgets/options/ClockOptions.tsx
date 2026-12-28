import { cityCodes, CLOCK_FACES, clockFaces, WORLD_CITIES, type CitySlot, type ClockFace } from "@display-hub/core";
import { NativeSelect } from "@/ui/native-select";
import { Switch } from "@/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import { Field } from "./Field";
import type { OptionsProps } from "./types";

const facesIn = (group: "basic" | "replica") => clockFaces.filter((face) => CLOCK_FACES[face].group === group);

/** Every face in one grid, so that it reads as one setting. */
function FaceGrid({ value, onChange }: { value: ClockFace; onChange: (face: ClockFace) => void }) {
  const items = (group: "basic" | "replica") => facesIn(group).map((face) => (
    <ToggleGroupItem key={face} value={face} className="w-full data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
      {CLOCK_FACES[face].label}
    </ToggleGroupItem>
  ));
  return (
    <ToggleGroup type="single" variant="outline" size="sm" spacing={1.5} aria-label="Face" value={value}
      onValueChange={(next) => { if (next) onChange(next as ClockFace); }} className="grid w-full grid-cols-2">
      {items("basic")}
      <p className="col-span-full pt-1.5 text-xs font-medium text-muted-foreground">Watches</p>
      {items("replica")}
    </ToggleGroup>
  );
}

const cities = cityCodes
  .map((code) => ({ code, label: `${WORLD_CITIES[code].name} (${code})` }))
  .sort((a, b) => a.label.localeCompare(b.label));

/** The switch between home time and the cities, and the cities themselves. */
function WorldTimeOptions({ widget, onChange }: Pick<OptionsProps<"clock">, "widget" | "onChange">) {
  const noCity = [widget.city1, widget.city2, widget.city3].every((slot) => slot === "off");
  return (
    <>
      <Field label="World time">
        {(ids) => <Switch {...ids} checked={widget.worldTime} onCheckedChange={(worldTime) => onChange({ ...widget, worldTime })} />}
      </Field>
      {widget.worldTime && (
        <>
          <p className="text-sm text-muted-foreground">
            {noCity ? "Choose a city. Until then the clock shows home time." : "Shows each city for 10 seconds in turn, or a minute on e-ink."}
          </p>
          {(["city1", "city2", "city3"] as const).map((slot, i) => (
            <Field key={slot} label={`City ${i + 1}`}>
              {(ids) => (
                <NativeSelect {...ids} value={widget[slot]} onChange={(e) => onChange({ ...widget, [slot]: e.target.value as CitySlot })}>
                  <option value="off">Off</option>
                  {cities.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                </NativeSelect>
              )}
            </Field>
          ))}
        </>
      )}
    </>
  );
}

export function ClockOptions({ widget, onChange }: OptionsProps<"clock">) {
  return (
    <>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Face</p>
        <FaceGrid value={widget.face} onChange={(face) => onChange({ ...widget, face })} />
      </div>
      <Field label="Show the date">
        {(ids) => <Switch {...ids} checked={widget.showDate} onCheckedChange={(showDate) => onChange({ ...widget, showDate })} />}
      </Field>
      {CLOCK_FACES[widget.face].world && <WorldTimeOptions widget={widget} onChange={onChange} />}
    </>
  );
}

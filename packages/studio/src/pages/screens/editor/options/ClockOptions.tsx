import { cityCodes, CLOCK_FACES, clockFaces, WORLD_CITIES, type CitySlot, type ClockFace } from "@display-hub/core";
import { NativeSelect } from "@/ui/native-select";
import { Switch } from "@/ui/switch";
import { Segmented, type Choice } from "../../Segmented";
import { Field } from "./Field";
import type { OptionsProps } from "./types";

const choicesIn = (group: "basic" | "replica"): Choice<ClockFace>[] =>
  clockFaces.filter((value) => CLOCK_FACES[value].group === group).map((value) => ({ value, label: CLOCK_FACES[value].label }));

const basic = choicesIn("basic");
const replicas = choicesIn("replica");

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
  const choose = (face: ClockFace) => onChange({ ...widget, face });
  return (
    <>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Face</p>
        <Segmented label="Clock face" value={widget.face} choices={basic} onChange={choose} />
      </div>
      {replicas.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Watches</p>
          <Segmented label="Watches" value={widget.face} choices={replicas} onChange={choose} />
        </div>
      )}
      <Field label="Show the date">
        {(ids) => <Switch {...ids} checked={widget.showDate} onCheckedChange={(showDate) => onChange({ ...widget, showDate })} />}
      </Field>
      {CLOCK_FACES[widget.face].world && <WorldTimeOptions widget={widget} onChange={onChange} />}
    </>
  );
}

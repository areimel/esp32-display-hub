import { CLOCK_FACES, clockFaces, type ClockFace } from "@display-hub/core";
import { Switch } from "@/ui/switch";
import { Segmented, type Choice } from "../../Segmented";
import { Field } from "./Field";
import type { OptionsProps } from "./types";

const choicesIn = (group: "basic" | "replica"): Choice<ClockFace>[] =>
  clockFaces.filter((value) => CLOCK_FACES[value].group === group).map((value) => ({ value, label: CLOCK_FACES[value].label }));

const basic = choicesIn("basic");
const replicas = choicesIn("replica");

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
    </>
  );
}

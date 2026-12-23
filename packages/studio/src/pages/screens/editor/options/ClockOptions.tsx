import { clockFaces, type ClockFace } from "@display-hub/core";
import { Switch } from "@/ui/switch";
import { Segmented } from "../../Segmented";
import { Field } from "./Field";
import type { OptionsProps } from "./types";

const faces: Record<ClockFace, string> = { digital: "Digital", analog: "Analog", binary: "Binary", word: "Words" };

export function ClockOptions({ widget, onChange }: OptionsProps<"clock">) {
  return (
    <>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Face</p>
        <Segmented
          label="Clock face"
          value={widget.face}
          choices={clockFaces.map((value) => ({ value, label: faces[value] }))}
          onChange={(face) => onChange({ ...widget, face })}
        />
      </div>
      <Field label="Show the date">
        {(ids) => <Switch {...ids} checked={widget.showDate} onCheckedChange={(showDate) => onChange({ ...widget, showDate })} />}
      </Field>
    </>
  );
}

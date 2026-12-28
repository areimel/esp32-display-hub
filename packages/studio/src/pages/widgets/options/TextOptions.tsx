import { AlignCenter, AlignLeft, AlignRight } from "lucide-react";
import { Textarea } from "@/ui/textarea";
import { Segmented } from "@/components/Segmented";
import { Field } from "./Field";
import type { OptionsProps } from "./types";

export function TextOptions({ widget, onChange, problems }: OptionsProps<"text">) {
  return (
    <>
      <Field label="Text" problem={problems.text}>
        {(ids) => <Textarea {...ids} rows={3} maxLength={500} value={widget.text} onChange={(e) => onChange({ ...widget, text: e.target.value })} />}
      </Field>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Alignment</p>
        <Segmented
          label="Text alignment"
          value={widget.align}
          choices={[
            { value: "left", name: "Left", label: <AlignLeft aria-hidden /> },
            { value: "center", name: "Center", label: <AlignCenter aria-hidden /> },
            { value: "right", name: "Right", label: <AlignRight aria-hidden /> },
          ]}
          onChange={(align) => onChange({ ...widget, align })}
        />
      </div>
    </>
  );
}

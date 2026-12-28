import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/ui/button";
import { Segmented } from "@/components/Segmented";
import { pictureToDataUrl } from "../downscale";
import type { OptionsProps } from "./types";

export function ImageOptions({ widget, onChange, problems }: OptionsProps<"image">) {
  const input = useRef<HTMLInputElement>(null);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  // Reading takes a moment: write to the draft as it is then, and nowhere if the editor has gone.
  const latest = useRef<{ widget: typeof widget; onChange: typeof onChange } | null>(null);
  useEffect(() => {
    latest.current = { widget, onChange };
    return () => {
      latest.current = null;
    };
  });

  const load = async (file: File) => {
    setBusy(true);
    setFailure("");
    try {
      const src = await pictureToDataUrl(file);
      latest.current?.onChange({ ...latest.current.widget, src });
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "That picture could not be read.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="space-y-2">
        <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Picture file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void load(file);
          }} />
        {widget.src && <img src={widget.src} alt="Chosen picture" className="max-h-28 rounded-sm border" />}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            <Upload aria-hidden />{busy ? "Reading picture" : widget.src ? "Replace picture" : "Choose picture"}
          </Button>
          {widget.src && <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...widget, src: "" })}>Remove picture</Button>}
        </div>
        {(failure || problems.src) && <p role="alert" className="text-sm text-destructive">{failure || problems.src}</p>}
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Fit</p>
        <Segmented label="Picture fit" value={widget.fit}
          choices={[{ value: "cover", label: "Fill the space" }, { value: "contain", label: "Show all of it" }]}
          onChange={(fit) => onChange({ ...widget, fit })} />
      </div>
    </>
  );
}

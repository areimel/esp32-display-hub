import type { Show } from "@display-hub/core";
import { useHub } from "@/app/hub";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/ui/select";

const NONE = "none";
const keyOf = (show: Show): string => (show ? `${show.kind}:${show.id}` : NONE);

/** Picks what a display shows: nothing, a playlist, or one widget. */
export function ShowingSelect({ value, onChange, label, id, className }:
  { value: Show; onChange: (show: Show) => void; label: string; id?: string; className?: string }) {
  const { state } = useHub();
  const { playlists, widgets } = state.library;
  const theme = value?.kind === "widget" ? value.theme : "dark";

  const choose = (key: string) => {
    if (key === NONE) return onChange(null);
    const split = key.indexOf(":");
    const target = key.slice(split + 1);
    onChange(key.slice(0, split) === "playlist" ? { kind: "playlist", id: target } : { kind: "widget", id: target, theme });
  };

  return (
    <Select value={keyOf(value)} onValueChange={choose}>
      <SelectTrigger id={id} aria-label={label} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Nothing</SelectItem>
        {([["playlist", "Playlists", playlists], ["widget", "Widgets", widgets]] as const).map(([kind, heading, items]) =>
          items.length > 0 && (
            <SelectGroup key={kind}>
              <SelectLabel>{heading}</SelectLabel>
              {items.map((item) => <SelectItem key={item.id} value={`${kind}:${item.id}`}>{item.name}</SelectItem>)}
            </SelectGroup>
          ))}
      </SelectContent>
    </Select>
  );
}

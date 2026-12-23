import { useHub } from "@/app/hub";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";

const NONE = "__none";

/** Picks one of the library's playlists, or none. */
export function PlaylistSelect({ value, onChange, id, label, className }:
  { value: string | null; onChange: (id: string | null) => void; id?: string; label?: string; className?: string }) {
  const { state } = useHub();
  return (
    <Select value={value ?? NONE} onValueChange={(next) => onChange(next === NONE ? null : next)}>
      <SelectTrigger id={id} aria-label={label} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>No playlist</SelectItem>
        {state.library.playlists.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

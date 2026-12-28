import { type FormEvent, useState } from "react";
import type { Device } from "@display-hub/core";
import { useAction, useHub } from "@/app/hub";
import { useNow } from "@/app/useNow";
import { PlaylistSelect } from "@/components/PlaylistSelect";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { DialogFooter } from "@/ui/dialog";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";

export const countdown = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Six boxes drawn under one real input, so typing, pasting and screen readers just work. */
function CodeInput({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled: boolean }) {
  return (
    <div className="group relative mx-auto flex gap-2">
      {Array.from({ length: 6 }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className={cn("flex h-16 w-11 items-center justify-center rounded-md border border-input bg-card font-display text-4xl font-semibold tabular-nums dark:bg-black",
            i === 3 && "ml-3",
            // The box the next digit lands in.
            i === Math.min(value.length, 5) && "group-focus-within:border-2 group-focus-within:border-ring")}
        >
          {value[i]}
        </span>
      ))}
      <input
        aria-label="6-digit code shown on the display"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={6}
        value={value}
        readOnly={disabled}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className="absolute inset-0 cursor-text opacity-0"
      />
    </div>
  );
}

export function CodeStep({ deadline, error, busy, onSubmit, onRestart, onCancel }: {
  deadline: number; error: string | null; busy: boolean;
  onSubmit: (code: string) => void; onRestart: () => void; onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const left = Math.max(0, Math.ceil((deadline - useNow(1000)) / 1000));
  const change = (next: string) => {
    setCode(next);
    if (next.length === 6 && next !== code) onSubmit(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (code.length === 6) onSubmit(code);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <CodeInput value={code} onChange={change} disabled={busy || left === 0} />
      <p className="min-h-10 text-center text-sm">
        {left === 0
          ? <span className="text-destructive">The code expired.</span>
          : error
            ? <span role="alert" className="text-destructive">{error}</span>
            : <span className="text-muted-foreground">The code stays valid for <span className="tabular-nums">{countdown(left)}</span>.</span>}
      </p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        {left === 0
          ? <Button type="button" onClick={onRestart}>Show a new code</Button>
          : <Button type="submit" disabled={busy || code.length < 6}>{busy ? "Checking" : "Pair"}</Button>}
      </DialogFooter>
    </form>
  );
}

export function DetailsStep({ device, onSaved }: { device: Device; onSaved: (name: string) => void }) {
  const { api, state } = useHub();
  const run = useAction();
  const [name, setName] = useState(device.name);
  const [playlistId, setPlaylistId] = useState(device.playlistId ?? state.library.playlists[0]?.id ?? null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => api.updateDevice(device.id, { name: name.trim(), playlistId }))) onSaved(name.trim());
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="pair-name">Name</Label>
        <Input id="pair-name" value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="pair-playlist">Playlist</Label>
        <PlaylistSelect id="pair-playlist" value={playlistId} onChange={setPlaylistId} className="w-full" />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={!name.trim()}>Save</Button>
      </DialogFooter>
    </form>
  );
}

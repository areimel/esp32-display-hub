import { type FormEvent, useState } from "react";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { DEFAULT_PORT_TEXT, parseTarget } from "./address";

export function AddByAddress({ onPair }: { onPair: (target: { host: string; port: number; label: string }) => void }) {
  const [host, setHost] = useState("");
  const [port, setPort] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const target = parseTarget(host, port);
    if ("error" in target) return setError(target.error);
    setError(null);
    onPair({ ...target, label: `The display at ${target.host}` });
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Label htmlFor="add-host">Address</Label>
          <Input id="add-host" value={host} placeholder="192.168.1.50" autoCapitalize="none" spellCheck={false} onChange={(e) => setHost(e.target.value)} />
        </div>
        <div className="flex w-24 flex-col gap-1.5">
          <Label htmlFor="add-port">Port</Label>
          <Input id="add-port" value={port} placeholder={DEFAULT_PORT_TEXT} inputMode="numeric" onChange={(e) => setPort(e.target.value)} />
        </div>
        <Button type="submit" variant="outline">Pair</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}

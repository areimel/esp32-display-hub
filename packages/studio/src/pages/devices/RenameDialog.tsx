import { type FormEvent, useState } from "react";
import type { Device } from "@display-hub/core";
import { useAction, useHub } from "@/app/hub";
import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/ui/dialog";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";

export function RenameDialog({ device, onClose }: { device: Device; onClose: () => void }) {
  const { api } = useHub();
  const run = useAction();
  const [name, setName] = useState(device.name);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => api.updateDevice(device.id, { name: name.trim() }), "Renamed")) onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Rename display</DialogTitle>
          <DialogDescription>A short name such as where it sits.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="rename">Name</Label>
            <Input id="rename" value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!name.trim()}>Rename</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

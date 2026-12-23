import { useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/ui/button";
import { Hint, Option, Picker, Problem } from "./fields.tsx";
import { install, toPorts, update, type Flow } from "./store.ts";

export function InstallStep({ flow }: { flow: Flow }) {
  const [asking, setAsking] = useState(false);
  const board = flow.boards?.find((b) => b.id === flow.board);
  const ask = (event: FormEvent): void => {
    event.preventDefault();
    setAsking(true);
  };
  return (
    <form className="flex flex-col gap-4" onSubmit={ask}>
      <p className="text-sm break-all">Board on <strong>{flow.port?.label}</strong></p>
      <div className="flex flex-col gap-1.5">
        <Picker id="board" label="Board" value={flow.board} onChange={(id) => update({ board: id })}>
          <option value="">Choose a board</option>
          {flow.boards?.map((b) => <option key={b.id} value={b.id}>{b.label} ({b.chip})</option>)}
        </Picker>
        <Hint>Pick yours by name. Similar boards share a chip, so the app cannot tell them apart.</Hint>
      </div>
      <Option id="backup" label="Save a backup first" checked={flow.backup} onChange={(backup) => update({ backup })}
        hint="Installing replaces what is on the board. A backup can take several minutes." />
      <Option id="erase" label="Erase everything first" checked={flow.erase} onChange={(erase) => update({ erase })}
        hint="WiFi and pairing saved on the board are lost." />
      <Problem>{flow.error}</Problem>
      <div className="flex gap-2">
        <Button type="submit" disabled={!board}>Install</Button>
        <Button type="button" variant="ghost" onClick={toPorts}>Back</Button>
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Install on ${board?.label}?`}
        description={<>
          Display Hub for {board?.label} (version {board?.version}) will be written to the board on {flow.port?.label}.
          {flow.backup ? " A backup is saved first." : " No backup is saved."}
          {flow.erase && " Everything on the board is erased, including saved WiFi and pairing."}
        </>}
        confirmLabel="Install on this board"
        onConfirm={() => void install()}
      />
    </form>
  );
}

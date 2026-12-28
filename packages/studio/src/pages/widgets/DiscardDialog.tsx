import { ConfirmDialog } from "@/components/ConfirmDialog";
import { discardAndOpen, keepEditing, useDiscardQuestion } from "./session";

/** Asked from any page, when opening a widget would drop another's unsaved changes. */
export function DiscardDialog() {
  const name = useDiscardQuestion();
  return (
    <ConfirmDialog
      open={name !== null}
      onOpenChange={(open) => { if (!open) keepEditing(); }}
      title={`Discard changes to ${name}?`}
      description="It has changes that are not saved."
      cancelLabel="Keep editing"
      confirmLabel="Discard changes"
      onConfirm={discardAndOpen}
    />
  );
}

import { useState } from "react";
import type { TxnType } from "../api";
import { titleForType } from "../newEntryDraft";
import { TxnForm } from "./TxnForm";
import { Sheet } from "./ui";

/** The New-entry sheet. `origin` is where it grows from (the + button); null when there is no such point. */
export function QuickAddSheet({ onClose, origin = null }: { onClose: () => void; origin?: { x: number; y: number } | null }) {
  const [type, setType] = useState<TxnType>("expense");
  const [dirty, setDirty] = useState(false);

  return (
    <Sheet title={titleForType(type)} onClose={onClose} origin={origin} dirty={dirty}>
      <TxnForm onDone={onClose} onTypeChange={setType} onDirtyChange={setDirty} />
    </Sheet>
  );
}

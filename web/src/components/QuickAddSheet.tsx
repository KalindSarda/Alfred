import { TxnForm } from "./TxnForm";
import { Sheet } from "./ui";

/** The New-transaction sheet. `origin` is where it grows from (the button that opened it); null when there is no such point. */
export function QuickAddSheet({ onClose, origin = null }: { onClose: () => void; origin?: { x: number; y: number } | null }) {
  return (
    <Sheet title="New transaction" onClose={onClose} origin={origin}>
      <TxnForm onDone={onClose} />
    </Sheet>
  );
}

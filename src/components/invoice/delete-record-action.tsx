import { Trash2 } from "lucide-react";
import type { RecordAction } from "./record-actions-menu";

export function deleteRecordAction(onSelect: () => void): RecordAction {
  return {
    label: "Delete",
    icon: <Trash2 size={15} />,
    destructive: true,
    // Let Radix finish dismissing the actions menu before opening the confirmation dialog.
    onSelect: () => { window.setTimeout(onSelect, 0); },
  };
}

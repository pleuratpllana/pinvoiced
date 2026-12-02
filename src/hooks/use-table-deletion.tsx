import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/invoice/confirm-delete-dialog";

interface DeleteTarget {
  ids: string[];
  label: string;
}

export function useTableDeletion({
  singular,
  plural,
  deleteRecords,
  onDeleted,
  description,
  errorMessage,
}: {
  singular: string;
  plural: string;
  deleteRecords: (ids: string[]) => boolean;
  onDeleted?: (ids: string[]) => void;
  description: string;
  errorMessage: (count: number) => string;
}) {
  const [target, setTarget] = useState<DeleteTarget | null>(null);
  const requestDelete = (ids: string[], label: string) => setTarget({ ids, label });
  const confirmDelete = () => {
    if (!target) return false;
    if (!deleteRecords(target.ids)) {
      toast.error(errorMessage(target.ids.length));
      return false;
    }
    toast.success(target.ids.length === 1 ? `${singular} deleted` : `${target.ids.length} ${plural} deleted`);
    onDeleted?.(target.ids);
    setTarget(null);
    return true;
  };
  const dialog = <ConfirmDeleteDialog
    open={target !== null}
    onOpenChange={open => { if (!open) setTarget(null); }}
    title={target?.ids.length === 1 ? `Delete this ${singular.toLowerCase()}?` : `Delete selected ${plural}?`}
    description={description}
    itemName={target?.label}
    deleteLabel={target?.ids.length === 1 ? `Delete ${singular.toLowerCase()}` : `Delete ${target?.ids.length ?? 0} ${plural}`}
    onConfirm={confirmDelete}
  />;
  return { requestDelete, dialog };
}

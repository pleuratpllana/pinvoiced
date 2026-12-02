import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { ReactNode } from "react";

export function TableSelectionCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean | "indeterminate";
  onChange: (selected: boolean) => void;
}) {
  return <Checkbox aria-label={label} checked={checked} onCheckedChange={value => onChange(value === true)} />;
}

export function BulkDeleteToolbar({
  selectedCount,
  onDelete,
  children,
}: {
  selectedCount: number;
  onDelete: () => void;
  children?: ReactNode;
}) {
  if (!selectedCount) return null;
  return <div className="invoice-selection-actions">
    <Button variant="destructive" onClick={onDelete}><Trash2 size={15} />Delete selected · {selectedCount}</Button>
    {children}
  </div>;
}

export function SelectAllMatchingRecords({
  selectedCount,
  totalCount,
  pageSize,
  recordLabel,
  onSelectAll,
}: {
  selectedCount: number;
  totalCount: number;
  pageSize: number;
  recordLabel: string;
  onSelectAll: () => void;
}) {
  if (!selectedCount || totalCount <= pageSize) return null;
  const plural = `${recordLabel}s`;
  return <div className="invoice-select-matching" role="status">
    {selectedCount === totalCount
      ? `All ${totalCount} matching ${plural} are selected.`
      : <><span>{selectedCount} matching {recordLabel}{selectedCount === 1 ? " is" : "s are"} selected.</span><Button type="button" variant="link" onClick={onSelectAll}>Select all {totalCount} matching {plural}</Button></>}
  </div>;
}


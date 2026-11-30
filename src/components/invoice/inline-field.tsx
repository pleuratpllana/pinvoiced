import { useEffect, useState, type KeyboardEvent } from "react";
import { Pencil } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type InlineOption = { value: string; label: string };
export function InlineField({
  label,
  value,
  displayValue,
  placeholder = "Click to add",
  type = "text",
  editable = false,
  options,
  onCommit,
}: {
  label: string;
  value: string;
  displayValue?: string;
  placeholder?: string;
  type?: "text" | "email" | "url" | "tel" | "date" | "number" | "multiline";
  editable?: boolean;
  options?: InlineOption[];
  onCommit?: (value: string) => boolean | void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  const finish = (commit: boolean) => {
    if (commit && draft.trim() !== value.trim() && onCommit?.(draft.trim()) === false) return;
    if (!commit) setDraft(value);
    setEditing(false);
  };
  const keyDown = (
    event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    if (event.key === "Escape") {
      event.preventDefault();
      finish(false);
    } else if (event.key === "Enter" && type !== "multiline") {
      event.preventDefault();
      finish(true);
    }
  };
  if (!editable)
    return <span className="inline-field-static">{displayValue ?? (value || placeholder)}</span>;
  if (editing && options) return (
    <Select value={draft} onValueChange={(next) => {
      setDraft(next);
      if (onCommit?.(next) !== false) setEditing(false);
    }}>
      <SelectTrigger aria-label={label} className="inline-field-control"><SelectValue /></SelectTrigger>
      <SelectContent>{options.map((option) => <SelectItem value={option.value} key={option.value}>{option.label}</SelectItem>)}</SelectContent>
    </Select>
  );
  if (editing) {
    const common = {
      className: "inline-field-control",
      "aria-label": label,
      value: draft,
      onChange: (event: { currentTarget: { value: string } }) =>
        setDraft(event.currentTarget.value),
      onBlur: () => finish(true),
      onKeyDown: keyDown,
      autoFocus: true,
      onPointerDown: (event: { stopPropagation: () => void }) => event.stopPropagation(),
    };
    if (type === "multiline") return <textarea {...common} rows={3} />;
    return <input {...common} type={type} step={type === "number" ? "0.01" : undefined} />;
  }
  return (
    <button
      type="button"
      className="inline-field-trigger"
      aria-label={`Edit ${label}`}
      title={`Edit ${label}`}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={() => {
        setDraft(value);
        setEditing(true);
      }}
    >
      <span>{displayValue ?? (value || placeholder)}</span>
      <Pencil className="inline-field-pencil" aria-hidden="true" />
    </button>
  );
}

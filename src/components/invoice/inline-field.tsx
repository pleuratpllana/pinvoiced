import { useEffect, useState, type KeyboardEvent } from "react";
import { Pencil } from "lucide-react";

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
    if (options)
      return (
        <select
          {...common}
          onChange={(event) => {
            setDraft(event.currentTarget.value);
            if (onCommit?.(event.currentTarget.value) === false) return;
            setEditing(false);
          }}
        >
          {options.map((option) => (
            <option value={option.value} key={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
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

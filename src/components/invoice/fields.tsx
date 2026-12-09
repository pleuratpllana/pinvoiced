import { useState, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function PasswordVisibilityInput(props: ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false);
  return <div className="auth-password-field">
    <Input {...props} className={`auth-password-input ${props.className ?? ""}`} type={visible ? "text" : "password"} />
    <button type="button" className="auth-password-toggle" data-visible={visible} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onPointerDown={event => event.preventDefault()} onClick={() => setVisible(value => !value)}>
      <Eye className="auth-eye-on" size={16} aria-hidden="true" /><EyeOff className="auth-eye-off" size={16} aria-hidden="true" />
    </button>
  </div>;
}

export function Field({
  label,
  children,
  hint,
  className = "",
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={`field ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
export function ChoiceField({ label, value, onChange, options, disabled }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[]; disabled?: boolean }) {
  return <Field label={label}><Select value={value} onValueChange={onChange} disabled={disabled ?? false}><SelectTrigger aria-label={label}><SelectValue /></SelectTrigger><SelectContent>{options.map(option => <SelectItem value={option.value} key={option.value}>{option.label}</SelectItem>)}</SelectContent></Select></Field>;
}
export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 0.01,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) {
  return (
    <Field label={label}>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.max(min, max === undefined ? n : Math.min(max, n)));
        }}
      />
    </Field>
  );
}

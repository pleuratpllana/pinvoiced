import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { invoiceStatus, type Invoice } from "@/lib/invoice/model";
import { useStudio } from "@/lib/invoice/store";

export function PaymentToggle({ invoice }: { invoice: Invoice }) {
  const { updateInvoiceStatus } = useStudio();
  const status = invoiceStatus(invoice);
  const paid = status === "Paid";
  const disabled = status === "Draft" || status === "Cancelled";
  const toggle = async (checked: boolean) => {
    const saved = await updateInvoiceStatus(invoice.id, checked ? "Paid" : "Pending");
    if (saved) toast.success(`Invoice ${invoice.number} marked ${checked ? "paid" : "pending"}`);
    else toast.error(`Invoice ${invoice.number} could not be updated`);
  };
  return <span className="payment-toggle" onClick={e => e.stopPropagation()}>
    <Switch checked={paid} disabled={disabled} onCheckedChange={checked => { void toggle(checked); }} aria-label={`Mark invoice ${invoice.number} as ${paid ? "pending" : "paid"}`} />
    <span>{disabled ? "—" : paid ? "Paid" : "Pending"}</span>
  </span>;
}

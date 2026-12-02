import type { SyntheticEvent } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { availableInvoiceStatuses, invoiceStatus, type Invoice, type Status } from "@/lib/invoice/model";
import { useStudio } from "@/lib/invoice/store";

export function InvoiceStatusSelect({ invoice }: { invoice: Invoice }) {
  const { updateInvoiceStatus } = useStudio();
  const status = invoiceStatus(invoice);
  const changeStatus = async (value: string) => {
    const saved = await updateInvoiceStatus(invoice.id, value as Status);
    if (saved) toast.success(`Invoice ${invoice.number} status updated`);
    else toast.error(`Invoice ${invoice.number} status could not be saved`);
  };
  const stopEvent = (event: SyntheticEvent) => event.stopPropagation();

  return <div className="invoice-status-control" onClick={stopEvent} onPointerDown={stopEvent} onKeyDown={stopEvent}>
    <Select value={status} onValueChange={changeStatus}>
      <SelectTrigger aria-label={`Change status for invoice ${invoice.number}`} className={`invoice-status-select status status-${status.replaceAll(" ", "-").toLowerCase()}`}>
        <SelectValue />
        <ChevronDown aria-hidden="true" />
      </SelectTrigger>
      <SelectContent>{availableInvoiceStatuses(invoice).map(value => <SelectItem value={value} key={value}>{value}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}

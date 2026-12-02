import { useState } from "react";
import { ArrowLeft, FilePlus2, Files } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { displayDate, type Invoice, type PaymentMethod, type StudioData } from "@/lib/invoice/model";
import { PaymentMethodDialog } from "./payment-method-dialog";

type FlowStep = "payment" | "start" | "reuse";

export function NewInvoiceFlow({
  open,
  onOpenChange,
  data,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: StudioData;
  onCreate: (method: PaymentMethod, source?: Invoice) => void;
}) {
  const [step, setStep] = useState<FlowStep>("payment");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("bank");
  const [clientId, setClientId] = useState("");
  const [sourceInvoiceId, setSourceInvoiceId] = useState("");

  const eligibleInvoices = data.invoices.filter(invoice => invoice.status !== "Draft" && invoice.status !== "Cancelled" && invoice.client);
  const clientsWithIssuedInvoices = [...new Map(eligibleInvoices.map(invoice => [invoice.client!.id, invoice.client!])).values()]
    .sort((left, right) => (left.company || left.name).localeCompare(right.company || right.name));
  const selectedClient = clientsWithIssuedInvoices.find(client => client.id === clientId);
  const invoicesForClient = eligibleInvoices
    .filter(invoice => invoice.client?.id === selectedClient?.id)
    .sort((left, right) => {
      const timestamp = (invoice: Invoice) => Date.parse(invoice.issuedAt || invoice.createdAt || invoice.issueDate) || 0;
      return timestamp(right) - timestamp(left);
    });
  const selectedSource = invoicesForClient.find(invoice => invoice.id === sourceInvoiceId) ?? invoicesForClient[0];

  const close = () => {
    setStep("payment");
    setPaymentMethod("bank");
    setClientId("");
    setSourceInvoiceId("");
    onOpenChange(false);
  };
  const createFromScratch = () => {
    onCreate(paymentMethod);
    close();
  };
  const reuseInvoice = () => {
    if (!selectedSource) return;
    onCreate(paymentMethod, selectedSource);
    close();
  };
  const selectClient = (id: string) => {
    setClientId(id);
    const latest = eligibleInvoices
      .filter(invoice => invoice.client?.id === id)
      .sort((left, right) => (Date.parse(right.issuedAt || right.createdAt || right.issueDate) || 0) - (Date.parse(left.issuedAt || left.createdAt || left.issueDate) || 0))[0];
    setSourceInvoiceId(latest?.id ?? "");
  };

  return <>
    <PaymentMethodDialog
      open={open && step === "payment"}
      onOpenChange={value => { if (!value) close(); }}
      onSelect={method => { setPaymentMethod(method); setStep("start"); }}
      bankName={data.business.bankName}
      iban={data.business.iban}
      payoneerEmail={data.business.payoneerEmail}
    />
    <Dialog open={open && step !== "payment"} onOpenChange={value => { if (!value) close(); }}>
      <DialogContent className="payment-method-dialog new-invoice-flow-dialog">
        {step === "start" ? <>
          <DialogHeader>
            <DialogTitle>How would you like to start?</DialogTitle>
            <DialogDescription>Choose a blank invoice or use a previous issued invoice as your starting point.</DialogDescription>
          </DialogHeader>
          <div className="payment-method-options">
            <button type="button" className="payment-method-option" onClick={createFromScratch}>
              <span className="payment-method-icon"><FilePlus2 size={19} /></span>
              <span><strong>Start from scratch</strong><small>Create a new invoice with your saved defaults.</small></span>
            </button>
            <button type="button" className="payment-method-option" disabled={!clientsWithIssuedInvoices.length} onClick={() => {
              if (!clientsWithIssuedInvoices.length) return;
              setClientId("");
              setSourceInvoiceId("");
              setStep("reuse");
            }}>
              <span className="payment-method-icon"><Files size={19} /></span>
              <span><strong>Reuse an issued invoice</strong><small>{clientsWithIssuedInvoices.length ? "Choose a client and an invoice to reuse." : "No issued invoices with a client are available yet."}</small></span>
            </button>
          </div>
          <DialogFooter><Button type="button" variant="ghost" onClick={close}>Cancel</Button></DialogFooter>
        </> : <>
          <DialogHeader>
            <DialogTitle>Choose an invoice to reuse</DialogTitle>
            <DialogDescription>The selected invoice becomes a new draft. Its number, dates, status, and payment records will be new.</DialogDescription>
          </DialogHeader>
          <div className="new-invoice-source-fields">
            <label><span>Client</span><Select value={selectedClient?.id ?? ""} onValueChange={selectClient}>
              <SelectTrigger aria-label="Choose client for invoice reuse"><SelectValue placeholder="Choose a client" /></SelectTrigger>
              <SelectContent>{clientsWithIssuedInvoices.map(client => <SelectItem key={client.id} value={client.id}>{client.company || client.name}</SelectItem>)}</SelectContent>
            </Select></label>
            <label><span>Previously issued invoice</span><Select value={selectedSource?.id ?? ""} onValueChange={setSourceInvoiceId}>
              <SelectTrigger aria-label="Choose issued invoice to reuse"><SelectValue placeholder="Choose an invoice" /></SelectTrigger>
              <SelectContent>{invoicesForClient.map(invoice => <SelectItem key={invoice.id} value={invoice.id}>{invoice.number} · {displayDate(invoice.issueDate)}{invoice.name ? ` · ${invoice.name}` : ""}</SelectItem>)}</SelectContent>
            </Select></label>
          </div>
          <DialogFooter className="new-invoice-flow-footer">
            <Button type="button" variant="outline" onClick={() => setStep("start")}><ArrowLeft size={15} />Back</Button>
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="button" onClick={reuseInvoice} disabled={!selectedSource}>Use this invoice</Button>
          </DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
  </>;
}

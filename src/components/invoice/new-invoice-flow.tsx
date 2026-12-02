import { useState } from "react";
import { ArrowLeft, Check, ChevronDown, FilePlus2, Files } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { calculate, displayDate, formatMoney, type Invoice, type PaymentMethod, type StudioData } from "@/lib/invoice/model";
import { PaymentMethodDialog } from "./payment-method-dialog";
import { InvoiceDocument } from "./document";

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
  const [clientPickerOpen, setClientPickerOpen] = useState(false);
  const [showAllInvoices, setShowAllInvoices] = useState(false);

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
  const visibleInvoices = showAllInvoices ? invoicesForClient : invoicesForClient.slice(0, 3);

  const close = () => {
    setStep("payment");
    setPaymentMethod("bank");
    setClientId("");
    setSourceInvoiceId("");
    setShowAllInvoices(false);
    setClientPickerOpen(false);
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
    setShowAllInvoices(false);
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
      <DialogContent className={`payment-method-dialog new-invoice-flow-dialog ${step === "reuse" ? "new-invoice-reuse-dialog" : ""}`}>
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
              setShowAllInvoices(false);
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
            <label className="reuse-client-label"><span>Client</span>
              <Popover open={clientPickerOpen} onOpenChange={setClientPickerOpen}>
                <PopoverTrigger asChild><Button type="button" variant="outline" role="combobox" aria-expanded={clientPickerOpen} aria-label="Choose client for invoice reuse" className="reuse-client-trigger"><span>{selectedClient ? selectedClient.company || selectedClient.name : "Choose a client"}</span><ChevronDown size={15} /></Button></PopoverTrigger>
                <PopoverContent align="start" className="reuse-client-popover"><Command><CommandInput placeholder="Search clients…" /><CommandList><CommandEmpty>No clients found.</CommandEmpty><CommandGroup>{clientsWithIssuedInvoices.map(client => <CommandItem key={client.id} value={`${client.company} ${client.name}`} onSelect={() => { selectClient(client.id); setClientPickerOpen(false); }}><span className="reuse-client-option"><span>{client.company || client.name}{client.company && client.name !== client.company && <small>{client.name}</small>}</span>{selectedClient?.id === client.id && <Check size={15} />}</span></CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent>
              </Popover>
            </label>
          </div>
          {selectedClient && <section className="reuse-invoice-section" aria-label="Previously issued invoices">
            <div className="reuse-invoice-section-heading"><div><h3>Previously issued invoices</h3><p>Select a preview to use as your starting point.</p></div></div>
            <div className="reuse-invoice-grid" aria-label="Choose an invoice to reuse">
              {visibleInvoices.map(invoice => {
                const selected = selectedSource?.id === invoice.id;
                const total = calculate(invoice).total;
                return <button key={invoice.id} type="button" className={`reuse-invoice-card${selected ? " is-selected" : ""}`} aria-pressed={selected} aria-label={`Use ${invoice.number} for ${invoice.client?.company || invoice.client?.name}, ${displayDate(invoice.issueDate)}, ${formatMoney(total, invoice.currency)}`} onClick={() => setSourceInvoiceId(invoice.id)}>
                  <span className="reuse-invoice-check" aria-hidden="true"><Check size={14} /></span>
                  <span className="reuse-invoice-preview"><span className="reuse-invoice-preview-inner"><InvoiceDocument invoice={invoice} /></span></span>
                  <span className="reuse-invoice-meta"><strong>{invoice.client?.company || invoice.client?.name}</strong><span>{invoice.number}</span><span className="reuse-invoice-meta-bottom"><span>{displayDate(invoice.issueDate)}</span><b>{formatMoney(total, invoice.currency)}</b></span></span>
                </button>;
              })}
            </div>
            {invoicesForClient.length > 3 && <button type="button" className="reuse-show-all" aria-expanded={showAllInvoices} onClick={() => setShowAllInvoices(value => !value)}>{showAllInvoices ? "Show fewer invoices" : "Show all invoices"}<ChevronDown size={14} className={showAllInvoices ? "is-expanded" : ""} /></button>}
          </section>}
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

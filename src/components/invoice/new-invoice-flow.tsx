import { useState } from "react";
import { AlertCircle, BriefcaseBusiness, CalendarDays, Check, FilePlus2, Files, LoaderCircle, Sparkles, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { calculate, displayDate, formatMoney, type Invoice, type PaymentMethod, type StudioData } from "@/lib/invoice/model";
import { isInvoiceDraftProposal, type InvoiceDraftProposal } from "@/lib/ai/assist-types";
import { supabase } from "@/integrations/supabase/client";
import { PaymentMethodDialog } from "./payment-method-dialog";
import { InvoiceDocument } from "./document";
import { MAX_INVOICE_DESCRIPTION_LENGTH, QUICK_PROMPTS, resolveQuickPrompt } from "@/lib/ai/quick-prompts";

type FlowStep = "payment" | "start" | "reuse" | "ai-draft" | "ai-review";

export function NewInvoiceFlow({
  open,
  onOpenChange,
  data,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: StudioData;
  onCreate: (method: PaymentMethod, source?: Invoice, proposal?: InvoiceDraftProposal) => void;
}) {
  const [step, setStep] = useState<FlowStep>("payment");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("bank");
  const [sourceInvoiceId, setSourceInvoiceId] = useState("");
  const [showAllInvoices, setShowAllInvoices] = useState(false);
  const [aiDescription, setAiDescription] = useState("");
  const [aiProposal, setAiProposal] = useState<InvoiceDraftProposal | null>(null);
  const [aiClientId, setAiClientId] = useState("");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [activeQuickPromptId, setActiveQuickPromptId] = useState<string | undefined>();
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");

  const eligibleInvoices = data.invoices
    .filter(invoice => invoice.status !== "Draft" && invoice.status !== "Cancelled" && invoice.client)
    .sort((left, right) => {
      const timestamp = (invoice: Invoice) => Date.parse(invoice.issuedAt || invoice.createdAt || invoice.issueDate) || 0;
      return timestamp(right) - timestamp(left);
    });
  const selectedSource = eligibleInvoices.find(invoice => invoice.id === sourceInvoiceId) ?? eligibleInvoices[0];
  const visibleInvoices = showAllInvoices ? eligibleInvoices : eligibleInvoices.slice(0, 3);

  const close = () => {
    setStep("payment");
    setPaymentMethod("bank");
    setSourceInvoiceId("");
    setShowAllInvoices(false);
    setAiDescription("");
    setAiProposal(null);
    setAiClientId("");
    setSelectedClientId("");
    setActiveQuickPromptId(undefined);
    setAiBusy(false);
    setAiError("");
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
  const createAiProposal = async (event?: React.FormEvent<HTMLFormElement>, description = aiDescription, quickPromptId = activeQuickPromptId) => {
    event?.preventDefault();
    const submittedDescription = description.trim();
    if (aiBusy || !submittedDescription || submittedDescription.length > MAX_INVOICE_DESCRIPTION_LENGTH) return;
    setAiDescription(description);
    setAiBusy(true);
    setAiError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sign in to use AI invoice drafting.");
      const response = await fetch("/api/ai-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          mode: "invoice-draft",
          description: submittedDescription,
          ...(selectedClientId ? { selectedClientId } : {}),
          ...(quickPromptId ? { quickPromptId } : {}),
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error : "The invoice proposal could not be created. Please try again.";
        throw new Error(message);
      }
      if (!result || typeof result !== "object" || !("proposal" in result) || !isInvoiceDraftProposal(result.proposal)) {
        throw new Error("The invoice proposal could not be validated. Please try again.");
      }
      setAiProposal(result.proposal);
      setAiClientId(result.proposal.clientId ?? "");
      setStep("ai-review");
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "AI invoice drafting is temporarily unavailable.");
    } finally {
      setAiBusy(false);
    }
  };
  const approveAiProposal = () => {
    if (!aiProposal) return;
    onCreate(paymentMethod, undefined, { ...aiProposal, clientId: aiClientId || null });
    close();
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
            <button type="button" className="payment-method-option" onClick={() => { setAiError(""); setStep("ai-draft"); }}>
              <span className="payment-method-icon"><Sparkles size={19} /></span>
              <span><strong>Describe with AI</strong><small>Prepare a draft from your notes, then review it before creating the invoice.</small></span>
            </button>
            <button type="button" className="payment-method-option" disabled={!eligibleInvoices.length} onClick={() => {
              if (!eligibleInvoices.length) return;
              setSourceInvoiceId("");
              setShowAllInvoices(false);
              setStep("reuse");
            }}>
              <span className="payment-method-icon"><Files size={19} /></span>
              <span><strong>Reuse an issued invoice</strong><small>{eligibleInvoices.length ? "Choose a recent invoice to reuse." : "No issued invoices with a client are available yet."}</small></span>
            </button>
          </div>
          <DialogFooter><Button type="button" variant="ghost" onClick={close}>Cancel</Button></DialogFooter>
        </> : step === "reuse" ? <>
          <DialogHeader>
            <DialogTitle>Choose an invoice to reuse</DialogTitle>
            <DialogDescription>The selected invoice becomes a new draft. Its number, dates, status, and payment records will be new.</DialogDescription>
          </DialogHeader>
          <section className="reuse-invoice-section" aria-label="Previously issued invoices">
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
            {eligibleInvoices.length > 3 && <button type="button" className="reuse-show-all" aria-expanded={showAllInvoices} onClick={() => setShowAllInvoices(value => !value)}>{showAllInvoices ? "Show fewer invoices" : "Show all invoices"}</button>}
          </section>
          <DialogFooter className="new-invoice-flow-footer">
            <Button type="button" variant="outline" onClick={() => setStep("start")}>Back</Button>
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="button" onClick={reuseInvoice} disabled={!selectedSource}>Use this invoice</Button>
          </DialogFooter>
        </> : step === "ai-draft" ? <>
          <DialogHeader>
            <DialogTitle>Describe the invoice</DialogTitle>
            <DialogDescription>AI will prepare a proposal from your notes. Financial details and client matches are never filled in unless they are stated or selected.</DialogDescription>
          </DialogHeader>
          <form onSubmit={event => void createAiProposal(event)} className="space-y-4">
            <section className="space-y-2" aria-labelledby="quick-prompts-heading">
              <div className="space-y-1">
                <h3 id="quick-prompts-heading" className="text-sm font-medium">Quick Prompts</h3>
                <p className="text-xs text-muted-foreground">Start with a prepared invoice request, then review the proposal before creating a draft.</p>
              </div>
              <div className="payment-method-options">
                {QUICK_PROMPTS.map(quickPrompt => {
                  const Icon = quickPrompt.id === "dorrington-maintenance"
                    ? CalendarDays
                    : quickPrompt.id === "treehill-monthly" ? BriefcaseBusiness : UserRound;
                  return <button
                    key={quickPrompt.id}
                    type="button"
                    className="payment-method-option"
                    disabled={aiBusy || quickPrompt.prompt.length > MAX_INVOICE_DESCRIPTION_LENGTH}
                    onClick={() => {
                      setAiError("");
                      if (quickPrompt.id === "existing-client") {
                        setActiveQuickPromptId(quickPrompt.id);
                        setAiDescription(resolveQuickPrompt(quickPrompt.prompt));
                        return;
                      }
                      setActiveQuickPromptId(undefined);
                      setSelectedClientId("");
                      void createAiProposal(undefined, resolveQuickPrompt(quickPrompt.prompt), quickPrompt.id);
                    }}
                  >
                    <span className="payment-method-icon"><Icon size={19} aria-hidden="true" /></span>
                    <span><strong>{quickPrompt.title}</strong><small>{quickPrompt.description}</small></span>
                  </button>;
                })}
              </div>
            </section>
            {activeQuickPromptId === "existing-client" && <div className="space-y-1.5">
              <label htmlFor="ai-selected-client" className="text-sm font-medium">Saved client</label>
              <select id="ai-selected-client" value={selectedClientId} onChange={event => setSelectedClientId(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Choose a saved client</option>
                {data.clients.map(client => <option key={client.id} value={client.id}>{client.company || client.name}</option>)}
              </select>
              <p className="text-xs text-muted-foreground">Add the service or work details below if they are not present in a previous invoice.</p>
            </div>}
            <div className="space-y-1.5">
              <label htmlFor="ai-invoice-description" className="text-sm font-medium">Work and invoice details</label>
              <Textarea id="ai-invoice-description" value={aiDescription} onChange={event => setAiDescription(event.target.value)} rows={5} maxLength={MAX_INVOICE_DESCRIPTION_LENGTH} required disabled={aiBusy} placeholder="Describe the client, services, any prices or quantities you know, and payment terms…" />
              <p className="text-xs text-muted-foreground">Only details in your description are proposed. Missing amounts, quantities, dates, or client matches will be flagged.</p>
            </div>
            {aiError && <p role="alert" className="flex items-center gap-2 text-sm text-destructive"><AlertCircle size={15} />{aiError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={aiBusy} onClick={() => { setAiError(""); setStep("start"); }}>Back</Button>
              <Button type="button" variant="ghost" disabled={aiBusy} onClick={close}>Cancel</Button>
              <Button type="submit" disabled={aiBusy || !aiDescription.trim() || (activeQuickPromptId === "existing-client" && !selectedClientId)}>{aiBusy && <LoaderCircle className="animate-spin" />}{aiBusy ? "Preparing…" : "Prepare proposal"}</Button>
            </DialogFooter>
          </form>
        </> : <>
          <DialogHeader>
            <DialogTitle>Review invoice proposal</DialogTitle>
            <DialogDescription>Check these suggestions. Nothing is added to an invoice until you approve this proposal.</DialogDescription>
          </DialogHeader>
          {aiProposal && <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">
            <div className="space-y-1.5">
              <label htmlFor="ai-invoice-client" className="text-sm font-medium">Client</label>
              <select id="ai-invoice-client" value={aiClientId} onChange={event => setAiClientId(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Choose a client in the invoice editor</option>
                {data.clients.map(client => <option key={client.id} value={client.id}>{client.company || client.name}</option>)}
              </select>
              <p className="text-xs text-muted-foreground">{aiProposal.clientMatch === "matched" && aiProposal.clientId ? "Suggested match from your saved clients. Confirm or change it." : aiProposal.clientMatch === "ambiguous" ? "Several or no clear client matches. Choose one if appropriate." : "No saved client was identified. Choose one in the editor if needed."}</p>
            </div>
            <div className="space-y-2 rounded-md border p-3">
              <p className="text-sm font-medium">Line items</p>
              {aiProposal.items.map((item, index) => <div key={index} className="border-t pt-2 text-sm first:border-0 first:pt-0">
                <strong>{item.description}</strong>{item.detail && <p className="text-muted-foreground">{item.detail}</p>}
                <p className="text-xs text-muted-foreground">Quantity: {item.quantity ?? "Not specified"} · Unit price: {item.unitPrice === null ? "Not specified" : formatMoney(item.unitPrice, aiProposal.currency ?? data.business.currency)}</p>
              </div>)}
            </div>
            {(aiProposal.requestedTotal !== null || aiProposal.issueDate || aiProposal.dueDate || aiProposal.paymentTermsDays !== null) && <div className="space-y-1 rounded-md border p-3 text-sm">
              {aiProposal.requestedTotal !== null && <p>User-stated total: {formatMoney(aiProposal.requestedTotal, aiProposal.currency ?? data.business.currency)}</p>}
              {aiProposal.issueDate && <p>Issue date: {displayDate(aiProposal.issueDate)}</p>}
              {aiProposal.dueDate && <p>Due date: {displayDate(aiProposal.dueDate)}</p>}
              {aiProposal.paymentTermsDays !== null && <p>Payment terms: {aiProposal.paymentTermsDays} days</p>}
            </div>}
            {!!aiProposal.missingDetails.length && <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <p className="font-medium">Needs your review</p>
              <ul className="list-inside list-disc">{aiProposal.missingDetails.map((detail, index) => <li key={index}>{detail}</li>)}</ul>
            </div>}
            {aiProposal.items.some(item => item.quantity === null || item.unitPrice === null) && <p className="text-xs text-muted-foreground">Unspecified quantities and prices remain zero placeholders. A stated total is for reference only when item amounts are missing; enter the values in the draft before issuing.</p>}
          </div>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setStep("ai-draft")}>Back</Button>
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="button" onClick={approveAiProposal} disabled={!aiProposal}>Approve and open draft</Button>
          </DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
  </>;
}

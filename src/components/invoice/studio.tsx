import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Plus, Printer, Save, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClientDialog } from "./client-dialog";
import { InvoiceDocument, printInvoice } from "./document";
import { Field, NumberField } from "./fields";
import { useStudio } from "@/lib/invoice/store";
import {
  addPayment,
  calculate,
  createInvoice,
  formatMoney,
  issueErrors,
  taxSuggestion,
  uid,
  type Invoice,
  type LineItem,
} from "@/lib/invoice/model";

export function InvoiceStudio({ invoiceId }: { invoiceId: string | undefined }) {
  const { data, ready, newInvoice, saveInvoice, issueInvoice, updateIssued } = useStudio();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Invoice | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [clientOpen, setClientOpen] = useState(false);
  const saved = data.invoices.find((i) => i.id === invoiceId);
  useEffect(() => {
    if (saved) setDraft(structuredClone(saved));
    else setDraft(null);
  }, [invoiceId, saved]);
  const totals = useMemo(() => (draft ? calculate(draft) : null), [draft]);
  if (!ready)
    return (
      <main className="page-content">
        <p>Loading your private studio…</p>
      </main>
    );
  if (!draft)
    return (
      <main className="page-content studio-start">
        <div className="eyebrow">INVOICE STUDIO</div>
        <h1>Create a considered invoice.</h1>
        <p className="page-subtitle">Your draft stays on this device until you issue it.</p>
        <Button
          className="mt-6"
          onClick={() => {
            const i = newInvoice();
            void navigate({ to: "/studio", search: { invoice: i.id } });
          }}
        >
          <Plus />
          Create invoice
        </Button>
        {data.invoices.length > 0 && (
          <div className="recent-list">
            {data.invoices.slice(0, 10).map((i) => (
              <button
                key={i.id}
                className="recent-invoice"
                onClick={() => void navigate({ to: "/studio", search: { invoice: i.id } })}
              >
                <span>
                  {i.number} · {i.client?.name || "No client"}
                </span>
                <span>{i.status}</span>
              </button>
            ))}
          </div>
        )}
      </main>
    );
  const update = (changes: Partial<Invoice>) =>
    setDraft((current) => (current ? { ...current, ...changes } : current));
  const changeItem = (id: string, changes: Partial<LineItem>) =>
    update({ items: draft.items.map((item) => (item.id === id ? { ...item, ...changes } : item)) });
  const lock = draft.status !== "Draft";
  const suggestion = taxSuggestion(draft.business, draft.client);
  const onIssue = () => {
    const problems = issueErrors(draft);
    setErrors(problems);
    if (!problems.length) {
      try {
        issueInvoice(draft);
        setDraft({ ...draft, status: "Sent", issuedAt: new Date().toISOString() });
      } catch (e) {
        setErrors([e instanceof Error ? e.message : "Invoice could not be issued."]);
      }
    }
  };
  const onSave = () => {
    if (lock) updateIssued(draft);
    else saveInvoice(draft);
    setErrors([]);
  };
  return (
    <main className="studio">
      <div className="studio-toolbar no-print">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Back to workspace"
          onClick={() => void navigate({ to: "/" })}
        >
          <ArrowLeft />
        </Button>
        <label className="studio-name">
          <input
            aria-label="Invoice name"
            value={draft.name}
            onChange={(e) => update({ name: e.target.value })}
            disabled={lock}
          />
          <span>
            {draft.status} · {draft.number}
          </span>
        </label>
        <Button variant="outline" onClick={onSave}>
          <Save />
          <span className="button-text">Save</span>
        </Button>
        <Button variant="outline" onClick={printInvoice}>
          <Printer />
          <span className="button-text">Print / PDF</span>
        </Button>
        {!lock && (
          <Button onClick={onIssue}>
            <Send />
            <span className="button-text">Issue invoice</span>
          </Button>
        )}
      </div>
      <div className="studio-body">
        <section className="studio-left studio-panel-section no-print">
          <h2 className="right-title">Invoice details</h2>
          <Field label="Invoice number">
            <input
              value={draft.number}
              onChange={(e) => update({ number: e.target.value })}
              disabled={lock}
            />
          </Field>
          <div className="form-grid">
            <Field label="Issue date">
              <input
                type="date"
                value={draft.issueDate}
                onChange={(e) => update({ issueDate: e.target.value })}
                disabled={lock}
              />
            </Field>
            <Field label="Due date">
              <input
                type="date"
                value={draft.dueDate}
                onChange={(e) => update({ dueDate: e.target.value })}
                disabled={lock}
              />
            </Field>
          </div>
          <Field label="Client">
            <select
              value={draft.client?.id ?? ""}
              onChange={(e) => {
                const client = data.clients.find((c) => c.id === e.target.value) ?? null;
                update({
                  client,
                  currency: client?.currency ?? draft.currency,
                  ...(client
                    ? {
                        treatment: taxSuggestion(draft.business, client).treatment,
                        taxReviewed: false,
                        taxBasis: "",
                      }
                    : {}),
                });
              }}
              disabled={lock}
            >
              <option value="">Choose a client</option>
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company || c.name}
                </option>
              ))}
            </select>
          </Field>
          <Button variant="outline" onClick={() => setClientOpen(true)}>
            Add client
          </Button>
          <Field label="Currency">
            <select
              value={draft.currency}
              onChange={(e) => update({ currency: e.target.value as Invoice["currency"] })}
              disabled={lock}
            >
              {["EUR", "USD", "GBP", "CHF"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="VAT treatment">
            <select
              value={draft.treatment}
              onChange={(e) => update({ treatment: e.target.value as Invoice["treatment"] })}
              disabled={lock}
            >
              {["standard", "reduced", "zero", "exempt", "outside", "reverse", "unregistered"].map(
                (t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ),
              )}
            </select>
            <span className="field-hint">Suggestion: {suggestion.reason}</span>
          </Field>
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={draft.pricesInclusive}
              onChange={(e) => update({ pricesInclusive: e.target.checked })}
              disabled={lock}
            />{" "}
            Prices include VAT
          </label>
          <NumberField
            label="Discount (%)"
            value={draft.discount}
            onChange={(n) => update({ discount: n })}
            max={100}
            disabled={lock}
          />
          {draft.treatment !== "standard" && draft.treatment !== "unregistered" && (
            <>
              <Field label="Tax basis">
                <textarea
                  value={draft.taxBasis}
                  onChange={(e) => update({ taxBasis: e.target.value })}
                  disabled={lock}
                />
              </Field>
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={draft.taxReviewed}
                  onChange={(e) => update({ taxReviewed: e.target.checked })}
                  disabled={lock}
                />{" "}
                I reviewed this tax treatment
              </label>
            </>
          )}
          {draft.currency !== "EUR" && (
            <NumberField
              label="EUR per invoice currency"
              value={draft.exchangeRate}
              onChange={(n) => update({ exchangeRate: n })}
              disabled={lock}
            />
          )}
          <Field label="Invoice notes">
            <textarea
              value={draft.notes}
              onChange={(e) => update({ notes: e.target.value })}
              disabled={lock}
            />
          </Field>
          {errors.length > 0 && (
            <ul className="invoice-errors" role="alert">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </section>
        <section className="studio-canvas">
          <div className="studio-document-wrap">
            <InvoiceDocument invoice={draft} />
          </div>
        </section>
        <aside className="studio-right no-print">
          <h2 className="right-title">Services & totals</h2>
          {draft.items.map((item, index) => (
            <div className="studio-panel-section" key={item.id}>
              <div className="section-heading">
                <strong>Item {index + 1}</strong>
                {draft.items.length > 1 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove item"
                    disabled={lock}
                    onClick={() => update({ items: draft.items.filter((i) => i.id !== item.id) })}
                  >
                    <Trash2 size={15} />
                  </Button>
                )}
              </div>
              <Field label="Description">
                <input
                  value={item.description}
                  disabled={lock}
                  onChange={(e) => changeItem(item.id, { description: e.target.value })}
                />
              </Field>
              <Field label="Details">
                <textarea
                  value={item.detail}
                  disabled={lock}
                  onChange={(e) => changeItem(item.id, { detail: e.target.value })}
                />
              </Field>
              <div className="form-grid">
                <NumberField
                  label="Quantity"
                  value={item.quantity}
                  onChange={(n) => changeItem(item.id, { quantity: n })}
                  step={1}
                  disabled={lock}
                />
                <NumberField
                  label="Unit price"
                  value={item.price}
                  onChange={(n) => changeItem(item.id, { price: n })}
                  disabled={lock}
                />
              </div>
              <strong>{formatMoney(item.quantity * item.price, draft.currency)}</strong>
            </div>
          ))}
          {!lock && (
            <Button
              variant="outline"
              onClick={() =>
                update({
                  items: [
                    ...draft.items,
                    { id: uid(), description: "", detail: "", quantity: 1, price: 0 },
                  ],
                })
              }
            >
              <Plus />
              Add line item
            </Button>
          )}
          {totals && (
            <div className="studio-panel-section document-totals">
              <div>
                <span>Subtotal</span>
                <span>{formatMoney(totals.subtotal, draft.currency)}</span>
              </div>
              <div>
                <span>Discount</span>
                <span>−{formatMoney(totals.discount, draft.currency)}</span>
              </div>
              <div>
                <span>VAT {totals.rate}%</span>
                <span>{formatMoney(totals.vat, draft.currency)}</span>
              </div>
              <div className="document-grand-total">
                <span>Total</span>
                <span>{formatMoney(totals.total, draft.currency)}</span>
              </div>
            </div>
          )}
          {lock && (
            <PaymentControl
              invoice={draft}
              onChanged={(next) => {
                update(next);
                updateIssued(next);
              }}
            />
          )}
        </aside>
      </div>
      <div className="studio-statusbar no-print">
        <span>Private & local</span>
        <span>
          Tax treatment suggestion is informational; confirm your obligations before issuing.
        </span>
        <strong>{totals ? formatMoney(totals.total, draft.currency) : ""}</strong>
      </div>
      <ClientDialog
        open={clientOpen}
        onOpenChange={setClientOpen}
        onSaved={(client) => update({ client })}
      />
      <div className="print-document">
        <InvoiceDocument invoice={draft} />
      </div>
    </main>
  );
}

function PaymentControl({
  invoice,
  onChanged,
}: {
  invoice: Invoice;
  onChanged: (invoice: Invoice) => void;
}) {
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const add = () => {
    try {
      onChanged(
        addPayment(invoice, {
          id: uid(),
          amount: Number(amount),
          date: new Date().toISOString().slice(0, 10),
          method: "Bank transfer",
          notes: "",
        }),
      );
      setAmount("");
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add payment.");
    }
  };
  return (
    <div className="studio-panel-section">
      <h3>Record a payment</h3>
      {invoice.payments.map((p) => (
        <p key={p.id}>
          {p.date} · {formatMoney(p.amount, invoice.currency)}
        </p>
      ))}
      <div className="form-grid">
        <Field label="Amount">
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Button onClick={add}>Add</Button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

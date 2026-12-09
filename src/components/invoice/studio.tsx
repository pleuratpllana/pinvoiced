import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { AlignCenter, AlignLeft, AlignRight, Bold, Check, Copy, Eye, FileText, Italic, ListChecks, LoaderCircle, PanelRight, Pencil, Plus, Printer, RotateCw, Save, Send, SlidersHorizontal, Sparkles, Trash2, Underline, X } from "lucide-react";
import { Rnd } from "react-rnd";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ClientDialog } from "./client-dialog";
import { NewInvoiceFlow } from "./new-invoice-flow";
import { ConfirmDeleteDialog } from "./confirm-delete-dialog";
import { CreateInvoiceButton } from "./create-invoice-button";
import { RecordActionsMenu } from "./record-actions-menu";
import { InvoiceStatusSelect } from "./invoice-status-select";
import { SendInvoiceDialog } from "./send-invoice-dialog";
import { ElementContent, elementStyle, InvoiceDocument, invoicePdfFilename, pageItems, PAGE_HEIGHT, PAGE_WIDTH } from "./document";
import { typographyTargetsFor } from "@/lib/invoice/typography";
import { ChoiceField, Field, NumberField } from "./fields";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useStudio } from "@/lib/invoice/store";
import { supabase } from "@/integrations/supabase/client";
import type { InvoiceDraftProposal } from "@/lib/ai/assist-types";
import {
  addPayment,
  applyInvoiceStatus,
  availableInvoiceStatuses,
  calculate,
  createInvoice,
  dueDate,
  emptyClient,
  formatMoney,
  invoiceStatus,
  mergeConcurrentState,
  taxSuggestion,
  uid,
  type Invoice,
  type Client,
  type Element,
  type LineItem,
  type IssuerField,
  type RecipientField,
  type PaymentMethod,
  type PaymentSummaryField,
  type CustomPaymentSummaryRow,
  type Status,
  type TypographyStyle,
} from "@/lib/invoice/model";

function colorPickerValue(value: string, kind: Element["kind"]) {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  if (/^#[0-9a-f]{3}$/i.test(value)) return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`;
  if (kind === "business" && value === "ink") return "#ffffff";
  return "#242424";
}

export function InvoiceStudio({ invoiceId, editMode = false }: { invoiceId: string | undefined; editMode?: boolean }) {
  const {
    data,
    ready,
    storageError,
    cloudStatus,
    newInvoice,
    createInvoiceWithProposal,
    newInvoiceFromIssued,
    duplicateInvoice,
    deleteInvoices,
    saveInvoice,
    saveDraft,
    issueInvoice,
    updateIssued,
  } = useStudio();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Invoice | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [clientOpen, setClientOpen] = useState(false);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedTypographyKey, setSelectedTypographyKey] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [actionBusy, setActionBusy] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"details" | "preview" | "content">("details");
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [expandedLineItemId, setExpandedLineItemId] = useState<string | null>(null);
  const [aiDescriptionBusyItem, setAiDescriptionBusyItem] = useState<string | null>(null);
  const [aiDescriptionError, setAiDescriptionError] = useState("");
  const [aiDescriptionSuggestions, setAiDescriptionSuggestions] = useState<Record<string, string>>({});
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [sendInvoiceOpen, setSendInvoiceOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ invoices: Invoice[]; label: string; all: boolean } | null>(null);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [gridSpacing, setGridSpacing] = useState(8);
  const [dragFeedback, setDragFeedback] = useState<{ id: string; x: number; y: number; vertical: number[]; horizontal: number[] } | null>(null);
  const latestInvoices = useRef(data.invoices);
  const draftRef = useRef<Invoice | null>(null);
  const syncedDraft = useRef<Invoice | null>(null);
  const dirty = useRef(false);
  const autoSaveTimer = useRef<number | null>(null);
  const aiDescriptionAbort = useRef<AbortController | null>(null);
  const requireExplicitSave = useRef(false);
  useEffect(() => {
    latestInvoices.current = data.invoices;
  }, [data.invoices]);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  useEffect(() => {
    if (!ready) return;
    const current = latestInvoices.current.find((item) => item.id === invoiceId);
    dirty.current = false;
    requireExplicitSave.current = false;
    aiDescriptionAbort.current?.abort();
    setAiDescriptionBusyItem(null);
    setAiDescriptionError("");
    setAiDescriptionSuggestions({});
    const initial = current ? structuredClone(current) : null;
    setExpandedLineItemId(initial?.items[0]?.id ?? null);
    setLayoutOpen(false);
    syncedDraft.current = initial ? structuredClone(initial) : null;
    draftRef.current = initial;
    setDraft(initial);
    setSaveState("saved");
  }, [invoiceId, ready]);
  useEffect(() => {
    if (!ready || !invoiceId) return;
    const remote = data.invoices.find(item => item.id === invoiceId);
    const baseline = syncedDraft.current;
    if (!remote) {
      if (baseline) {
        syncedDraft.current = null;
        draftRef.current = null;
        dirty.current = false;
        setDraft(null);
      }
      return;
    }
    if (!baseline || JSON.stringify(remote) === JSON.stringify(baseline)) return;
    const local = draftRef.current;
    const synchronized = dirty.current && local
      ? mergeConcurrentState(baseline, local, remote)
      : remote;
    syncedDraft.current = structuredClone(remote);
    draftRef.current = structuredClone(synchronized);
    setDraft(structuredClone(synchronized));
  }, [data.invoices, invoiceId, ready]);
  const totals = useMemo(() => (draft ? calculate(draft) : null), [draft]);
  useEffect(() => {
    if (!ready || !draft || !dirty.current || requireExplicitSave.current || (draft.status !== "Draft" && !editMode)) return;
    setSaveState("saving");
    autoSaveTimer.current = window.setTimeout(() => {
      const issued = draft.status !== "Draft" && syncedDraft.current?.status !== "Draft";
      const persisted = issued ? updateIssued(draft) : saveInvoice(draft);
      dirty.current = !persisted;
      setSaveState(persisted ? "saved" : "error");
    }, 650);
    return () => {
      if (autoSaveTimer.current !== null) window.clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
    };
  }, [draft, editMode, ready, saveInvoice, updateIssued]);
  useEffect(() => {
    if (storageError) setSaveState("error");
  }, [storageError]);
  const duplicate = (id: string) => {
    const copy = duplicateInvoice(id);
    if (!copy) { toast.error("Invoice could not be duplicated. Check available storage."); return; }
    toast.success(`Draft ${copy.number} created`);
    void navigate({ to: "/studio", search: { invoice: copy.id } });
  };
  const createNewInvoice = (method: PaymentMethod, source?: Invoice, proposal?: InvoiceDraftProposal) => {
    if (proposal) {
      const invoice = createInvoiceWithProposal(method, proposal);
      if (!invoice) { toast.error("The invoice proposal could not be saved. No draft was created. Check available storage and try again."); return; }
      setPaymentDialogOpen(false);
      void navigate({ to: "/studio", search: { invoice: invoice.id } });
      return;
    }
    const invoice = source ? newInvoiceFromIssued(source.id, method) : newInvoice(undefined, method);
    if (!invoice) { toast.error("A new invoice could not be created. Check available storage."); return; }
    setPaymentDialogOpen(false);
    void navigate({ to: "/studio", search: { invoice: invoice.id } });
  };
  const removeInvoice = () => {
    if (!deleteTarget) return false;
    const ids = deleteTarget.invoices.map(invoice => invoice.id);
    if (!deleteInvoices(ids)) { toast.error("Invoice could not be deleted. Check available storage."); return false; }
    toast.success(ids.length === 1 ? "Invoice deleted" : `${ids.length} invoices deleted`);
    setDeleteTarget(null);
    return true;
  };
  if (!ready)
    return (
      <main className="page-content">
        <p>Loading your private studio…</p>
      </main>
    );
  if (!draft)
    return (
      <main className="page-content studio-start">
        <header className="page-title-row">
          <div>
            <div className="eyebrow">INVOICE STUDIO</div>
            <h1>Create a considered invoice.</h1>
            <p className="page-subtitle">Build, review, and issue an invoice in one place.</p>
          </div>
          <div className="page-title-actions">
            {data.invoices.length > 0 && <Button className="delete-all-invoices-link" variant="link" onClick={() => setDeleteTarget({ invoices: data.invoices, label: `${data.invoices.length} invoice${data.invoices.length === 1 ? "" : "s"}`, all: true })}><Trash2 size={15} />Delete all invoices</Button>}
            <CreateInvoiceButton label="Create Invoice" onClick={() => setPaymentDialogOpen(true)} />
          </div>
        </header>
        <NewInvoiceFlow open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen} data={data} onCreate={createNewInvoice} />
        {data.invoices.length > 0 && (
          <div className="recent-list w-full">
            {data.invoices.slice(0, 10).map((i) => (
              <div className="studio-start-invoice-row" key={i.id}>
                <Button variant="ghost" className="studio-start-invoice-open" onClick={() => void navigate({ to: "/studio", search: { invoice: i.id } })}>
                  <span className="studio-start-invoice-main">
                    <span className="file-avatar studio-start-invoice-avatar" aria-hidden="true"><FileText size={16} /></span>
                    <span className="studio-start-invoice-label">{i.number} · {i.client?.name || "No client"}</span>
                  </span>
                </Button>
                <InvoiceStatusSelect invoice={i} />
                <RecordActionsMenu label={`invoice ${i.number}`} actions={[
                  { label: "Edit", icon: <Pencil size={15} />, onSelect: () => { void navigate({ to: "/invoices/$invoiceId/edit", params: { invoiceId: i.id } }); } },
                  { label: "Duplicate", icon: <Copy size={15} />, onSelect: () => duplicate(i.id) },
                  { label: "Delete", icon: <Trash2 size={15} />, destructive: true, onSelect: () => setDeleteTarget({ invoices: [i], label: `${i.number} · ${i.name}`, all: false }) },
                ]} />
              </div>
            ))}
          </div>
        )}
        <ConfirmDeleteDialog open={deleteTarget !== null} onOpenChange={open => { if (!open) setDeleteTarget(null); }} title={deleteTarget?.all ? "Delete all invoices?" : "Delete this invoice?"} description={deleteTarget?.all ? "This permanently removes every invoice record from your workspace." : "This permanently removes the invoice record from your workspace."} itemName={deleteTarget?.label} deleteLabel={deleteTarget?.all ? "Delete all invoices" : "Delete invoice"} onConfirm={removeInvoice} />
      </main>
    );
  const update = (changes: Partial<Invoice>) => {
    if (!Object.entries(changes).some(([key, value]) => !Object.is(draft[key as keyof Invoice], value))) return;
    dirty.current = true;
    setDraft((current) => (current ? { ...current, ...changes } : current));
  };
  const changeItem = (id: string, changes: Partial<LineItem>) =>
    update({ items: draft.items.map((item) => (item.id === id ? { ...item, ...changes } : item)) });
  const describeLineItem = async (item: LineItem) => {
    if (lock || aiDescriptionBusyItem) return;
    if (!draft.client?.id) { setAiDescriptionError("Choose a saved client before describing a service."); return; }
    if (!item.description.trim() && !item.detail.trim()) { setAiDescriptionError("Enter service or work details before generating a description."); return; }
    const controller = new AbortController();
    aiDescriptionAbort.current = controller;
    setAiDescriptionBusyItem(item.id);
    setAiDescriptionError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (controller.signal.aborted) return;
      if (!session?.access_token) throw new Error("Sign in again to use AI description writing.");
      const response = await fetch("/api/ai-assist", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ mode: "line-item-description", clientId: draft.client.id, invoiceId: draft.id, itemId: item.id, description: item.description, detail: item.detail }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string" ? result.error : "The description could not be generated. Please try again.";
        throw new Error(message);
      }
      if (!result || typeof result !== "object" || !("itemId" in result) || result.itemId !== item.id || !("description" in result) || typeof result.description !== "string" || !result.description.trim() || result.description.length > 1000) {
        throw new Error("The generated description could not be validated. Please try again.");
      }
      setAiDescriptionSuggestions(current => ({ ...current, [item.id]: result.description as string }));
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setAiDescriptionError(error instanceof Error ? error.message : "AI description writing is temporarily unavailable.");
    } finally {
      if (aiDescriptionAbort.current === controller) aiDescriptionAbort.current = null;
      setAiDescriptionBusyItem(current => current === item.id ? null : current);
    }
  };
  const acceptAiDescription = (itemId: string) => {
    const description = aiDescriptionSuggestions[itemId];
    if (!description) return;
    requireExplicitSave.current = true;
    if (autoSaveTimer.current !== null) window.clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = null;
    changeItem(itemId, { description });
    setAiDescriptionSuggestions(current => { const next = { ...current }; delete next[itemId]; return next; });
    toast.success("Description added to this line item. Save the draft to keep it.");
  };
  const savedServices = draft.client ? data.invoices
    .filter(invoice => invoice.id !== draft.id && invoice.status === "Sent" && invoice.client?.id === draft.client?.id)
    .flatMap(invoice => invoice.items.map(item => ({ description: item.description.trim(), detail: item.detail.trim() })))
    .filter((service, index, list) => (service.description || service.detail) && list.findIndex(other => other.description === service.description && other.detail === service.detail) === index)
    .slice(0, 20) : [];
  const changeElement = (id: string, changes: Partial<Element>) => {
    const selected = draft.elements.find((element) => element.id === id);
    const moveLogo = selected?.kind === "business" &&
      (typeof changes.x === "number" || typeof changes.y === "number");
    const dx = typeof changes.x === "number" && selected ? changes.x - selected.x : 0;
    const dy = typeof changes.y === "number" && selected ? changes.y - selected.y : 0;
    update({
      elements: draft.elements.map((element) => {
        if (element.id === id) return { ...element, ...changes };
        if (moveLogo && element.kind === "logo") return { ...element, x: element.x + dx, y: element.y + dy };
        return element;
      }),
    });
  };
  const changeElementTextStyle = (id: string, key: string, changes: { [StyleKey in keyof TypographyStyle]?: TypographyStyle[StyleKey] | undefined } | null) => {
    const element = draft.elements.find(item => item.id === id);
    if (!element) return;
    const textStyles = { ...(element.textStyles ?? {}) };
    if (changes === null) delete textStyles[key];
    else {
      const nextStyle = Object.fromEntries(Object.entries({ ...(textStyles[key] ?? {}), ...changes }).filter(([, value]) => value !== undefined)) as TypographyStyle;
      if (Object.keys(nextStyle).length) textStyles[key] = nextStyle;
      else delete textStyles[key];
    }
    update({ elements: draft.elements.map(item => item.id === id ? { ...item, textStyles } : item) });
  };
  const showDragFeedback = (element: Element, x: number, y: number) => {
    const tolerance = 5;
    const peers = draft.elements.filter((item) => item.id !== element.id && !item.hidden);
    const xCandidates = [x, x + element.width / 2, x + element.width];
    const yCandidates = [y, y + element.height / 2, y + element.height];
    const xTargets = [0, PAGE_WIDTH / 2, PAGE_WIDTH, ...peers.flatMap(item => [item.x, item.x + item.width / 2, item.x + item.width])];
    const yTargets = [0, PAGE_HEIGHT / 2, PAGE_HEIGHT, ...peers.flatMap(item => [item.y, item.y + item.height / 2, item.y + item.height])];
    const vertical = [...new Set(xCandidates.flatMap(point => xTargets.filter(target => Math.abs(point - target) <= tolerance)))];
    const horizontal = [...new Set(yCandidates.flatMap(point => yTargets.filter(target => Math.abs(point - target) <= tolerance)))];
    setDragFeedback({ id: element.id, x, y, vertical, horizontal });
  };
  const changeIssuerFields = (issuerFields: IssuerField[]) => {
    const businessElement = draft.elements.find((element) => element.kind === "business");
    const logoIndex = issuerFields.indexOf("logo");
    const fieldHeight = issuerFields.reduce((height, key) => height + (key === "logo" ? 46 : 22), 0);
    const minimumHeight = 53 + fieldHeight;
    update({
      issuerFields,
      elements: draft.elements.map((element) => {
        if (element.kind === "business") return { ...element, height: Math.max(element.height, minimumHeight) };
        if (element.kind === "logo" && businessElement) return { ...element, hidden: logoIndex < 0 };
        return element;
      }),
    });
  };
  const changeRecipientFields = (recipientFields: RecipientField[]) => update({ recipientFields });
  const changeTerms = (terms: Invoice["terms"]) => update({ terms });
  const changePaymentSummaryFields = (paymentSummaryFields: PaymentSummaryField[]) => update({ paymentSummaryFields });
  const changeCustomPaymentSummary = (customPaymentSummary: CustomPaymentSummaryRow[]) => update({ customPaymentSummary });
  const changeInlineField = (path: string, value: string): boolean => {
    const [group, ...rest] = path.split(".");
    const key = rest.pop() ?? "";
    const id = rest.join(".");
    if ((key === "email" || key === "payoneerEmail") && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast.error("Enter a valid email address.");
      return false;
    }
    if (group === "business" && key in draft.business) {
      const numeric = value;
      const boolean = value === "true";
      const nextValue = key === "vatRegistered" || key === "pricesInclusive" ? boolean : numeric;
      update({
        business: { ...draft.business, [key]: nextValue } as Invoice["business"],
        ...(key === "vatRegistered"
          ? { treatment: boolean ? draft.business.defaultTreatment : "unregistered" }
          : {}),
      });
      return true;
    }
    if (group === "client" && key) {
      const client = draft.client ?? { ...emptyClient, id: uid() };
      update({ client: { ...client, [key]: value } as Invoice["client"] });
      return true;
    }
    if (group === "invoice" && key in draft) {
      let next: unknown = value;
      if (["discount", "exchangeRate", "paymentTerms"].includes(key)) next = Number(value);
      if (["pricesInclusive", "taxReviewed", "qualifyingTurnover"].includes(key))
        next = value === "true";
      if (
        key === "discount" &&
        (!Number.isFinite(next) || (next as number) < 0 || (next as number) > 100)
      ) {
        toast.error("Discount must be between 0% and 100%.");
        return false;
      }
      if (key === "exchangeRate" && (!Number.isFinite(next) || (next as number) <= 0)) {
        toast.error("Enter a positive exchange rate.");
        return false;
      }
      if (key === "paymentTerms" && (!Number.isInteger(next) || (next as number) < 0 || (next as number) > 365)) {
        toast.error("Payment terms must be between 0 and 365 days.");
        return false;
      }
      update({ [key]: next } as Partial<Invoice>);
      return true;
    }
    if (group === "invoiceTerm" && key === "text" && id) {
      update({ terms: draft.terms.map((term) => term.id === id ? { ...term, text: value } : term) });
      return true;
    }
    if (group === "item" && id) {
      const numeric = key === "quantity" || key === "price";
      const next = numeric ? Number(value) : value;
      if (numeric && !Number.isFinite(next)) {
        toast.error("Enter a valid number.");
        return false;
      }
      if (key === "quantity" && (next as number) <= 0) {
        toast.error("Quantity must be greater than zero.");
        return false;
      }
      if (key === "price" && (next as number) < 0) {
        toast.error("Unit price cannot be negative.");
        return false;
      }
      update({
        items: draft.items.map((item) => (item.id === id ? { ...item, [key]: next } : item)),
      });
      return true;
    }
    if (group === "element" && key === "text" && id) {
      update({
        elements: draft.elements.map((element) =>
          element.id === id ? { ...element, text: value } : element,
        ),
      });
      return true;
    }
    if (group === "paymentSummary" && id && (key === "label" || key === "value")) {
      update({ customPaymentSummary: (draft.customPaymentSummary ?? []).map(row => row.id === id ? { ...row, [key]: value } : row) });
      return true;
    }
    if (group === "paymentSummaryLabel" && key) {
      update({ paymentSummaryLabels: { ...draft.paymentSummaryLabels, [key]: value } });
      return true;
    }
    return false;
  };
  const selectedElement = draft.elements.find((element) => element.id === selectedElementId);
  const selectElement = (id: string) => { setSelectedElementId(id); setLayoutOpen(true); };
  const typographyTargets = selectedElement ? typographyTargetsFor(selectedElement, draft) : [];
  const activeTypographyKey = typographyTargets.some(target => target.key === selectedTypographyKey)
    ? selectedTypographyKey
    : typographyTargets[0]?.key ?? "";
  const selectedTextStyle = selectedElement?.textStyles?.[activeTypographyKey] ?? {};
  const lock = (draft.status !== "Draft" && !editMode) || actionBusy;
  const suggestion = taxSuggestion(draft.business, draft.client);
  const changeStatus = (value: string) => {
    const next = applyInvoiceStatus(draft, value as Status);
    update({ status: next.status, statusOverride: next.statusOverride, issuedAt: next.issuedAt });
  };
  const savePdf = async () => {
    await document.fonts?.ready;
    const printable = document.querySelector(".print-document");
    if (!printable) {
      toast.error("The invoice is not ready to print yet.");
      return;
    }
    await Promise.all(
      Array.from(printable.querySelectorAll("img"), async (image) => {
        if (image.decode) await image.decode().catch(() => undefined);
      }),
    );
    const originalTitle = document.title;
    const fileName = invoicePdfFilename(draft);
    const restoreTitle = () => {
      document.title = originalTitle;
      window.removeEventListener("afterprint", restoreTitle);
    };
    document.title = fileName.replace(/\.pdf$/i, "");
    window.addEventListener("afterprint", restoreTitle, { once: true });
    try {
      window.print();
    } catch {
      restoreTitle();
      toast.error("The invoice print dialog could not be opened.");
    }
  };
  const saveDraftNow = async () => {
    if (!draft || draft.status !== "Draft" || actionBusy) return;
    setActionBusy(true);
    if (autoSaveTimer.current !== null) window.clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = null;
    setSaveState("saving");
    const synced = await saveDraft(draft, syncedDraft.current);
    dirty.current = false;
    requireExplicitSave.current = false;
    setSaveState(synced ? "saved" : "error");
    if (synced) toast.success("Draft saved to your studio");
    else toast.error("Draft is saved on this device, but Cloud sync could not be confirmed.");
    setActionBusy(false);
  };
  const issueDraft = async () => {
    if (!draft || draft.status !== "Draft" || actionBusy) return;
    setActionBusy(true);
    setSaveState("saving");
    const synced = await issueInvoice(draft, syncedDraft.current);
    dirty.current = false;
    requireExplicitSave.current = false;
    setSaveState(synced ? "saved" : "error");
    if (synced) toast.success(`Invoice ${draft.number} issued`);
    else toast.error("Invoice was updated locally, but Cloud sync could not be confirmed.");
    setActionBusy(false);
  };
  return (
    <main className={`studio ${previewMode ? "studio-preview" : ""}`}>
      <div className="studio-toolbar no-print">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Back to workspace"
          onClick={() => void navigate({ to: editMode ? "/invoices" : "/" })}
        >
          <span className="studio-back-label">Back</span>
        </Button>
        <label className="studio-name">
          <FileText className="studio-name-icon" size={16} aria-hidden="true" />
          <input
            aria-label="Invoice name"
            value={draft.name}
            onChange={(e) => update({ name: e.target.value })}
            disabled={lock}
          />
          <span>
            {editMode ? `Editing ${draft.number} · ${invoiceStatus(draft)}` : `${draft.status} · ${draft.number}`}
          </span>
        </label>
        <label className="snap-toggle" title="Snap elements to the selected grid spacing">
          <input type="checkbox" checked={snapToGrid} onChange={event => setSnapToGrid(event.target.checked)} disabled={lock} />
          <span>Snap</span>
        </label>
        <label className="grid-spacing-control"><span>Grid</span><input type="number" aria-label="Grid spacing in pixels" min={4} max={64} step={2} value={gridSpacing} onChange={event => setGridSpacing(Math.max(4, Math.min(64, Number(event.target.value) || 8)))} disabled={lock || !snapToGrid} /><span>px</span></label>
        <Button variant="outline" aria-label={previewMode ? "Return to editor" : "Preview invoice"} onClick={() => { setPreviewMode(value => !value); setMobilePanel(previewMode ? "details" : "preview"); }} aria-pressed={previewMode}>
          {previewMode ? <Pencil /> : <Eye />}
          <span className="button-text">{previewMode ? "Return to editor" : "Preview invoice"}</span>
        </Button>
        <Button variant="outline" onClick={() => void savePdf()} title="Print the invoice or save it as a PDF">
          <Printer />
          <span className="button-text">Save PDF</span>
        </Button>
        {draft.status !== "Draft" && <Button variant="outline" onClick={() => setSendInvoiceOpen(true)} aria-label="Send Invoice">
          <Send />
          <span className="button-text">Send Invoice</span>
        </Button>}
        {draft.status === "Draft" && <>
          <Button variant="outline" onClick={() => void saveDraftNow()} disabled={actionBusy} aria-label="Save Draft">
            <Save />
            <span className="button-text">Save Draft</span>
          </Button>
          <Button onClick={() => void issueDraft()} disabled={actionBusy} aria-label="Issue Invoice">
            <Send />
            <span className="button-text">{actionBusy ? "Saving…" : "Issue Invoice"}</span>
          </Button>
        </>}
      </div>
      <nav className="studio-mobile-tabs no-print" role="tablist" aria-label="Invoice editor areas">
        {([ ["details", "Invoice details"], ["preview", "Preview"], ["content", "Invoice content"] ] as const).map(([panel, label]) => <button key={panel} type="button" role="tab" aria-selected={mobilePanel === panel} onClick={() => { setMobilePanel(panel); setPreviewMode(false); }}>{label}</button>)}
      </nav>
      <div className={`studio-body studio-mobile-panel-${mobilePanel}`}>
        <section className="studio-left no-print">
          <h2 className="right-title"><SlidersHorizontal size={16} aria-hidden="true" />Invoice details</h2>
          <details className="studio-panel-section studio-disclosure studio-business-disclosure">
            <summary><span>Business details</span><small>Saved to this invoice</small></summary>
            <Field label="Business name"><input value={draft.business.name} onChange={event => update({ business: { ...draft.business, name: event.target.value } })} disabled={lock} /></Field>
            <Field label="Company logo URL · invoice only"><input value={draft.business.logo} onChange={event => update({ business: { ...draft.business, logo: event.target.value } })} disabled={lock} placeholder="https://… or a saved image URL" /></Field>
            <Field label="Website"><input type="url" value={draft.business.website} onChange={event => update({ business: { ...draft.business, website: event.target.value } })} disabled={lock} /></Field>
            <div className="form-grid"><Field label="Business email"><input type="email" value={draft.business.email} onChange={event => update({ business: { ...draft.business, email: event.target.value } })} disabled={lock} /></Field><Field label="Phone"><input type="tel" value={draft.business.phone} onChange={event => update({ business: { ...draft.business, phone: event.target.value } })} disabled={lock} /></Field></div>
            <Field label="Business address"><textarea value={draft.business.address} onChange={event => update({ business: { ...draft.business, address: event.target.value } })} disabled={lock} rows={2} /></Field>
            <div className="form-grid"><Field label="ARBK / FBN"><input value={draft.business.registrationNumber} onChange={event => update({ business: { ...draft.business, registrationNumber: event.target.value } })} disabled={lock} /></Field><Field label="Fiscal number"><input value={draft.business.fiscalNumber} onChange={event => update({ business: { ...draft.business, fiscalNumber: event.target.value } })} disabled={lock} /></Field></div>
            <Field label="VAT number"><input value={draft.business.vatNumber} onChange={event => update({ business: { ...draft.business, vatNumber: event.target.value } })} disabled={lock} /></Field>
          </details>
          <details className="studio-panel-section studio-disclosure studio-layout-disclosure" open={layoutOpen} onToggle={event => setLayoutOpen(event.currentTarget.open)}>
            <summary><span>Layout &amp; typography</span><small>{selectedElement?.name ?? "Select an element to edit"}</small></summary>
            <div className="layout-element-list">
              <h3>Invoice elements</h3>
            {draft.elements.map((element) => (
              <div
                className={`layer-row ${selectedElementId === element.id ? "selected" : ""}`}
                key={element.id}
              >
                <Button variant="ghost" onClick={() => selectElement(element.id)}>
                  {element.name}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={element.hidden ? "Show element" : "Hide element"}
                  disabled={lock}
                  onClick={() => changeElement(element.id, { hidden: !element.hidden })}
                >
                  {element.hidden ? "○" : "●"}
                </Button>
              </div>
            ))}
          </div>
          {selectedElement && (
            <div className="layout-controls">
              <h3>{selectedElement.name}</h3>
              <p className="studio-control-label">Position &amp; size <span>pixels</span></p>
              <div className="form-grid">
                <NumberField
                  label="X"
                  value={selectedElement.x}
                  onChange={(x) => changeElement(selectedElement.id, { x })}
                  disabled={lock || selectedElement.locked}
                  step={1}
                />
                <NumberField
                  label="Y"
                  value={selectedElement.y}
                  onChange={(y) => changeElement(selectedElement.id, { y })}
                  disabled={lock || selectedElement.locked}
                  step={1}
                />
                <NumberField
                  label="Width"
                  value={selectedElement.width}
                  onChange={(width) => changeElement(selectedElement.id, { width })}
                  disabled={lock || selectedElement.locked}
                  step={1}
                  min={24}
                />
                <NumberField
                  label="Height (px)"
                  value={selectedElement.height}
                  onChange={(height) => changeElement(selectedElement.id, { height })}
                  disabled={lock || (selectedElement.locked && selectedElement.kind !== "business")}
                  step={1}
                  min={1}
                />
              </div>
              {(selectedElement.kind === "heading" || selectedElement.kind === "text") && (
                <Field label="Text">
                  <textarea
                    value={selectedElement.text}
                    onChange={(e) => changeElement(selectedElement.id, { text: e.target.value })}
                    disabled={lock || selectedElement.locked}
                  />
                </Field>
              )}
              {!["logo", "divider", "spacer"].includes(selectedElement.kind) && <>
                <p className="studio-control-label">Typography <span>Individual text</span></p>
                <ChoiceField label="Text element" value={activeTypographyKey} onChange={setSelectedTypographyKey} disabled={lock || selectedElement.locked} options={typographyTargets.map(target => ({ value: target.key, label: target.label }))} />
                <Field label="Font weight">
                  <Select value={selectedTextStyle.fontWeight === undefined ? "inherit" : String(selectedTextStyle.fontWeight)} onValueChange={value => changeElementTextStyle(selectedElement.id, activeTypographyKey, value === "inherit" ? { fontWeight: undefined } : { fontWeight: Number(value) })} disabled={lock || selectedElement.locked}>
                    <SelectTrigger aria-label="Font weight"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="inherit">Inherit</SelectItem><SelectItem value="400">Regular</SelectItem><SelectItem value="500">Medium</SelectItem><SelectItem value="600">Semibold</SelectItem><SelectItem value="700">Bold</SelectItem></SelectContent>
                  </Select>
                </Field>
                <div className="property-icons" aria-label="Text formatting">
                  <Button variant="ghost" size="icon" aria-label="Bold" aria-pressed={selectedTextStyle.fontWeight === 700} title="Bold" disabled={lock || selectedElement.locked} onClick={() => changeElementTextStyle(selectedElement.id, activeTypographyKey, { fontWeight: selectedTextStyle.fontWeight === 700 ? 400 : 700 })}><Bold /></Button>
                  <Button variant="ghost" size="icon" aria-label="Italic" aria-pressed={Boolean(selectedTextStyle.italic)} title="Italic" disabled={lock || selectedElement.locked} onClick={() => changeElementTextStyle(selectedElement.id, activeTypographyKey, { italic: !selectedTextStyle.italic })}><Italic /></Button>
                  <Button variant="ghost" size="icon" aria-label="Underline" aria-pressed={Boolean(selectedTextStyle.underline)} title="Underline" disabled={lock || selectedElement.locked} onClick={() => changeElementTextStyle(selectedElement.id, activeTypographyKey, { underline: !selectedTextStyle.underline })}><Underline /></Button>
                </div>
                <div className="property-icons" aria-label="Text alignment">
                  <Button variant="ghost" size="icon" aria-label="Align left" aria-pressed={(selectedTextStyle.align ?? selectedElement.align) === "left"} title="Align left" disabled={lock || selectedElement.locked} onClick={() => changeElementTextStyle(selectedElement.id, activeTypographyKey, { align: "left" })}><AlignLeft /></Button>
                  <Button variant="ghost" size="icon" aria-label="Align center" aria-pressed={(selectedTextStyle.align ?? selectedElement.align) === "center"} title="Align center" disabled={lock || selectedElement.locked} onClick={() => changeElementTextStyle(selectedElement.id, activeTypographyKey, { align: "center" })}><AlignCenter /></Button>
                  <Button variant="ghost" size="icon" aria-label="Align right" aria-pressed={(selectedTextStyle.align ?? selectedElement.align) === "right"} title="Align right" disabled={lock || selectedElement.locked} onClick={() => changeElementTextStyle(selectedElement.id, activeTypographyKey, { align: "right" })}><AlignRight /></Button>
                </div>
                <div className="form-grid typography-numbers">
                  <NumberField label="Font size" value={selectedTextStyle.fontSize ?? selectedElement.fontSize} onChange={fontSize => changeElementTextStyle(selectedElement.id, activeTypographyKey, { fontSize })} min={6} max={72} step={1} disabled={lock || selectedElement.locked} />
                  <NumberField label="Line height" value={selectedTextStyle.lineHeight ?? selectedElement.lineHeight ?? 1.35} onChange={lineHeight => changeElementTextStyle(selectedElement.id, activeTypographyKey, { lineHeight })} min={0.7} max={3} step={0.05} disabled={lock || selectedElement.locked} />
                  <NumberField label="Letter spacing" value={selectedTextStyle.letterSpacing ?? selectedElement.letterSpacing} onChange={letterSpacing => changeElementTextStyle(selectedElement.id, activeTypographyKey, { letterSpacing })} min={-2} max={10} step={0.1} disabled={lock || selectedElement.locked} />
                </div>
                <Field label="Text color" className="element-text-color">
                  <input type="color" aria-label="Text color" value={colorPickerValue(selectedTextStyle.color ?? selectedElement.color, selectedElement.kind)} onChange={event => changeElementTextStyle(selectedElement.id, activeTypographyKey, { color: event.target.value })} disabled={lock || selectedElement.locked} />
                </Field>
                <Button type="button" variant="outline" size="sm" disabled={lock || selectedElement.locked || Object.keys(selectedTextStyle).length === 0} onClick={() => changeElementTextStyle(selectedElement.id, activeTypographyKey, null)}>Reset this text style</Button>
              </>}
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={selectedElement.locked}
                  onChange={(e) => changeElement(selectedElement.id, { locked: e.target.checked })}
                  disabled={lock}
                />
                Lock position
              </label>
            </div>
          )}
          </details>
          <div className="studio-panel-section studio-invoice-info">
            <h3>Invoice information</h3>
          <Field label="Invoice number">
            <input
              value={draft.number}
              onChange={(e) => update({ number: e.target.value })}
              disabled={lock}
            />
          </Field>
          {editMode && <ChoiceField label="Invoice status" value={invoiceStatus(draft)} onChange={changeStatus} disabled={lock} options={availableInvoiceStatuses(draft).map(status => ({ value: status, label: status }))} />}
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
          <NumberField label="Payment terms (days)" value={draft.paymentTerms} onChange={paymentTerms => update({ paymentTerms })} min={0} max={365} step={1} disabled={lock} />
          <ChoiceField label="Client" value={draft.client?.id ?? ""} onChange={(value) => {
                const client = data.clients.find((c) => c.id === value) ?? null;
                update({
                  client: client ? { ...client } : null,
                  currency: client?.currency ?? draft.currency,
                  ...(client
                    ? {
                        treatment: taxSuggestion(draft.business, client).treatment,
                        taxReviewed: false,
                        taxBasis: "",
                      }
                    : {}),
                });
              }} disabled={lock} options={[{value:"",label:"Choose a client"},...data.clients.map(c => ({value:c.id,label:c.company || c.name}))]} />
          <Button variant="outline" onClick={() => setClientOpen(true)}>
            Add client
          </Button>
          <ChoiceField label="Currency" value={draft.currency} onChange={(value) => update({ currency: value as Invoice["currency"] })} disabled={lock} options={["EUR","USD","GBP","CHF"].map(value => ({value,label:value}))} />
          </div>
          <details className="studio-panel-section studio-disclosure studio-tax-disclosure">
            <summary><span>Tax &amp; adjustments</span><small>VAT, discount, notes</small></summary>
          <ChoiceField label="VAT treatment" value={draft.treatment} onChange={(value) => update({ treatment: value as Invoice["treatment"] })} disabled={lock} options={[{value:"standard",label:`Standard ${draft.business.standardVatRate}%`},{value:"reduced",label:`Reduced ${draft.business.reducedVatRate}%`},...(["zero","exempt","outside","reverse","unregistered"] as const).map(value => ({value,label:value}))]} />
          <span className="field-hint">Suggestion: {suggestion.reason}</span>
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
          </details>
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
            {pageItems(draft.items).map((items, page) => (
              <div className={`invoice-paper paper-${draft.paper} canvas-page ${snapToGrid && !previewMode ? "canvas-grid-visible" : ""}`} key={page} style={snapToGrid && !previewMode ? { backgroundSize: `${gridSpacing}px ${gridSpacing}px` } : undefined}>
                {draft.elements
                  .filter((element) => !element.hidden)
                  .map((element) => (
                    <Rnd
                      key={`${page}-${element.id}`}
                      className={`document-element canvas-element kind-${element.kind} ${selectedElementId === element.id ? "element-selected" : ""} ${element.locked ? "element-locked" : ""}`}
                      position={{ x: element.x, y: element.y }}
                      size={{ width: element.width, height: element.height }}
                      {...(snapToGrid ? { dragGrid: [gridSpacing, gridSpacing] as [number, number] } : {})}
                      bounds="parent"
                      cancel=".inline-field-trigger, .inline-field-control, .invoice-field-actions, .invoice-add-field, .invoice-logo-remove, .invoice-term-add"
                      disableDragging={lock || element.locked || previewMode}
                      enableResizing={!lock && !previewMode && (!element.locked || element.kind === "business") ? element.kind === "business" ? { top: false, right: false, bottom: true, left: false, topRight: false, bottomRight: false, bottomLeft: false, topLeft: false } : true : false}
                      {...(element.kind === "business" ? { resizeHandleClasses: { bottom: "business-height-resize-handle" } } : {})}
                      {...(element.kind === "business" ? { resizeHandleStyles: { bottom: { position: "absolute" as const, bottom: -8, left: 0, width: "100%", height: 16, background: "transparent", cursor: "ns-resize" as const } } } : {})}
                      {...(element.kind === "business" ? { resizeHandleComponent: { bottom: <span className="business-height-resize-grip" aria-hidden="true" /> } } : {})}
                      minWidth={24}
                      minHeight={element.kind === "business" ? 1 : 16}
                      onMouseDown={() => selectElement(element.id)}
                      onDrag={(_event, position) => showDragFeedback(element, position.x, position.y)}
                      onDragStop={(_event, position) => { setDragFeedback(null); changeElement(element.id, { x: snapToGrid ? Math.round(position.x / gridSpacing) * gridSpacing : position.x, y: snapToGrid ? Math.round(position.y / gridSpacing) * gridSpacing : position.y }); }}
                      onResizeStop={(_event, _direction, ref, _delta, position) =>
                        (setDragFeedback(null), changeElement(element.id, {
                          x: position.x,
                          y: position.y,
                          width: ref.offsetWidth,
                          height: ref.offsetHeight,
                        }))
                      }
                    >
                      <div className="element-inner" style={elementStyle(element)}>
                        <ElementContent
                          element={element}
                          invoice={draft}
                          items={items}
                          page={page}
                          pages={pageItems(draft.items).length}
                          editable={!lock && !element.locked && !previewMode}
                          onFieldChange={changeInlineField}
                          onIssuerFieldsChange={changeIssuerFields}
                          onRecipientFieldsChange={changeRecipientFields}
                          onTermsChange={changeTerms}
                          onPaymentSummaryFieldsChange={changePaymentSummaryFields}
                          onCustomPaymentSummaryChange={changeCustomPaymentSummary}
                        />
                      </div>
                    </Rnd>
                  ))}
                {dragFeedback && dragFeedback.vertical.map((x, index) => <span aria-hidden="true" className="alignment-guide alignment-guide-vertical no-print" key={`v-${index}`} style={{ left: x }} />)}
                {dragFeedback && dragFeedback.horizontal.map((y, index) => <span aria-hidden="true" className="alignment-guide alignment-guide-horizontal no-print" key={`h-${index}`} style={{ top: y }} />)}
                {dragFeedback && <span className="drag-position-feedback no-print" style={{ left: dragFeedback.x, top: dragFeedback.y }}>{Math.round(dragFeedback.x)} × {Math.round(dragFeedback.y)}</span>}
              </div>
            ))}
          </div>
        </section>
        <aside className="studio-right no-print">
          <h2 className="right-title"><PanelRight size={16} aria-hidden="true" />Invoice content</h2>
          <p className="studio-panel-intro">Recipient, items and payment information</p>
          <div className="studio-panel-section">
            <details className="studio-disclosure" open>
            <summary><span>Recipient details</span><small>{draft.client?.company || draft.client?.name || "Choose a client in Invoice details"}</small></summary>
            {draft.client ? <>
              <div className="form-grid"><Field label="Contact name"><input value={draft.client.name} onChange={event => update({ client: { ...draft.client!, name: event.target.value } })} disabled={lock} /></Field><Field label="Company"><input value={draft.client.company} onChange={event => update({ client: { ...draft.client!, company: event.target.value } })} disabled={lock} /></Field></div>
              <Field label="Website"><input type="url" value={draft.client.website} onChange={event => update({ client: { ...draft.client!, website: event.target.value } })} disabled={lock} /></Field>
              <div className="form-grid"><Field label="Email"><input type="email" value={draft.client.email} onChange={event => update({ client: { ...draft.client!, email: event.target.value } })} disabled={lock} /></Field><Field label="Phone"><input type="tel" value={draft.client.phone} onChange={event => update({ client: { ...draft.client!, phone: event.target.value } })} disabled={lock} /></Field></div>
              <Field label="Billing address"><textarea rows={2} value={draft.client.address} onChange={event => update({ client: { ...draft.client!, address: event.target.value } })} disabled={lock} /></Field>
              <div className="form-grid"><Field label="Country"><input value={draft.client.country} onChange={event => update({ client: { ...draft.client!, country: event.target.value } })} disabled={lock} /></Field><Field label="Tax ID"><input value={draft.client.taxId} onChange={event => update({ client: { ...draft.client!, taxId: event.target.value } })} disabled={lock} /></Field></div>
              <div className="form-grid"><ChoiceField label="Recipient type" value={draft.client.type} onChange={value => update({ client: { ...draft.client!, type: value as Client["type"] } })} disabled={lock} options={[{ value: "Business", label: "Business" }, { value: "Individual", label: "Individual" }]} /><ChoiceField label="Recipient currency" value={draft.client.currency} onChange={value => update({ client: { ...draft.client!, currency: value as Invoice["currency"] } })} disabled={lock} options={["EUR", "USD", "GBP", "CHF"].map(value => ({ value, label: value }))} /></div>
            </> : <p className="field-hint">Choose a client in Invoice details to enter recipient information.</p>}
            </details>
          </div>
          <div className="studio-panel-section">
            <details className="studio-disclosure">
            <summary><span>Payment details</span><small>{draft.paymentMethod === "bank" ? "Bank transfer" : "Payoneer"}</small></summary>
            <ChoiceField label="Payment method" value={draft.paymentMethod} onChange={(method) => update({ paymentMethod: method as PaymentMethod, paymentInstructions: method === "payoneer" ? draft.business.payoneerInstructions : draft.business.notes })} disabled={lock} options={[{ value: "bank", label: "Local bank account" }, { value: "payoneer", label: "Payoneer" }]} />
            {draft.paymentMethod === "bank" ? <>
              <Field label="Bank name"><input value={draft.business.bankName} onChange={event => update({ business: { ...draft.business, bankName: event.target.value } })} disabled={lock} /></Field>
              <Field label="IBAN"><input value={draft.business.iban} onChange={event => update({ business: { ...draft.business, iban: event.target.value } })} disabled={lock} /></Field>
              <Field label="SWIFT / BIC"><input value={draft.business.swift} onChange={event => update({ business: { ...draft.business, swift: event.target.value } })} disabled={lock} /></Field>
            </> : <>
              <Field label="Payoneer email"><input type="email" value={draft.business.payoneerEmail} onChange={event => update({ business: { ...draft.business, payoneerEmail: event.target.value } })} disabled={lock} /></Field>
              <Field label="Payoneer customer ID"><input value={draft.business.payoneerCustomerId} onChange={event => update({ business: { ...draft.business, payoneerCustomerId: event.target.value } })} disabled={lock} /></Field>
            </>}
            <Field label="Payment instructions"><textarea rows={2} value={draft.paymentInstructions} onChange={event => update({ paymentInstructions: event.target.value })} disabled={lock} /></Field>
            </details>
          </div>
          <div className="studio-panel-section">
            <details className="studio-disclosure">
            <summary><span>Terms &amp; conditions</span><small>{draft.terms.length} terms</small></summary>
            <div className="section-heading"><h3>Terms & conditions</h3><Button size="sm" variant="outline" disabled={lock} onClick={() => update({ terms: [...draft.terms, { id: uid(), text: "" }] })}><Plus size={13} />Add term</Button></div>
            {draft.terms.map((term, index) => <div className="invoice-term-form-row" key={term.id}><span>{index + 1}.</span><textarea aria-label={`Term ${index + 1}`} rows={2} value={term.text} onChange={event => update({ terms: draft.terms.map(item => item.id === term.id ? { ...item, text: event.target.value } : item) })} disabled={lock} /><div><Button size="icon" variant="ghost" className="invoice-term-order-button" aria-label={`Move term ${index + 1} up`} disabled={lock || index === 0} onClick={() => update({ terms: [...draft.terms.slice(0, index - 1), draft.terms[index]!, draft.terms[index - 1]!, ...draft.terms.slice(index + 1)] })}>Up</Button><Button size="icon" variant="ghost" className="invoice-term-order-button" aria-label={`Move term ${index + 1} down`} disabled={lock || index === draft.terms.length - 1} onClick={() => update({ terms: [...draft.terms.slice(0, index), draft.terms[index + 1]!, draft.terms[index]!, ...draft.terms.slice(index + 2)] })}>Down</Button><Button size="icon" variant="ghost" aria-label={`Remove term ${index + 1}`} disabled={lock} onClick={() => update({ terms: draft.terms.filter(item => item.id !== term.id) })}><Trash2 size={13} /></Button></div></div>)}
            </details>
          </div>
          <h3 className="studio-panel-title"><ListChecks size={16} aria-hidden="true" />Line items</h3>
          {draft.items.map((item, index) => (
            <details className="studio-panel-section studio-item-disclosure" key={item.id} open={expandedLineItemId === item.id} onToggle={event => setExpandedLineItemId(event.currentTarget.open ? item.id : expandedLineItemId === item.id ? null : expandedLineItemId)}>
              <summary><span>Item {index + 1}</span><small>{item.description || "Add a description"} · {formatMoney(item.quantity * item.price, draft.currency)}</small></summary>
              <div className="studio-item-editor">
              <div className="section-heading">
                {draft.items.length > 1 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove item"
                    disabled={lock}
                    onClick={() => {
                      const nextItems = draft.items.filter((i) => i.id !== item.id);
                      update({ items: nextItems });
                      if (expandedLineItemId === item.id) setExpandedLineItemId(nextItems[0]?.id ?? null);
                    }}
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
              {savedServices.length > 0 && !lock && <Field label="Saved service for this client">
                <select aria-label={`Saved service for item ${index + 1}`} value="" onChange={event => {
                  const selected = savedServices[Number(event.target.value)];
                  if (selected) changeItem(item.id, { description: selected.description, detail: selected.detail });
                }}>
                  <option value="">Choose a saved service</option>
                  {savedServices.map((service, serviceIndex) => <option key={`${service.description}-${serviceIndex}`} value={serviceIndex}>{service.description || service.detail}</option>)}
                </select>
              </Field>}
              {!lock && <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" disabled={Boolean(aiDescriptionBusyItem) || (!item.description.trim() && !item.detail.trim()) || !draft.client?.id} onClick={() => void describeLineItem(item)}>
                    {aiDescriptionBusyItem === item.id ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
                    {aiDescriptionBusyItem === item.id ? "Generating…" : "Describe with AI"}
                  </Button>
                  {aiDescriptionBusyItem === item.id && <Button type="button" variant="ghost" onClick={() => aiDescriptionAbort.current?.abort()}><X size={15} />Cancel</Button>}
                </div>
                {aiDescriptionSuggestions[item.id] && <div className="rounded-md border bg-muted/30 p-3 text-sm" aria-label={`Generated description suggestion for item ${index + 1}`}>
                  <p className="mb-3 whitespace-pre-wrap">{aiDescriptionSuggestions[item.id]}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" onClick={() => acceptAiDescription(item.id)}><Check size={14} />Use description</Button>
                    <Button type="button" size="sm" variant="outline" disabled={Boolean(aiDescriptionBusyItem)} onClick={() => void describeLineItem(item)}><RotateCw size={14} />Regenerate</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setAiDescriptionSuggestions(current => { const next = { ...current }; delete next[item.id]; return next; })}>Discard</Button>
                  </div>
                </div>}
              </div>}
              {aiDescriptionError && <p role="alert" className="text-sm text-destructive">{aiDescriptionError}</p>}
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
            </details>
          ))}
          {!lock && (
            <Button
              variant="outline"
              onClick={() => {
                const item = { id: uid(), description: "", detail: "", quantity: 1, price: 0 };
                setExpandedLineItemId(item.id);
                update({ items: [...draft.items, item] });
              }}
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
          {draft.status === "Sent" && (lock || editMode) && (
            <PaymentControl
              invoice={draft}
              onChanged={(next) => {
                const persisted = updateIssued(next);
                if (persisted) {
                  dirty.current = false;
                  setDraft(next);
                  toast.success("Payment recorded");
                } else {
                  toast.error("Payment could not be saved. The invoice remains unchanged.");
                }
              }}
            />
          )}
        </aside>
      </div>
      <div className="studio-statusbar no-print">
        <span className={`save-state save-state-${saveState}`}>
          {saveState === "saving" || cloudStatus === "syncing"
            ? "Saving…"
            : cloudStatus === "error"
              ? "Cloud sync failed"
              : cloudStatus === "synced"
                ? "Saved to Cloud"
                : saveState === "error"
                  ? "Not saved"
                  : "Saved on this device"}
        </span>
        <span>
          Tax treatment suggestion is informational; confirm your obligations before issuing.
        </span>
        {dragFeedback && <span className="drag-position-status">X {Math.round(dragFeedback.x)} · Y {Math.round(dragFeedback.y)} px{snapToGrid ? ` · Snap ${gridSpacing}px` : ""}</span>}
        <strong>{totals ? formatMoney(totals.total, draft.currency) : ""}</strong>
      </div>
      <ClientDialog
        open={clientOpen}
        onOpenChange={setClientOpen}
        onSaved={(client) => update({ client: { ...client } })}
      />
      <SendInvoiceDialog open={sendInvoiceOpen} onOpenChange={setSendInvoiceOpen} invoice={draft} />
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

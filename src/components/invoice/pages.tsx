import { useEffect, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, Copy, Download, FileText, Pencil, Plus, Save, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { InvoiceDocument } from "./document";
import { PaymentMethodDialog } from "./payment-method-dialog";
import { ConfirmDeleteDialog } from "./confirm-delete-dialog";
import { RecordActionsMenu } from "./record-actions-menu";
import { ChoiceField, Field, NumberField } from "./fields";
import { useStudio } from "@/lib/invoice/store";
import {
  calculate,
  formatMoney,
  initialData,
  invoiceStatus,
  previewInvoice,
  quarterlyTaxEstimate,
  validBackup,
  type Client,
  type Business,
  type Invoice,
  type Template,
} from "@/lib/invoice/model";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { CreateInvoiceButton } from "./create-invoice-button";

const settingsSections = [
  { id: "settings-business", label: "Business" },
  { id: "settings-tax", label: "Tax profile" },
  { id: "settings-payment", label: "Invoice defaults" },
  { id: "settings-portability", label: "Data portability" },
] as const;

export function InvoicesPage() {
  const { data, newInvoice, duplicateInvoice, deleteInvoices } = useStudio();
  const navigate = useNavigate();
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{ ids: string[]; label: string } | null>(null);
  const create = (method: import("@/lib/invoice/model").PaymentMethod) => {
    const invoice = newInvoice(undefined, method);
    setPaymentDialogOpen(false);
    void navigate({ to: "/studio", search: { invoice: invoice.id } });
  };
  const removeInvoices = () => {
    if (!deleteTarget) return false;
    const removed = deleteInvoices(deleteTarget.ids);
    if (!removed) { toast.error("Selected invoices could not be deleted. Check available storage."); return false; }
    toast.success(deleteTarget.ids.length === 1 ? "Invoice deleted" : `${deleteTarget.ids.length} invoices deleted`);
    setSelectedIds(current => current.filter(id => !deleteTarget.ids.includes(id)));
    setDeleteTarget(null);
    return true;
  };
  const duplicate = (id: string) => {
    const copy = duplicateInvoice(id);
    if (!copy) { toast.error("Invoice could not be duplicated. Check available storage."); return; }
    toast.success(`Draft ${copy.number} created`);
    void navigate({ to: "/studio", search: { invoice: copy.id } });
  };
  return (
    <main className="page-content">
      <header className="page-title-row">
        <div>
          <div className="eyebrow">YOUR STUDIO / RECORDS</div>
          <h1>
            Invoices<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">Every draft and issued invoice, together.</p>
        </div>
        {selectedIds.length > 0 && <Button variant="destructive" onClick={() => setDeleteTarget({ ids: selectedIds, label: `${selectedIds.length} selected invoice${selectedIds.length === 1 ? "" : "s"}` })}><Trash2 size={15} />Delete selected · {selectedIds.length}</Button>}
        <CreateInvoiceButton onClick={() => setPaymentDialogOpen(true)} />
      </header>
      {data.invoices.length ? (
        <div className="table-scroll">
          <table className="data-table invoices-data-table">
            <thead>
              <tr>
                <th><Checkbox aria-label="Select all invoices" checked={data.invoices.length > 0 && selectedIds.length === data.invoices.length} onCheckedChange={checked => setSelectedIds(checked ? data.invoices.map(invoice => invoice.id) : [])} /></th>
                <th>INVOICE</th>
                <th>CLIENT</th>
                <th>STATUS</th>
                <th className="amount-cell">AMOUNT</th>
                <th><span className="sr-only">ACTIONS</span></th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((i) => (
                <tr key={i.id} className="invoice-record-row" onClick={(event) => {
                  if ((event.target as HTMLElement).closest("a, button, input, [role=checkbox]")) return;
                  void navigate({ to: "/invoices/$invoiceId/edit", params: { invoiceId: i.id } });
                }}>
                  <td><Checkbox aria-label={`Select invoice ${i.number}`} checked={selectedIds.includes(i.id)} onCheckedChange={checked => setSelectedIds(current => checked ? [...current, i.id] : current.filter(id => id !== i.id))} /></td>
                  <td data-label="Invoice">
                    <Link
                      className="invoice-table-link"
                      to="/invoices/$invoiceId/edit"
                      params={{ invoiceId: i.id }}
                      aria-label={`Open invoice ${i.number} for editing`}
                    >
                      <strong>{i.number}</strong>
                      <span className="secondary">{i.name}</span>
                    </Link>
                  </td>
                  <td data-label="Client">{i.client?.company || i.client?.name || "—"}</td>
                  <td data-label="Status"><span className={`status status-${invoiceStatus(i).replaceAll(" ", "-").toLowerCase()}`}>{invoiceStatus(i)}</span></td>
                  <td className="amount-cell" data-label="Amount">{formatMoney(calculate(i).total, i.currency)}</td>
                  <td data-label="Actions"><div className="row-actions"><RecordActionsMenu label={`invoice ${i.number}`} actions={[
                    { label: "Edit", icon: <Pencil size={15} />, onSelect: () => { void navigate({ to: "/invoices/$invoiceId/edit", params: { invoiceId: i.id } }); } },
                    { label: "Duplicate", icon: <Copy size={15} />, onSelect: () => duplicate(i.id) },
                    { label: "Delete", icon: <Trash2 size={15} />, destructive: true, onSelect: () => setDeleteTarget({ ids: [i.id], label: `${i.number} · ${i.name}` }) },
                  ]} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No invoices yet." />
      )}
      <PaymentMethodDialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen} onSelect={create} bankName={data.business.bankName} iban={data.business.iban} payoneerEmail={data.business.payoneerEmail} />
      <ConfirmDeleteDialog open={deleteTarget !== null} onOpenChange={open => { if (!open) setDeleteTarget(null); }} title={deleteTarget?.ids.length === 1 ? "Delete this invoice?" : "Delete selected invoices?"} description="This permanently removes the selected invoice records from your workspace." itemName={deleteTarget?.label} deleteLabel={deleteTarget?.ids.length === 1 ? "Delete invoice" : `Delete ${deleteTarget?.ids.length ?? 0} invoices`} onConfirm={removeInvoices} />
    </main>
  );
}
export function ClientsPage() {
  const { data, deleteClient } = useStudio();
  const navigate = useNavigate();
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const removeClient = () => {
    if (!deleteTarget) return false;
    const removed = deleteClient(deleteTarget.id);
    if (removed) { toast.success("Client deleted"); setDeleteTarget(null); return true; }
    toast.error("Client could not be deleted. Check available storage.");
    return false;
  };
  return (
    <main className="page-content">
      <header className="page-title-row">
        <div>
          <div className="eyebrow">YOUR STUDIO / PEOPLE</div>
          <h1>
            Clients<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">Save billing details to use them again.</p>
        </div>
        <Button
          onClick={() => { void navigate({ to: "/clients/new" }); }}
        >
          <Plus />
          New client
        </Button>
      </header>
      {data.clients.length ? (
        <div className="table-scroll">
          <table className="data-table clients-data-table">
            <thead>
              <tr>
                <th>CLIENT</th>
                <th>EMAIL</th>
                <th>COUNTRY</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {data.clients.map((c) => (
                <tr key={c.id} className="invoice-record-row" onClick={(event) => {
                  if ((event.target as HTMLElement).closest("a, button, input, [role=checkbox]")) return;
                  void navigate({ to: "/clients/$clientId/edit", params: { clientId: c.id } });
                }}>
                  <td data-label="Client">
                    <Link className="invoice-table-link" to="/clients/$clientId/edit" params={{ clientId: c.id }} aria-label={`Open ${c.company || c.name} for editing`}>
                      <strong>{c.company || c.name}</strong>
                    </Link>
                    <span className="secondary">{c.name}</span>
                  </td>
                  <td data-label="Email">{c.email || "—"}</td>
                  <td data-label="Country">{c.country}</td>
                  <td data-label="Actions"><div className="row-actions"><RecordActionsMenu label={`client ${c.company || c.name}`} actions={[
                    { label: "Edit", icon: <Pencil size={15} />, onSelect: () => { void navigate({ to: "/clients/$clientId/edit", params: { clientId: c.id } }); } },
                    { label: "Delete", icon: <Trash2 size={15} />, destructive: true, onSelect: () => setDeleteTarget(c) },
                  ]} /></div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Your client list is ready." />
      )}
      <ConfirmDeleteDialog open={deleteTarget !== null} onOpenChange={value => { if (!value) setDeleteTarget(null); }} title="Delete this client?" description="This permanently removes the saved client profile. Existing invoices keep their recipient snapshots." itemName={deleteTarget ? `${deleteTarget.company || deleteTarget.name}${deleteTarget.email ? ` · ${deleteTarget.email}` : ""}` : undefined} deleteLabel="Delete client" onConfirm={removeClient} />
    </main>
  );
}
export function TemplatesPage() {
  const { data, saveBusiness, deleteTemplate } = useStudio();
  const [deleteTarget, setDeleteTarget] = useState<Template | null>(null);
  const removeTemplate = () => {
    if (!deleteTarget) return false;
    const removed = deleteTemplate(deleteTarget.id);
    if (!removed) { toast.error("Template could not be deleted. Check available storage."); return false; }
    toast.success("Template deleted");
    setDeleteTarget(null);
    return true;
  };
  return (
    <main className="page-content">
      <header className="page-title-row">
        <div>
          <div className="eyebrow">YOUR STUDIO / STYLE</div>
          <h1>
            Templates<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">A considered starting point for every invoice.</p>
        </div>
      </header>
      <div className="template-grid">
        {data.templates.map((t) => {
          const invoice = data.invoices[0] ?? previewInvoice(data);
          return (
            <article className="template-card" key={t.id}>
              <div className="template-preview">
                <div className="template-preview-inner">
                  <InvoiceDocument
                    invoice={{
                      ...invoice,
                      business: data.business,
                      elements: t.elements,
                      paper: t.paper,
                    }}
                    imageAssets={data.imageAssets}
                  />
                </div>
              </div>
              <div className="template-card-info">
                <div className="template-card-heading"><h2>{t.name}</h2><RecordActionsMenu label={`template ${t.name}`} actions={[
                  ...(t.id !== data.business.defaultTemplate ? [{ label: "Set as default", icon: <Check size={15} />, onSelect: () => {
                    if (saveBusiness({ ...data.business, defaultTemplate: t.id })) toast.success(`${t.name} set as the default template`);
                    else toast.error("Default template could not be saved");
                  } }] : []),
                  ...(t.id !== data.business.defaultTemplate && data.templates.length > 1 ? [{ label: "Delete", icon: <Trash2 size={15} />, destructive: true, onSelect: () => setDeleteTarget(t) }] : []),
                ]} /></div>
                <p>{t.description}</p>
                <span className="small-tag">
                  {t.id === data.business.defaultTemplate ? "DEFAULT" : "TEMPLATE"}
                </span>
              </div>
            </article>
          );
        })}
      </div>
      <ConfirmDeleteDialog open={deleteTarget !== null} onOpenChange={open => { if (!open) setDeleteTarget(null); }} title="Delete this template?" description="This removes the template from your saved styles. Existing invoices keep their current layout." itemName={deleteTarget?.name} deleteLabel="Delete template" onConfirm={removeTemplate} />
    </main>
  );
}
export function SettingsPage() {
  const { data, ready, saveBusiness, saveTaxPayment, replace, storageError } = useStudio();
  const [business, setBusiness] = useState(data.business);
  const [savedBusiness, setSavedBusiness] = useState(data.business);
  const [businessInitialized, setBusinessInitialized] = useState(false);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [activeSettingsSection, setActiveSettingsSection] = useState("settings-business");
  const settingsDirty = JSON.stringify(business) !== JSON.stringify(savedBusiness);
  useEffect(() => {
    if (!ready) return;
    if (!businessInitialized) {
      setBusiness(data.business);
      setSavedBusiness(data.business);
      setBusinessInitialized(true);
    } else if (!settingsDirty && JSON.stringify(savedBusiness) !== JSON.stringify(data.business)) {
      setBusiness(data.business);
      setSavedBusiness(data.business);
    }
  }, [data.business, ready, settingsDirty, businessInitialized, savedBusiness]);
  const saveSettings = () => {
    if (!businessInitialized || !settingsDirty || saving) return;
    setSaving(true);
    const persisted = saveBusiness(business);
    setSaving(false);
    if (persisted) {
      setSavedBusiness(business);
      toast.success("Settings saved");
    }
    else toast.error("Settings could not be saved");
  };
  const onSettingsTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const nextIndex = event.key === "ArrowRight" ? (index + 1) % settingsSections.length
      : event.key === "ArrowLeft" ? (index - 1 + settingsSections.length) % settingsSections.length
      : event.key === "Home" ? 0
      : event.key === "End" ? settingsSections.length - 1
      : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = settingsSections[nextIndex]!;
    setActiveSettingsSection(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };
  const uploadCompanyLogo = async (file?: File) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
      toast.error("Choose a PNG, JPG, WebP, or GIF logo.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo files must be 2 MB or smaller.");
      return;
    }
    try {
      const original = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read logo"));
        reader.onerror = () => reject(new Error("Could not read logo"));
        reader.readAsDataURL(file);
      });
      const image = new Image();
      image.src = original;
      await image.decode();
      const scale = Math.min(1, 1200 / image.naturalWidth, 800 / image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not process logo");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const logo = canvas.toDataURL("image/webp", 0.88);
      if (logo.length > 1_200_000) throw new Error("This logo is too detailed. Choose a smaller image file.");
      setBusiness((current) => ({ ...current, logo }));
      toast.success("Logo added. Save settings to apply it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "This logo could not be read.");
    }
  };
  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `invoicely-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!validBackup(parsed)) throw new Error("This file is not a valid Invoicely backup.");
      const persisted = replace(parsed);
      setBusiness(parsed.business);
      setSavedBusiness(parsed.business);
      setMessage(
        persisted ? "Records imported." : "Records imported but could not be saved.",
      );
      if (persisted) toast.success("Records imported");
      else toast.error("Record import could not be saved");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not read this backup.");
    }
  };
  if (!ready)
    return (
      <main className="page-content">
        <p>Loading your private studio…</p>
      </main>
    );
  return (
    <main className="page-content">
      <header className="page-title-row">
        <div>
          <div className="eyebrow">BUSINESS / CONFIGURATION</div>
          <h1>
            Business Settings<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">Business identity, tax details, and invoice defaults.</p>
        </div>
        <Button onClick={saveSettings} disabled={!businessInitialized || !settingsDirty || saving}>
          <Save />
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </header>
      <nav className="settings-tabs" role="tablist" aria-label="Business settings sections">
        {settingsSections.map((section, index) => (
          <button key={section.id} id={`tab-${section.id}`} type="button" role="tab" aria-selected={activeSettingsSection === section.id} aria-controls={`panel-${section.id}`} tabIndex={activeSettingsSection === section.id ? 0 : -1} onClick={() => setActiveSettingsSection(section.id)} onKeyDown={event => onSettingsTabKeyDown(event, index)}>
            {section.label}
          </button>
        ))}
      </nav>
      <section id="panel-settings-business" role="tabpanel" aria-labelledby="tab-settings-business" hidden={activeSettingsSection !== "settings-business"} className="settings-section settings-form">
        <h2 id="settings-business" className="settings-anchor">Your business</h2>
        <p>These details are saved into each new invoice as a snapshot.</p>
        <div className="form-grid">
          <Field label="Business name">
            <input
              value={business.name}
              onChange={(e) => setBusiness({ ...business, name: e.target.value })}
            />
          </Field>
          <Field label="Email">
            <input
              type="email"
              value={business.email}
              onChange={(e) => setBusiness({ ...business, email: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Billing address">
          <textarea
            value={business.address}
            onChange={(e) => setBusiness({ ...business, address: e.target.value })}
          />
        </Field>
        <div className="form-grid">
          <Field label="Phone">
            <input
              type="tel"
              value={business.phone}
              onChange={(e) => setBusiness({ ...business, phone: e.target.value })}
            />
          </Field>
          <Field label="Website">
            <input
              type="url"
              value={business.website}
              onChange={(e) => setBusiness({ ...business, website: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Company logo">
          <div className="business-logo-upload">
            {business.logo && <img src={business.logo} alt="Saved company logo preview" />}
            <input aria-label="Upload company logo" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => { uploadCompanyLogo(event.target.files?.[0]); event.currentTarget.value = ""; }} />
            {business.logo && <Button type="button" variant="ghost" onClick={() => setBusiness({ ...business, logo: "" })}>Remove saved logo</Button>}
          </div>
          <span className="field-hint">PNG, JPG, WebP, or GIF · up to 2 MB. New invoices use this saved image; existing invoices keep their copy.</span>
        </Field>
        <div className="form-grid">
          <Field label="FBN Number">
            <input
              value={business.registrationNumber}
              onChange={(e) => setBusiness({ ...business, registrationNumber: e.target.value })}
            />
          </Field>
          <Field label="Fiscal number">
            <input
              value={business.fiscalNumber}
              onChange={(e) => setBusiness({ ...business, fiscalNumber: e.target.value })}
            />
          </Field>
        </div>
      </section>
      <section id="panel-settings-tax" role="tabpanel" aria-labelledby="tab-settings-tax" hidden={activeSettingsSection !== "settings-tax"} className="settings-section settings-form">
        <h2>Tax profile</h2>
        <p>Business tax is estimated separately from invoice totals. Confirm your regime with ATK or an accountant.</p>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={business.vatRegistered}
            onChange={(e) => setBusiness({ ...business, vatRegistered: e.target.checked })}
          />
          Registered for Kosovo VAT
        </label>
        {business.vatRegistered && (
          <div className="form-grid">
            <Field label="VAT number">
              <input
                value={business.vatNumber}
                onChange={(e) => setBusiness({ ...business, vatNumber: e.target.value })}
              />
            </Field>
            <Field label="Registration effective date">
              <input
                type="date"
                value={business.vatDate}
                onChange={(e) => setBusiness({ ...business, vatDate: e.target.value })}
              />
            </Field>
            <ChoiceField label="Default VAT rate" value={business.defaultTreatment} onChange={(value) => setBusiness({ ...business, defaultTreatment: value as typeof business.defaultTreatment })} options={[{value:"standard",label:`Standard ${business.standardVatRate}%`},{value:"reduced",label:`Reduced ${business.reducedVatRate}%`}]} />
            <NumberField label="Standard VAT rate (%)" value={business.standardVatRate} onChange={(standardVatRate) => setBusiness({ ...business, standardVatRate })} min={0} max={100} step={0.5} />
            <NumberField label="Reduced VAT rate (%)" value={business.reducedVatRate} onChange={(reducedVatRate) => setBusiness({ ...business, reducedVatRate })} min={0} max={100} step={0.5} />
          </div>
        )}
        <NumberField label="VAT registration threshold (€)" value={business.vatRegistrationThreshold} onChange={(vatRegistrationThreshold) => setBusiness({ ...business, vatRegistrationThreshold })} min={1} step={1000} />
        <div className="form-grid">
          <Field label="Legal entity">
            <Select value={business.legalEntityType} onValueChange={(legalEntityType) => setBusiness({ ...business, legalEntityType: legalEntityType as typeof business.legalEntityType })}>
              <SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                <SelectItem value="individual-business">Individual business (FBN)</SelectItem>
                <SelectItem value="company">Company</SelectItem>
                <SelectItem value="partnership">Partnership</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Income tax regime">
            <Select value={business.incomeTaxRegime} onValueChange={(incomeTaxRegime) => setBusiness({ ...business, incomeTaxRegime: incomeTaxRegime as typeof business.incomeTaxRegime })}>
              <SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                <SelectItem value="unconfigured">Choose / not configured</SelectItem>
                <SelectItem value="gross-turnover">Quarterly gross income</SelectItem>
                <SelectItem value="net-profit">Net profit estimate</SelectItem>
                <SelectItem value="corporate">Corporate income tax</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Business activity">
            <Select value={business.activityType} onValueChange={(activityType) => setBusiness({ ...business, activityType: activityType as typeof business.activityType, grossTaxRate: activityType === "trade" ? 3 : activityType === "services" ? 9 : business.grossTaxRate })}>
              <SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                <SelectItem value="services">Services / professional</SelectItem>
                <SelectItem value="trade">Trade / commercial</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <NumberField label="Expected annual gross income (€)" value={business.annualGrossIncome} onChange={(annualGrossIncome) => setBusiness({ ...business, annualGrossIncome })} min={0} step={500} />
          {business.incomeTaxRegime === "gross-turnover" && <NumberField label="Quarterly gross tax rate (%)" value={business.grossTaxRate} onChange={(grossTaxRate) => setBusiness({ ...business, grossTaxRate })} min={0} max={100} step={0.5} />}
          {business.incomeTaxRegime === "net-profit" || business.incomeTaxRegime === "corporate" ? <>
            <NumberField label="Estimated quarterly taxable profit (€)" value={business.estimatedQuarterlyTaxableProfit} onChange={(estimatedQuarterlyTaxableProfit) => setBusiness({ ...business, estimatedQuarterlyTaxableProfit })} min={0} step={100} />
            <NumberField label="Estimated income tax rate (%)" value={business.incomeTaxRate} onChange={(incomeTaxRate) => setBusiness({ ...business, incomeTaxRate })} min={0} max={100} step={0.5} />
          </> : null}
          <NumberField label="Pension contribution rate (%)" value={business.pensionRate} onChange={(pensionRate) => setBusiness({ ...business, pensionRate })} min={10} max={30} step={0.5} />
          <NumberField label="Estimated quarterly pension base (€)" value={business.estimatedQuarterlyPensionBase} onChange={(estimatedQuarterlyPensionBase) => setBusiness({ ...business, estimatedQuarterlyPensionBase })} min={0} step={100} />
          <NumberField label="Minimum quarterly pension (€)" value={business.minimumQuarterlyPension} onChange={(minimumQuarterlyPension) => setBusiness({ ...business, minimumQuarterlyPension })} min={0} step={10} />
        </div>
        <p className="field-hint">Quarterly gross-income estimates use 3% for trade or 9% for services, with minimum €37.50 when a quarter has income. Eligibility depends on entity type and annual gross income (individual businesses up to €50,000; small corporations up to €30,000). Pension contributions are tracked separately; update the minimum when the wage regulation changes. This is a planning estimate, not a filing.</p>
        <TaxQuarterlySummary business={business} invoices={data.invoices} payments={data.taxPayments} year={new Date().getFullYear()} onPaymentChange={saveTaxPayment} />
      </section>
      <section id="panel-settings-payment" role="tabpanel" aria-labelledby="tab-settings-payment" hidden={activeSettingsSection !== "settings-payment"} className="settings-section settings-form">
        <h2>Payment & invoice defaults</h2>
        <h3 className="settings-subheading">Local bank account</h3>
        <div className="form-grid">
          <Field label="Bank name">
            <input
              value={business.bankName}
              onChange={(e) => setBusiness({ ...business, bankName: e.target.value })}
            />
          </Field>
          <Field label="IBAN">
            <input
              value={business.iban}
              onChange={(e) => setBusiness({ ...business, iban: e.target.value })}
            />
          </Field>
          <Field label="SWIFT / BIC">
            <input
              value={business.swift}
              onChange={(e) => setBusiness({ ...business, swift: e.target.value })}
            />
          </Field>
          <ChoiceField label="Currency" value={business.currency} onChange={(value) => setBusiness({ ...business, currency: value as typeof business.currency })} options={["EUR","USD","GBP","CHF"].map(value => ({value,label:value}))} />
          <Field label="Invoice prefix">
            <input
              value={business.prefix}
              onChange={(e) => setBusiness({ ...business, prefix: e.target.value })}
            />
          </Field>
          <NumberField
            label="Next invoice number"
            value={business.nextNumber}
            onChange={(nextNumber) => setBusiness({ ...business, nextNumber })}
            step={1}
            min={1}
          />
          <NumberField
            label="Payment terms (days)"
            value={business.paymentTerms}
            onChange={(paymentTerms) => setBusiness({ ...business, paymentTerms })}
            step={1}
            max={365}
          />
        </div>
        <h3 className="settings-subheading">Payoneer</h3>
        <p className="field-hint">Saved to your business profile and copied to new Payoneer invoices.</p>
        <div className="form-grid">
          <Field label="Payoneer email"><input type="email" autoComplete="email" value={business.payoneerEmail} onChange={(e) => setBusiness({ ...business, payoneerEmail: e.target.value })} placeholder="payments@example.com" /></Field>
          <Field label="Customer ID"><input value={business.payoneerCustomerId} onChange={(e) => setBusiness({ ...business, payoneerCustomerId: e.target.value })} placeholder="Optional" /></Field>
          <Field label="Additional payment information" className="field-span"><textarea value={business.payoneerInstructions} onChange={(e) => setBusiness({ ...business, payoneerInstructions: e.target.value })} placeholder="Payment reference, preferred currency, or other instructions" /></Field>
        </div>
        <ChoiceField label="Default invoice template" value={business.defaultTemplate} onChange={(defaultTemplate) => setBusiness({ ...business, defaultTemplate })} options={data.templates.map(template => ({value:template.id,label:template.name}))} />
        <Field label="Default payment instructions">
          <textarea
            value={business.notes}
            onChange={(e) => setBusiness({ ...business, notes: e.target.value })}
          />
        </Field>
        <Field label="Default legal terms">
          <textarea value={business.legalTerms} onChange={(e) => setBusiness({ ...business, legalTerms: e.target.value })} placeholder="Optional service, delivery, or late-payment terms" />
        </Field>
      </section>
      <section id="panel-settings-portability" role="tabpanel" aria-labelledby="tab-settings-portability" hidden={activeSettingsSection !== "settings-portability"} className="settings-section">
        <h2>Data portability</h2>
        <p>Download a portable copy of your studio data or restore records from a file.</p>
        <div className="backup-actions">
          <Button variant="outline" onClick={exportBackup}>
            <Download />
            Export data
          </Button>
          <label className="button button-outline">
            <Upload />
            Import data
            <input
              type="file"
              accept="application/json,.json"
              className="hidden-file"
              onChange={(e) => void importBackup(e.target.files?.[0])}
            />
          </label>
        </div>
      </section>
      <div className="settings-save-row"><span role="status">{settingsDirty ? "Unsaved settings changes" : "All settings saved"}</span></div>
      {storageError && (
        <p className="notice" role="alert">
          {storageError}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </main>
  );
}
function Empty({ title }: { title: string }) {
  return (
    <div className="collection-empty">
      <FileText />
      <h2>{title}</h2>
      <p>Create your first invoice to start your records.</p>
    </div>
  );
}

function TaxQuarterlySummary({ business, invoices, payments, year, onPaymentChange }: { business: Business; invoices: Invoice[]; payments: { year:number; quarter:number; incomeTaxPaid:number; pensionPaid:number; updatedAt?: string }[]; year: number; onPaymentChange: (payment: {year:number;quarter:number;incomeTaxPaid:number;pensionPaid:number}) => boolean }) {
  const summary = quarterlyTaxEstimate(business, invoices, year);
  const savePayment = (payment: {year:number;quarter:number;incomeTaxPaid:number;pensionPaid:number}) => {
    if (onPaymentChange(payment)) toast.success("Quarterly payment updated");
    else toast.error("Quarterly payment could not be saved");
  };
  return (
    <div className="tax-summary" aria-live="polite">
      <div className="tax-summary-heading">
        <div><span className="eyebrow">ESTIMATE · {year}</span><h3>Business tax reserve</h3></div>
        <span className="tax-separate-label">Separate from customer invoices</span>
      </div>
      {!summary.configured ? <p>Choose a tax regime to see a quarterly estimate.</p> : business.incomeTaxRegime === "gross-turnover" && !summary.eligible ? <p>The selected gross-income regime does not match this entity type and entered turnover threshold. Review your applicable regime with ATK.</p> : (
        <>
          <div className="tax-quarter-grid">{summary.quarters.map((quarter) => {
            const record = payments.find(payment => payment.year === year && payment.quarter === quarter.quarter);
            const due = ["15 Apr","15 Jul","15 Oct",`15 Jan ${year + 1}`][quarter.quarter - 1];
            return <div className="tax-quarter" key={quarter.quarter}><span>Q{quarter.quarter} · due {due}</span><strong>{quarter.incomeTax === null ? "Configure regime" : formatMoney(quarter.incomeTax)}</strong><small>{business.incomeTaxRegime === "gross-turnover" ? "income tax reserve" : "configured profit estimate"}</small><small>{formatMoney(quarter.pension)} pension estimate</small><label>Tax paid<input aria-label={`Q${quarter.quarter} income tax paid`} type="number" min="0" step="0.01" defaultValue={record?.incomeTaxPaid ?? 0} onBlur={event => savePayment({year,quarter:quarter.quarter,incomeTaxPaid:Number(event.target.value) || 0,pensionPaid:record?.pensionPaid ?? 0})} /></label><label>Pension paid<input aria-label={`Q${quarter.quarter} pension paid`} type="number" min="0" step="0.01" defaultValue={record?.pensionPaid ?? 0} onBlur={event => savePayment({year,quarter:quarter.quarter,incomeTaxPaid:record?.incomeTaxPaid ?? 0,pensionPaid:Number(event.target.value) || 0})} /></label></div>;
          })}</div>
          <div className="tax-summary-total"><span>Annual planning reserve</span><strong>{formatMoney(summary.incomeTaxTotal + summary.pensionTotal)}</strong><span>Income tax reserve {formatMoney(summary.incomeTaxTotal)} · Pension reserve {formatMoney(summary.pensionTotal)} · Payments recorded {formatMoney(payments.filter(payment => payment.year === year).reduce((sum,payment) => sum + payment.incomeTaxPaid + payment.pensionPaid,0))}</span></div>
        </>
      )}
    </div>
  );
}

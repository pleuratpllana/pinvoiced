import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download, FileText, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ClientDialog } from "./client-dialog";
import { InvoiceDocument } from "./document";
import { Field, NumberField } from "./fields";
import { useStudio } from "@/lib/invoice/store";
import {
  calculate,
  formatMoney,
  initialData,
  invoiceStatus,
  previewInvoice,
  validBackup,
  type Client,
} from "@/lib/invoice/model";

export function InvoicesPage() {
  const { data } = useStudio();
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
        <Button asChild>
          <Link to="/studio">
            <Plus />
            Create invoice
          </Link>
        </Button>
      </header>
      {data.invoices.length ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>INVOICE</th>
                <th>CLIENT</th>
                <th>STATUS</th>
                <th className="amount-cell">AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((i) => (
                <tr key={i.id}>
                  <td>
                    <Link to="/studio" search={{ invoice: i.id }}>
                      {i.number}
                    </Link>
                    <span className="secondary">{i.name}</span>
                  </td>
                  <td>{i.client?.company || i.client?.name || "—"}</td>
                  <td>{invoiceStatus(i)}</td>
                  <td className="amount-cell">{formatMoney(calculate(i).total, i.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No invoices yet." />
      )}
    </main>
  );
}
export function ClientsPage() {
  const { data, deleteClient } = useStudio();
  const [editing, setEditing] = useState<Client | undefined>();
  const [open, setOpen] = useState(false);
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
          onClick={() => {
            setEditing(undefined);
            setOpen(true);
          }}
        >
          <Plus />
          New client
        </Button>
      </header>
      {data.clients.length ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>CLIENT</th>
                <th>EMAIL</th>
                <th>COUNTRY</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <button
                      className="text-left"
                      onClick={() => {
                        setEditing(c);
                        setOpen(true);
                      }}
                    >
                      {c.company || c.name}
                    </button>
                    <span className="secondary">{c.name}</span>
                  </td>
                  <td>{c.email || "—"}</td>
                  <td>{c.country}</td>
                  <td>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Delete client"
                      onClick={() => deleteClient(c.id)}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Your client list is ready." />
      )}
      <ClientDialog open={open} onOpenChange={setOpen} {...(editing ? { client: editing } : {})} />
    </main>
  );
}
export function TemplatesPage() {
  const { data } = useStudio();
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
                  />
                </div>
              </div>
              <div className="template-card-info">
                <h2>{t.name}</h2>
                <p>{t.description}</p>
                <span className="small-tag">
                  {t.id === data.business.defaultTemplate ? "DEFAULT" : "TEMPLATE"}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
export function SettingsPage() {
  const { data, ready, saveBusiness, replace, storageError } = useStudio();
  const [business, setBusiness] = useState(data.business);
  const [message, setMessage] = useState("");
  useEffect(() => setBusiness(data.business), [data.business, ready]);
  const save = () => {
    const persisted = saveBusiness(business);
    setMessage(
      persisted
        ? "Business settings saved on this device."
        : "Settings could not be saved to this device.",
    );
    if (persisted) toast.success("Settings saved");
    else toast.error("Settings could not be saved");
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
      setMessage(
        persisted ? "Backup imported." : "Backup imported but could not be saved to this device.",
      );
      if (persisted) toast.success("Backup imported");
      else toast.error("Backup import could not be saved");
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
          <div className="eyebrow">YOUR STUDIO / PREFERENCES</div>
          <h1>
            Settings<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">Business identity, tax details and portable backups.</p>
        </div>
      </header>
      <section className="settings-section settings-form">
        <h2>Your business</h2>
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
              value={business.phone}
              onChange={(e) => setBusiness({ ...business, phone: e.target.value })}
            />
          </Field>
          <Field label="Website">
            <input
              value={business.website}
              onChange={(e) => setBusiness({ ...business, website: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Logo image URL">
          <input
            value={business.logo}
            onChange={(e) => setBusiness({ ...business, logo: e.target.value })}
            placeholder="https://…"
          />
        </Field>
        <div className="form-grid">
          <Field label="Registration number">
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
            <Field label="Default VAT rate">
              <select
                value={business.defaultTreatment}
                onChange={(e) =>
                  setBusiness({
                    ...business,
                    defaultTreatment: e.target.value as typeof business.defaultTreatment,
                  })
                }
              >
                <option value="standard">Standard 18%</option>
                <option value="reduced">Reduced 8%</option>
              </select>
            </Field>
          </div>
        )}
        <h2>Payment & invoice defaults</h2>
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
          <Field label="Currency">
            <select
              value={business.currency}
              onChange={(e) =>
                setBusiness({ ...business, currency: e.target.value as typeof business.currency })
              }
            >
              {["EUR", "USD", "GBP", "CHF"].map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </Field>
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
        <Field label="Default invoice template">
          <select
            value={business.defaultTemplate}
            onChange={(e) => setBusiness({ ...business, defaultTemplate: e.target.value })}
          >
            {data.templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Default payment instructions">
          <textarea
            value={business.notes}
            onChange={(e) => setBusiness({ ...business, notes: e.target.value })}
          />
        </Field>
        <Button onClick={save}>Save settings</Button>
      </section>
      <section className="settings-section">
        <h2>Backup</h2>
        <p>
          Invoices stay in this browser. Export a copy before changing devices or clearing browser
          data.
        </p>
        <div className="backup-actions">
          <Button variant="outline" onClick={exportBackup}>
            <Download />
            Export backup
          </Button>
          <label className="button button-outline">
            <Upload />
            Import backup
            <input
              type="file"
              accept="application/json,.json"
              className="hidden-file"
              onChange={(e) => void importBackup(e.target.files?.[0])}
            />
          </label>
        </div>
      </section>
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
      <p>Your records are stored privately in this browser.</p>
    </div>
  );
}

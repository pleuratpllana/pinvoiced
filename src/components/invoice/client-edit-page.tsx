import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { FileText, Image as ImageIcon, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFileDrop } from "@/hooks/use-file-drop";
import { ChoiceField, Field, NumberField } from "./fields";
import { useStudio } from "@/lib/invoice/store";
import { emptyClient, uid, type Client, type Currency } from "@/lib/invoice/model";
import { toast } from "sonner";
import { prepareLogoImage } from "@/lib/invoice/logo-image";
import { importClientFile } from "@/lib/invoice/client-import";

export function ClientEditPage({ clientId }: { clientId?: string }) {
  const { data, ready, saveClient, storageError } = useStudio();
  const navigate = useNavigate();
  const client = data.clients.find(item => item.id === clientId);
  const [draft, setDraft] = useState<Client | null>(() => client ? { ...client } : clientId ? null : { ...emptyClient, id: uid() });
  const [processingLogo, setProcessingLogo] = useState(false);
  const [importingFile, setImportingFile] = useState(false);
  const [importMessage, setImportMessage] = useState<{ text: string; error?: boolean } | null>(null);
  useEffect(() => {
    if (clientId) setDraft(client ? { ...client } : null);
  }, [clientId, client]);
  const isNew = !clientId;
  const set = <K extends keyof Client>(key: K, value: Client[K]) => setDraft(current => current ? { ...current, [key]: value } : current);
  const uploadLogo = async (file?: File) => {
    if (!file || !draft || processingLogo) return;
    setProcessingLogo(true);
    try {
      set("logo", await prepareLogoImage(file));
      toast.success("Client logo added. Save the client to apply it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "This logo could not be read.");
    } finally {
      setProcessingLogo(false);
    }
  };
  const importFile = async (file?: File) => {
    if (!file || importingFile) return;
    setImportingFile(true);
    setImportMessage(null);
    try {
      const result = await importClientFile(file);
      setDraft(current => current ? { ...current, ...result.values, id: current.id } : current);
      setImportMessage({ text: `${result.fieldsFound} ${result.fieldsFound === 1 ? "field" : "fields"} filled. Review the details below${result.multipleRecords ? "; only the first record was imported" : ""}.` });
    } catch (error) {
      setImportMessage({ text: error instanceof Error ? error.message : "This file could not be read. Enter the details manually.", error: true });
    } finally {
      setImportingFile(false);
    }
  };
  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    if (processingLogo) { toast.error("Wait for logo processing to finish before saving."); return; }
    if (storageError) { toast.error("Client changes could not be saved because storage is unavailable."); return; }
    if (saveClient(draft)) {
      toast.success(isNew ? "Client created" : "Client profile saved");
      void navigate({ to: "/clients" });
    }
    else toast.error("Client profile could not be saved");
  };
  const clientDetailsDrop = useFileDrop(file => { void importFile(file); }, importingFile);
  const clientLogoDrop = useFileDrop(file => { void uploadLogo(file); }, processingLogo);
  if (!ready) return <main className="page-content"><p>Loading client…</p></main>;
  if ((clientId && !client) || !draft) return <main className="page-content"><h1>Client not found.</h1><Button asChild variant="outline"><Link to="/clients">Back to clients</Link></Button></main>;
  return <main className="page-content client-edit-page">
    <header className="page-title-row"><div><div className="eyebrow">YOUR STUDIO / PEOPLE / {isNew ? "NEW" : "EDIT"}</div><h1>{isNew ? "New client" : "Edit client"}<span className="heading-period">.</span></h1><p className="page-subtitle">{isNew ? "Save billing details to use them again." : "Changes update the saved client profile. Existing invoices keep their own recipient details."}</p></div><Button asChild variant="outline"><Link to="/clients">Back to clients</Link></Button></header>
    <form className="settings-form client-edit-form" onSubmit={save}>
      {isNew && <div className={`client-import-panel file-drop-zone${clientDetailsDrop.isDragging ? " is-file-dragging" : ""}`} {...clientDetailsDrop.dropProps} role="group" aria-label="Drop a client details file here"><div className="client-import-copy"><span className="client-import-icon"><FileText size={16} /></span><div><strong>Prefill from a file</strong><span>Upload client details to fill in what we can. You can review and edit everything before saving.</span></div></div><label className="client-import-button"><FileText size={14} />{importingFile ? "Reading file…" : "Upload Client Details"}<input aria-label="Import client details from file" type="file" accept=".json,.xlsx,.csv,.tsv,.pdf,.docx,application/json,text/csv,application/pdf" disabled={importingFile} onChange={event => { void importFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label><p className="client-import-hint">Drop a supported file here or upload client details · JSON, Excel (.xlsx), CSV, PDF, or Word (.docx) · up to 10 MB.</p>{importMessage && <p role={importMessage.error ? "alert" : "status"} className={importMessage.error ? "client-import-feedback is-error" : "client-import-feedback"}>{importMessage.text}</p>}</div>}
      <div className="client-edit-core-grid">
        <section className="settings-section ds-card"><h2>Contact details</h2><p>Name and ways to reach this client.</p>
          <div className="form-grid"><Field label="Full name"><input required autoFocus value={draft.name} onChange={event => set("name", event.target.value)} /></Field><Field label="Company name"><input value={draft.company} onChange={event => set("company", event.target.value)} /></Field></div>
          <div className="form-grid"><Field label="Website"><input type="url" value={draft.website} onChange={event => set("website", event.target.value)} placeholder="https://example.com" /></Field><Field label="Email"><input type="email" value={draft.email} onChange={event => set("email", event.target.value)} /></Field></div>
          <Field label="Phone"><input type="tel" value={draft.phone} onChange={event => set("phone", event.target.value)} /></Field>
        </section>
        <section className="settings-section client-logo-section ds-card"><h2>Client logo</h2><p>Use this logo to identify the client on invoices.</p>
          <Field label="Company logo"><div className={`business-logo-upload file-drop-zone${clientLogoDrop.isDragging ? " is-file-dragging" : ""}`} {...clientLogoDrop.dropProps} role="group" aria-label="Drop a client logo image here">
            {draft.logo && <img src={draft.logo} alt="Client logo preview" />}
            <span className="upload-drop-hint">Drop an image here or</span>
            <label className="file-upload-control" aria-disabled={processingLogo}><ImageIcon size={14} /><span>Upload Logo</span><input aria-label="Upload client logo" type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={processingLogo} onChange={event => { void uploadLogo(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label>
            {draft.logo && <Button type="button" variant="ghost" onClick={() => set("logo", "")}>Remove saved logo</Button>}
          </div></Field>
          {processingLogo && <span role="status" className="field-hint">Preparing logo…</span>}
          <p className="field-hint">PNG, JPG, WebP, or GIF · up to 2 MB. The logo is fitted automatically and keeps its proportions.</p>
        </section>
        <section className="settings-section ds-card"><h2>Billing information</h2><p>Address and tax identification details.</p>
          <Field label="Billing address"><textarea required rows={3} value={draft.address} onChange={event => set("address", event.target.value)} /></Field>
          <div className="form-grid"><Field label="Country"><input required value={draft.country} onChange={event => set("country", event.target.value)} /></Field><ChoiceField label="Client type" value={draft.type} onChange={value => set("type", value as Client["type"])} options={[{ value: "Business", label: "Business" }, { value: "Individual", label: "Individual" }]} /></div>
          <Field label="Tax identification number"><input value={draft.taxId} onChange={event => set("taxId", event.target.value)} /></Field>
        </section>
      </div>
      <section className="settings-section ds-card"><h2>Invoice defaults</h2><div className="form-grid"><ChoiceField label="Default currency" value={draft.currency} onChange={value => set("currency", value as Currency)} options={["EUR", "USD", "GBP", "CHF"].map(value => ({ value, label: value }))} /><NumberField label="Payment terms (days)" value={draft.paymentTerms} onChange={value => set("paymentTerms", value)} step={1} max={365} /></div><Field label="Notes"><textarea rows={3} value={draft.notes} onChange={event => set("notes", event.target.value)} /></Field></section>
      {storageError && <p role="alert" className="notice">{storageError}</p>}
      <div className="settings-save-row"><Button type="submit" disabled={processingLogo || importingFile}><Save />{isNew ? "Create client" : "Save client"}</Button><span>{isNew ? "Client details will be available for future invoices." : "Changes apply to future invoices; existing invoice snapshots remain unchanged."}</span></div>
    </form>
  </main>;
}

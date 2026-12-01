import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ImagePlus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChoiceField, Field, NumberField } from "./fields";
import { useStudio } from "@/lib/invoice/store";
import { emptyClient, uid, type Client, type ClientImageAsset, type Currency } from "@/lib/invoice/model";
import { toast } from "sonner";
import { MAX_CLIENT_IMAGES, MAX_WORKSPACE_IMAGE_ASSET_CHARS, prepareClientImage } from "@/lib/invoice/client-images";

export function ClientEditPage({ clientId }: { clientId?: string }) {
  const { data, ready, saveClient, storageError } = useStudio();
  const navigate = useNavigate();
  const client = data.clients.find(item => item.id === clientId);
  const [draft, setDraft] = useState<Client | null>(() => client ? { ...client } : clientId ? null : { ...emptyClient, id: uid() });
  const [pendingAssets, setPendingAssets] = useState<Record<string, ClientImageAsset>>({});
  const [processingImages, setProcessingImages] = useState(false);
  useEffect(() => {
    if (clientId) setDraft(client ? { ...client } : null);
  }, [clientId, client]);
  if (!ready) return <main className="page-content"><p>Loading client…</p></main>;
  if ((clientId && !client) || !draft) return <main className="page-content"><h1>Client not found.</h1><Button asChild variant="outline"><Link to="/clients"><ArrowLeft />Back to clients</Link></Button></main>;
  const isNew = !clientId;
  const set = <K extends keyof Client>(key: K, value: Client[K]) => setDraft(current => current ? { ...current, [key]: value } : current);
  const uploadImages = async (files: FileList | null) => {
    if (!files || !draft || processingImages) return;
    setProcessingImages(true);
    let availableCount = (draft.images ?? []).length;
    let storedChars = Object.values(data.imageAssets ?? {}).reduce((total, asset) => total + asset.dataUrl.length, 0)
      + Object.values(pendingAssets).reduce((total, asset) => total + asset.dataUrl.length, 0);
    let added = 0;
    try {
      for (const file of Array.from(files)) {
        if (availableCount >= MAX_CLIENT_IMAGES) { toast.error(`A client can have up to ${MAX_CLIENT_IMAGES} images.`); break; }
        try {
          const prepared = await prepareClientImage(file);
          if (storedChars + prepared.asset.dataUrl.length > MAX_WORKSPACE_IMAGE_ASSET_CHARS) {
            throw new Error("The workspace image storage limit has been reached. Remove unused client images before adding more.");
          }
          setPendingAssets(current => ({ ...current, [prepared.id]: prepared.asset }));
          setDraft(current => current ? { ...current, images: [...(current.images ?? []), { id: prepared.id, name: prepared.name }] } : current);
          storedChars += prepared.asset.dataUrl.length;
          availableCount += 1;
          added += 1;
        } catch (error) {
          toast.error(`${file.name}: ${error instanceof Error ? error.message : "The image could not be processed."}`);
        }
      }
    } finally {
      setProcessingImages(false);
    }
    if (added) toast.success(`${added} client image${added === 1 ? "" : "s"} added`);
  };
  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (processingImages) { toast.error("Wait for image processing to finish before saving."); return; }
    if (storageError) { toast.error("Client changes could not be saved because storage is unavailable."); return; }
    if (saveClient(draft, pendingAssets)) {
      toast.success(isNew ? "Client created" : "Client profile saved");
      void navigate({ to: "/clients" });
    }
    else toast.error("Client profile could not be saved");
  };
  return <main className="page-content client-edit-page">
    <header className="page-title-row"><div><div className="eyebrow">YOUR STUDIO / PEOPLE / {isNew ? "NEW" : "EDIT"}</div><h1>{isNew ? "New client" : "Edit client"}<span className="heading-period">.</span></h1><p className="page-subtitle">{isNew ? "Save billing details to use them again." : "Changes update the saved client profile. Existing invoices keep their own recipient details."}</p></div><Button asChild variant="outline"><Link to="/clients"><ArrowLeft />Back to clients</Link></Button></header>
    <form className="settings-form client-edit-form" onSubmit={save}>
      <div className="client-edit-core-grid"><section className="settings-section"><h2>Contact details</h2><p>Name and ways to reach this client.</p>
        <div className="form-grid"><Field label="Full name"><input required autoFocus value={draft.name} onChange={event => set("name", event.target.value)} /></Field><Field label="Company name"><input value={draft.company} onChange={event => set("company", event.target.value)} /></Field></div>
        <div className="form-grid"><Field label="Website"><input type="url" value={draft.website} onChange={event => set("website", event.target.value)} placeholder="https://example.com" /></Field><Field label="Email"><input type="email" value={draft.email} onChange={event => set("email", event.target.value)} /></Field></div>
        <Field label="Phone"><input type="tel" value={draft.phone} onChange={event => set("phone", event.target.value)} /></Field>
      </section>
      <section className="settings-section"><h2>Billing information</h2><p>Address and tax identification details.</p>
        <Field label="Billing address"><textarea required rows={3} value={draft.address} onChange={event => set("address", event.target.value)} /></Field>
        <div className="form-grid"><Field label="Country"><input required value={draft.country} onChange={event => set("country", event.target.value)} /></Field><ChoiceField label="Client type" value={draft.type} onChange={value => set("type", value as Client["type"])} options={[{ value: "Business", label: "Business" }, { value: "Individual", label: "Individual" }]} /></div>
        <Field label="Tax identification number"><input value={draft.taxId} onChange={event => set("taxId", event.target.value)} /></Field>
      </section></div>
      <section className="settings-section client-image-section"><h2>Client images</h2><p>Keep useful project and product images ready to select for invoice items.</p>
        <Field label="Add images"><input aria-label="Upload client images" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple disabled={processingImages} onChange={event => { void uploadImages(event.currentTarget.files); event.currentTarget.value = ""; }} /></Field>
        {processingImages && <span role="status" className="field-hint">Preparing images…</span>}
        <p className="field-hint">PNG, JPG, WebP, or GIF · up to 5 MB each · {draft.images?.length ?? 0} of {MAX_CLIENT_IMAGES} images. Images are reduced for invoice use.</p>
        {(draft.images ?? []).length > 0 && <div className="client-image-grid">{(draft.images ?? []).map(image => {
          const asset = pendingAssets[image.id] ?? data.imageAssets?.[image.id];
          return <figure className="client-image-card" key={image.id}>
            {asset ? <img src={asset.dataUrl} alt={image.name} /> : <div className="client-image-missing">Image unavailable</div>}
            <figcaption title={image.name}>{image.name}</figcaption>
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${image.name}`} onClick={() => setDraft(current => current ? { ...current, images: (current.images ?? []).filter(item => item.id !== image.id) } : current)}><Trash2 size={14} /></Button>
          </figure>;
        })}</div>}
        <span className="field-hint"><ImagePlus size={13} /> Selected images remain optional on each invoice.</span>
      </section>
      <section className="settings-section"><h2>Invoice defaults</h2><div className="form-grid"><ChoiceField label="Default currency" value={draft.currency} onChange={value => set("currency", value as Currency)} options={["EUR", "USD", "GBP", "CHF"].map(value => ({ value, label: value }))} /><NumberField label="Payment terms (days)" value={draft.paymentTerms} onChange={value => set("paymentTerms", value)} step={1} max={365} /></div><Field label="Notes"><textarea rows={3} value={draft.notes} onChange={event => set("notes", event.target.value)} /></Field></section>
      {storageError && <p role="alert" className="notice">{storageError}</p>}
      <div className="settings-save-row"><Button type="submit" disabled={processingImages}><Save />{isNew ? "Create client" : "Save client"}</Button><span>{isNew ? "Client details will be available for future invoices." : "Changes apply to future invoices; existing invoice snapshots remain unchanged."}</span></div>
    </form>
  </main>;
}

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { initialData, validBackup, type StudioData, type Invoice, updateDraft, createInvoice, issueErrors, type Client, type Template, type Business } from './model';

const STORAGE_KEY = 'personal-invoice-studio.v1';
interface Store {
  data: StudioData; ready: boolean; storageError: string;
  newInvoice: (base?: Invoice) => Invoice; saveInvoice: (invoice: Invoice) => boolean;
  issueInvoice: (invoice: Invoice) => boolean; updateIssued: (invoice: Invoice) => boolean;
  saveClient: (client: Client) => boolean; deleteClient: (id: string) => boolean;
  saveBusiness: (business: Business) => boolean; saveTemplate: (template: Template) => boolean;
  deleteTemplate: (id: string) => boolean; replace: (data: StudioData) => boolean;
}
const Context = createContext<Store | null>(null);
export function StudioProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<StudioData>(initialData);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  useEffect(() => {
    try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) { const parsed: unknown = JSON.parse(raw); if (!validBackup(parsed)) throw new Error('Saved data is invalid.'); setData(parsed); } }
    catch { setStorageError('Your saved data could not be loaded. Export a backup before making changes.'); }
    setReady(true);
  }, []);
  function persist(next: StudioData): boolean {
    let saved = true;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setStorageError(''); }
    catch { saved = false; setStorageError('Changes could not be saved on this browser. Export a backup now to avoid losing them.'); }
    setData(next);
    return saved;
  }
  const store: Store = {
    data, ready, storageError,
    newInvoice(base) {
      const invoice = createInvoice(data, base);
      persist({ ...data, business: { ...data.business, nextNumber: data.business.nextNumber + 1 }, invoices: [invoice, ...data.invoices] });
      return invoice;
    },
    saveInvoice(invoice) { const previous = data.invoices.find(i => i.id === invoice.id); const next = previous ? updateDraft(previous, invoice) : invoice; return persist({ ...data, invoices: [next, ...data.invoices.filter(i => i.id !== invoice.id)] }); },
    issueInvoice(invoice) {
      const previous = data.invoices.find(i => i.id === invoice.id);
      if (previous?.status !== 'Draft') throw new Error('This invoice has already been issued.');
      const errors = issueErrors(invoice);
      if (errors.length) throw new Error(errors.join(' '));
      return persist({ ...data, invoices: data.invoices.map(i => i.id === invoice.id ? structuredClone({ ...invoice, status: 'Sent', issuedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }) : i) });
    },
    updateIssued(invoice) {
      const original = data.invoices.find(i => i.id === invoice.id); if (!original || original.status === 'Draft') return false;
      return persist({ ...data, invoices: data.invoices.map(i => i.id === invoice.id ? { ...original, payments: invoice.payments, status: invoice.status, updatedAt: new Date().toISOString() } : i) });
    },
    saveClient(client) { return persist({ ...data, clients: [...data.clients.filter(c => c.id !== client.id), client] }); },
    deleteClient(id) { return persist({ ...data, clients: data.clients.filter(c => c.id !== id) }); },
    saveBusiness(business) { return persist({ ...data, business }); },
    saveTemplate(template) { return persist({ ...data, templates: [...data.templates.filter(t => t.id !== template.id), template] }); },
    deleteTemplate(id) { return persist({ ...data, templates: data.templates.filter(t => t.id !== id) }); },
    replace(next) { return persist(next); },
  };
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useStudio() { const store = useContext(Context); if (!store) throw new Error('StudioProvider is required'); return store; }

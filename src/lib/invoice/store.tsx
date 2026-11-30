import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { initialData, validBackup, type StudioData, type Invoice, updateDraft, createInvoice, issueErrors, type Client, type Template, type Business } from './model';

const STORAGE_KEY = 'personal-invoice-studio.v1';
interface Store {
  data: StudioData; ready: boolean; storageError: string;
  newInvoice: (base?: Invoice) => Invoice; saveInvoice: (invoice: Invoice) => void;
  issueInvoice: (invoice: Invoice) => void; updateIssued: (invoice: Invoice) => void;
  saveClient: (client: Client) => void; deleteClient: (id: string) => void;
  saveBusiness: (business: Business) => void; saveTemplate: (template: Template) => void;
  deleteTemplate: (id: string) => void; replace: (data: StudioData) => void;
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
  function persist(next: StudioData) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setStorageError(''); }
    catch { setStorageError('Changes could not be saved on this browser. Export a backup now to avoid losing them.'); }
    setData(next);
  }
  const store: Store = {
    data, ready, storageError,
    newInvoice(base) {
      const invoice = createInvoice(data, base);
      persist({ ...data, business: { ...data.business, nextNumber: data.business.nextNumber + 1 }, invoices: [invoice, ...data.invoices] });
      return invoice;
    },
    saveInvoice(invoice) { const previous = data.invoices.find(i => i.id === invoice.id); const next = previous ? updateDraft(previous, invoice) : invoice; persist({ ...data, invoices: [next, ...data.invoices.filter(i => i.id !== invoice.id)] }); },
    issueInvoice(invoice) {
      const previous = data.invoices.find(i => i.id === invoice.id);
      if (previous?.status !== 'Draft') throw new Error('This invoice has already been issued.');
      const errors = issueErrors(invoice);
      if (errors.length) throw new Error(errors.join(' '));
      persist({ ...data, invoices: data.invoices.map(i => i.id === invoice.id ? structuredClone({ ...invoice, status: 'Sent', issuedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }) : i) });
    },
    updateIssued(invoice) {
      const original = data.invoices.find(i => i.id === invoice.id); if (!original || original.status === 'Draft') return;
      persist({ ...data, invoices: data.invoices.map(i => i.id === invoice.id ? { ...original, payments: invoice.payments, status: invoice.status, updatedAt: new Date().toISOString() } : i) });
    },
    saveClient(client) { persist({ ...data, clients: [...data.clients.filter(c => c.id !== client.id), client] }); },
    deleteClient(id) { persist({ ...data, clients: data.clients.filter(c => c.id !== id) }); },
    saveBusiness(business) { persist({ ...data, business }); },
    saveTemplate(template) { persist({ ...data, templates: [...data.templates.filter(t => t.id !== template.id), template] }); },
    deleteTemplate(id) { persist({ ...data, templates: data.templates.filter(t => t.id !== id) }); },
    replace(next) { persist(next); },
  };
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useStudio() { const store = useContext(Context); if (!store) throw new Error('StudioProvider is required'); return store; }

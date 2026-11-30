import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_ISSUER_FIELDS, DEFAULT_RECIPIENT_FIELDS, emptyBusiness, emptyClient, initialData, validBackup, type StudioData, type TaxPaymentRecord, type Invoice, updateDraft, createInvoice, issueErrors, normalizeIssuerLogoPosition, type Client, type Template, type Business, type PaymentMethod } from './model';

const STORAGE_KEY = 'personal-invoice-studio.v1';
interface Store {
  data: StudioData; ready: boolean; storageError: string;
  newInvoice: (base?: Invoice, paymentMethod?: PaymentMethod) => Invoice; duplicateInvoice: (id: string) => Invoice | null; saveInvoice: (invoice: Invoice) => boolean;
  deleteInvoice: (id: string) => boolean; deleteInvoices: (ids: string[]) => boolean;
  issueInvoice: (invoice: Invoice) => boolean; updateIssued: (invoice: Invoice) => boolean;
  saveClient: (client: Client) => boolean; deleteClient: (id: string) => boolean;
  saveBusiness: (business: Business) => boolean; saveTemplate: (template: Template) => boolean;
  saveTaxPayment: (payment: Omit<TaxPaymentRecord, 'updatedAt'>) => boolean;
  deleteTemplate: (id: string) => boolean; replace: (data: StudioData) => boolean;
}
const Context = createContext<Store | null>(null);
export function StudioProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<StudioData>(initialData);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  useEffect(() => {
    try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) { const parsed: unknown = JSON.parse(raw); if (!validBackup(parsed)) throw new Error('Saved data is invalid.');
      const saved = parsed as StudioData;
      const migratedBusiness = { ...emptyBusiness, ...saved.business };
      const migrated = { ...saved, business: migratedBusiness, clients: saved.clients.map(client => ({ ...emptyClient, ...client })), taxPayments: saved.taxPayments ?? [], invoices: saved.invoices.map(invoice => ({ ...invoice, elements: normalizeIssuerLogoPosition(invoice.elements), terms: invoice.terms ?? (invoice.legalTerms ? [{ id: 'legacy-legal-term', text: invoice.legalTerms }] : []), paymentSummaryFields: invoice.paymentSummaryFields ?? ['subtotal', 'taxes', 'total'] as Invoice['paymentSummaryFields'], paymentMethod: invoice.paymentMethod ?? 'bank', business: { ...emptyBusiness, ...invoice.business }, client: invoice.client ? { ...emptyClient, ...invoice.client } : null, issuerFields: invoice.issuerFields ?? [...DEFAULT_ISSUER_FIELDS], recipientFields: invoice.recipientFields ?? [...DEFAULT_RECIPIENT_FIELDS], paymentTerms: invoice.paymentTerms ?? migratedBusiness.paymentTerms, legalTerms: invoice.legalTerms ?? migratedBusiness.legalTerms })) };
      setData(migrated);
    } }
    catch { setStorageError('Saved records could not be loaded. Avoid making changes until storage is available.'); }
    setReady(true);
  }, []);
  function persist(next: StudioData): boolean {
    let saved = true;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setStorageError(''); }
    catch { saved = false; setStorageError('Changes could not be saved. Check available storage before continuing.'); }
    if (saved) setData(next);
    return saved;
  }
  const store: Store = {
    data, ready, storageError,
    newInvoice(base, paymentMethod = 'bank') {
      const invoice = createInvoice(data, base, paymentMethod);
      persist({ ...data, business: { ...data.business, nextNumber: data.business.nextNumber + 1 }, invoices: [invoice, ...data.invoices] });
      return invoice;
    },
    duplicateInvoice(id) {
      const original = data.invoices.find(invoice => invoice.id === id);
      if (!original) return null;
      const invoice = createInvoice(data, original, original.paymentMethod);
      return persist({ ...data, business: { ...data.business, nextNumber: data.business.nextNumber + 1 }, invoices: [invoice, ...data.invoices] }) ? invoice : null;
    },
    saveInvoice(invoice) { const previous = data.invoices.find(i => i.id === invoice.id); const next = previous?.status === 'Draft' ? updateDraft(previous, invoice) : { ...invoice, id: previous?.id ?? invoice.id, updatedAt: new Date().toISOString() }; return persist({ ...data, invoices: [next, ...data.invoices.filter(i => i.id !== invoice.id)] }); },
    deleteInvoice(id) { return persist({ ...data, invoices: data.invoices.filter(invoice => invoice.id !== id) }); },
    deleteInvoices(ids) { const removed = new Set(ids); return persist({ ...data, invoices: data.invoices.filter(invoice => !removed.has(invoice.id)) }); },
    issueInvoice(invoice) {
      const previous = data.invoices.find(i => i.id === invoice.id);
      if (previous?.status !== 'Draft') throw new Error('This invoice has already been issued.');
      const errors = issueErrors(invoice);
      if (errors.length) throw new Error(errors.join(' '));
      const number = invoice.number.trim();
      if (data.invoices.some(i => i.id !== invoice.id && i.number.trim().toLocaleLowerCase() === number.toLocaleLowerCase())) {
        throw new Error(`Invoice number “${number}” is already in use. Choose a unique number before issuing.`);
      }
      const now = new Date().toISOString();
      return persist({ ...data, invoices: data.invoices.map(i => i.id === invoice.id ? structuredClone({ ...invoice, number, status: 'Sent', issuedAt: invoice.issuedAt || now, updatedAt: now }) : i) });
    },
    updateIssued(invoice) {
      const original = data.invoices.find(i => i.id === invoice.id); if (!original || original.status === 'Draft') return false;
      const now = new Date().toISOString();
      const comparable = (value: Invoice) => {
        const { updatedAt: _updatedAt, revisions: _revisions, ...snapshot } = value;
        return JSON.stringify(snapshot);
      };
      const changed = comparable(original) !== comparable(invoice);
      const next: Invoice = {
        ...invoice,
        id: original.id,
        number: original.number,
        issueDate: original.issueDate,
        issuedAt: original.issuedAt,
        createdAt: original.createdAt,
        status: invoice.status === 'Draft' ? original.status : invoice.status,
        ...(changed || original.revisions
          ? { revisions: changed
              ? [...(original.revisions ?? []), { recordedAt: now, snapshot: JSON.stringify(original) }]
              : original.revisions! }
          : {}),
        updatedAt: now,
      };
      return persist({ ...data, invoices: data.invoices.map(i => i.id === invoice.id ? next : i) });
    },
    saveClient(client) { return persist({ ...data, clients: [...data.clients.filter(c => c.id !== client.id), client] }); },
    deleteClient(id) { return persist({ ...data, clients: data.clients.filter(c => c.id !== id) }); },
    saveBusiness(business) { return persist({ ...data, business }); },
    saveTaxPayment(payment) {
      const record = {
        ...payment,
        incomeTaxPaid: Number.isFinite(payment.incomeTaxPaid) ? Math.max(0, payment.incomeTaxPaid) : 0,
        pensionPaid: Number.isFinite(payment.pensionPaid) ? Math.max(0, payment.pensionPaid) : 0,
        updatedAt: new Date().toISOString(),
      };
      return persist({ ...data, taxPayments: [...data.taxPayments.filter(item => item.year !== payment.year || item.quarter !== payment.quarter), record] });
    },
    saveTemplate(template) { return persist({ ...data, templates: [...data.templates.filter(t => t.id !== template.id), template] }); },
    deleteTemplate(id) { return persist({ ...data, templates: data.templates.filter(t => t.id !== id) }); },
    replace(next) { return persist({ ...next, business: { ...emptyBusiness, ...next.business }, clients: next.clients.map(client => ({ ...emptyClient, ...client })), taxPayments: next.taxPayments ?? [], invoices: next.invoices.map(invoice => ({ ...invoice, elements: normalizeIssuerLogoPosition(invoice.elements), terms: invoice.terms ?? (invoice.legalTerms ? [{ id: 'legacy-legal-term', text: invoice.legalTerms }] : []), paymentSummaryFields: invoice.paymentSummaryFields ?? ['subtotal', 'taxes', 'total'] as Invoice['paymentSummaryFields'], paymentMethod: invoice.paymentMethod ?? 'bank', business: { ...emptyBusiness, ...invoice.business }, client: invoice.client ? { ...emptyClient, ...invoice.client } : null, issuerFields: invoice.issuerFields ?? [...DEFAULT_ISSUER_FIELDS], recipientFields: invoice.recipientFields ?? [...DEFAULT_RECIPIENT_FIELDS], paymentTerms: invoice.paymentTerms ?? next.business.paymentTerms, legalTerms: invoice.legalTerms ?? next.business.legalTerms })) }); },
  };
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useStudio() { const store = useContext(Context); if (!store) throw new Error('StudioProvider is required'); return store; }

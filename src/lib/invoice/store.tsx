import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_ISSUER_FIELDS, DEFAULT_RECIPIENT_FIELDS, emptyBusiness, emptyClient, initialData, validBackup, mergeConcurrentState, type StudioData, type TaxPaymentRecord, type Invoice, updateDraft, createInvoice, issueErrors, normalizeIssuerLogoPosition, type Client, type Template, type Business, type PaymentMethod } from './model';

const STORAGE_KEY = 'personal-invoice-studio.v1';
const SYNC_CHANNEL = 'personal-invoice-studio.sync.v1';
function normalizeStudioData(saved: StudioData): StudioData {
  const migratedBusiness = { ...emptyBusiness, ...saved.business };
  return {
    ...saved,
    business: migratedBusiness,
    clients: saved.clients.map(client => ({ ...emptyClient, ...client })),
    taxPayments: saved.taxPayments ?? [],
    invoices: saved.invoices.map(invoice => ({
      ...invoice,
      elements: normalizeIssuerLogoPosition(invoice.elements),
      terms: invoice.terms ?? (invoice.legalTerms ? [{ id: 'legacy-legal-term', text: invoice.legalTerms }] : []),
      paymentSummaryFields: invoice.paymentSummaryFields ?? ['subtotal', 'taxes', 'total'] as Invoice['paymentSummaryFields'],
      paymentMethod: invoice.paymentMethod ?? 'bank',
      business: { ...emptyBusiness, ...invoice.business },
      client: invoice.client ? { ...emptyClient, ...invoice.client } : null,
      issuerFields: invoice.issuerFields ?? [...DEFAULT_ISSUER_FIELDS],
      recipientFields: invoice.recipientFields ?? [...DEFAULT_RECIPIENT_FIELDS],
      paymentTerms: invoice.paymentTerms ?? migratedBusiness.paymentTerms,
      legalTerms: invoice.legalTerms ?? migratedBusiness.legalTerms,
    })),
  };
}
function readStoredData(raw: string | null): StudioData | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return validBackup(parsed) ? normalizeStudioData(parsed) : null;
  } catch {
    return null;
  }
}
function compareVersions(a?: StudioData['syncVersion'], b?: StudioData['syncVersion']) {
  const left = a ?? { counter: 0, writer: '' };
  const right = b ?? { counter: 0, writer: '' };
  return left.counter - right.counter || left.writer.localeCompare(right.writer);
}
const writerId = () => globalThis.crypto?.randomUUID?.() ?? `tab-${Date.now()}-${Math.random()}`;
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
  const latestData = useRef(data);
  const writer = useRef(writerId());
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = readStoredData(raw);
        if (!parsed) throw new Error('Saved data is invalid.');
        latestData.current = parsed;
        setData(parsed);
      }
    } catch { setStorageError('Saved records could not be loaded. Avoid making changes until storage is available.'); }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const acceptRemote = (incoming: StudioData | null) => {
      if (!incoming || compareVersions(incoming.syncVersion, latestData.current.syncVersion) <= 0) return;
      latestData.current = incoming;
      setData(incoming);
      setStorageError('');
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && event.newValue) acceptRemote(readStoredData(event.newValue));
    };
    window.addEventListener('storage', onStorage);
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel(SYNC_CHANNEL);
      channel.current.onmessage = event => {
        const payload = event.data as { type?: string; data?: unknown } | null;
        if (payload?.type === 'snapshot' && validBackup(payload.data)) {
          acceptRemote(normalizeStudioData(payload.data));
        }
      };
    }
    return () => {
      window.removeEventListener('storage', onStorage);
      channel.current?.close();
      channel.current = null;
    };
  }, [ready]);
  function persist(next: StudioData): boolean {
    let saved = true;
    try {
      const stored = readStoredData(localStorage.getItem(STORAGE_KEY));
      const remote = stored && compareVersions(stored.syncVersion, latestData.current.syncVersion) > 0
        ? stored
        : latestData.current;
      const merged = mergeConcurrentState(data, next, remote);
      const revision = {
        counter: Math.max(data.syncVersion?.counter ?? 0, remote.syncVersion?.counter ?? 0) + 1,
        writer: writer.current,
      };
      const candidate = { ...merged, syncVersion: revision };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(candidate));
      latestData.current = candidate;
      setData(candidate);
      setStorageError('');
      channel.current?.postMessage({ type: 'snapshot', data: candidate });
    }
    catch { saved = false; setStorageError('Changes could not be saved. Check available storage before continuing.'); }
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

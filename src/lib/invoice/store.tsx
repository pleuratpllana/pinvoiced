import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_ISSUER_FIELDS, DEFAULT_RECIPIENT_FIELDS, emptyBusiness, emptyClient, initialData, validBackup, mergeConcurrentState, type StudioData, type TaxPaymentRecord, type Invoice, updateDraft, createInvoice, createInvoiceFromIssued, normalizeIssuerLogoPosition, type Client, type Business, type PaymentMethod, type Status, applyInvoiceStatus, today, dueDate, taxSuggestion, uid } from './model';
import type { InvoiceDraftProposal } from '@/lib/ai/assist-types';

import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { fetchRemoteState, saveRemoteState, readSyncedBase, writeSyncedBase, sameCloudData, type RemoteState } from './cloud-sync';

const storageKey = (userId: string) => `personal-invoice-studio.v1.${userId}`;
const syncChannelName = (userId: string) => `personal-invoice-studio.sync.v1.${userId}`;
const MAX_INVOICE_REVISIONS = 5;
function normalizeStudioData(saved: StudioData): StudioData {
  type LegacyImage = { id: string; name?: string };
  type LegacyAsset = { dataUrl: string; width: number; height: number };
  type LegacyClient = Client & { images?: LegacyImage[] };
  type LegacyLineItem = Invoice['items'][number] & { images?: LegacyImage[] };
  type LegacyInvoice = Invoice & { items: LegacyLineItem[]; client: LegacyClient | null };
  const legacyData = saved as StudioData & { imageAssets?: Record<string, LegacyAsset>; clients: LegacyClient[]; invoices: LegacyInvoice[] };
  const migratedBusiness = { ...emptyBusiness, ...saved.business };
  const legacyAssets = legacyData.imageAssets ?? {};
  const { imageAssets: _legacyImageAssets, ...savedData } = legacyData;
  const clients = legacyData.clients.map((client: LegacyClient) => {
    const { images, ...currentClient } = client;
    const migratedLogo = images?.map(image => legacyAssets[image.id]?.dataUrl).find(Boolean);
    return { ...emptyClient, ...currentClient, logo: currentClient.logo || migratedLogo || "" };
  });
  const clientById = new Map(clients.map(client => [client.id, client]));
  return {
    ...savedData,
    business: migratedBusiness,
    clients,
    taxPayments: saved.taxPayments ?? [],
    invoices: legacyData.invoices.map((invoice: LegacyInvoice) => ({
      ...invoice,
      items: invoice.items.map((item: LegacyLineItem) => { const { images: _legacyImages, ...currentItem } = item; return currentItem; }),
      elements: normalizeIssuerLogoPosition(invoice.elements),
      terms: invoice.terms ?? (invoice.legalTerms ? [{ id: 'legacy-legal-term', text: invoice.legalTerms }] : []),
      ...(invoice.revisions ? { revisions: invoice.revisions.slice(-MAX_INVOICE_REVISIONS) } : {}),
      paymentSummaryFields: invoice.paymentSummaryFields ?? ['subtotal', 'taxes', 'total'] as Invoice['paymentSummaryFields'],
      paymentMethod: invoice.paymentMethod ?? 'bank',
      business: { ...emptyBusiness, ...invoice.business },
      client: invoice.client ? (() => {
        const { images, ...snapshot } = invoice.client;
        const migratedLogo = images?.map(image => legacyAssets[image.id]?.dataUrl).find(Boolean);
        return { ...emptyClient, ...snapshot, logo: snapshot.logo || migratedLogo || clientById.get(snapshot.id)?.logo || "" };
      })() : null,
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
function preserveIssuedInvoice(original: Invoice, invoice: Invoice, recordRevision = true): Invoice {
  const now = new Date().toISOString();
  const comparable = (value: Invoice) => {
    const { updatedAt: _updatedAt, revisions: _revisions, ...snapshot } = value;
    return JSON.stringify(snapshot);
  };
  const changed = comparable(original) !== comparable(invoice);
  return {
    ...invoice,
    id: original.id,
    issuedAt: original.issuedAt,
    createdAt: original.createdAt,
    status: invoice.status === 'Draft' ? original.status : invoice.status,
    ...(changed || original.revisions
      ? { revisions: changed && recordRevision
          ? [...(original.revisions ?? []), { recordedAt: now, snapshot: JSON.stringify(original) }]
          : original.revisions?.slice(-MAX_INVOICE_REVISIONS) ?? [] }
      : {}),
    updatedAt: now,
  };
}
const writerId = () => globalThis.crypto?.randomUUID?.() ?? `tab-${Date.now()}-${Math.random()}`;
interface Store {
  data: StudioData; ready: boolean; storageError: string;
  user: User | null; authReady: boolean; cloudStatus: 'offline' | 'syncing' | 'synced' | 'error';
  signOut: () => Promise<void>;
  flushCloud: () => Promise<boolean>;
  saveDraft: (invoice: Invoice, baseline?: Invoice | null) => Promise<boolean>;
  issueInvoice: (invoice: Invoice, baseline?: Invoice | null) => Promise<boolean>;
  newInvoice: (base?: Invoice, paymentMethod?: PaymentMethod) => Invoice | null; newInvoiceFromIssued: (id: string, paymentMethod: PaymentMethod) => Invoice | null; duplicateInvoice: (id: string) => Invoice | null; saveInvoice: (invoice: Invoice) => boolean;
  createInvoiceWithProposal: (paymentMethod: PaymentMethod, proposal: InvoiceDraftProposal) => Invoice | null;
  deleteInvoice: (id: string) => boolean; deleteInvoices: (ids: string[]) => boolean;
  updateIssued: (invoice: Invoice) => boolean;
  updateInvoiceStatus: (id: string, status: Status) => Promise<boolean>;
  saveClient: (client: Client) => boolean; deleteClient: (id: string) => boolean; deleteClients: (ids: string[]) => boolean;
  saveBusiness: (business: Business) => boolean;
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
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<Store['cloudStatus']>('offline');
  const activeUserId = useRef<string | null | undefined>(undefined);
  const cloud = useRef<{ userId: string; base: RemoteState; loaded: boolean; busy: boolean; again: boolean } | null>(null);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transitionIdentity = useCallback((nextUserId: string | null) => {
    if (activeUserId.current === nextUserId) return;
    activeUserId.current = nextUserId;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = null;
    cloud.current = null;
    channel.current?.close();
    channel.current = null;
    latestData.current = initialData();
    setData(latestData.current);
    setStorageError('');
    setCloudStatus('offline');
    setReady(nextUserId === null);
  }, []);
  /** Writes a snapshot locally (cache + other tabs) without merging. */
  function applyLocal(next: StudioData, ownerId = user?.id) {
    if (!ownerId) return;
    const normalized = normalizeStudioData(next);
    const candidate = { ...normalized, syncVersion: { counter: (latestData.current.syncVersion?.counter ?? 0) + 1, writer: writer.current } };
    try { localStorage.setItem(storageKey(ownerId), JSON.stringify(candidate)); } catch { /* cache only */ }
    latestData.current = candidate;
    setData(candidate);
    channel.current?.postMessage({ type: 'snapshot', data: candidate });
  }
  /** Pushes the latest snapshot; on a stale revision, merges the newer cloud copy and retries. */
  async function syncNow(): Promise<boolean> {
    const c = cloud.current;
    if (!c || !c.loaded) return false;
    if (c.busy) { c.again = true; return false; }
    c.busy = true;
    setCloudStatus('syncing');
    let synced = false;
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        if (cloud.current !== c) return false;
        const local = latestData.current;
        if (c.base.data && sameCloudData(local, c.base.data)) { synced = true; break; }
        const result = await saveRemoteState(c.base.revision, local);
        if (cloud.current !== c) return false;
        if (result.saved) { c.base = { revision: result.revision, data: local }; writeSyncedBase(c.userId, c.base); continue; }
        const remote = result.data ? normalizeStudioData(result.data) : initialData();
        const merged = mergeConcurrentState(c.base.data ?? initialData(), latestData.current, remote);
        c.base = { revision: result.revision, data: remote };
        writeSyncedBase(c.userId, c.base);
        applyLocal(merged, c.userId);
      }
      synced = synced || Boolean(c.base.data && sameCloudData(latestData.current, c.base.data));
      setCloudStatus(synced ? 'synced' : 'error');
    } catch { setCloudStatus('error'); }
    finally {
      c.busy = false;
      if (c.again) { c.again = false; void syncNow(); }
    }
    return synced;
  }
  async function flushCloud(): Promise<boolean> {
    if (pushTimer.current) { clearTimeout(pushTimer.current); pushTimer.current = null; }
    const retryLater = () => { schedulePush(); return false; };
    const started = Date.now();
    while (Date.now() - started < 10_000) {
      const c = cloud.current;
      if (!c) return false;
      if (!c.loaded || c.busy) { await new Promise(resolve => setTimeout(resolve, 25)); continue; }
      if (await syncNow()) return true;
      if (cloud.current !== c) return false;
      if (c.loaded && !c.busy && !(c.base.data && sameCloudData(latestData.current, c.base.data))) return retryLater();
      if (c.base.data && sameCloudData(latestData.current, c.base.data)) return true;
    }
    return retryLater();
  }
  /** Pulls the cloud copy and folds it into local data, keeping unsynced local edits. */
  async function pullNow() {
    const c = cloud.current;
    if (!c) return;
    try {
      const remote = await fetchRemoteState(c.userId);
      if (cloud.current !== c) return;
      if (!c.loaded) {
        // First load in this browser: merge existing local records into the cloud copy.
        const storedBase = readSyncedBase(c.userId);
        const base = storedBase ? { ...storedBase, data: storedBase.data ? normalizeStudioData(storedBase.data) : null } : null;
        const remoteData = remote.data ? normalizeStudioData(remote.data) : initialData();
        const merged = mergeConcurrentState(base?.data ?? initialData(), latestData.current, remoteData);
        merged.business = { ...merged.business, nextNumber: Math.max(latestData.current.business.nextNumber, remoteData.business.nextNumber, merged.business.nextNumber) };
        c.base = { revision: remote.revision, data: remote.data ? remoteData : null };
        c.loaded = true;
        if (remote.data) writeSyncedBase(c.userId, c.base);
        applyLocal(merged, c.userId);
        await syncNow();
        return;
      }
      if (remote.revision <= c.base.revision || !remote.data) return;
      const remoteData = normalizeStudioData(remote.data);
      const merged = mergeConcurrentState(c.base.data ?? initialData(), latestData.current, remoteData);
      c.base = { ...remote, data: remoteData };
      writeSyncedBase(c.userId, c.base);
      if (!sameCloudData(merged, latestData.current)) applyLocal(merged, c.userId);
      if (!sameCloudData(merged, remoteData)) await syncNow(); else setCloudStatus('synced');
    } catch { setCloudStatus('error'); }
  }
  useEffect(() => {
    let authEventHandled = false;
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      authEventHandled = true;
      transitionIdentity(session?.user?.id ?? null);
      setUser(session?.user ?? null);
      setAuthReady(true);
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (authEventHandled) return;
      transitionIdentity(session?.user?.id ?? null);
      setUser(session?.user ?? null);
      setAuthReady(true);
    }).catch(() => {
      if (authEventHandled) return;
      transitionIdentity(null);
      setUser(null);
      setAuthReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, [transitionIdentity]);
  const userId = user?.id;
  useEffect(() => {
    if (!ready || !userId) { cloud.current = null; setCloudStatus('offline'); return; }
    const c = { userId, base: { revision: 0, data: null }, loaded: false, busy: false, again: false };
    cloud.current = c;
    setCloudStatus('syncing');
    void pullNow();
    let subscribedOnce = false;
    const topic = supabase.channel(`studio:${userId}`, { config: { private: true } })
      .on('broadcast', { event: 'changed' }, () => { void pullNow(); })
      .subscribe(status => {
        if (status !== 'SUBSCRIBED') return;
        if (subscribedOnce) void pullNow();
        subscribedOnce = true;
      });
    const onFocus = () => { if (document.visibilityState === 'visible') void pullNow(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onFocus);
      void supabase.removeChannel(topic);
      if (cloud.current === c) cloud.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, userId]);
  function schedulePush() {
    if (!cloud.current) return;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => { void syncNow(); }, 300);
  }
  useEffect(() => {
    if (!authReady) return;
    try {
      if (!userId) {
        latestData.current = initialData();
        setData(latestData.current);
        setReady(true);
        return;
      }
      const key = storageKey(userId);
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = readStoredData(raw);
        if (!parsed) throw new Error('Saved data is invalid.');
        if (JSON.stringify(parsed) !== raw) {
          try { localStorage.setItem(key, JSON.stringify(parsed)); } catch { /* The in-memory migration remains available. */ }
        }
        latestData.current = parsed;
        setData(parsed);
      } else {
        // The legacy unpartitioned key has no reliable owner metadata. Keep it intact
        // for manual recovery, but never load or merge it into an authenticated account.
        latestData.current = initialData();
        setData(latestData.current);
      }
    } catch { setStorageError('Saved records could not be loaded. Avoid making changes until storage is available.'); }
    setReady(true);
  }, [authReady, userId]);
  useEffect(() => {
    if (!ready || !userId) return;
    const key = storageKey(userId);
    const acceptRemote = (incoming: StudioData | null) => {
      if (activeUserId.current !== userId) return;
      if (!incoming || compareVersions(incoming.syncVersion, latestData.current.syncVersion) <= 0) return;
      latestData.current = incoming;
      setData(incoming);
      setStorageError('');
      schedulePush();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === key && event.newValue) acceptRemote(readStoredData(event.newValue));
    };
    window.addEventListener('storage', onStorage);
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel(syncChannelName(userId));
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
  }, [ready, userId]);
  function createCandidate(next: StudioData): StudioData {
    const key = user?.id ? storageKey(user.id) : null;
    const stored = key ? readStoredData(localStorage.getItem(key)) : null;
    const remote = stored && compareVersions(stored.syncVersion, latestData.current.syncVersion) > 0
      ? stored
      : latestData.current;
    const merged = mergeConcurrentState(data, next, remote);
    const revision = {
      counter: Math.max(data.syncVersion?.counter ?? 0, remote.syncVersion?.counter ?? 0) + 1,
      writer: writer.current,
    };
    return { ...normalizeStudioData(merged), syncVersion: revision };
  }
  function commitCandidate(candidate: StudioData) {
    latestData.current = candidate;
    setData(candidate);
    setStorageError('');
    channel.current?.postMessage({ type: 'snapshot', data: candidate });
    schedulePush();
  }
  function persist(next: StudioData): boolean {
    if (!user?.id || !ready) return false;
    try {
      const candidate = createCandidate(next);
      localStorage.setItem(storageKey(user.id), JSON.stringify(candidate));
      commitCandidate(candidate);
    }
    catch (error) {
      console.error('Invoice workspace local storage write failed', error);
      const quotaExceeded = error instanceof DOMException && (error.name === 'QuotaExceededError' || error.code === 22 || error.code === 1014);
      setStorageError(quotaExceeded
        ? 'This browser is out of storage. Sign in and reconnect to save changes to the cloud.'
        : 'Changes could not be saved because browser storage is unavailable.');
      return false;
    }
    return true;
  }
  async function persistStatus(next: StudioData): Promise<boolean> {
    if (!user?.id || !ready) return false;
    const previous = latestData.current;
    let candidate: StudioData | null = null;
    try {
      candidate = createCandidate(next);
      localStorage.setItem(storageKey(user.id), JSON.stringify(candidate));
      commitCandidate(candidate);
      return true;
    } catch (error) {
      const quotaExceeded = error instanceof DOMException && (error.name === 'QuotaExceededError' || error.code === 22 || error.code === 1014);
      const activeCloud = cloud.current;
      if (!quotaExceeded || !activeCloud?.loaded || !candidate) {
        console.error('Invoice status could not be cached locally', error);
        setStorageError(quotaExceeded
          ? 'This browser is out of storage. Sign in and reconnect to save changes to the cloud.'
          : 'Changes could not be saved because browser storage is unavailable.');
        return false;
      }

      // The browser cache is only a convenience for signed-in users. If it is
      // full, keep the status change in memory and commit it through cloud sync.
      latestData.current = candidate;
      setData(candidate);
      setStorageError('');
      channel.current?.postMessage({ type: 'snapshot', data: candidate });
      const saved = await flushCloud();
      if (saved) return true;

      if (latestData.current === candidate) {
        latestData.current = previous;
        setData(previous);
      }
      setStorageError('Invoice status could not be saved to your account. Check your connection and try again.');
      return false;
    }
  }
  const store: Store = {
    data, ready, storageError, user, authReady, cloudStatus,
    flushCloud,
    async saveDraft(invoice, baseline) {
      const current = latestData.current;
      const original = current.invoices.find(item => item.id === invoice.id);
      if (!original || original.status !== 'Draft') return false;
      const withInvoice = (value: Invoice) => ({
        ...current,
        invoices: current.invoices.map(item => item.id === invoice.id ? value : item),
      });
      const merged = mergeConcurrentState(withInvoice(baseline ?? original), withInvoice(invoice), current);
      const latest = merged.invoices.find(item => item.id === invoice.id);
      if (!latest || latest.status !== 'Draft' || !persist({
        ...merged,
        invoices: merged.invoices.map(item => item.id === invoice.id
          ? { ...latest, updatedAt: new Date().toISOString() }
          : item),
      })) return false;
      return flushCloud();
    },
    async issueInvoice(invoice, baseline) {
      const current = latestData.current;
      const original = current.invoices.find(item => item.id === invoice.id);
      if (!original || original.status !== 'Draft') return false;
      const withInvoice = (value: Invoice) => ({
        ...current,
        invoices: current.invoices.map(item => item.id === invoice.id ? value : item),
      });
      const merged = mergeConcurrentState(withInvoice(baseline ?? original), withInvoice(invoice), current);
      const latest = merged.invoices.find(item => item.id === invoice.id);
      if (!latest || latest.status !== 'Draft') return false;
      const issueDate = today();
      const number = latest.number || `${current.business.prefix}${String(current.business.nextNumber).padStart(4, '0')}`;
      const issued: Invoice = {
        ...latest,
        number,
        status: 'Sent',
        statusOverride: 'Unpaid',
        issueDate,
        dueDate: dueDate(issueDate, latest.paymentTerms),
        issuedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      if (!persist({
        ...current,
        business: latest.number ? current.business : { ...current.business, nextNumber: current.business.nextNumber + 1 },
        invoices: current.invoices.map(item => item.id === invoice.id ? issued : item),
      })) return false;
      return flushCloud();
    },
    async signOut() {
      if (pushTimer.current) clearTimeout(pushTimer.current);
      await syncNow();
      await supabase.auth.signOut();
      transitionIdentity(null);
      setUser(null);
      setAuthReady(true);
    },
    newInvoice(base, paymentMethod = 'bank') {
      if (!user?.id || !ready) return null;
      const current = latestData.current;
      const invoice = createInvoice(current, base, paymentMethod);
      return persist({ ...current, business: { ...current.business, nextNumber: current.business.nextNumber + 1 }, invoices: [invoice, ...current.invoices] }) ? invoice : null;
    },
    createInvoiceWithProposal(paymentMethod, proposal) {
      if (!user?.id || !ready) return null;
      const current = latestData.current;
      const invoice = createInvoice(current, undefined, paymentMethod);
      const client = proposal.clientId ? current.clients.find(item => item.id === proposal.clientId) ?? null : null;
      const issueDate = proposal.issueDate ?? invoice.issueDate;
      const paymentTerms = proposal.paymentTermsDays ?? invoice.paymentTerms;
      const proposedInvoice: Invoice = {
        ...invoice,
        client: client ? { ...client } : null,
        currency: proposal.currency ?? client?.currency ?? invoice.currency,
        issueDate,
        dueDate: proposal.dueDate ?? (proposal.paymentTermsDays !== null ? dueDate(issueDate, paymentTerms) : invoice.dueDate),
        paymentTerms,
        items: proposal.items.map(item => ({
          id: uid(),
          description: item.description.trim(),
          detail: item.detail.trim(),
          quantity: item.quantity ?? 0,
          price: item.unitPrice ?? 0,
        })),
        ...(client ? {
          treatment: taxSuggestion(invoice.business, client).treatment,
          taxReviewed: false,
          taxBasis: '',
        } : {}),
      };
      return persist({
        ...current,
        business: { ...current.business, nextNumber: current.business.nextNumber + 1 },
        invoices: [proposedInvoice, ...current.invoices],
      }) ? proposedInvoice : null;
    },
    newInvoiceFromIssued(id, paymentMethod) {
      const current = latestData.current;
      const source = current.invoices.find(invoice => invoice.id === id);
      if (!source || source.status === 'Draft' || source.status === 'Cancelled') return null;
      const invoice = createInvoiceFromIssued(current, source, paymentMethod);
      return persist({ ...current, business: { ...current.business, nextNumber: current.business.nextNumber + 1 }, invoices: [invoice, ...current.invoices] }) ? invoice : null;
    },
    duplicateInvoice(id) {
      const original = data.invoices.find(invoice => invoice.id === id);
      if (!original) return null;
      const invoice = createInvoice(data, original, original.paymentMethod);
      return persist({ ...data, business: { ...data.business, nextNumber: data.business.nextNumber + 1 }, invoices: [invoice, ...data.invoices] }) ? invoice : null;
    },
    saveInvoice(invoice) { const current = latestData.current; const previous = current.invoices.find(i => i.id === invoice.id); const next = previous?.status === 'Draft' ? updateDraft(previous, invoice) : { ...invoice, id: previous?.id ?? invoice.id, updatedAt: new Date().toISOString() }; return persist({ ...current, invoices: [next, ...current.invoices.filter(i => i.id !== invoice.id)] }); },
    deleteInvoice(id) { return persist({ ...data, invoices: data.invoices.filter(invoice => invoice.id !== id) }); },
    deleteInvoices(ids) { const removed = new Set(ids); return persist({ ...data, invoices: data.invoices.filter(invoice => !removed.has(invoice.id)) }); },
    updateIssued(invoice) {
      const current = latestData.current;
      const original = current.invoices.find(i => i.id === invoice.id); if (!original || original.status === 'Draft') return false;
      const next = preserveIssuedInvoice(original, invoice);
      return persist({ ...current, invoices: current.invoices.map(i => i.id === invoice.id ? next : i) });
    },
    async updateInvoiceStatus(id, status) {
      const current = latestData.current;
      const original = current.invoices.find(invoice => invoice.id === id);
      if (!original) return false;
      const changed = applyInvoiceStatus(original, status);
      if (original.status === 'Draft') {
        const next = updateDraft(original, changed);
        return persistStatus({ ...current, invoices: current.invoices.map(invoice => invoice.id === id ? next : invoice) });
      }
      if (changed.status === 'Draft') return false;
      const next = preserveIssuedInvoice(original, changed, false);
      return persistStatus({ ...current, invoices: current.invoices.map(invoice => invoice.id === id ? next : invoice) });
    },
    saveClient(client) { return persist({ ...data, clients: [...data.clients.filter(c => c.id !== client.id), { ...client, logo: client.logo ?? "" }] }); },
    deleteClient(id) { return persist({ ...data, clients: data.clients.filter(c => c.id !== id) }); },
    deleteClients(ids) { const removed = new Set(ids); return persist({ ...data, clients: data.clients.filter(client => !removed.has(client.id)) }); },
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
    deleteTemplate(id) { return persist({ ...data, templates: data.templates.filter(t => t.id !== id) }); },
    replace(next) { return persist(normalizeStudioData({ ...next, business: { ...emptyBusiness, ...next.business }, clients: next.clients.map(client => ({ ...emptyClient, ...client })), taxPayments: next.taxPayments ?? [], invoices: next.invoices.map(invoice => ({ ...invoice, elements: normalizeIssuerLogoPosition(invoice.elements), terms: invoice.terms ?? (invoice.legalTerms ? [{ id: 'legacy-legal-term', text: invoice.legalTerms }] : []), paymentSummaryFields: invoice.paymentSummaryFields ?? ['subtotal', 'taxes', 'total'] as Invoice['paymentSummaryFields'], paymentMethod: invoice.paymentMethod ?? 'bank', business: { ...emptyBusiness, ...invoice.business }, client: invoice.client ? { ...emptyClient, ...invoice.client } : null, issuerFields: invoice.issuerFields ?? [...DEFAULT_ISSUER_FIELDS], recipientFields: invoice.recipientFields ?? [...DEFAULT_RECIPIENT_FIELDS], paymentTerms: invoice.paymentTerms ?? next.business.paymentTerms, legalTerms: invoice.legalTerms ?? next.business.legalTerms })) })); },
  };
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useStudio() { const store = useContext(Context); if (!store) throw new Error('StudioProvider is required'); return store; }

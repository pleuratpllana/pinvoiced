import { useState } from 'react';
import Decimal from 'decimal.js';
import { Link, useNavigate } from '@tanstack/react-router';
import { FileText, Check, Clock3, Copy, Pencil, Trash2 } from 'lucide-react';
import { TextLink } from '@/components/ui/text-link';
import { useStudio } from '@/lib/invoice/store';
import { calculate, createInvoice, displayDate, formatMoney, invoiceStatus, previewInvoice, today, turnover, type Business, type Currency } from '@/lib/invoice/model';
import type { InvoiceDraftProposal } from '@/lib/ai/assist-types';
import { InvoiceDocument } from './document';
import { NewInvoiceFlow } from './new-invoice-flow';
import { ConfirmDeleteDialog } from './confirm-delete-dialog';
import { RecordActionsMenu } from './record-actions-menu';
import { InvoiceStatusSelect } from './invoice-status-select';
import { CreateInvoiceButton } from './create-invoice-button';
import { toast } from 'sonner';
import type { Invoice } from '@/lib/invoice/model';

type InvoiceSummaryAmount = { currency: Currency; amount: number };
function invoiceSummaryAmounts(invoices: Invoice[], getAmount: (invoice: Invoice) => number, fallbackCurrency: Currency): InvoiceSummaryAmount[] {
  const totals = new Map<Currency, Decimal>();
  for (const invoice of invoices) {
    const amount = getAmount(invoice);
    if (!Number.isFinite(amount)) continue;
    totals.set(invoice.currency, (totals.get(invoice.currency) ?? new Decimal(0)).plus(amount));
  }
  return totals.size
    ? [...totals].map(([currency, amount]) => ({ currency, amount: amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber() }))
    : [{ currency: fallbackCurrency, amount: 0 }];
}

function InvoiceSummaryCard({
  label, count, amounts, detail, icon: Icon, tone, countOnly = false, statusLabel,
}: {
  label: string;
  count: number;
  amounts: InvoiceSummaryAmount[];
  detail: string;
  icon: typeof FileText;
  tone: 'neutral' | 'paid' | 'unpaid';
  countOnly?: boolean;
  statusLabel?: string;
}) {
  return <article className={`metric metric-${tone}`} aria-label={`${label}: ${count}`}>
    <div className="metric-heading"><div className="metric-label"><Icon size={16} aria-hidden="true" />{label}</div>{!countOnly && <span className="metric-count">{count}</span>}</div>
    <div className={`metric-amounts${amounts.length > 1 ? ' metric-amounts-multiple' : ''}`} aria-label={`${label} value`}>
      {countOnly ? <strong className="metric-amount tabular">{count}</strong> : amounts.map(({ currency, amount }) => <strong className="metric-amount tabular" key={currency}>{formatMoney(amount, currency)}</strong>)}
    </div>
    <div className="metric-footer"><span>{detail}</span><span className={`metric-status metric-status-${tone}`}><Icon size={12} aria-hidden="true" />{statusLabel ?? (tone === 'paid' ? 'Collected' : tone === 'unpaid' ? 'Outstanding' : 'This month')}</span></div>
  </article>;
}

function InvoiceDetailCard({ invoice, business }: { invoice: Invoice | null; business: Business }) {
  const client = invoice?.client;
  const clientName = client?.company || client?.name || '';
  const total = invoice ? calculate(invoice).total : 0;
  return <section className="invoice-detail-card ds-card" aria-label="Invoice detail preview">
    <div className="invoice-detail-heading"><div><span className="eyebrow">LIVE PREVIEW</span><h2>INVOICE DETAIL</h2></div>{invoice ? <span className="invoice-detail-number">{invoice.number}</span> : <span className="invoice-detail-number">DRAFT</span>}</div>
    <div className="invoice-detail-parties">
      <div className="invoice-detail-party"><span className="invoice-detail-label">FROM</span><div className="invoice-detail-identity">{business.logo ? <img src={business.logo} alt={`${business.name || 'Business'} logo`} /> : <span className="invoice-detail-avatar">{business.name?.trim().charAt(0).toUpperCase() || 'B'}</span>}<div><strong>{business.name || 'Your business'}</strong><span>{business.email || business.address || 'Business details not added'}</span></div></div></div>
      <div className="invoice-detail-party"><span className="invoice-detail-label">TO</span><div className="invoice-detail-identity">{client?.logo ? <img src={client.logo} alt={`${clientName || 'Client'} logo`} /> : <span className="invoice-detail-avatar">{clientName.trim().charAt(0).toUpperCase() || 'C'}</span>}<div><strong>{clientName || 'No client selected'}</strong><span>{client?.email || client?.address || 'Client details will appear here'}</span></div></div></div>
    </div>
    <div className="invoice-detail-meta ds-inset">
      <div><span>Date</span><strong>{invoice ? displayDate(invoice.issueDate) : '—'}</strong></div>
      <div><span>Subject</span><strong>{invoice?.name || 'No invoice created yet'}</strong></div>
      <div><span>Bill to</span><strong>{clientName || '—'}</strong></div>
      <div><span>Currency</span><strong>{invoice?.currency || business.currency}</strong></div>
      <div><span>Due date</span><strong>{invoice ? displayDate(invoice.dueDate) : '—'}</strong></div>
      <div><span>Invoice number</span><strong>{invoice?.number || '—'}</strong></div>
    </div>
    <div className="invoice-detail-items">
      <div className="invoice-detail-items-title"><span>LINE ITEMS</span><span>{invoice?.items.length ?? 0} {invoice?.items.length === 1 ? 'item' : 'items'}</span></div>
      <div className="invoice-detail-items-head"><span>DESCRIPTION</span><span>QTY</span><span>AMOUNT</span></div>
      {invoice?.items.length ? invoice.items.slice(0, 4).map(item => <div className="invoice-detail-item" key={item.id}><div><strong>{item.description || 'Untitled item'}</strong></div><span>{item.quantity}</span><strong>{formatMoney(item.price * item.quantity, invoice.currency)}</strong></div>) : <div className="invoice-detail-empty">{invoice ? 'No line items added yet.' : 'Create an invoice to see its details here.'}</div>}
      {invoice && invoice.items.length > 4 && <span className="invoice-detail-more">+{invoice.items.length - 4} more items</span>}
      <div className="invoice-detail-total"><span>Total</span><strong>{invoice ? formatMoney(total, invoice.currency) : '—'}</strong></div>
    </div>
    {invoice && <TextLink className="invoice-detail-open" to="/studio" search={{ invoice: invoice.id }}>Open invoice</TextLink>}
  </section>;
}

export function Workspace() {
  const { data, ready, newInvoice, createInvoiceWithProposal, newInvoiceFromIssued, duplicateInvoice, deleteInvoice } = useStudio(); const navigate = useNavigate();
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null);
  const create = (method: import('@/lib/invoice/model').PaymentMethod, source?: import('@/lib/invoice/model').Invoice, proposal?: InvoiceDraftProposal) => {
    const i = proposal ? createInvoiceWithProposal(method, proposal) : source ? newInvoiceFromIssued(source.id, method) : newInvoice(undefined, method);
    if (!i) { toast.error('A new invoice could not be created. Check available storage.'); return; }
    setPaymentDialogOpen(false);
    void navigate({ to: '/studio', search: { invoice: i.id } });
  };
  const duplicate = (id: string) => { const copy = duplicateInvoice(id); if (!copy) { toast.error('Invoice could not be duplicated. Check available storage.'); return; } toast.success(`Draft ${copy.number} created`); void navigate({ to: '/studio', search: { invoice: copy.id } }); };
  const removeInvoice = () => { if (!deleteTarget) return false; const deleted = deleteInvoice(deleteTarget.id); if (!deleted) { toast.error('Invoice could not be deleted. Check available storage.'); return false; } toast.success('Invoice deleted'); setDeleteTarget(null); return true; };
  const invoiceSummaries = data.invoices.map(invoice => ({ invoice, totals: calculate(invoice), status: invoiceStatus(invoice) }));
  const activeInvoices = invoiceSummaries.filter(({ status }) => status !== 'Draft' && status !== 'Cancelled');
  const paidInvoiceRows = invoiceSummaries.filter(({ status }) => status === 'Paid');
  const outstandingInvoiceRows = activeInvoices.filter(({ status, totals }) => status !== 'Paid' && totals.balance > 0);
  const thisMonth = invoiceSummaries.filter(({ invoice }) => invoice.issueDate.startsWith(today().slice(0, 7)));
  const paidThisMonth = thisMonth.filter(({ status }) => status === 'Paid').length;
  const outstandingThisMonth = thisMonth.filter(({ status, totals }) => status !== 'Draft' && status !== 'Cancelled' && status !== 'Paid' && totals.balance > 0).length;
  const totalInvoiceAmounts = invoiceSummaryAmounts(data.invoices, invoice => calculate(invoice).total, data.business.currency);
  const collectedInvoiceAmounts = invoiceSummaryAmounts(paidInvoiceRows.map(({ invoice }) => invoice), invoice => calculate(invoice).total, data.business.currency);
  const outstandingInvoiceAmounts = invoiceSummaryAmounts(outstandingInvoiceRows.map(({ invoice }) => invoice), invoice => calculate(invoice).balance, data.business.currency);
  const detailInvoice = [...data.invoices].sort((left, right) => {
    const leftUpdated = Date.parse(left.updatedAt || left.createdAt) || 0;
    const rightUpdated = Date.parse(right.updatedAt || right.createdAt) || 0;
    return rightUpdated - leftUpdated;
  })[0] ?? null;
  const annual = turnover(data.invoices, new Date().getFullYear(), data.business.vatRegistrationThreshold); const preview = previewInvoice(data);
  preview.items = [{ id: 'preview', description: 'Website design & development', detail: 'Design, build, and the details in between.', quantity: 1, price: 0 }];
  return <main className="workspace page-content"><div className="page-title-row"><div><p className="eyebrow">{ready ? new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'YOUR PERSONAL STUDIO'}</p><h1>Your workspace<span className="heading-period">.</span></h1><p className="page-subtitle">Good work. Beautifully invoiced.</p></div><CreateInvoiceButton label="Create New Invoice" onClick={() => setPaymentDialogOpen(true)} /></div>
    <section className="workspace-metrics" aria-label="Invoice overview">
      <InvoiceSummaryCard label="Total invoices" count={data.invoices.length} amounts={[]} detail={`${thisMonth.length} ${thisMonth.length === 1 ? 'invoice' : 'invoices'} this month`} icon={FileText} tone="neutral" countOnly />
      <InvoiceSummaryCard label="Paid invoices" count={paidInvoiceRows.length} amounts={collectedInvoiceAmounts} detail={`From ${paidThisMonth} ${paidThisMonth === 1 ? 'invoice' : 'invoices'} this month`} icon={Check} tone="paid" />
      <InvoiceSummaryCard label="Unpaid invoices" count={outstandingInvoiceRows.length} amounts={outstandingInvoiceAmounts} detail={`From ${outstandingThisMonth} ${outstandingThisMonth === 1 ? 'invoice' : 'invoices'} this month`} icon={Clock3} tone="unpaid" />
      <InvoiceSummaryCard label="Total invoiced" count={data.invoices.length} amounts={totalInvoiceAmounts} detail={`Across ${data.invoices.length} ${data.invoices.length === 1 ? 'invoice' : 'invoices'}`} icon={FileText} tone="neutral" statusLabel="All time" />
    </section>
    <div className="workspace-columns"><div className="workspace-left"><section className="recent-section ds-card"><div className="section-heading"><h2>Recent invoices<span className="count-label">{data.invoices.length}</span></h2><TextLink to="/invoices">View all</TextLink></div><div className="invoice-table-header"><span>INVOICE / CLIENT</span><span>STATUS</span><span>AMOUNT</span><span aria-hidden="true" /></div>{data.invoices.length ? <div className="recent-list">{data.invoices.slice(0,5).map(i => <div className="recent-invoice" key={i.id}><div className="recent-invoice-link"><Link to="/studio" search={{ invoice: i.id }} className="recent-invoice-open"><span className="file-avatar"><FileText size={18} /></span><div className="recent-invoice-info"><strong>{i.client?.company || i.client?.name || i.name}</strong><span>{i.number} · {displayDate(i.issueDate)}</span></div></Link><InvoiceStatusSelect invoice={i} /><Link to="/studio" search={{ invoice: i.id }} className="recent-invoice-amount"><strong className="tabular">{formatMoney(calculate(i).total, i.currency)}</strong></Link></div><RecordActionsMenu label={`invoice ${i.number}`} actions={[{ label: 'Edit', icon: <Pencil size={15} />, onSelect: () => { void navigate({ to: '/invoices/$invoiceId/edit', params: { invoiceId: i.id } }); } }, { label: 'Duplicate', icon: <Copy size={15} />, onSelect: () => duplicate(i.id) }, { label: 'Delete', icon: <Trash2 size={15} />, destructive: true, onSelect: () => setDeleteTarget(i) }]} /></div>)}</div> : <div className="invoice-empty"><div className="empty-paper-icon"><FileText size={26} /><span>01</span></div><h3>A fresh start.</h3><p>Your first invoice belongs here.</p><CreateInvoiceButton label="Create New Invoice" onClick={() => setPaymentDialogOpen(true)} /></div>}</section>
    <InvoiceDetailCard invoice={detailInvoice} business={data.business} /></div>
    <aside className="workspace-right ds-card"><div className="section-heading"><h2>Made for your work</h2><span className="small-tag">A4</span></div><Link to="/templates" className="template-feature"><div className="template-preview"><div className="template-preview-inner"><InvoiceDocument invoice={preview} /></div></div><div className="template-feature-meta"><div><h3>The Editorial</h3><p>Less noise. More intention.</p></div><span className="small-tag">DEFAULT</span></div></Link><div className="turnover-block"><div className="turnover-title"><span>VAT registration threshold</span></div><div className="turnover-amount">{formatMoney(annual.amount)}<span> / {formatMoney(data.business.vatRegistrationThreshold)}</span></div><progress value={Math.min(annual.percent,100)} max={100} /><div className="turnover-caption"><span>{annual.percent.toFixed(1)}% reached</span><span>{formatMoney(annual.remaining)} remaining</span></div><p>{annual.exceeded ? 'Threshold exceeded. Review VAT registration and its effective date.' : annual.approaching ? 'Approaching the threshold. Review your VAT registration obligations.' : `${new Date().getFullYear()} qualifying turnover · Informational only`}</p></div></aside></div>
    <footer className="workspace-footer"><span><span className="footer-mark">p.</span> A little structure for your independent work.</span><span>KOSOVO / PINVOICED</span></footer>
    <NewInvoiceFlow open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen} data={data} onCreate={create} />
    <ConfirmDeleteDialog open={deleteTarget !== null} onOpenChange={open => { if (!open) setDeleteTarget(null); }} title="Delete this invoice?" description="This permanently removes the invoice record from your workspace." itemName={deleteTarget ? `${deleteTarget.number} · ${deleteTarget.name}` : undefined} deleteLabel="Delete invoice" onConfirm={removeInvoice} />
  </main>;
}

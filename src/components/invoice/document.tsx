import type { CSSProperties } from 'react';
import { calculate, displayDate, formatMoney, treatments, type Element, type Invoice, type LineItem } from '@/lib/invoice/model';
export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;
export function pageItems(items: LineItem[]): LineItem[][] {
  const pages: LineItem[][] = []; let page: LineItem[] = []; let height = 0;
  for (const item of items) {
    const row = Math.max(42, 26 + Math.ceil(item.description.length / 70) * 15 + Math.ceil(item.detail.length / 90) * 12);
    if (height + row > 240 && page.length) { pages.push(page); page = []; height = 0; }
    page.push(item); height += row;
  }
  if (page.length || !pages.length) pages.push(page);
  return pages;
}
export function elementStyle(el: Element): CSSProperties {
  return { fontFamily: el.fontFamily === 'Geist' ? 'Geist Variable, sans-serif' : el.fontFamily, fontSize: el.fontSize, fontWeight: el.fontWeight, letterSpacing: el.letterSpacing, textAlign: el.align, padding: el.padding,
    color: el.kind === 'business' && el.color === 'ink' ? 'var(--paper-white)' : el.color === 'ink' ? 'var(--ink)' : el.color,
    background: el.background === 'ink' ? 'var(--ink)' : el.background === 'transparent' ? 'transparent' : el.background,
  };
}
export function ElementContent({ element: el, invoice, items = invoice.items, page = 0, pages = 1, editable = false, onText }: { element: Element; invoice: Invoice; items?: LineItem[]; page?: number; pages?: number; editable?: boolean; onText?: (text: string) => void }) {
  const b = invoice.business; const c = invoice.client; const total = calculate(invoice);
  const text = (value: string, className = '') => <div className={className} contentEditable={editable} suppressContentEditableWarning onBlur={e => onText?.(e.currentTarget.textContent ?? '')}>{value}</div>;
  switch (el.kind) {
    case 'business': return <div className="document-business">{b.logo ? <img src={b.logo} alt={b.name || 'Business logo'} className="document-logo" /> : <div className="document-business-name">{b.name || 'Your business\nname'}</div>}<div className="document-business-contact">{b.website && <div>W. &nbsp;{b.website}</div>}<div>A. &nbsp;{b.address || 'Business address'}</div><div>E. &nbsp;{b.email || 'Email address'}</div>{b.phone && <div>T. &nbsp;{b.phone}</div>}</div></div>;
    case 'meta': return <div className="document-meta"><div><span>Invoice number</span><strong>{invoice.number}</strong></div><div><span>Issue date</span><strong>{displayDate(invoice.issueDate)}</strong></div><div><span>Due date</span><strong>{displayDate(invoice.dueDate)}</strong></div><h1>Invoice</h1></div>;
    case 'client': return <div className="document-client"><p>To</p><div><span>Name</span><strong>{c?.company || c?.name || 'Client name'}</strong></div>{c?.company && <div><span>Contact</span><strong>{c.name}</strong></div>}<div><span>Email</span><strong>{c?.email || '—'}</strong></div><div><span>Address</span><strong>{c?.address || 'Billing address'}{c?.country && `\n${c.country}`}</strong></div>{c?.taxId && <div><span>Tax ID</span><strong>{c.taxId}</strong></div>}</div>;
    case 'heading': case 'text': return text(el.text, 'document-custom-text');
    case 'services': return <table className="document-services"><tbody>{items.map(i => <tr key={i.id}><td><div>{i.description}</div>{i.detail && <small>{i.detail}</small>}{i.quantity !== 1 && <small>{i.quantity} × {formatMoney(i.price, invoice.currency)}</small>}</td><td>{formatMoney(i.price * i.quantity, invoice.currency)}</td></tr>)}</tbody></table>;
    case 'totals': return page !== pages - 1 ? null : <div className="document-totals"><div><span>Subtotal</span><span>{formatMoney(total.subtotal, invoice.currency)}</span></div>{total.discount > 0 && <div><span>Discount ({invoice.discount}%)</span><span>−{formatMoney(total.discount, invoice.currency)}</span></div>}{invoice.pricesInclusive && total.rate > 0 && <div><span>Net amount</span><span>{formatMoney(total.net, invoice.currency)}</span></div>}{total.showVat && <div><span>{total.rate ? `VAT ${total.rate}%${invoice.pricesInclusive ? ' (included)' : ''}` : treatments[invoice.treatment]}</span><span>{formatMoney(total.vat, invoice.currency)}</span></div>}<div className="document-grand-total"><span>Total</span><span>{formatMoney(total.total, invoice.currency)}</span></div>{total.paid > 0 && <><div><span>Amount paid</span><span>{formatMoney(total.paid, invoice.currency)}</span></div><div><span>Balance due</span><span>{formatMoney(total.balance, invoice.currency)}</span></div></>}{b.vatNumber && <p>VAT ID &nbsp;{b.vatNumber}</p>}{b.fiscalNumber && <p>Fiscal no. &nbsp;{b.fiscalNumber}</p>}{invoice.currency !== 'EUR' && total.showVat && <p>Net EUR {formatMoney(total.net * invoice.exchangeRate)} · VAT EUR {formatMoney(total.vat * invoice.exchangeRate)}</p>}</div>;
    case 'bank': return <div className="document-bank"><h3>Bank Details</h3>{[['Bank', b.bankName], ['IBAN', b.iban], ['SWIFT / BIC', b.swift]].filter(([,v]) => v).map(([k,v]) => <div key={k}><span>{k}</span><strong>{v}</strong></div>)}{!b.iban && <div className="document-empty-bank">{invoice.paymentInstructions || 'Payment details'}</div>}</div>;
    case 'terms': return <div className="document-terms"><h3>Terms</h3><p>{invoice.notes || `Payment due by ${displayDate(invoice.dueDate)}.`}</p>{b.iban && invoice.paymentInstructions && <p>{invoice.paymentInstructions}</p>}{invoice.taxBasis && <p>{invoice.taxBasis}</p>}{!b.vatRegistered && <p>VAT not charged. Business not VAT registered.</p>}</div>;
    case 'footer': return <div className="document-footer"><span>{b.name}{b.registrationNumber && ` · Registration no. ${b.registrationNumber}`}</span><span>Page {page + 1} / {pages}</span></div>;
    case 'divider': return <div className="document-divider" />;
    case 'logo': return b.logo ? <img src={b.logo} alt={b.name || 'Logo'} className="custom-logo" /> : <div className="document-logo-empty">Logo</div>;
    case 'spacer': return null;
  }
}
export function InvoiceDocument({ invoice, className = '' }: { invoice: Invoice; className?: string }) {
  const pages = pageItems(invoice.items);
  return <div className={`invoice-document ${className}`}>{pages.map((items, p) => <div key={p} className={`invoice-paper paper-${invoice.paper}`}>
    {invoice.elements.filter(el => !el.hidden).map(el => <div key={el.id} className={`document-element kind-${el.kind}`} style={{ ...elementStyle(el), left: el.x, top: el.y, width: el.width, minHeight: el.height }}><ElementContent element={el} invoice={invoice} items={items} page={p} pages={pages.length} /></div>)}
  </div>)}</div>;
}
export function printInvoice() { window.print(); }
export function PrintDocument({ invoice }: { invoice: Invoice }) { return <div className="print-document"><InvoiceDocument invoice={invoice} /></div>; }

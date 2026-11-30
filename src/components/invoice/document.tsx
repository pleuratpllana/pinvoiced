import type { CSSProperties } from "react";
import {
  DEFAULT_ISSUER_FIELDS,
  DEFAULT_RECIPIENT_FIELDS,
  calculate,
  displayDate,
  formatMoney,
  treatments,
  type Element,
  type Invoice,
  type LineItem,
  type IssuerField,
  type RecipientField,
} from "@/lib/invoice/model";
import { InlineField } from "./inline-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronDown, ChevronUp, X } from "lucide-react";
export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;
export function pageItems(items: LineItem[]): LineItem[][] {
  const pages: LineItem[][] = [];
  let page: LineItem[] = [];
  let height = 0;
  for (const item of items) {
    const row = Math.max(
      42,
      26 + Math.ceil(item.description.length / 70) * 15 + Math.ceil(item.detail.length / 90) * 12,
    );
    if (height + row > 240 && page.length) {
      pages.push(page);
      page = [];
      height = 0;
    }
    page.push(item);
    height += row;
  }
  if (page.length || !pages.length) pages.push(page);
  return pages;
}
export function elementStyle(el: Element): CSSProperties {
  return {
    fontFamily: el.fontFamily === "Geist" ? "Geist Variable, sans-serif" : el.fontFamily,
    fontSize: el.fontSize,
    fontWeight: el.fontWeight,
    letterSpacing: el.letterSpacing,
    textAlign: el.align,
    padding: el.padding,
    color:
      el.kind === "business" && el.color === "ink"
        ? "var(--paper-white)"
        : el.color === "ink"
          ? "var(--ink)"
          : el.color,
    background:
      el.background === "ink"
        ? "var(--ink)"
        : el.background === "transparent"
          ? "transparent"
          : el.background,
  };
}
export function ElementContent({
  element: el,
  invoice,
  items = invoice.items,
  page = 0,
  pages = 1,
  editable = false,
  onFieldChange,
  onIssuerFieldsChange,
  onRecipientFieldsChange,
}: {
  element: Element;
  invoice: Invoice;
  items?: LineItem[];
  page?: number;
  pages?: number;
  editable?: boolean;
  onFieldChange?: (path: string, value: string) => boolean | void;
  onIssuerFieldsChange?: (fields: IssuerField[]) => void;
  onRecipientFieldsChange?: (fields: RecipientField[]) => void;
}) {
  const b = invoice.business;
  const c = invoice.client;
  const total = calculate(invoice);
  const field = (
    path: string,
    label: string,
    value: string,
    type: "text" | "email" | "url" | "tel" | "date" | "number" | "multiline" = "text",
    placeholder = "Click to add",
    displayValue?: string,
    options?: { value: string; label: string }[],
  ) => (
    <InlineField
      label={label}
      value={value}
      type={type}
      placeholder={placeholder}
      {...(displayValue === undefined ? {} : { displayValue })}
      editable={editable}
      {...(options === undefined ? {} : { options })}
      onCommit={(next) => onFieldChange?.(path, next)}
    />
  );
  const reorderFields = <T extends string,>(fields: T[], index: number, shift: -1 | 1) => {
    const next = [...fields];
    const other = index + shift;
    [next[index], next[other]] = [next[other]!, next[index]!];
    return next;
  };
  const fieldActions = <T extends string,>(fields: T[], key: T, index: number, change: (fields: T[]) => void) => editable ? (
    <span className="invoice-field-actions no-print">
      <button type="button" aria-label={`Move ${key} field up`} title="Move up" disabled={index === 0} onPointerDown={event => event.stopPropagation()} onClick={() => change(reorderFields(fields, index, -1))}><ChevronUp size={11} /></button>
      <button type="button" aria-label={`Move ${key} field down`} title="Move down" disabled={index === fields.length - 1} onPointerDown={event => event.stopPropagation()} onClick={() => change(reorderFields(fields, index, 1))}><ChevronDown size={11} /></button>
      <button type="button" aria-label={`Remove ${key} field`} title="Remove field" onPointerDown={event => event.stopPropagation()} onClick={() => change(fields.filter(item => item !== key))}><X size={11} /></button>
    </span>
  ) : null;
  const addFieldSelect = <T extends string,>(label: string, fields: T[], choices: { key: T; label: string }[], change: (fields: T[]) => void) => editable && (
    <Select value="" onValueChange={value => { if (fields.includes(value as T)) return; change([...fields, value as T]); }}>
      <SelectTrigger aria-label={`Add ${label} field`} className="invoice-add-field"><SelectValue placeholder="Add field" /></SelectTrigger>
      <SelectContent>{choices.filter(choice => !fields.includes(choice.key)).map(choice => <SelectItem key={choice.key} value={choice.key}>{choice.label}</SelectItem>)}</SelectContent>
    </Select>
  );
  switch (el.kind) {
    case "business": {
      const fields = invoice.issuerFields ?? DEFAULT_ISSUER_FIELDS;
      const definitions: Record<IssuerField, { label: string; value: string; type: "text" | "email" | "url" | "tel" | "multiline" }> = {
        logo: { label: "Company logo", value: b.logo, type: "url" },
        name: { label: "Company name", value: b.name, type: "text" },
        website: { label: "Website URL", value: b.website, type: "url" },
        email: { label: "Email address", value: b.email, type: "email" },
        phone: { label: "Phone number", value: b.phone, type: "tel" },
        address: { label: "Business address", value: b.address, type: "multiline" },
        registrationNumber: { label: "ARBK business number (FBN)", value: b.registrationNumber, type: "text" },
        fiscalNumber: { label: "Fiscal number", value: b.fiscalNumber, type: "text" },
        vatNumber: { label: "VAT number", value: b.vatNumber, type: "text" },
      };
      return (
        <div className="document-business">
          <div className="document-section-heading"><h2>ISSUER</h2>{addFieldSelect("issuer", fields, [{ key: "logo", label: "Company logo" }, ...Object.entries(definitions).map(([key, value]) => ({ key: key as IssuerField, label: value.label }))], onIssuerFieldsChange ?? (() => {}))}</div>
          <div className="document-business-fields">
            {fields.map((key, index) => {
              if (key === "logo") return <div className="invoice-logo-slot" key={key} aria-label="Company logo">{fieldActions(fields, key, index, onIssuerFieldsChange ?? (() => {}))}</div>;
              const definition = definitions[key];
              return <div className={`invoice-data-row ${key === "name" ? "issuer-company-name" : ""}`} key={key}>
                <span>{definition.label}</span>
                <div className="invoice-data-value">{field(`business.${key}`, definition.label, definition.value, definition.type, definition.label)}</div>
                {fieldActions(fields, key, index, onIssuerFieldsChange ?? (() => {}))}
              </div>;
            })}
          </div>
        </div>
      );
    }
    case "meta":
      return (
        <div className="document-meta">
          <div>
            <span>Invoice number</span>
            <strong>
              {field("invoice.number", "Invoice number", invoice.number, "text", "Invoice number")}
            </strong>
          </div>
          <div>
            <span>Issue date</span>
            <strong>
              {field(
                "invoice.issueDate",
                "Issue date",
                invoice.issueDate,
                "date",
                "Issue date",
                displayDate(invoice.issueDate),
              )}
            </strong>
          </div>
          <div>
            <span>Due date</span>
            <strong>
              {field(
                "invoice.dueDate",
                "Due date",
                invoice.dueDate,
                "date",
                "Due date",
                displayDate(invoice.dueDate),
              )}
            </strong>
          </div>
          <div>
            <span>Payment terms</span>
            <strong>{field("invoice.paymentTerms", "Payment terms in days", String(invoice.paymentTerms), "number", "14 days", `${invoice.paymentTerms} days`)}</strong>
          </div>
          <h1>Invoice</h1>
        </div>
      );
    case "client": {
      const fields = invoice.recipientFields ?? DEFAULT_RECIPIENT_FIELDS;
      const definitions: Record<RecipientField, { label: string; value: string; type: "text" | "email" | "url" | "tel" | "multiline"; options?: { value: string; label: string }[] }> = {
        company: { label: "Company name", value: c?.company || c?.name || "", type: "text" },
        website: { label: "Website URL", value: c?.website ?? "", type: "url" },
        email: { label: "Email address", value: c?.email ?? "", type: "email" },
        phone: { label: "Phone number", value: c?.phone ?? "", type: "tel" },
        address: { label: "Address", value: c?.address ?? "", type: "multiline" },
        name: { label: "Contact name", value: c?.name ?? "", type: "text" },
        country: { label: "Country", value: c?.country ?? "", type: "text" },
        type: { label: "Client type", value: c?.type ?? "Business", type: "text", options: [{ value: "Business", label: "Business" }, { value: "Individual", label: "Individual" }] },
        taxId: { label: "Tax ID", value: c?.taxId ?? "", type: "text" },
      };
      const choices = Object.entries(definitions).map(([key, value]) => ({ key: key as RecipientField, label: value.label }));
      return (
        <div className="document-client">
          <div className="document-section-heading"><h2>BILL TO</h2>{addFieldSelect("recipient", fields, choices, onRecipientFieldsChange ?? (() => {}))}</div>
          {fields.map((key, index) => {
            const definition = definitions[key];
            return <div className="invoice-data-row" key={key}>
              <span>{definition.label}</span>
              <div className="invoice-data-value">{field(`client.${key}`, definition.label, definition.value, definition.type, definition.label, undefined, definition.options)}</div>
              {fieldActions(fields, key, index, onRecipientFieldsChange ?? (() => {}))}
            </div>;
          })}
        </div>
      );
    }
    case "heading":
    case "text":
      return (
        <div className="document-custom-text">
          {field(`element.${el.id}.text`, el.name, el.text, "multiline", "Click to edit text")}
        </div>
      );
    case "services":
      return (
        <table className="document-services">
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td>
                  <div>
                    {field(
                      `item.${i.id}.description`,
                      "Service description",
                      i.description,
                      "text",
                      "Service description",
                    )}
                  </div>
                  {(i.detail || editable) && (
                    <small>
                      {field(
                        `item.${i.id}.detail`,
                        "Service details",
                        i.detail,
                        "multiline",
                        "Add details",
                      )}
                    </small>
                  )}
                  {(editable || i.quantity !== 1) && <small>
                    {field(`item.${i.id}.quantity`, "Quantity", String(i.quantity), "number")} ×{" "}
                    {field(
                      `item.${i.id}.price`,
                      "Unit price",
                      String(i.price),
                      "number",
                      "Unit price",
                      formatMoney(i.price, invoice.currency),
                    )}
                  </small>}
                </td>
                <td>{formatMoney(i.price * i.quantity, invoice.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "totals":
      return page !== pages - 1 ? null : (
        <div className="document-totals">
          <div>
            <span>Subtotal</span>
            <span>{formatMoney(total.subtotal, invoice.currency)}</span>
          </div>
          {(total.discount > 0 || editable) && (
            <div>
              <span>Discount (%)</span>
              <span>
                {field(
                  "invoice.discount",
                  "Discount percent",
                  String(invoice.discount),
                  "number",
                  "0%",
                )}{" "}
                &nbsp;−{formatMoney(total.discount, invoice.currency)}
              </span>
            </div>
          )}
          {editable && (
            <>
              <div>
                <span>VAT treatment</span>
                <span>
                  {field(
                    "invoice.treatment",
                    "VAT treatment",
                    invoice.treatment,
                    "text",
                    "Treatment",
                    treatments[invoice.treatment],
                    Object.entries(treatments).map(([value, label]) => ({
                      value,
                      label: value === "standard" ? `Standard VAT · ${b.standardVatRate}%` : value === "reduced" ? `Reduced VAT · ${b.reducedVatRate}%` : label,
                    })),
                  )}
                </span>
              </div>
              <div>
                <span>Currency</span>
                <span>
                  {field(
                    "invoice.currency",
                    "Invoice currency",
                    invoice.currency,
                    "text",
                    "Currency",
                    invoice.currency,
                    ["EUR", "USD", "GBP", "CHF"].map((value) => ({ value, label: value })),
                  )}
                </span>
              </div>
              <div>
                <span>Prices include VAT</span>
                <span>
                  {field(
                    "invoice.pricesInclusive",
                    "Prices include VAT",
                    String(invoice.pricesInclusive),
                    "text",
                    "Choose",
                    invoice.pricesInclusive ? "Yes" : "No",
                    [
                      { value: "true", label: "Yes" },
                      { value: "false", label: "No" },
                    ],
                  )}
                </span>
              </div>
              <div>
                <span>Tax review</span>
                <span>
                  {field(
                    "invoice.taxReviewed",
                    "Tax review confirmed",
                    String(invoice.taxReviewed),
                    "text",
                    "Review",
                    invoice.taxReviewed ? "Confirmed" : "Not confirmed",
                    [
                      { value: "true", label: "Confirmed" },
                      { value: "false", label: "Not confirmed" },
                    ],
                  )}
                </span>
              </div>
              <div>
                <span>Qualifying turnover</span>
                <span>
                  {field(
                    "invoice.qualifyingTurnover",
                    "Count toward turnover",
                    String(invoice.qualifyingTurnover),
                    "text",
                    "Choose",
                    invoice.qualifyingTurnover ? "Yes" : "No",
                    [
                      { value: "true", label: "Yes" },
                      { value: "false", label: "No" },
                    ],
                  )}
                </span>
              </div>
              {invoice.currency !== "EUR" && (
                <div>
                  <span>EUR conversion rate</span>
                  <span>
                    {field(
                      "invoice.exchangeRate",
                      "EUR per invoice currency",
                      String(invoice.exchangeRate),
                      "number",
                    )}
                  </span>
                </div>
              )}
            </>
          )}
          {invoice.pricesInclusive && total.rate > 0 && (
            <div>
              <span>Net amount</span>
              <span>{formatMoney(total.net, invoice.currency)}</span>
            </div>
          )}
          {total.showVat && (
            <div>
              <span>
                {total.rate
                  ? `VAT ${total.rate}%${invoice.pricesInclusive ? " (included)" : ""}`
                  : !b.vatRegistered
                    ? "VAT 0%"
                    : treatments[invoice.treatment]}
              </span>
              <span>{formatMoney(total.vat, invoice.currency)}</span>
            </div>
          )}
          <div className="document-grand-total">
            <span>Total</span>
            <span>{formatMoney(total.total, invoice.currency)}</span>
          </div>
          {total.paid > 0 && (
            <>
              <div>
                <span>Amount paid</span>
                <span>{formatMoney(total.paid, invoice.currency)}</span>
              </div>
              <div>
                <span>Balance due</span>
                <span>{formatMoney(total.balance, invoice.currency)}</span>
              </div>
            </>
          )}
          {(b.vatNumber || editable) && (
            <p>
              VAT ID &nbsp;
              {field("business.vatNumber", "VAT number", b.vatNumber, "text", "VAT number")}
            </p>
          )}
          {(b.fiscalNumber || editable) && (
            <p>
              Fiscal no. &nbsp;
              {field(
                "business.fiscalNumber",
                "Fiscal number",
                b.fiscalNumber,
                "text",
                "Fiscal number",
              )}
            </p>
          )}
          {invoice.currency !== "EUR" && total.showVat && (
            <p>
              Net EUR {formatMoney(total.net * invoice.exchangeRate)} · VAT EUR{" "}
              {formatMoney(total.vat * invoice.exchangeRate)}
            </p>
          )}
        </div>
      );
    case "bank":
      return (
        <div className="document-bank">
          <h3>{invoice.paymentMethod === "payoneer" ? "Payoneer" : "Bank Details"}</h3>
          {invoice.paymentMethod === "payoneer" ? ([
            ["Payoneer email", "payoneerEmail"],
            ["Customer ID", "payoneerCustomerId"],
          ] as const).map(([label, key]) => {
            const value = b[key];
            return value || editable ? <div key={key}><span>{label}</span><strong>{field(`business.${key}`, label, value, key === "payoneerEmail" ? "email" : "text", label)}</strong></div> : null;
          }) : (
            [
              ["Bank", "bankName"],
              ["IBAN", "iban"],
              ["SWIFT / BIC", "swift"],
            ] as const
          ).map(([label, key]) => {
            const value = b[key];
            return value || editable ? (
              <div key={key}>
                <span>{label}</span>
                <strong>{field(`business.${key}`, label, value, "text", label)}</strong>
              </div>
            ) : null;
          })}
          {invoice.paymentMethod === "bank" && !b.iban && !editable && (
            <div className="document-empty-bank">
              {invoice.paymentInstructions || "Payment details"}
            </div>
          )}
        </div>
      );
    case "terms":
      return (
        <div className="document-terms">
          <h3>Terms</h3>
          {(invoice.paymentInstructions || editable) && <p>
            {field(
              "invoice.notes",
              "Invoice notes",
              invoice.notes,
              "multiline",
              `Payment due by ${displayDate(invoice.dueDate)}.`,
            )}
          </p>}
          <p>
            {field(
              "invoice.paymentInstructions",
              "Payment instructions",
              invoice.paymentInstructions,
              "multiline",
              "Payment instructions",
            )}
          </p>
          {(invoice.taxBasis || editable) && (
            <p>
              {field("invoice.taxBasis", "Tax basis", invoice.taxBasis, "multiline", "Tax basis")}
            </p>
          )}
          {(invoice.legalTerms || editable) && <p>{field("invoice.legalTerms", "Legal terms", invoice.legalTerms, "multiline", "Legal terms & conditions")}</p>}
          {!b.vatRegistered && <p>Business not registered for VAT.</p>}
        </div>
      );
    case "footer":
      return (
        <div className="document-footer">
          <span>
            {field("business.name", "Business name", b.name, "text", "Business name")}{" "}
            {b.registrationNumber && (
              <>
                · Registration no.{" "}
                {field("business.registrationNumber", "Registration number", b.registrationNumber)}
              </>
            )}
          </span>
          <span>
            Page {page + 1} / {pages}
          </span>
        </div>
      );
    case "divider":
      return <div className="document-divider" />;
    case "logo":
      if (!(invoice.issuerFields ?? DEFAULT_ISSUER_FIELDS).includes("logo")) return null;
      return b.logo ? (
        <div className="invoice-logo-frame">
          <img src={b.logo} alt={b.name || "Company logo"} className="custom-logo" />
          {editable && <button type="button" className="invoice-logo-remove no-print" onPointerDown={event => event.stopPropagation()} onClick={() => onFieldChange?.("business.logo", "")}><X size={12} />Remove logo from this invoice</button>}
        </div>
      ) : editable ? (
        <div className="document-logo-empty">{field("business.logo", "Company logo URL", "", "url", "Add logo URL")}</div>
      ) : null;
    case "spacer":
      return null;
  }
}
export function InvoiceDocument({
  invoice,
  className = "",
}: {
  invoice: Invoice;
  className?: string;
}) {
  const pages = pageItems(invoice.items);
  return (
    <div className={`invoice-document ${className}`}>
      {pages.map((items, p) => (
        <div key={p} className={`invoice-paper paper-${invoice.paper}`}>
          {invoice.elements
            .filter((el) => !el.hidden)
            .map((el) => (
              <div
                key={el.id}
                className={`document-element kind-${el.kind}`}
                style={{
                  ...elementStyle(el),
                  left: el.x,
                  top: el.y,
                  width: el.width,
                  minHeight: el.height,
                }}
              >
                <ElementContent
                  element={el}
                  invoice={invoice}
                  items={items}
                  page={p}
                  pages={pages.length}
                />
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}
export function printInvoice() {
  window.print();
}

export async function downloadInvoicePdf(invoice: Invoice) {
  const [{ default: html2canvas }, { default: jsPDF }, { createRoot }, { flushSync }] =
    await Promise.all([
      import("html2canvas"),
      import("jspdf"),
      import("react-dom/client"),
      import("react-dom"),
    ]);
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;z-index:-1;background:white";
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<InvoiceDocument invoice={invoice} />));
    await document.fonts.ready;
    await Promise.all([...host.querySelectorAll<HTMLImageElement>("img")].map((image) => image.decode().catch(() => undefined)));
    const pages = [...host.querySelectorAll<HTMLElement>(".invoice-paper")];
    if (!pages.length) throw new Error("The invoice document is empty.");
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    for (const [index, page] of pages.entries()) {
      const canvas = await html2canvas(page, { scale: 2, backgroundColor: null, useCORS: true });
      if (index) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, 210, 297, undefined, "FAST");
    }
    const safeName = (invoice.number || "invoice").replace(/[^a-z0-9-_]/gi, "-");
    pdf.save(`${safeName}.pdf`);
  } finally {
    root.unmount();
    host.remove();
  }
}
export function PrintDocument({ invoice }: { invoice: Invoice }) {
  return (
    <div className="print-document">
      <InvoiceDocument invoice={invoice} />
    </div>
  );
}

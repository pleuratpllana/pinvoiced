import type { CSSProperties } from "react";
import {
  DEFAULT_ISSUER_FIELDS,
  DEFAULT_RECIPIENT_FIELDS,
  calculate,
  displayDate,
  formatMoney,
  type Element,
  type Invoice,
  type LineItem,
  type IssuerField,
  type RecipientField,
  type PaymentSummaryField,
} from "@/lib/invoice/model";
import { InlineField } from "./inline-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  onTermsChange,
  onPaymentSummaryFieldsChange,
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
  onPaymentSummaryFieldsChange?: (fields: PaymentSummaryField[]) => void;
  onTermsChange?: (terms: Invoice["terms"]) => void;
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
  const reorderFields = <T extends string>(fields: T[], index: number, shift: -1 | 1) => {
    const next = [...fields];
    const other = index + shift;
    [next[index], next[other]] = [next[other]!, next[index]!];
    return next;
  };
  const fieldActions = <T extends string>(
    fields: T[],
    key: T,
    index: number,
    change: (fields: T[]) => void,
  ) =>
    editable ? (
      <span className="invoice-field-actions no-print">
        <button
          type="button"
          aria-label={`Move ${key} field up`}
          title="Move up"
          disabled={index === 0}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => change(reorderFields(fields, index, -1))}
        >
          <ChevronUp size={11} />
        </button>
        <button
          type="button"
          aria-label={`Move ${key} field down`}
          title="Move down"
          disabled={index === fields.length - 1}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => change(reorderFields(fields, index, 1))}
        >
          <ChevronDown size={11} />
        </button>
        <button
          type="button"
          aria-label={`Remove ${key} field`}
          title="Remove field"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => change(fields.filter((item) => item !== key))}
        >
          <X size={11} />
        </button>
      </span>
    ) : null;
  const addFieldSelect = <T extends string>(
    label: string,
    fields: T[],
    choices: { key: T; label: string }[],
    change: (fields: T[]) => void,
  ) =>
    editable && (
      <Select
        value=""
        onValueChange={(value) => {
          if (fields.includes(value as T)) return;
          change([...fields, value as T]);
        }}
      >
        <SelectTrigger aria-label={`Add ${label} field`} className="invoice-add-field">
          <SelectValue placeholder="Add field" />
        </SelectTrigger>
        <SelectContent>
          {choices
            .filter((choice) => !fields.includes(choice.key))
            .map((choice) => (
              <SelectItem key={choice.key} value={choice.key}>
                {choice.label}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    );
  switch (el.kind) {
    case "business": {
      const fields = invoice.issuerFields ?? DEFAULT_ISSUER_FIELDS;
      const displayFields: IssuerField[] = fields.includes("logo")
        ? ["logo", ...fields.filter((key) => key !== "logo")]
        : fields;
      const definitions: Record<
        IssuerField,
        { label: string; value: string; type: "text" | "email" | "url" | "tel" | "multiline" }
      > = {
        logo: { label: "Company logo", value: b.logo, type: "url" },
        name: { label: "Company name", value: b.name, type: "text" },
        website: { label: "Website URL", value: b.website, type: "url" },
        email: { label: "Email address", value: b.email, type: "email" },
        phone: { label: "Phone number", value: b.phone, type: "tel" },
        address: { label: "Business address", value: b.address, type: "multiline" },
        registrationNumber: {
          label: "ARBK business number (FBN)",
          value: b.registrationNumber,
          type: "text",
        },
        fiscalNumber: { label: "Fiscal number", value: b.fiscalNumber, type: "text" },
        vatNumber: { label: "VAT number", value: b.vatNumber, type: "text" },
      };
      const compactLabels: Partial<Record<IssuerField, string>> = {
        website: "W",
        email: "E",
        phone: "P",
        address: "A",
        registrationNumber: "FBN",
        fiscalNumber: "Fiscal",
        vatNumber: "VAT",
      };
      return (
        <div className="document-business">
          {editable && (
            <div className="document-section-heading document-issuer-tools">
              {addFieldSelect(
                "issuer",
                fields,
                [
                  { key: "logo", label: "Company logo" },
                  ...Object.entries(definitions).map(([key, value]) => ({
                    key: key as IssuerField,
                    label: value.label,
                  })),
                ],
                onIssuerFieldsChange ?? (() => {}),
              )}
            </div>
          )}
          <div className="document-business-fields">
            {displayFields.map((key) => {
              const index = fields.indexOf(key);
              if (key === "logo")
                return (
                  <div className="invoice-logo-slot" key={key} aria-label="Company logo">
                    {fieldActions(fields, key, index, onIssuerFieldsChange ?? (() => {}))}
                  </div>
                );
              const definition = definitions[key];
              return (
                <div
                  className={`invoice-data-row ${key === "name" ? "issuer-company-name" : ""}`}
                  key={key}
                >
                  <span>{compactLabels[key] ?? (key === "name" ? "" : definition.label)}</span>
                  <div className="invoice-data-value">
                    {field(
                      `business.${key}`,
                      definition.label,
                      definition.value,
                      definition.type,
                      definition.label,
                    )}
                  </div>
                  {fieldActions(fields, key, index, onIssuerFieldsChange ?? (() => {}))}
                </div>
              );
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
          <h1>Invoice</h1>
        </div>
      );
    case "client": {
      const fields = invoice.recipientFields ?? DEFAULT_RECIPIENT_FIELDS;
      const definitions: Record<
        RecipientField,
        {
          label: string;
          value: string;
          type: "text" | "email" | "url" | "tel" | "multiline";
          options?: { value: string; label: string }[];
        }
      > = {
        company: { label: "Company name", value: c?.company || c?.name || "", type: "text" },
        website: { label: "Website URL", value: c?.website ?? "", type: "url" },
        email: { label: "Email address", value: c?.email ?? "", type: "email" },
        phone: { label: "Phone number", value: c?.phone ?? "", type: "tel" },
        address: { label: "Address", value: c?.address ?? "", type: "multiline" },
        name: { label: "Contact name", value: c?.name ?? "", type: "text" },
        country: { label: "Country", value: c?.country ?? "", type: "text" },
        type: {
          label: "Client type",
          value: c?.type ?? "Business",
          type: "text",
          options: [
            { value: "Business", label: "Business" },
            { value: "Individual", label: "Individual" },
          ],
        },
        taxId: { label: "Tax ID", value: c?.taxId ?? "", type: "text" },
      };
      const choices = Object.entries(definitions).map(([key, value]) => ({
        key: key as RecipientField,
        label: value.label,
      }));
      return (
        <div className="document-client">
          <div className="document-section-heading">
            <h2>To</h2>
            {addFieldSelect("recipient", fields, choices, onRecipientFieldsChange ?? (() => {}))}
          </div>
          {fields.map((key, index) => {
            const definition = definitions[key];
            return (
              <div className="invoice-data-row" key={key}>
                <span>{definition.label}</span>
                <div className="invoice-data-value">
                  {field(
                    `client.${key}`,
                    definition.label,
                    definition.value,
                    definition.type,
                    definition.label,
                    undefined,
                    definition.options,
                  )}
                </div>
                {fieldActions(fields, key, index, onRecipientFieldsChange ?? (() => {}))}
              </div>
            );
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
                  {(editable || i.quantity !== 1) && (
                    <small>
                      {field(`item.${i.id}.quantity`, "Quantity", String(i.quantity), "number")} ×{" "}
                      {field(
                        `item.${i.id}.price`,
                        "Unit price",
                        String(i.price),
                        "number",
                        "Unit price",
                        formatMoney(i.price, invoice.currency),
                      )}
                    </small>
                  )}
                </td>
                <td>{formatMoney(i.price * i.quantity, invoice.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "totals": {
      const summaryFields = invoice.paymentSummaryFields ?? ["subtotal", "taxes", "total"];
      const summaryLabels: Record<PaymentSummaryField, string> = {
        subtotal: "Subtotal",
        discount: "Discount",
        net: "Net amount",
        taxes: "Taxes",
        total: "Total due",
        amountPaid: "Amount paid",
        balanceDue: "Balance due",
      };
      const summaryValues: Record<PaymentSummaryField, string> = {
        subtotal: formatMoney(total.subtotal, invoice.currency),
        discount: `−${formatMoney(total.discount, invoice.currency)}`,
        net: formatMoney(total.net, invoice.currency),
        taxes: formatMoney(total.vat, invoice.currency),
        total: formatMoney(total.total, invoice.currency),
        amountPaid: formatMoney(total.paid, invoice.currency),
        balanceDue: formatMoney(total.balance, invoice.currency),
      };
      const summaryChoices = (Object.entries(summaryLabels) as [PaymentSummaryField, string][]).map(
        ([key, label]) => ({ key, label }),
      );
      return page !== pages - 1 || (!summaryFields.length && !editable) ? null : (
        <div className="document-totals">
          <div className="document-summary-heading">
            <h3>Payment summary</h3>
            {editable &&
              addFieldSelect(
                "payment summary",
                summaryFields,
                summaryChoices,
                onPaymentSummaryFieldsChange ?? (() => {}),
              )}
          </div>
          {summaryFields.map((key, index) => {
            const label =
              key === "taxes"
                ? !b.vatRegistered
                  ? "VAT 0%"
                  : total.rate > 0
                    ? `VAT ${total.rate}%`
                    : "Taxes"
                : summaryLabels[key];
            return (
              <div
                className={
                  key === "total" || key === "balanceDue"
                    ? "document-grand-total"
                    : "document-summary-row"
                }
                key={key}
              >
                <span>{label}</span>
                <span>
                  {key === "discount"
                    ? field(
                        "invoice.discount",
                        "Discount percent",
                        String(invoice.discount),
                        "number",
                        "0%",
                        summaryValues.discount,
                      )
                    : summaryValues[key]}
                </span>
                {fieldActions(
                  summaryFields,
                  key,
                  index,
                  onPaymentSummaryFieldsChange ?? (() => {}),
                )}
              </div>
            );
          })}
          {b.vatNumber && (
            <p>
              VAT ID &nbsp;
              {field("business.vatNumber", "VAT number", b.vatNumber, "text", "VAT number")}
            </p>
          )}
          {b.fiscalNumber && (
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
          {!b.vatRegistered && (
            <p className="document-vat-note">Business not registered for VAT.</p>
          )}
        </div>
      );
    }
    case "bank": {
      const hasPaymentProfile =
        invoice.paymentMethod === "payoneer"
          ? Boolean(b.payoneerEmail || b.payoneerCustomerId)
          : Boolean(b.bankName || b.iban || b.swift);
      if (!editable && !hasPaymentProfile) return null;
      return (
        <div className="document-bank">
          <h3>{invoice.paymentMethod === "payoneer" ? "Payoneer" : "Bank Details"}</h3>
          {invoice.paymentMethod === "payoneer"
            ? (
                [
                  ["Payoneer email", "payoneerEmail"],
                  ["Customer ID", "payoneerCustomerId"],
                ] as const
              ).map(([label, key]) => {
                const value = b[key];
                return value || editable ? (
                  <div key={key}>
                    <span>{label}</span>
                    <strong>
                      {field(
                        `business.${key}`,
                        label,
                        value,
                        key === "payoneerEmail" ? "email" : "text",
                        label,
                      )}
                    </strong>
                  </div>
                ) : null;
              })
            : (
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
        </div>
      );
    }
    case "terms":
      if (!editable && !invoice.terms?.length && !invoice.notes) return null;
      return (
        <div className="document-terms">
          <div className="document-terms-heading">
            <h3>Terms & Conditions</h3>
            {editable && (
              <button
                type="button"
                className="invoice-term-add no-print"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() =>
                  onTermsChange?.([...(invoice.terms ?? []), { id: crypto.randomUUID(), text: "" }])
                }
              >
                Add term
              </button>
            )}
          </div>
          {invoice.notes && (
            <p className="document-invoice-note">
              {field("invoice.notes", "Invoice note", invoice.notes, "multiline", "Invoice note")}
            </p>
          )}
          {invoice.taxBasis && (
            <p className="document-invoice-note">
              {field("invoice.taxBasis", "Tax basis", invoice.taxBasis, "multiline", "Tax basis")}
            </p>
          )}
          <ol className="invoice-terms-list">
            {(invoice.terms ?? []).map((term, index) => (
              <li key={term.id}>
                <span className="invoice-term-number" />
                <div>
                  {field(
                    `invoiceTerm.${term.id}.text`,
                    `Term ${index + 1}`,
                    term.text,
                    "multiline",
                    "Click to add a term",
                  )}
                </div>
                {editable && (
                  <span className="invoice-field-actions invoice-term-actions no-print">
                    <button
                      type="button"
                      aria-label={`Move term ${index + 1} up`}
                      disabled={index === 0}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() =>
                        onTermsChange?.([
                          ...invoice.terms.slice(0, index - 1),
                          invoice.terms[index]!,
                          invoice.terms[index - 1]!,
                          ...invoice.terms.slice(index + 1),
                        ])
                      }
                    >
                      <ChevronUp size={11} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move term ${index + 1} down`}
                      disabled={index === invoice.terms.length - 1}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() =>
                        onTermsChange?.([
                          ...invoice.terms.slice(0, index),
                          invoice.terms[index + 1]!,
                          invoice.terms[index]!,
                          ...invoice.terms.slice(index + 2),
                        ])
                      }
                    >
                      <ChevronDown size={11} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove term ${index + 1}`}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() =>
                        onTermsChange?.(invoice.terms.filter((item) => item.id !== term.id))
                      }
                    >
                      <X size={11} />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ol>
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
          {editable && (
            <button
              type="button"
              className="invoice-logo-remove no-print"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => onFieldChange?.("business.logo", "")}
            >
              <X size={12} />
              Remove logo from this invoice
            </button>
          )}
        </div>
      ) : editable ? (
        <div className="document-logo-empty">
          {field("business.logo", "Company logo URL", "", "url", "Add logo URL")}
        </div>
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
const PDF_SCALE = 210 / PAGE_WIDTH;
const pdfColor = (color: string, fallback = "#1f1f1f"): [number, number, number] => {
  const value = color.trim().toLowerCase();
  const hex = value === "ink" ? "#1f1f1f" : value === "transparent" ? fallback : value;
  const short = /^#([\da-f])([\da-f])([\da-f])$/i.exec(hex);
  const full = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
  if (short)
    return [1, 2, 3].map((i) => parseInt(short[i]! + short[i]!, 16)) as [number, number, number];
  if (full) return [1, 2, 3].map((i) => parseInt(full[i]!, 16)) as [number, number, number];
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(hex);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const oklch = /^oklch\(\s*([\d.]+)%?\s+([\d.]+)\s+([\d.]+)(?:deg)?/.exec(hex);
  if (oklch) {
    const L = Number(oklch[1]) / (hex.includes("%") ? 100 : 1),
      C = Number(oklch[2]),
      h = (Number(oklch[3]) * Math.PI) / 180;
    const a = C * Math.cos(h),
      b = C * Math.sin(h),
      l1 = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m1 = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
      s1 = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const linear = [
      4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1,
      -1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1,
      -0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1,
    ];
    return linear.map((c) =>
      Math.round(
        255 * Math.max(0, Math.min(1, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)),
      ),
    ) as [number, number, number];
  }
  return pdfColor(fallback, "#1f1f1f");
};
const px = (value: number) => value * PDF_SCALE;
const tidy = (value: string) => value.trim();

/** Generate from the canonical invoice model using PDF text and vector primitives. */
export async function createInvoicePdf(invoice: Invoice) {
  const { default: jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const pages = pageItems(invoice.items);
  const totals = calculate(invoice);
  const issuer = invoice.issuerFields ?? DEFAULT_ISSUER_FIELDS;
  const recipient = invoice.recipientFields ?? DEFAULT_RECIPIENT_FIELDS;
  const put = (
    text: string,
    x: number,
    y: number,
    size: number,
    color = "#1f1f1f",
    weight = 400,
    maxWidth?: number,
  ) => {
    if (!tidy(text)) return;
    const [r, g, b] = pdfColor(color);
    pdf.setTextColor(r, g, b);
    pdf.setFont("helvetica", weight >= 600 ? "bold" : "normal");
    pdf.setFontSize(size * PDF_SCALE);
    const lines = maxWidth ? pdf.splitTextToSize(text, px(maxWidth)) : [text];
    pdf.text(lines, px(x), px(y), { maxWidth: maxWidth ? px(maxWidth) : undefined });
  };
  const line = (x1: number, y1: number, x2: number, y2: number, color = "#d8d7d2") => {
    const [r, g, b] = pdfColor(color);
    pdf.setDrawColor(r, g, b);
    pdf.setLineWidth(0.2);
    pdf.line(px(x1), px(y1), px(x2), px(y2));
  };
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    const [r, g, b] = pdfColor(color);
    pdf.setFillColor(r, g, b);
    pdf.rect(px(x), px(y), px(w), px(h), "F");
  };
  const field = (kind: "issuer" | "client", key: string) => {
    if (kind === "issuer")
      return (
        (
          {
            name: invoice.business.name,
            website: invoice.business.website,
            email: invoice.business.email,
            phone: invoice.business.phone,
            address: invoice.business.address,
            registrationNumber: invoice.business.registrationNumber,
            fiscalNumber: invoice.business.fiscalNumber,
            vatNumber: invoice.business.vatNumber,
          } as Record<string, string>
        )[key] ?? ""
      );
    const c = invoice.client;
    return (
      (
        {
          company: c?.company || c?.name,
          website: c?.website,
          email: c?.email,
          phone: c?.phone,
          address: c?.address,
          name: c?.name,
          country: c?.country,
          type: c?.type,
          taxId: c?.taxId,
        } as Record<string, string | undefined>
      )[key] ?? ""
    );
  };
  for (const [pageIndex, items] of pages.entries()) {
    if (pageIndex) pdf.addPage();
    const paper =
      invoice.paper === "white" ? "#ffffff" : invoice.paper === "dark" ? "#f3f1ed" : "#ebeae5";
    rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, paper);
    for (const el of invoice.elements.filter((el) => !el.hidden)) {
      const color = el.color === "ink" && el.kind === "business" ? "#ffffff" : el.color;
      if (el.background !== "transparent") rect(el.x, el.y, el.width, el.height, el.background);
      const x = el.x + el.padding,
        y = el.y + el.padding,
        w = el.width - el.padding * 2;
      let cursor = y + Math.max(el.fontSize, 10);
      if (el.kind === "business") {
        const keys = issuer.includes("logo")
          ? ["logo", ...issuer.filter((k) => k !== "logo")]
          : issuer;
        for (const key of keys) {
          if (key === "logo") {
            cursor += 46;
            continue;
          }
          const value = field("issuer", key);
          if (!value) continue;
          put(value, x, cursor, key === "name" ? 22 : 9, color, key === "name" ? 700 : 400, w);
          cursor += key === "name" ? 29 : 14;
        }
      } else if (el.kind === "meta") {
        put("Invoice number", x, cursor, 8);
        put("Issue date", x + w * 0.34, cursor, 8);
        put("Due date", x + w * 0.67, cursor, 8);
        cursor += 14;
        put(invoice.number, x, cursor, 10, "#1f1f1f", 700);
        put(displayDate(invoice.issueDate), x + w * 0.34, cursor, 10, "#1f1f1f", 700);
        put(displayDate(invoice.dueDate), x + w * 0.67, cursor, 10, "#1f1f1f", 700);
        put("Invoice", x + w - 130, y + 44, 36, "#1f1f1f", 700);
      } else if (el.kind === "client") {
        put("To", x, cursor, 13, "#1f1f1f", 700);
        cursor += 18;
        for (const key of recipient) {
          const value = field("client", key);
          if (!value) continue;
          put(
            (
              {
                company: "Company name",
                website: "Website URL",
                email: "Email address",
                phone: "Phone number",
                address: "Address",
                name: "Contact name",
                country: "Country",
                type: "Client type",
                taxId: "Tax ID",
              } as Record<string, string>
            )[key],
            x,
            cursor,
            8,
            "#777777",
          );
          put(value, x + 120, cursor, 9, "#1f1f1f", 400, w - 120);
          cursor += 17;
          line(x, cursor - 5, x + w, cursor - 5);
        }
      } else if (el.kind === "heading" || el.kind === "text") {
        put(el.text, x, cursor, el.fontSize, color, el.fontWeight, w);
      } else if (el.kind === "services") {
        cursor += 10;
        for (const item of items) {
          const detailLines = item.detail
            ? pdf.splitTextToSize(item.detail, px(w * 0.76)).length
            : 0;
          const descLines = pdf.splitTextToSize(item.description, px(w * 0.76)).length;
          put(item.description, x, cursor, 11, color, 600, w * 0.76);
          put(
            formatMoney(item.price * item.quantity, invoice.currency),
            x + w * 0.8,
            cursor,
            10,
            color,
            400,
            w * 0.2,
          );
          cursor += 14;
          if (item.detail) {
            put(item.detail, x, cursor, 8, "#777777", 400, w * 0.76);
            cursor += detailLines * 10;
          }
          if (item.quantity !== 1) {
            put(
              `${item.quantity} × ${formatMoney(item.price, invoice.currency)}`,
              x,
              cursor,
              8,
              "#777777",
            );
            cursor += 10;
          }
          cursor += Math.max(8, descLines * 3);
          line(x, cursor, x + w, cursor);
          cursor += 10;
        }
      } else if (el.kind === "totals" && pageIndex === pages.length - 1) {
        const vals: Record<PaymentSummaryField, string> = {
          subtotal: formatMoney(totals.subtotal, invoice.currency),
          discount: `−${formatMoney(totals.discount, invoice.currency)}`,
          net: formatMoney(totals.net, invoice.currency),
          taxes: formatMoney(totals.vat, invoice.currency),
          total: formatMoney(totals.total, invoice.currency),
          amountPaid: formatMoney(totals.paid, invoice.currency),
          balanceDue: formatMoney(totals.balance, invoice.currency),
        };
        const labels: Record<PaymentSummaryField, string> = {
          subtotal: "Subtotal",
          discount: "Discount",
          net: "Net amount",
          taxes: !invoice.business.vatRegistered
            ? "VAT 0%"
            : totals.rate
              ? `VAT ${totals.rate}%`
              : "Taxes",
          total: "Total due",
          amountPaid: "Amount paid",
          balanceDue: "Balance due",
        };
        put("Payment summary", x, cursor, 14, "#1f1f1f", 700);
        cursor += 24;
        for (const key of invoice.paymentSummaryFields ?? ["subtotal", "taxes", "total"]) {
          put(labels[key], x, cursor, 10);
          put(
            vals[key],
            x + w,
            cursor,
            10,
            "#1f1f1f",
            key === "total" || key === "balanceDue" ? 700 : 400,
          );
          cursor += 18;
          if (key === "total" || key === "balanceDue") line(x, cursor - 12, x + w, cursor - 12);
        }
        if (invoice.business.vatNumber) {
          put(`VAT ID ${invoice.business.vatNumber}`, x, cursor, 8);
          cursor += 12;
        }
        if (invoice.business.fiscalNumber) {
          put(`Fiscal no. ${invoice.business.fiscalNumber}`, x, cursor, 8);
          cursor += 12;
        }
        if (!invoice.business.vatRegistered) put("Business not registered for VAT.", x, cursor, 8);
      } else if (el.kind === "bank") {
        const b = invoice.business;
        const rows =
          invoice.paymentMethod === "payoneer"
            ? [
                ["Payoneer email", b.payoneerEmail],
                ["Customer ID", b.payoneerCustomerId],
              ]
            : [
                ["Bank", b.bankName],
                ["IBAN", b.iban],
                ["SWIFT / BIC", b.swift],
              ];
        if (rows.some((r) => r[1])) {
          put(
            invoice.paymentMethod === "payoneer" ? "Payoneer" : "Bank Details",
            x,
            cursor,
            16,
            "#1f1f1f",
            700,
          );
          cursor += 25;
          for (const [label, value] of rows)
            if (value) {
              put(label, x, cursor, 8, "#777777");
              put(value, x, cursor + 12, 10);
              cursor += 18;
            }
        }
      } else if (el.kind === "terms") {
        if (invoice.notes || invoice.taxBasis || invoice.terms.length) {
          put("Terms & Conditions", x, cursor, 15, "#1f1f1f", 700);
          cursor += 21;
          for (const text of [
            invoice.notes,
            invoice.taxBasis,
            ...invoice.terms.map((t) => t.text),
          ].filter(Boolean)) {
            put(text, x, cursor, 9, color, 400, w);
            cursor += Math.max(13, pdf.splitTextToSize(text, px(w)).length * 12);
          }
        }
      } else if (el.kind === "footer") {
        put(
          `${invoice.business.name}${invoice.business.registrationNumber ? ` · Registration no. ${invoice.business.registrationNumber}` : ""}`,
          x,
          y + 9,
          7,
          color,
          400,
          w * 0.75,
        );
        put(`Page ${pageIndex + 1} / ${pages.length}`, x + w - 55, y + 9, 7, color);
      } else if (el.kind === "divider") line(el.x, el.y, el.x + el.width, el.y + el.height, color);
      else if (
        el.kind === "logo" &&
        issuer.includes("logo") &&
        invoice.business.logo.startsWith("data:image/")
      ) {
        try {
          pdf.addImage(
            invoice.business.logo,
            undefined,
            px(el.x),
            px(el.y),
            px(el.width),
            px(el.height),
          );
        } catch {
          /* Unsupported or invalid logo data should not prevent invoice export. */
        }
      }
    }
  }
  return pdf;
}

export async function downloadInvoicePdf(invoice: Invoice) {
  const pdf = await createInvoicePdf(invoice);
  const safeName = (invoice.number || "invoice").replace(/[^a-z0-9-_]/gi, "-");
  pdf.save(`${safeName}.pdf`);
}
export function PrintDocument({ invoice }: { invoice: Invoice }) {
  return (
    <div className="print-document">
      <InvoiceDocument invoice={invoice} />
    </div>
  );
}

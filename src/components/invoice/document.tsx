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
      const displayFields: IssuerField[] = fields.includes("logo") ? ["logo", ...fields.filter((key) => key !== "logo")] : fields;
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
      const compactLabels: Partial<Record<IssuerField, string>> = { website: "W", email: "E", phone: "P", address: "A", registrationNumber: "FBN", fiscalNumber: "Fiscal", vatNumber: "VAT" };
      return (
        <div className="document-business">
          {editable && <div className="document-section-heading document-issuer-tools">{addFieldSelect("issuer", fields, [{ key: "logo", label: "Company logo" }, ...Object.entries(definitions).map(([key, value]) => ({ key: key as IssuerField, label: value.label }))], onIssuerFieldsChange ?? (() => {}))}</div>}
          <div className="document-business-fields">
            {displayFields.map((key) => {
              const index = fields.indexOf(key);
              if (key === "logo") return <div className="invoice-logo-slot" key={key} aria-label="Company logo">{fieldActions(fields, key, index, onIssuerFieldsChange ?? (() => {}))}</div>;
              const definition = definitions[key];
              return <div className={`invoice-data-row ${key === "name" ? "issuer-company-name" : ""}`} key={key}>
                <span>{compactLabels[key] ?? (key === "name" ? "" : definition.label)}</span>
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
          <div className="document-section-heading"><h2>To</h2>{addFieldSelect("recipient", fields, choices, onRecipientFieldsChange ?? (() => {}))}</div>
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
      {
      const summaryFields = invoice.paymentSummaryFields ?? ["subtotal", "taxes", "total"];
      const summaryLabels: Record<PaymentSummaryField, string> = { subtotal: "Subtotal", discount: "Discount", net: "Net amount", taxes: "Taxes", total: "Total due", amountPaid: "Amount paid", balanceDue: "Balance due" };
      const summaryValues: Record<PaymentSummaryField, string> = { subtotal: formatMoney(total.subtotal, invoice.currency), discount: `−${formatMoney(total.discount, invoice.currency)}`, net: formatMoney(total.net, invoice.currency), taxes: formatMoney(total.vat, invoice.currency), total: formatMoney(total.total, invoice.currency), amountPaid: formatMoney(total.paid, invoice.currency), balanceDue: formatMoney(total.balance, invoice.currency) };
      const summaryChoices = (Object.entries(summaryLabels) as [PaymentSummaryField, string][]).map(([key, label]) => ({ key, label }));
      return page !== pages - 1 || (!summaryFields.length && !editable) ? null : (
        <div className="document-totals">
          <div className="document-summary-heading"><h3>Payment summary</h3>{editable && addFieldSelect("payment summary", summaryFields, summaryChoices, onPaymentSummaryFieldsChange ?? (() => {}))}</div>
          {summaryFields.map((key, index) => {
            const label = key === "taxes" ? !b.vatRegistered ? "VAT 0%" : total.rate > 0 ? `VAT ${total.rate}%` : "Taxes" : summaryLabels[key];
            return <div className={key === "total" || key === "balanceDue" ? "document-grand-total" : "document-summary-row"} key={key}>
              <span>{label}</span>
              <span>{key === "discount" ? field("invoice.discount", "Discount percent", String(invoice.discount), "number", "0%", summaryValues.discount) : summaryValues[key]}</span>
              {fieldActions(summaryFields, key, index, onPaymentSummaryFieldsChange ?? (() => {}))}
            </div>;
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
          {!b.vatRegistered && <p className="document-vat-note">Business not registered for VAT.</p>}
        </div>
      );
      }
    case "bank": {
      const hasPaymentProfile = invoice.paymentMethod === "payoneer"
        ? Boolean(b.payoneerEmail || b.payoneerCustomerId)
        : Boolean(b.bankName || b.iban || b.swift);
      if (!editable && !hasPaymentProfile) return null;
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
        </div>
      );
    }
    case "terms":
      if (!editable && !invoice.terms?.length && !invoice.notes) return null;
      return (
        <div className="document-terms">
          <div className="document-terms-heading"><h3>Terms & Conditions</h3>{editable && <button type="button" className="invoice-term-add no-print" onPointerDown={event => event.stopPropagation()} onClick={() => onTermsChange?.([...(invoice.terms ?? []), { id: crypto.randomUUID(), text: "" }])}>Add term</button>}</div>
          {invoice.notes && <p className="document-invoice-note">{field("invoice.notes", "Invoice note", invoice.notes, "multiline", "Invoice note")}</p>}
          {invoice.taxBasis && <p className="document-invoice-note">{field("invoice.taxBasis", "Tax basis", invoice.taxBasis, "multiline", "Tax basis")}</p>}
          <ol className="invoice-terms-list">
            {(invoice.terms ?? []).map((term, index) => <li key={term.id}><span className="invoice-term-number" /><div>{field(`invoiceTerm.${term.id}.text`, `Term ${index + 1}`, term.text, "multiline", "Click to add a term")}</div>{editable && <span className="invoice-field-actions invoice-term-actions no-print"><button type="button" aria-label={`Move term ${index + 1} up`} disabled={index === 0} onPointerDown={event => event.stopPropagation()} onClick={() => onTermsChange?.([...invoice.terms.slice(0, index - 1), invoice.terms[index]!, invoice.terms[index - 1]!, ...invoice.terms.slice(index + 1)])}><ChevronUp size={11} /></button><button type="button" aria-label={`Move term ${index + 1} down`} disabled={index === invoice.terms.length - 1} onPointerDown={event => event.stopPropagation()} onClick={() => onTermsChange?.([...invoice.terms.slice(0, index), invoice.terms[index + 1]!, invoice.terms[index]!, ...invoice.terms.slice(index + 2)])}><ChevronDown size={11} /></button><button type="button" aria-label={`Remove term ${index + 1}`} onPointerDown={event => event.stopPropagation()} onClick={() => onTermsChange?.(invoice.terms.filter(item => item.id !== term.id))}><X size={11} /></button></span>}</li>)}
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
export function resolveModernColors(value: string, context: CanvasRenderingContext2D): string {
  const colorFunction = /\b(?:oklch|oklab|color-mix|color|lab|lch|hwb)\(/ig;
  const oklchToRgba = (expression: string): string | null => {
    const match = expression.match(/^oklch\(\s*([+-]?[\d.]+%?)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)$/i);
    if (!match) return null;
    const lightness = Number(match[1].replace("%", "")) / (match[1].endsWith("%") ? 100 : 1);
    const chroma = Number(match[2]);
    const hue = (Number(match[3]) * Math.PI) / 180;
    const a = chroma * Math.cos(hue);
    const b = chroma * Math.sin(hue);
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const encode = (channel: number) => {
      const srgb = channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055;
      return Math.round(Math.max(0, Math.min(1, srgb)) * 255);
    };
    const red = encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
    const green = encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
    const blue = encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
    const alpha = match[4] ? Number(match[4].replace("%", "")) / (match[4].endsWith("%") ? 100 : 1) : 1;
    return `rgba(${red}, ${green}, ${blue}, ${Math.max(0, Math.min(1, alpha))})`;
  };
  const convert = (input: string): string => {
    let output = "";
    let cursor = 0;
    colorFunction.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = colorFunction.exec(input))) {
      let depth = 1;
      let end = match.index + match[0].length;
      for (; end < input.length && depth; end++) {
        if (input[end] === "(") depth++;
        else if (input[end] === ")") depth--;
      }
      if (depth) break;
      const expression = input.slice(match.index, end);
      const inner = convert(expression.slice(match[0].length, -1));
      const resolved = `${match[0]}${inner})`;
      context.fillStyle = "#010203";
      const sentinel = context.fillStyle;
      context.fillStyle = resolved;
      let color = context.fillStyle;
      if (color === sentinel) {
        color = oklchToRgba(resolved) ?? color;
        const doc = context.canvas?.ownerDocument;
        if (color === sentinel && doc) {
          const probe = doc.createElement("span");
          probe.style.color = resolved;
          if (probe.style.color && doc.body) {
            probe.style.position = "fixed";
            probe.style.visibility = "hidden";
            doc.body.append(probe);
            try {
              color = doc.defaultView?.getComputedStyle(probe).color ?? color;
            } finally {
              probe.remove();
            }
          }
        }
      }
      output += input.slice(cursor, match.index);
      if (color === "#010203") output += expression;
      else {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = color;
        if (context.fillStyle === sentinel) {
          throw new Error(`The PDF renderer could not convert CSS color ${expression}.`);
        }
        context.fillRect(0, 0, 1, 1);
        const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
        output += `rgba(${red}, ${green}, ${blue}, ${(alpha ?? 255) / 255})`;
      }
      cursor = end;
      colorFunction.lastIndex = end;
    }
    return output ? output + input.slice(cursor) : input;
  };
  return convert(value);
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
  host.className = "invoice-pdf-export-host";
  host.style.cssText = "position:fixed;left:0;top:0;width:794px;z-index:-1;pointer-events:none;--ink:#1f1f1f;--paper:#ebeae5;--paper-white:#ffffff;--foreground:#1f1f1f;--background:#ffffff;--border:#d8d7d2;--selection:#5262a8";
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<InvoiceDocument invoice={invoice} />));
    await document.fonts.ready;
    await Promise.all([...host.querySelectorAll<HTMLImageElement>("img")].map(async (image) => {
      await image.decode().catch(() => undefined);
      if (!image.naturalWidth || !image.naturalHeight) throw new Error("A company logo could not be loaded. Check the logo and try again.");
    }));
    const pages = [...host.querySelectorAll<HTMLElement>(".invoice-paper")];
    if (!pages.length) throw new Error("The invoice document is empty.");
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    for (const [index, page] of pages.entries()) {
      const canvas = await html2canvas(page, {
        scale: 2,
        backgroundColor: null,
        useCORS: true,
        logging: false,
        onclone: (clonedDocument) => {
          // html2canvas 1.x does not understand modern CSS colors. Convert the
          // invoice's computed colors with the browser's own color parser.
          const colorCanvas = clonedDocument.createElement("canvas");
          const context = colorCanvas.getContext("2d");
          if (!context) throw new Error("This browser could not prepare invoice colors for PDF export.");
          const clonedPage = clonedDocument.querySelectorAll<HTMLElement>(".invoice-paper")[index];
          if (!clonedPage) throw new Error(`PDF page ${index + 1} could not be prepared.`);
          const nodes = [clonedPage, ...clonedPage.querySelectorAll<HTMLElement>("*")];
          for (const node of nodes) {
            const computed = clonedDocument.defaultView?.getComputedStyle(node);
            if (!computed) continue;
            for (let propertyIndex = 0; propertyIndex < computed.length; propertyIndex++) {
              const property = computed.item(propertyIndex);
              const value = computed.getPropertyValue(property);
              if (!/(?:oklch|oklab|color-mix|color|lab|lch|hwb)\(/i.test(value)) continue;
              const compatible = resolveModernColors(value, context);
              if (compatible === value && /\b(?:oklch|oklab|color-mix|color|lab|lch|hwb)\(/i.test(value)) {
                throw new Error(`The PDF renderer could not convert CSS colors in ${property}.`);
              }
              if (compatible !== value) node.style.setProperty(property, compatible, "important");
            }
          }
        },
      });
      if (!canvas.width || !canvas.height) throw new Error(`PDF page ${index + 1} could not be rendered.`);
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

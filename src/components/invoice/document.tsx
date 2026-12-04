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
  type CustomPaymentSummaryRow,
} from "@/lib/invoice/model";
import { InlineField } from "./inline-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { X } from "lucide-react";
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
export function invoicePdfFilename(invoice: Pick<Invoice, "issueDate" | "number">) {
  const parsedDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(invoice.issueDate);
  const fallbackDate = new Date().toISOString().slice(0, 10);
  const [, year, month, day] = parsedDate ?? /^(\d{4})-(\d{2})-(\d{2})$/.exec(fallbackDate)!;
  const safeNumber = Array.from(invoice.number.trim(), character =>
    /[<>:"/\\|?*]/.test(character) || (character.codePointAt(0) ?? 0) < 32 ? "-" : character,
  ).join("") || "invoice";
  return `${day}${month}${year}-${safeNumber}.pdf`;
}
export function elementStyle(el: Element): CSSProperties {
  return {
    fontFamily: "Geist Variable, sans-serif",
    fontSize: el.fontSize,
    fontWeight: el.fontWeight,
    fontStyle: el.italic ? "italic" : "normal",
    textDecoration: el.underline ? "underline" : "none",
    lineHeight: el.lineHeight ?? 1.35,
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
    ...(el.kind === "logo" ? { height: el.height } : {}),
  };
}
function elementTextStyle(el: Element, key: string): CSSProperties {
  const style = el.textStyles?.[key];
  if (!style) return {};
  return {
    fontFamily: "Geist Variable, sans-serif",
    ...(style.fontSize === undefined ? {} : { fontSize: style.fontSize }),
    ...(style.fontWeight === undefined ? {} : { fontWeight: style.fontWeight }),
    ...(style.italic === undefined ? {} : { fontStyle: style.italic ? "italic" : "normal" }),
    ...(style.underline === undefined ? {} : { textDecoration: style.underline ? "underline" : "none" }),
    ...(style.lineHeight === undefined ? {} : { lineHeight: style.lineHeight }),
    ...(style.letterSpacing === undefined ? {} : { letterSpacing: style.letterSpacing }),
    ...(style.align === undefined ? {} : { textAlign: style.align }),
    ...(style.color === undefined ? {} : { color: style.color === "ink" ? "var(--ink)" : style.color }),
  };
}
function serviceTextStyle(el: Element, key: string): CSSProperties {
  return { ...elementTextStyle(el, "services.all"), ...elementTextStyle(el, key) };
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
  onCustomPaymentSummaryChange,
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
  onCustomPaymentSummaryChange?: (rows: CustomPaymentSummaryRow[]) => void;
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
      <button type="button" aria-label={`Move ${key} field up`} title="Move up" disabled={index === 0} onPointerDown={event => event.stopPropagation()} onClick={() => change(reorderFields(fields, index, -1))}>Up</button>
      <button type="button" aria-label={`Move ${key} field down`} title="Move down" disabled={index === fields.length - 1} onPointerDown={event => event.stopPropagation()} onClick={() => change(reorderFields(fields, index, 1))}>Down</button>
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
      const recipientElement = invoice.elements.find((element) => element.kind === "client");
      const issuerHeadingMarginTop = recipientElement
        ? recipientElement.y + recipientElement.padding - el.y - el.padding - 14
        : 50;
      const displayFields: IssuerField[] = fields.includes("logo")
        ? ["logo", "name", ...fields.filter((key) => key !== "logo" && key !== "name")]
        : ["name", ...fields.filter((key) => key !== "name")];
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
          <div className="document-section-heading" style={{ marginTop: issuerHeadingMarginTop }}><div className="document-issuer-title"><span className="document-issuer-label">From</span><h2 data-typography-key="business.title" style={elementTextStyle(el, "business.title")}>Pleurat Pllana</h2></div>{editable && addFieldSelect("issuer", fields, [{ key: "logo", label: "Company logo" }, ...Object.entries(definitions).map(([key, value]) => ({ key: key as IssuerField, label: value.label }))], onIssuerFieldsChange ?? (() => {}))}</div>
          <div className="document-business-fields">
            {displayFields.map((key) => {
              const index = fields.indexOf(key);
              if (key === "logo") return <div className="invoice-logo-slot" key={key} aria-label="Company logo">{fieldActions(fields, key, index, onIssuerFieldsChange ?? (() => {}))}</div>;
              if (key === "name") return <div className="invoice-data-row issuer-business-name" key="issuer-business-name"><span>C</span><strong>PSquared²</strong></div>;
              const definition = definitions[key];
              if (!editable && !definition.value.trim()) return null;
              return <div className="invoice-data-row" key={key}>
                <span data-typography-key={`business.${key}.label`} style={elementTextStyle(el, `business.${key}.label`)}>{compactLabels[key] ?? (key === "name" ? "" : definition.label)}</span>
                <div className="invoice-data-value" data-typography-key={`business.${key}.value`} style={elementTextStyle(el, `business.${key}.value`)}>{field(`business.${key}`, definition.label, definition.value, definition.type, definition.label)}</div>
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
            <span data-typography-key="meta.number.label" style={elementTextStyle(el, "meta.number.label")}>Invoice number</span>
            <strong data-typography-key="meta.number.value" style={elementTextStyle(el, "meta.number.value")}>
              {field("invoice.number", "Invoice number", invoice.number, "text", "Invoice number")}
            </strong>
          </div>
          <div>
            <span data-typography-key="meta.issueDate.label" style={elementTextStyle(el, "meta.issueDate.label")}>Issue date</span>
            <strong data-typography-key="meta.issueDate.value" style={elementTextStyle(el, "meta.issueDate.value")}>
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
            <span data-typography-key="meta.dueDate.label" style={elementTextStyle(el, "meta.dueDate.label")}>Due date</span>
            <strong data-typography-key="meta.dueDate.value" style={elementTextStyle(el, "meta.dueDate.value")}>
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
          <h1 data-typography-key="meta.title" style={elementTextStyle(el, "meta.title")}>Invoice</h1>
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
          <div className="document-section-heading"><div className="document-recipient-title"><h2 data-typography-key="client.title" style={elementTextStyle(el, "client.title")}>To</h2></div>{addFieldSelect("recipient", fields, choices, onRecipientFieldsChange ?? (() => {}))}</div>
          {fields.map((key, index) => {
            const definition = definitions[key];
            if (!editable && !definition.value.trim()) return null;
            return <div className="invoice-data-row" key={key}>
              <span data-typography-key={`client.${key}.label`} style={elementTextStyle(el, `client.${key}.label`)}>{definition.label}</span>
              <div className="invoice-data-value" data-typography-key={`client.${key}.value`} style={elementTextStyle(el, `client.${key}.value`)}>{field(`client.${key}`, definition.label, definition.value, definition.type, definition.label, undefined, definition.options)}</div>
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
          <span data-typography-key="content" style={elementTextStyle(el, "content")}>{field(`element.${el.id}.text`, el.name, el.text, "multiline", "Click to edit text")}</span>
        </div>
      );
    case "services":
      return (
        <table className="document-services">
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td>
                  <div data-typography-key={`item.${i.id}.description`} style={serviceTextStyle(el, `item.${i.id}.description`)}>
                    {field(
                      `item.${i.id}.description`,
                      "Service description",
                      i.description,
                      "text",
                      "Service description",
                    )}
                  </div>
                  {(i.detail || editable) && (
                    <small data-typography-key={`item.${i.id}.detail`} style={serviceTextStyle(el, `item.${i.id}.detail`)}>
                      {field(
                        `item.${i.id}.detail`,
                        "Service details",
                        i.detail,
                        "multiline",
                        "Add details",
                      )}
                    </small>
                  )}
                  <div className="document-service-pricing">
                    <div className="document-service-pricing-field">
                      <span className="document-service-pricing-label">Quantity</span>
                      <span className="document-service-pricing-value">
                        <span data-typography-key={`item.${i.id}.quantity`} style={serviceTextStyle(el, `item.${i.id}.quantity`)}>{field(`item.${i.id}.quantity`, "Quantity", String(i.quantity), "number")}</span>
                        <span>{i.quantity === 1 ? "unit" : "units"}</span>
                      </span>
                    </div>
                    <span className="document-service-pricing-multiply" aria-hidden="true">×</span>
                    <div className="document-service-pricing-field">
                      <span className="document-service-pricing-label">Unit price</span>
                      <span className="document-service-pricing-value" data-typography-key={`item.${i.id}.price`} style={serviceTextStyle(el, `item.${i.id}.price`)}>{field(
                        `item.${i.id}.price`,
                        "Unit price",
                        String(i.price),
                        "number",
                        "Unit price",
                        formatMoney(i.price, invoice.currency),
                      )}</span>
                    </div>
                  </div>
                </td>
                <td><div data-typography-key={`item.${i.id}.total`} style={{ ...serviceTextStyle(el, `item.${i.id}.total`), width: "100%" }}>{formatMoney(i.price * i.quantity, invoice.currency)}</div></td>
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
      const customRows = invoice.customPaymentSummary ?? [];
      return page !== pages - 1 || (!summaryFields.length && !customRows.length && !editable) ? null : (
        <div className="document-totals">
          <div className="document-summary-heading"><h3 data-typography-key="totals.title" style={elementTextStyle(el, "totals.title")}>Payment summary</h3>{editable && addFieldSelect("payment summary", summaryFields, summaryChoices, onPaymentSummaryFieldsChange ?? (() => {}))}</div>
          {summaryFields.map((key, index) => {
            const defaultLabel = key === "taxes" ? !b.vatRegistered ? "VAT 0%" : total.rate > 0 ? `VAT ${total.rate}%` : "Taxes" : summaryLabels[key];
            const label = invoice.paymentSummaryLabels?.[key]?.trim() || defaultLabel;
            return <div className={key === "total" || key === "balanceDue" ? "document-grand-total" : "document-summary-row"} key={key}>
              <span data-typography-key={`totals.${key}.label`} style={elementTextStyle(el, `totals.${key}.label`)}>{field(`paymentSummaryLabel.${key}`, "Payment summary label", label, "text", label)}</span>
              <span data-typography-key={`totals.${key}.value`} style={elementTextStyle(el, `totals.${key}.value`)}>{key === "discount" ? field("invoice.discount", "Discount percent", String(invoice.discount), "number", "0%", summaryValues.discount) : summaryValues[key]}</span>
              {fieldActions(summaryFields, key, index, onPaymentSummaryFieldsChange ?? (() => {}))}
            </div>;
          })}
          {customRows.map((row, index) => (
            <div className="document-summary-row" key={row.id}>
              <span data-typography-key={`totals.custom.${row.id}.label`} style={elementTextStyle(el, `totals.custom.${row.id}.label`)}>{field(`paymentSummary.${row.id}.label`, "Payment summary label", row.label, "text", "Label")}</span>
              <span data-typography-key={`totals.custom.${row.id}.value`} style={elementTextStyle(el, `totals.custom.${row.id}.value`)}>{field(`paymentSummary.${row.id}.value`, "Payment summary value", row.value, "text", "Value")}</span>
              {editable && <span className="invoice-field-actions">
                <button type="button" aria-label="Move custom payment row up" title="Move up" disabled={index === 0} onClick={() => onCustomPaymentSummaryChange?.([...customRows.slice(0, index - 1), customRows[index]!, customRows[index - 1]!, ...customRows.slice(index + 1)])}>Up</button>
                <button type="button" aria-label="Move custom payment row down" title="Move down" disabled={index === customRows.length - 1} onClick={() => onCustomPaymentSummaryChange?.([...customRows.slice(0, index), customRows[index + 1]!, customRows[index]!, ...customRows.slice(index + 2)])}>Down</button>
                <button type="button" aria-label="Remove custom payment row" onClick={() => onCustomPaymentSummaryChange?.(customRows.filter(item => item.id !== row.id))}><X size={11} /></button>
              </span>}
            </div>
          ))}
          {editable && <button type="button" className="invoice-term-add no-print" onClick={() => onCustomPaymentSummaryChange?.([...customRows, { id: crypto.randomUUID(), label: "", value: "" }])}>Add custom row</button>}
        </div>
      );
      }
    case "bank": {
      const hasPaymentProfile = invoice.paymentMethod === "payoneer"
        ? Boolean(b.payoneerEmail || b.payoneerCustomerId)
        : Boolean(b.bankName || b.iban || b.swift);
      if (!editable && !hasPaymentProfile && !invoice.paymentInstructions.trim()) return null;
      return (
        <div className="document-bank">
          <h3 data-typography-key="bank.title" style={elementTextStyle(el, "bank.title")}>{hasPaymentProfile ? invoice.paymentMethod === "payoneer" ? "Payoneer" : "Bank Details" : "Payment details"}</h3>
          {invoice.paymentMethod === "payoneer" ? ([
            ["Payoneer email", "payoneerEmail"],
            ["Customer ID", "payoneerCustomerId"],
          ] as const).map(([label, key]) => {
            const value = b[key];
            return value || editable ? <div key={key}><span data-typography-key={`bank.${key}.label`} style={elementTextStyle(el, `bank.${key}.label`)}>{label}</span><strong data-typography-key={`bank.${key}.value`} style={elementTextStyle(el, `bank.${key}.value`)}>{field(`business.${key}`, label, value, key === "payoneerEmail" ? "email" : "text", label)}</strong></div> : null;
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
                <span data-typography-key={`bank.${key}.label`} style={elementTextStyle(el, `bank.${key}.label`)}>{label}</span>
                <strong data-typography-key={`bank.${key}.value`} style={elementTextStyle(el, `bank.${key}.value`)}>{field(`business.${key}`, label, value, "text", label)}</strong>
              </div>
            ) : null;
          })}
          {invoice.paymentInstructions && <p data-typography-key="bank.instructions" style={elementTextStyle(el, "bank.instructions")}>{field("invoice.paymentInstructions", "Payment instructions", invoice.paymentInstructions, "multiline", "Payment instructions")}</p>}
        </div>
      );
    }
    case "terms":
      if (!editable && !invoice.terms?.length && !invoice.notes) return null;
      return (
        <div className="document-terms">
          <div className="document-terms-heading"><h3 data-typography-key="terms.title" style={elementTextStyle(el, "terms.title")}>Terms & Conditions</h3>{editable && <button type="button" className="invoice-term-add no-print" onPointerDown={event => event.stopPropagation()} onClick={() => onTermsChange?.([...(invoice.terms ?? []), { id: crypto.randomUUID(), text: "" }])}>Add term</button>}</div>
          {invoice.notes && <p className="document-invoice-note" data-typography-key="terms.notes" style={elementTextStyle(el, "terms.notes")}>{field("invoice.notes", "Invoice note", invoice.notes, "multiline", "Invoice note")}</p>}
          {invoice.taxBasis && <p className="document-invoice-note" data-typography-key="terms.taxBasis" style={elementTextStyle(el, "terms.taxBasis")}>{field("invoice.taxBasis", "Tax basis", invoice.taxBasis, "multiline", "Tax basis")}</p>}
          <ol className="invoice-terms-list">
            {(invoice.terms ?? []).map((term, index) => <li key={term.id}><span className="invoice-term-number" /><div data-typography-key={`terms.${term.id}`} style={elementTextStyle(el, `terms.${term.id}`)}>{field(`invoiceTerm.${term.id}.text`, `Term ${index + 1}`, term.text, "multiline", "Click to add a term")}</div>{editable && <span className="invoice-field-actions invoice-term-actions no-print"><button type="button" aria-label={`Move term ${index + 1} up`} title="Move up" disabled={index === 0} onPointerDown={event => event.stopPropagation()} onClick={() => onTermsChange?.([...invoice.terms.slice(0, index - 1), invoice.terms[index]!, invoice.terms[index - 1]!, ...invoice.terms.slice(index + 1)])}>Up</button><button type="button" aria-label={`Move term ${index + 1} down`} title="Move down" disabled={index === invoice.terms.length - 1} onPointerDown={event => event.stopPropagation()} onClick={() => onTermsChange?.([...invoice.terms.slice(0, index), invoice.terms[index + 1]!, invoice.terms[index]!, ...invoice.terms.slice(index + 2)])}>Down</button><button type="button" aria-label={`Remove term ${index + 1}`} onPointerDown={event => event.stopPropagation()} onClick={() => onTermsChange?.(invoice.terms.filter(item => item.id !== term.id))}><X size={11} /></button></span>}</li>)}
          </ol>
        </div>
      );
    case "footer":
      return (
        <div className="document-footer">
          <span>
            <span data-typography-key="footer.businessName" style={elementTextStyle(el, "footer.businessName")}>{field("business.name", "Business name", b.name, "text", "Business name")}</span>{" "}
            {b.registrationNumber && (
              <>
                · Registration no.{" "}
                <span data-typography-key="footer.registration" style={elementTextStyle(el, "footer.registration")}>{field("business.registrationNumber", "Registration number", b.registrationNumber)}</span>
              </>
            )}
          </span>
          <span>
            <span data-typography-key="footer.page" style={elementTextStyle(el, "footer.page")}>Page {page + 1} / {pages}</span>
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
                  minHeight: el.kind === "business" ? Math.max(el.height, 360) : el.height,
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

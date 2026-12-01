import {
  DEFAULT_ISSUER_FIELDS,
  DEFAULT_RECIPIENT_FIELDS,
  type Element,
  type Invoice,
  type IssuerField,
  type PaymentSummaryField,
  type RecipientField,
} from "./model";

type TypographyTarget = { key: string; label: string };
const labelAndValue = (key: string, label: string): TypographyTarget[] => [
  { key: `${key}.label`, label: `${label} · label` },
  { key: `${key}.value`, label: `${label} · value` },
];

/** Lists the independently styleable text nodes belonging to one invoice section. */
export function typographyTargetsFor(element: Element, invoice: Invoice): TypographyTarget[] {
  switch (element.kind) {
    case "meta":
      return [
        ...labelAndValue("meta.number", "Invoice number"),
        ...labelAndValue("meta.issueDate", "Issue date"),
        ...labelAndValue("meta.dueDate", "Due date"),
        { key: "meta.title", label: "Invoice heading" },
      ];
    case "business": {
      const labels: Record<IssuerField, string> = {
        logo: "Company logo", name: "Business name", website: "Website", email: "Email",
        phone: "Phone", address: "Address", registrationNumber: "FBN", fiscalNumber: "Fiscal number", vatNumber: "VAT number",
      };
      return (invoice.issuerFields ?? DEFAULT_ISSUER_FIELDS)
        .filter(key => key !== "logo")
        .flatMap(key => labelAndValue(`business.${key}`, labels[key]));
    }
    case "client": {
      const labels: Record<RecipientField, string> = {
        company: "Company name", website: "Website", email: "Email", phone: "Phone", address: "Address",
        name: "Contact name", country: "Country", type: "Client type", taxId: "Tax ID",
      };
      return [
        { key: "client.title", label: "Recipient heading" },
        ...(invoice.recipientFields ?? DEFAULT_RECIPIENT_FIELDS).flatMap(key => labelAndValue(`client.${key}`, labels[key])),
      ];
    }
    case "heading":
    case "text":
      return [{ key: "content", label: element.name || "Text" }];
    case "services":
      return [
        { key: "services.all", label: "All service text" },
        ...invoice.items.flatMap((item, index) => [
          { key: `item.${item.id}.description`, label: `Item ${index + 1} · description` },
          { key: `item.${item.id}.detail`, label: `Item ${index + 1} · details` },
          { key: `item.${item.id}.quantity`, label: `Item ${index + 1} · quantity` },
          { key: `item.${item.id}.price`, label: `Item ${index + 1} · unit price` },
          { key: `item.${item.id}.total`, label: `Item ${index + 1} · amount` },
        ]),
      ];
    case "totals": {
      const fields = invoice.paymentSummaryFields ?? ["subtotal", "taxes", "total"];
      const labels: Record<PaymentSummaryField, string> = {
        subtotal: "Subtotal", discount: "Discount", net: "Net amount", taxes: "Taxes",
        total: "Total due", amountPaid: "Amount paid", balanceDue: "Balance due",
      };
      return [
        { key: "totals.title", label: "Payment summary heading" },
        ...fields.flatMap(key => labelAndValue(`totals.${key}`, labels[key])),
        ...(invoice.customPaymentSummary ?? []).flatMap((row, index) => labelAndValue(`totals.custom.${row.id}`, `Custom row ${index + 1}`)),
      ];
    }
    case "bank":
      return [
        { key: "bank.title", label: "Payment details heading" },
        ...labelAndValue("bank.bankName", "Bank name"),
        ...labelAndValue("bank.iban", "IBAN"),
        ...labelAndValue("bank.swift", "SWIFT / BIC"),
        ...labelAndValue("bank.payoneerEmail", "Payoneer email"),
        ...labelAndValue("bank.payoneerCustomerId", "Payoneer customer ID"),
        { key: "bank.instructions", label: "Payment instructions" },
      ];
    case "terms":
      return [
        { key: "terms.title", label: "Terms heading" },
        { key: "terms.notes", label: "Invoice note" },
        { key: "terms.taxBasis", label: "Tax basis" },
        ...(invoice.terms ?? []).map((term, index) => ({ key: `terms.${term.id}`, label: `Term ${index + 1}` })),
      ];
    case "footer":
      return [
        { key: "footer.businessName", label: "Business name" },
        { key: "footer.registration", label: "Registration number" },
        { key: "footer.page", label: "Page number" },
      ];
    default:
      return [];
  }
}

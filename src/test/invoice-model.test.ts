import { describe, expect, it } from "vitest";
import {
  addPayment,
  calculate,
  createInvoice,
  DEFAULT_INVOICE_TERMS,
  DEFAULT_INVOICE_PAYMENT_TERMS,
  dueDate,
  DEFAULT_ISSUER_FIELDS,
  DEFAULT_RECIPIENT_FIELDS,
  normalizeIssuerLogoPosition,
  initialData,
  invoiceStatus,
  taxSuggestion,
  quarterlyTaxEstimate,
  turnover,
  validBackup,
} from "@/lib/invoice/model";

function invoice(overrides: Record<string, unknown> = {}) {
  const data = initialData();
  const value = createInvoice(data);
  return {
    ...value,
    business: {
      ...value.business,
      name: "Studio",
      address: "Pristina",
      email: "a@example.test",
      vatRegistered: true,
      vatNumber: "VAT1",
      vatDate: "2020-01-01",
    },
    client: {
      id: "c1",
      name: "Client",
      company: "",
      email: "",
      website: "",
      phone: "",
      address: "Pristina",
      country: "Kosovo",
      type: "Business" as const,
      taxId: "",
      currency: "EUR" as const,
      paymentTerms: 14,
      notes: "",
    },
    items: [{ id: "l1", description: "Design", detail: "", quantity: 1, price: 100 }],
    treatment: "standard" as const,
    status: "Sent" as const,
    ...overrides,
  };
}

describe("invoice model", () => {
  it("creates the default issuer and recipient fields and snapshots the saved logo per invoice", () => {
    const data = initialData();
    data.business.logo = "data:image/png;base64,logo";
    const draft = createInvoice(data);
    expect(draft.issuerFields).toEqual(DEFAULT_ISSUER_FIELDS);
    expect(draft.recipientFields).toEqual(DEFAULT_RECIPIENT_FIELDS);
    expect(draft.paymentSummaryFields).toEqual(["subtotal", "taxes", "total"]);
    expect(draft.terms.map(term => term.text)).toEqual(DEFAULT_INVOICE_TERMS);
    expect(new Set(draft.terms.map(term => term.id)).size).toBe(DEFAULT_INVOICE_TERMS.length);
    expect(draft.paymentTerms).toBe(DEFAULT_INVOICE_PAYMENT_TERMS);
    expect(draft.dueDate).toBe(dueDate(draft.issueDate, DEFAULT_INVOICE_PAYMENT_TERMS));
    expect(draft.elements.some((element) => element.kind === "logo")).toBe(true);
    expect(draft.business.logo).toBe(data.business.logo);
    const issuer = draft.elements.find((element) => element.kind === "business")!;
    const logo = draft.elements.find((element) => element.kind === "logo")!;
    expect(issuer).toMatchObject({ width: 200, height: 360, locked: true });
    expect(draft.issuerFields).toContain("registrationNumber");
    expect(logo).toMatchObject({ x: issuer.x + 14, y: issuer.y + 14 });
    draft.business.logo = "";
    expect(data.business.logo).toBe("data:image/png;base64,logo");
  });
  it("keeps saved business terms after the editable defaults and copies terms when duplicating", () => {
    const data = initialData();
    data.business.legalTerms = `${DEFAULT_INVOICE_TERMS[0]}\nPlease include the invoice number as reference.`;
    const invoice = createInvoice(data);
    expect(invoice.terms.map(term => term.text)).toEqual([
      ...DEFAULT_INVOICE_TERMS,
      "Please include the invoice number as reference.",
    ]);

    invoice.terms[0]!.text = "Payment: This invoice is due in 7 calendar days.";
    const copy = createInvoice(data, invoice);
    expect(copy.terms).toEqual(invoice.terms);
  });
  it("moves the old default logo into the upper-left slot while preserving custom placement", () => {
    const elements = createInvoice(initialData()).elements;
    const issuer = elements.find((element) => element.kind === "business")!;
    const logo = elements.find((element) => element.kind === "logo")!;
    logo.y = issuer.y + 38;
    expect(normalizeIssuerLogoPosition(elements).find((element) => element.kind === "logo")?.y).toBe(issuer.y + 14);
    logo.x += 20;
    expect(normalizeIssuerLogoPosition(elements).find((element) => element.kind === "logo")?.x).toBe(logo.x);
  });
  it("copies the selected Payoneer profile onto an invoice without changing business defaults", () => {
    const data = initialData();
    data.business.iban = "XK051212012345678906";
    data.business.payoneerEmail = "billing@example.com";
    data.business.payoneerCustomerId = "12345678";
    data.business.payoneerInstructions = "Use invoice number as reference.";
    const draft = createInvoice(data, undefined, "payoneer");
    expect(draft.paymentMethod).toBe("payoneer");
    expect(draft.paymentInstructions).toBe("Use invoice number as reference.");
    expect(draft.business.payoneerEmail).toBe("billing@example.com");
    expect(draft.business.payoneerCustomerId).toBe("12345678");
    draft.business.payoneerEmail = "invoice-only@example.com";
    expect(data.business.payoneerEmail).toBe("billing@example.com");
  });
  it("calculates exclusive and inclusive Kosovo VAT with half-up rounding", () => {
    expect(
      calculate(
        invoice({ items: [{ id: "1", description: "A", detail: "", quantity: 1, price: 100 }] }),
      ).total,
    ).toBe(118);
    const inclusive = invoice({
      pricesInclusive: true,
      items: [{ id: "l1", description: "Design", detail: "", quantity: 1, price: 118 }],
    });
    expect(calculate(inclusive)).toMatchObject({ net: 100, vat: 18, total: 118 });
    expect(
      calculate(
        invoice({
          treatment: "reduced",
          items: [{ id: "1", description: "A", detail: "", quantity: 1, price: 10 }],
        }),
      ).vat,
    ).toBe(0.8);
  });
  it("uses the invoice business VAT snapshot rates instead of a global rate", () => {
    const sample = invoice({
      business: { ...invoice().business, standardVatRate: 7.5 },
      items: [{ id: "1", description: "A", detail: "", quantity: 1, price: 100 }],
    });
    expect(calculate(sample)).toMatchObject({ rate: 7.5, vat: 7.5, total: 107.5 });
  });
  it("applies discounts before VAT and prevents invalid discount totals", () => {
    expect(
      calculate(
        invoice({
          discount: 10,
          items: [{ id: "1", description: "A", detail: "", quantity: 1, price: 100 }],
        }),
      ),
    ).toMatchObject({ discount: 10, net: 90, vat: 16.2, total: 106.2 });
    expect(calculate(invoice({ discount: 150 })).total).toBe(0);
  });
  it("preserves manually selected invoice status regardless of payments or dates", () => {
    const sent = invoice();
    const partlyPaid = addPayment(sent, {
      id: "p1",
      amount: 50,
      date: "2026-01-01",
      method: "Transfer",
      notes: "",
    });
    expect(calculate(partlyPaid).balance).toBe(68);
    expect(invoiceStatus(partlyPaid, "2026-01-02")).toBe("Unpaid");
    expect(invoiceStatus({ ...partlyPaid, statusOverride: "Paid" }, "2026-01-02")).toBe("Paid");
    expect(invoiceStatus(invoice({ status: "Sent", dueDate: "2026-02-01", payments: [] }), "2026-01-01")).toBe("Unpaid");
    expect(invoiceStatus(invoice({ status: "Sent", dueDate: "2025-12-01", payments: [] }), "2026-01-01")).toBe("Unpaid");
    expect(invoiceStatus(invoice({ status: "Sent", dueDate: "2026-02-01", statusOverride: "Overdue", payments: [] }), "2026-01-01")).toBe("Overdue");
    expect(() =>
      addPayment(partlyPaid, {
        id: "p2",
        amount: 69,
        date: "2026-01-02",
        method: "Cash",
        notes: "",
      }),
    ).toThrow();
  });
  it("suggests review for international B2B and totals qualifying yearly turnover in EUR", () => {
    const sample = invoice({ issueDate: "2026-03-10", currency: "USD", exchangeRate: 1.1 });
    const client = { ...sample.client!, country: "Germany" };
    expect(taxSuggestion(sample.business, client).review).toBe(true);
    expect(turnover([sample], 2026).amount).toBeCloseTo(110);
  });
  it("shows zero VAT for an unregistered business while keeping quarterly tax and pension reserves outside invoice totals", () => {
    const sample = invoice({
      issueDate: "2026-02-10",
      business: { ...invoice().business, vatRegistered: false },
    });
    expect(calculate(sample)).toMatchObject({ rate: 0, vat: 0, total: 100 });
    const reserve = quarterlyTaxEstimate({
      ...sample.business,
      legalEntityType: "individual-business",
      incomeTaxRegime: "gross-turnover",
      activityType: "services",
      annualGrossIncome: 12000,
      grossTaxRate: 9,
      pensionRate: 10,
      estimatedQuarterlyPensionBase: 500,
      minimumQuarterlyPension: 150,
    }, [sample], 2026);
    expect(reserve.quarters[0]).toMatchObject({ grossIncome: 100, incomeTax: 37.5, pension: 150 });
    expect(calculate(sample).total).toBe(100);
  });
  it("accepts a valid backup and rejects malformed nested records", () => {
    expect(validBackup(initialData())).toBe(true);
    expect(validBackup({ ...initialData(), invoices: [{ id: "bad" }] })).toBe(false);
  });
});

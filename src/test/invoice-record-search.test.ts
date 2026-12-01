import { describe, expect, it } from "vitest";
import { createInvoice, emptyClient, initialData } from "@/lib/invoice/model";
import { filterClients, filterInvoices, invoiceEuroTotal } from "@/lib/invoice/search";
import type { InvoiceSearchFilters } from "@/lib/invoice/search";

function invoiceWith(overrides: Partial<ReturnType<typeof createInvoice>> = {}) {
  const invoice = createInvoice(initialData());
  return { ...invoice, ...overrides };
}

describe("invoice and client search selectors", () => {
  it("combines invoice text, status, client, and inclusive issue-date filters", () => {
    const client = { ...emptyClient, id: "client-1", name: "Zoë Smith", company: "Acme Studio", email: "zoe@example.test" };
    const invoice = invoiceWith({
      id: "invoice-1", number: "INV-104", name: "Website delivery", client,
      issueDate: "2026-03-12", dueDate: "2026-03-19", status: "Sent", statusOverride: "Paid",
    });
    const filters: InvoiceSearchFilters = {
      query: "zoe", statuses: ["Paid"], clientId: client.id,
      dateField: "issueDate" as const, dateFrom: "2026-03-12", dateTo: "2026-03-12",
      amountMin: "", amountMax: "",
    };
    expect(filterInvoices([invoice], filters)).toEqual([invoice]);
    expect(filterInvoices([invoice], { ...filters, dateTo: "2026-03-11" })).toEqual([]);
    expect(filterInvoices([invoice], { ...filters, statuses: ["Draft"] })).toEqual([]);
  });

  it("compares mixed-currency invoice totals in EUR and excludes invalid exchange rates from amount filtering", () => {
    const eur = invoiceWith({ currency: "EUR", items: [{ id: "eur-item", description: "Consulting", detail: "", quantity: 2, price: 50 }] });
    const usd = invoiceWith({ currency: "USD", exchangeRate: 0.9, items: [{ id: "usd-item", description: "Consulting", detail: "", quantity: 2, price: 50 }] });
    const invalidRate = { ...usd, id: "invalid-rate", exchangeRate: 0 };
    expect(invoiceEuroTotal(eur)).toBe(100);
    expect(invoiceEuroTotal(usd)).toBe(90);
    const filters = { query: "", statuses: [], clientId: "", dateField: "issueDate" as const, dateFrom: "", dateTo: "", amountMin: "89", amountMax: "95" };
    expect(filterInvoices([eur, usd, invalidRate], filters)).toEqual([usd]);
  });

  it("matches client search without accents and combines type and country filters", () => {
    const client = { ...emptyClient, id: "client-1", name: "Zoë Smith", company: "Acme Studio", email: "zoe@example.test", type: "Business" as const, country: "Kosovo" };
    expect(filterClients([client], { query: "zoe", type: "Business", country: "kosovo" })).toEqual([client]);
    expect(filterClients([client], { query: "acme", type: "Individual", country: "" })).toEqual([]);
  });
});

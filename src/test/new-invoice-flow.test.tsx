import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NewInvoiceFlow } from "@/components/invoice/new-invoice-flow";
import { StudioProvider, useStudio } from "@/lib/invoice/store";
import { createInvoice, dueDate, emptyClient, initialData, today, type Invoice, type PaymentMethod, type StudioData } from "@/lib/invoice/model";

vi.mock("@/integrations/supabase/client", async () => import("./mock-supabase"));

function invoiceData(): StudioData {
  const data = initialData();
  const client = { ...emptyClient, id: "client-flow", company: "Flow Client", name: "Ari Flow" };
  data.clients = [client];
  const makeIssued = (id: string, number: string, issuedAt: string): Invoice => {
    const invoice = createInvoice(data);
    Object.assign(invoice, {
      id,
      number,
      name: `${number} services`,
      client,
      status: "Sent",
      issuedAt,
      issueDate: issuedAt.slice(0, 10),
      createdAt: issuedAt,
      payments: [],
    });
    return invoice;
  };
  data.invoices = [
    makeIssued("invoice-old", "INV-OLD", "2025-01-01T10:00:00.000Z"),
    makeIssued("invoice-latest", "INV-LATEST", "2025-02-01T10:00:00.000Z"),
  ];
  return data;
}

async function choosePaymentMethod(method: "Local bank account" | "Payoneer") {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(method, "i") }));
  await screen.findByRole("heading", { name: "How would you like to start?" });
}

async function chooseInvoiceOption(label: string, option: RegExp) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

describe("new invoice creation flow", () => {
  beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });

  it("creates from scratch using the method selected in the first step", async () => {
    const onCreate = vi.fn<(method: PaymentMethod, source?: Invoice) => void>();
    render(<NewInvoiceFlow open onOpenChange={vi.fn()} data={invoiceData()} onCreate={onCreate} />);

    await choosePaymentMethod("Payoneer");
    fireEvent.click(screen.getByRole("button", { name: /Start from scratch/ }));
    expect(onCreate).toHaveBeenCalledWith("payoneer");
  });

  it("defaults reuse to the latest issued invoice for the selected client", async () => {
    const onCreate = vi.fn<(method: PaymentMethod, source?: Invoice) => void>();
    render(<NewInvoiceFlow open onOpenChange={vi.fn()} data={invoiceData()} onCreate={onCreate} />);

    await choosePaymentMethod("Local bank account");
    fireEvent.click(screen.getByRole("button", { name: /Reuse an issued invoice/ }));
    await chooseInvoiceOption("Choose client for invoice reuse", /Flow Client/);
    expect(screen.getByRole("combobox", { name: "Choose client for invoice reuse" })).toHaveTextContent("Flow Client");
    expect(screen.getByRole("combobox", { name: "Choose issued invoice to reuse" })).toHaveTextContent("INV-LATEST");
    fireEvent.click(screen.getByRole("button", { name: "Use this invoice" }));
    expect(onCreate).toHaveBeenCalledWith("bank", expect.objectContaining({ id: "invoice-latest" }));
  });

  it("allows users to choose an older issued invoice", async () => {
    const onCreate = vi.fn<(method: PaymentMethod, source?: Invoice) => void>();
    render(<NewInvoiceFlow open onOpenChange={vi.fn()} data={invoiceData()} onCreate={onCreate} />);

    await choosePaymentMethod("Payoneer");
    fireEvent.click(screen.getByRole("button", { name: /Reuse an issued invoice/ }));
    await chooseInvoiceOption("Choose client for invoice reuse", /Flow Client/);
    await chooseInvoiceOption("Choose issued invoice to reuse", /INV-OLD/);
    fireEvent.click(screen.getByRole("button", { name: "Use this invoice" }));
    expect(onCreate).toHaveBeenCalledWith("payoneer", expect.objectContaining({ id: "invoice-old" }));
  });

  it("cancels at each step without creating a draft", async () => {
    const onCreate = vi.fn<(method: PaymentMethod, source?: Invoice) => void>();
    const onOpenChange = vi.fn();
    const view = render(<NewInvoiceFlow open onOpenChange={onOpenChange} data={invoiceData()} onCreate={onCreate} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCreate).not.toHaveBeenCalled();
    view.unmount();

    render(<NewInvoiceFlow open onOpenChange={onOpenChange} data={invoiceData()} onCreate={onCreate} />);
    await choosePaymentMethod("Local bank account");
    fireEvent.click(screen.getByRole("button", { name: /Reuse an issued invoice/ }));
    await screen.findByRole("heading", { name: "Choose an invoice to reuse" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCreate).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("only creates an independent draft with a new number and dates while retaining invoice details", async () => {
    window.localStorage.clear();
    let store!: ReturnType<typeof useStudio>;
    function CaptureStore() { store = useStudio(); return null; }
    render(<StudioProvider><CaptureStore /></StudioProvider>);
    await waitFor(() => expect(store.ready).toBe(true));

    const client = { ...emptyClient, id: "client-snapshot", company: "Snapshot Co", name: "Sam Snapshot" };
    const source = createInvoice(store.data);
    Object.assign(source, {
      id: "invoice-source",
      number: "INV-SOURCE",
      name: "Monthly support",
      issueDate: "2025-02-01",
      dueDate: "2025-02-15",
      issuedAt: "2025-02-01T10:00:00.000Z",
      createdAt: "2025-02-01T10:00:00.000Z",
      client,
      status: "Sent",
      statusOverride: "Partially Paid",
      items: [{ id: "source-item", description: "Support plan", detail: "Priority response", quantity: 3, price: 175 }],
      discount: 25,
      treatment: "reduced",
      pricesInclusive: true,
      taxBasis: "Source tax note",
      taxReviewed: true,
      qualifyingTurnover: false,
      exchangeRate: 0.91,
      notes: "Source note",
      paymentInstructions: "Custom bank transfer note",
      paymentMethod: "bank",
      payments: [{ id: "payment-old", amount: 100, date: "2025-02-05", method: "bank", notes: "Already paid" }],
      business: {
        ...store.data.business,
        name: "Snapshot issuer",
        vatRegistered: true,
        standardVatRate: 18,
        reducedVatRate: 8,
        bankName: "Snapshot Bank",
        iban: "KS1234567890",
        payoneerEmail: "snapshot@payoneer.test",
        payoneerInstructions: "Snapshot Payoneer instruction",
        notes: "Snapshot bank instructions",
      },
      paper: "warm",
    });
    const sourceData = {
      ...store.data,
      business: { ...store.data.business, nextNumber: 2 },
      clients: [client],
      invoices: [source],
    };
    act(() => { expect(store.replace(sourceData)).toBe(true); });

    let created!: Invoice | null;
    act(() => { created = store.newInvoiceFromIssued(source.id, "payoneer"); });

    expect(created).not.toBeNull();
    expect(created).toMatchObject({
      number: "INV-0002",
      issueDate: today(),
      dueDate: dueDate(today(), source.paymentTerms),
      status: "Draft",
      issuedAt: "",
      payments: [],
      client,
      items: source.items,
      discount: source.discount,
      treatment: source.treatment,
      pricesInclusive: source.pricesInclusive,
      taxBasis: source.taxBasis,
      taxReviewed: false,
      qualifyingTurnover: source.qualifyingTurnover,
      exchangeRate: source.exchangeRate,
      notes: source.notes,
      paymentMethod: "payoneer",
      paymentInstructions: "Snapshot Payoneer instruction",
      paymentTerms: source.paymentTerms,
      legalTerms: source.legalTerms,
      terms: source.terms,
      business: expect.objectContaining({ name: "Snapshot issuer", vatRegistered: true, reducedVatRate: 8, payoneerEmail: "snapshot@payoneer.test" }),
      elements: source.elements,
      paper: source.paper,
    });
    expect(created?.id).not.toBe(source.id);
    expect(created?.client).not.toBe(source.client);
    expect(created?.items).not.toBe(source.items);
    expect(created?.elements).toEqual(source.elements);
    expect(created?.number).not.toBe(source.number);
    expect(store.data.invoices[1]).toMatchObject({ id: source.id, status: "Sent", payments: source.payments });
    const persisted = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}");
    expect(persisted.invoices[0]).toMatchObject({ status: "Draft", payments: [], paymentMethod: "payoneer" });
    expect(persisted.invoices[1]).toMatchObject({ id: source.id, status: "Sent", payments: source.payments });
  });
});

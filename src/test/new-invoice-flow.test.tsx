import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NewInvoiceFlow } from "@/components/invoice/new-invoice-flow";
import { QUICK_PROMPTS, resolveQuickPrompt } from "@/lib/ai/quick-prompts";
import { supabase } from "@/integrations/supabase/client";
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
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(method, "i") }));
  await screen.findByRole("heading", { name: "How would you like to start?" });
}

describe("new invoice creation flow", () => {
  beforeEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); Element.prototype.scrollIntoView = vi.fn(); });

  it.each(QUICK_PROMPTS)("submits the complete $title prompt through invoice drafting", async quickPrompt => {
    vi.spyOn(supabase.auth, "getSession").mockResolvedValue({
      data: { session: { access_token: "test-access-token" } },
    } as Awaited<ReturnType<typeof supabase.auth.getSession>>);
    const fetchMock = vi.fn().mockResolvedValue(Response.json({
      proposal: {
        clientId: null,
        clientMatch: "not_found",
        currency: null,
        issueDate: null,
        dueDate: null,
        paymentTermsDays: null,
        requestedTotal: null,
        items: [{ description: "Proposed service", detail: "", quantity: 1, unitPrice: 10 }],
        missingDetails: [],
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    render(<NewInvoiceFlow open onOpenChange={vi.fn()} data={invoiceData()} onCreate={vi.fn()} />);

    await choosePaymentMethod("Local bank account");
    fireEvent.click(screen.getByRole("button", { name: /Describe with AI/ }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(quickPrompt.title) }));
    if (quickPrompt.id === "existing-client") {
      fireEvent.change(screen.getByLabelText("Saved client"), { target: { value: "client-flow" } });
      fireEvent.click(screen.getByRole("button", { name: "Prepare proposal" }));
    }

    await screen.findByRole("heading", { name: "Review invoice proposal" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/ai-assist");
    expect(JSON.parse(String(options.body))).toMatchObject({
      mode: "invoice-draft",
      description: resolveQuickPrompt(quickPrompt.prompt),
      quickPromptId: quickPrompt.id,
    });
    expect(screen.getByRole("button", { name: "Approve and open draft" })).toBeEnabled();
  });

  it("keeps the Dorrington quick prompt copy stable without inventing an invoice date", () => {
    const prompt = QUICK_PROMPTS.find(item => item.id === "dorrington-maintenance")!;
    expect(resolveQuickPrompt(prompt.prompt, new Date(2026, 11, 4))).toBe(prompt.prompt);
  });

  it("creates a Dorrington draft with the exact saved client and service defaults", async () => {
    window.localStorage.clear();
    vi.spyOn(supabase.auth, "getSession").mockResolvedValue({
      data: { session: { user: { id: "test-user" }, access_token: "test-access-token" } },
    } as Awaited<ReturnType<typeof supabase.auth.getSession>>);
    const client = {
      ...emptyClient,
      id: "saved-dorrington",
      name: "Dorrington Media",
      company: "Dorrington Media",
      website: "https://dorrington.example",
      email: "billing@dorrington.example",
      phone: "+1 555 0100",
      address: "100 Media Lane",
      country: "United States",
      taxId: "DM-100",
      currency: "USD" as const,
      paymentTerms: 14,
      notes: "Saved company record",
    };
    const data = initialData();
    data.clients = [client];
    const prior = createInvoice(data);
    Object.assign(prior, { id: "prior-maintenance", client, status: "Sent", currency: "USD", items: [
      { id: "saved-one", description: "Dorrington Media monthly maintenance", detail: "Saved WordPress updates", quantity: 1, price: 100 },
      { id: "saved-two", description: "Portfolio monthly maintenance", detail: "Saved security monitoring", quantity: 1, price: 100 },
    ] });
    data.invoices = [prior];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    let createdInvoice: Invoice | null = null;
    const fetchMock = vi.fn(async () => Response.json({ proposal: {
      clientId: "saved-dorrington", clientMatch: "matched", currency: "USD", issueDate: null, dueDate: null, paymentTermsDays: 14,
      requestedTotal: null,
      items: [
        { description: "Dorrington Media monthly website care", detail: "Professional description of saved WordPress updates", quantity: 1, unitPrice: 100 },
        { description: "Portfolio monthly website care", detail: "Professional description of saved security monitoring", quantity: 1, unitPrice: 100 },
      ],
      missingDetails: [],
    } }));
    vi.stubGlobal("fetch", fetchMock);

    function FlowHarness() {
      const store = useStudio();
      if (!store.ready) return null;
      return <NewInvoiceFlow open onOpenChange={vi.fn()} data={store.data} onCreate={(method, _source, proposal) => {
        if (proposal) createdInvoice = store.createInvoiceWithProposal(method, proposal);
      }} />;
    }
    render(<StudioProvider><FlowHarness /></StudioProvider>);
    await choosePaymentMethod("Local bank account");
    fireEvent.click(screen.getByRole("button", { name: /Describe with AI/ }));
    fireEvent.click(screen.getByRole("button", { name: /Monthly Maintenance Invoice, Dorrington Media/ }));
    await screen.findByRole("heading", { name: "Review invoice proposal" });
    expect(screen.getByLabelText("Client")).toHaveValue("saved-dorrington");
    expect(screen.getByText("Dorrington Media monthly website care")).toBeInTheDocument();
    expect(screen.getByText("Portfolio monthly website care")).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Approve and open draft" })); });

    await waitFor(() => expect(createdInvoice).not.toBeNull());
    const created = createdInvoice as Invoice | null;
    expect(created).toMatchObject({
      client,
      currency: "USD",
      paymentTerms: 14,
      items: [
        { description: "Dorrington Media monthly website care", detail: expect.stringContaining("WordPress updates"), quantity: 1, price: 100 },
        { description: "Portfolio monthly website care", detail: expect.stringContaining("security monitoring"), quantity: 1, price: 100 },
      ],
    });
    expect(created?.issueDate).toBe(today());
    expect(created?.dueDate).toBe(dueDate(today(), 14));
  });

  it("continues to submit manually entered descriptions through the same review flow", async () => {
    vi.spyOn(supabase.auth, "getSession").mockResolvedValue({
      data: { session: { access_token: "test-access-token" } },
    } as Awaited<ReturnType<typeof supabase.auth.getSession>>);
    const fetchMock = vi.fn().mockResolvedValue(Response.json({
      proposal: {
        clientId: null,
        clientMatch: "not_found",
        currency: null,
        issueDate: null,
        dueDate: null,
        paymentTermsDays: null,
        requestedTotal: null,
        items: [{ description: "Proposed service", detail: "", quantity: 1, unitPrice: 10 }],
        missingDetails: [],
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const onCreate = vi.fn();
    render(<NewInvoiceFlow open onOpenChange={vi.fn()} data={invoiceData()} onCreate={onCreate} />);

    await choosePaymentMethod("Local bank account");
    fireEvent.click(screen.getByRole("button", { name: /Describe with AI/ }));
    fireEvent.change(screen.getByLabelText("Work and invoice details"), { target: { value: "Manual invoice description" } });
    fireEvent.click(screen.getByRole("button", { name: "Prepare proposal" }));

    await screen.findByRole("heading", { name: "Review invoice proposal" });
    expect(JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body))).toMatchObject({
      mode: "invoice-draft",
      description: "Manual invoice description",
    });
    fireEvent.click(screen.getByRole("button", { name: "Approve and open draft" }));
    expect(onCreate).toHaveBeenCalledWith("bank", undefined, expect.objectContaining({ clientId: null }));
  });

  it("creates from scratch using the method selected in the first step", async () => {
    const onCreate = vi.fn<(method: PaymentMethod, source?: Invoice) => void>();
    render(<NewInvoiceFlow open onOpenChange={vi.fn()} data={invoiceData()} onCreate={onCreate} />);

    await choosePaymentMethod("Payoneer");
    fireEvent.click(screen.getByRole("button", { name: /Start from scratch/ }));
    expect(onCreate).toHaveBeenCalledWith("payoneer");
  });

  it("defaults reuse to the latest issued invoice", async () => {
    const onCreate = vi.fn<(method: PaymentMethod, source?: Invoice) => void>();
    render(<NewInvoiceFlow open onOpenChange={vi.fn()} data={invoiceData()} onCreate={onCreate} />);

    await choosePaymentMethod("Local bank account");
    fireEvent.click(screen.getByRole("button", { name: /Reuse an issued invoice/ }));
    const latest = await screen.findByRole("button", { name: /Use INV-LATEST for Flow Client/ });
    expect(latest).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Use this invoice" }));
    expect(onCreate).toHaveBeenCalledWith("bank", expect.objectContaining({ id: "invoice-latest" }));
  });

  it("allows users to choose an older issued invoice", async () => {
    const onCreate = vi.fn<(method: PaymentMethod, source?: Invoice) => void>();
    render(<NewInvoiceFlow open onOpenChange={vi.fn()} data={invoiceData()} onCreate={onCreate} />);

    await choosePaymentMethod("Payoneer");
    fireEvent.click(screen.getByRole("button", { name: /Reuse an issued invoice/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Use INV-OLD for Flow Client/ }));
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

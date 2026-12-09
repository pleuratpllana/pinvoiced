import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InvoiceStudio } from "@/components/invoice/studio";
import { StudioProvider, useStudio } from "@/lib/invoice/store";
import { invoicePdfFilename } from "@/components/invoice/document";
import { createInvoice, initialData } from "@/lib/invoice/model";
import type { InvoiceDraftProposal } from "@/lib/ai/assist-types";
import { supabase } from "@/integrations/supabase/client";

vi.mock("@/integrations/supabase/client", async () => import("./mock-supabase"));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => vi.fn(),
}));

import { toast } from "sonner";

function SeededStudio({ onReady }: { onReady: (id: string) => void }) {
  const store = useStudio();
  const [created, setCreated] = useState(false);
  useEffect(() => {
    if (!store.ready || created) return;
    const invoice = store.newInvoice();
    if (!invoice) throw new Error("Invoice should be saved before it is returned.");
    setCreated(true);
    onReady(invoice.id);
  }, [store.ready, created, onReady]);
  return null;
}

function NewDraftStudio({ onReady }: { onReady: (id: string) => void }) {
  const [invoiceId, setInvoiceId] = useState("");
  return (
    <StudioProvider>
      <SeededStudio onReady={(id) => { onReady(id); setInvoiceId(id); }} />
      {invoiceId && <InvoiceStudio invoiceId={invoiceId} />}
    </StudioProvider>
  );
}

describe("invoice studio autosave", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("silently saves changed draft data and restores it when reopened", async () => {
    let invoiceId = "";
    const onReady = (id: string) => { invoiceId = id; };
    const first = render(<NewDraftStudio onReady={onReady} />);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText("Snap"));
    fireEvent.change(screen.getByLabelText("Invoice name"), { target: { value: "A temporary title" } });
    fireEvent.change(screen.getByLabelText("Invoice name"), { target: { value: "Quietly autosaved" } });

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}");
      expect(saved.invoices?.find((invoice: { id: string }) => invoice.id === invoiceId)?.name).toBe("Quietly autosaved");
    }, { timeout: 3000 });
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();

    first.unmount();
    render(<StudioProvider><InvoiceStudio invoiceId={invoiceId} /></StudioProvider>);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toHaveValue("Quietly autosaved"));
  });

  it("keeps an accepted AI description on the selected item until the user explicitly saves", async () => {
    const data = initialData();
    const client = { id: "client-ai", name: "AI Client", company: "AI Client", email: "", website: "", phone: "", address: "", country: "", type: "Business" as const, taxId: "", currency: "EUR" as const, paymentTerms: 14, notes: "" };
    data.clients = [client];
    const invoice = createInvoice(data);
    invoice.client = client;
    invoice.items = [
      { id: "item-ai-target", description: "", detail: "", quantity: 2, price: 80 },
      { id: "item-ai-other", description: "Other service", detail: "Unrelated detail", quantity: 3, price: 40 },
    ];
    const prior = createInvoice(data);
    Object.assign(prior, { id: "prior-ai-service", client, status: "Sent", items: [{ id: "prior-item", description: "Monthly support", detail: "Routine updates", quantity: 1, price: 80 }] });
    data.invoices = [invoice, prior];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    vi.spyOn(supabase.auth, "getSession").mockResolvedValue({ data: { session: { user: { id: "test-user" }, access_token: "test-access-token" } } } as Awaited<ReturnType<typeof supabase.auth.getSession>>);
    const generatedDescriptions = ["First generated suggestion", "Regenerated service description"];
    const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
      const description = generatedDescriptions.shift();
      expect(options.signal).toBeInstanceOf(AbortSignal);
      return Response.json({ itemId: "item-ai-target", description });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} /></StudioProvider>);
    await waitFor(() => expect(screen.getAllByLabelText("Description")).toHaveLength(2));
    fireEvent.change(screen.getByLabelText("Saved service for item 1"), { target: { value: "0" } });
    await waitFor(() => expect(screen.getAllByLabelText("Description")[0]).toHaveValue("Monthly support"));
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices?.find((entry: { id: string }) => entry.id === invoice.id);
      expect(saved?.items?.[0]?.description).toBe("Monthly support");
    }, { timeout: 3000 });

    fireEvent.click(screen.getAllByRole("button", { name: "Describe with AI" })[0]!);
    await screen.findByText("First generated suggestion");
    fireEvent.click(screen.getAllByRole("button", { name: "Regenerate" })[0]!);
    await screen.findByText("Regenerated service description");
    const beforeAccept = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices?.[0];
    expect(beforeAccept.items[0].description).toBe("Monthly support");

    fireEvent.click(screen.getAllByRole("button", { name: "Use description" })[0]!);
    expect(screen.getAllByLabelText("Description")[0]).toHaveValue("Regenerated service description");
    expect(screen.getAllByLabelText("Quantity")[0]).toHaveValue(2);
    expect(screen.getAllByLabelText("Unit price")[0]).toHaveValue(80);
    expect(screen.getAllByLabelText("Description")[1]).toHaveValue("Other service");
    await new Promise(resolve => setTimeout(resolve, 800));
    const beforeExplicitSave = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices?.[0];
    expect(beforeExplicitSave.items[0].description).toBe("Monthly support");

    fireEvent.change(screen.getAllByLabelText("Description")[0]!, { target: { value: "User edited the AI suggestion" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices?.[0];
      expect(saved.items[0].description).toBe("User edited the AI suggestion");
    });
    const request = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(request).toMatchObject({ mode: "line-item-description", clientId: client.id, itemId: "item-ai-target", description: "Monthly support", detail: "Routine updates" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("prevents duplicate line item generations and allows the user to cancel", async () => {
    const data = initialData();
    const client = { id: "client-cancel", name: "Cancel Client", company: "Cancel Client", email: "", website: "", phone: "", address: "", country: "", type: "Business" as const, taxId: "", currency: "EUR" as const, paymentTerms: 14, notes: "" };
    data.clients = [client];
    const invoice = createInvoice(data);
    invoice.client = client;
    invoice.items = [
      { id: "item-cancel-one", description: "Monthly support", detail: "Routine updates", quantity: 1, price: 80 },
      { id: "item-cancel-two", description: "Security review", detail: "Monitor uptime", quantity: 1, price: 50 },
    ];
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    vi.spyOn(supabase.auth, "getSession").mockResolvedValue({ data: { session: { user: { id: "test-user" }, access_token: "test-access-token" } } } as Awaited<ReturnType<typeof supabase.auth.getSession>>);
    let requestSignal: AbortSignal | null = null;
    const fetchMock = vi.fn((_url: string, options: RequestInit) => new Promise<Response>((_resolve, reject) => {
      requestSignal = options.signal as AbortSignal;
      options.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);
    render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} /></StudioProvider>);
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Describe with AI" })).toHaveLength(2));
    fireEvent.click(screen.getAllByRole("button", { name: "Describe with AI" })[0]!);
    await screen.findByRole("button", { name: "Generating…" });
    expect(screen.getAllByRole("button", { name: "Describe with AI" })[0]).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Cancel/ }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Describe with AI" })[0]).toBeEnabled());
    expect(requestSignal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("resizes the sender box from its bottom edge and carries the new height into print output", async () => {
    let invoiceId = "";
    const { container } = render(<NewDraftStudio onReady={id => { invoiceId = id; }} />);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toBeInTheDocument());

    const senderBox = container.querySelector<HTMLElement>(".studio-canvas .kind-business");
    expect(senderBox).toHaveStyle({ height: "360px" });
    if (!senderBox) throw new Error("Sender box should be available.");
    fireEvent.mouseDown(senderBox);
    const initialHeightInput = screen.getByLabelText("Height (px)");
    expect(initialHeightInput).toBeEnabled();
    const resizeGrip = senderBox?.querySelector<HTMLElement>(".business-height-resize-handle");
    expect(resizeGrip).toBeInTheDocument();

    if (!resizeGrip) throw new Error("Sender resize handle should be available.");
    vi.spyOn(senderBox, "getBoundingClientRect").mockReturnValue({
      x: 32, y: 32, width: 200, height: 360, top: 32, right: 232, bottom: 392, left: 32,
      toJSON: () => ({}),
    });
    Object.defineProperty(senderBox, "offsetHeight", { configurable: true, get: () => Number.parseFloat(senderBox.style.height) || 360 });
    fireEvent.mouseDown(resizeGrip, { button: 0, clientX: 132, clientY: 392 });
    fireEvent.mouseMove(window, { clientX: 132, clientY: 452 });
    fireEvent.mouseUp(window, { clientX: 132, clientY: 452 });

    await waitFor(() => {
      const printSender = container.querySelector<HTMLElement>(".print-document .kind-business");
      expect(printSender?.style.minHeight).toBe("420px");
    });
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}");
      const senderElement = saved.invoices?.find((invoice: { id: string }) => invoice.id === invoiceId)?.elements?.find((element: { kind: string }) => element.kind === "business");
      expect(senderElement?.height).toBe(420);
    });
    await waitFor(() => expect(screen.getByText("Saved to Cloud")).toBeInTheDocument());

    const resizedHeightInput = screen.getByLabelText("Height (px)");
    expect(resizedHeightInput).toHaveValue(420);
    fireEvent.change(resizedHeightInput, { target: { value: "520" } });
    expect(screen.getByLabelText("Height (px)")).toHaveValue(520);
    await waitFor(() => {
      const printSender = container.querySelector<HTMLElement>(".print-document .kind-business");
      expect(printSender?.style.minHeight).toBe("520px");
    });
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}");
      const senderElement = saved.invoices?.find((invoice: { id: string }) => invoice.id === invoiceId)?.elements?.find((element: { kind: string }) => element.kind === "business");
      expect(senderElement?.height).toBe(520);
    });
  });

  it("saves a complete AI invoice proposal atomically with its client and unit price", async () => {
    let store!: ReturnType<typeof useStudio>;
    function CaptureStore() { store = useStudio(); return null; }
    render(<StudioProvider><CaptureStore /></StudioProvider>);
    await waitFor(() => expect(store.ready).toBe(true));
    const client = { id: "dorrington", name: "Dorrington Media", company: "", website: "", email: "client@example.test", phone: "", address: "Client address", country: "United States", type: "Business" as const, taxId: "", currency: "USD" as const, paymentTerms: 14, notes: "" };
    act(() => { expect(store.saveClient(client)).toBe(true); });
    const proposal: InvoiceDraftProposal = {
      clientId: client.id,
      clientMatch: "matched",
      currency: "USD",
      issueDate: "2026-12-02",
      dueDate: "2026-12-09",
      paymentTermsDays: 7,
      requestedTotal: null,
      items: [{ description: "Monthly maintenance for Dorrington Media website", detail: "Plugin updates and server maintenance", quantity: 1, unitPrice: 75 }],
      missingDetails: [],
    };
    let created!: NonNullable<ReturnType<typeof store.createInvoiceWithProposal>>;
    act(() => {
      const result = store.createInvoiceWithProposal("bank", proposal);
      if (!result) throw new Error("Invoice proposal should save as a complete draft.");
      created = result;
    });

    expect(created.client).toMatchObject({ id: client.id, name: client.name, email: client.email, address: client.address });
    expect(created.items).toMatchObject([{ quantity: 1, price: 75 }]);
    const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices
      ?.find((invoice: { id: string }) => invoice.id === created.id);
    expect(saved).toMatchObject({ client: { id: client.id, name: client.name }, items: [{ quantity: 1, price: 75 }] });
    expect(saved.items[0].price * saved.items[0].quantity).toBe(75);
  });

  it("opens the browser PDF print flow using the rendered invoice document", async () => {
    let invoiceId = "";
    const originalTitle = document.title;
    let titleAtPrint = "";
    const print = vi.spyOn(window, "print").mockImplementation(() => { titleAtPrint = document.title; });
    render(<NewDraftStudio onReady={id => { invoiceId = id; }} />);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Save PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(document.querySelector(".print-document .invoice-document")).toBeInTheDocument();
    const invoice = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices
      ?.find((item: { id: string }) => item.id === invoiceId);
    expect(titleAtPrint).toBe(invoicePdfFilename(invoice).replace(/\.pdf$/i, ""));
    window.dispatchEvent(new Event("afterprint"));
    expect(document.title).toBe(originalTitle);
    print.mockRestore();
  });

  it("keeps client details and logo data after reload without displaying the logo in invoice documents", async () => {
    const data = initialData();
    const logo = "data:image/webp;base64,AA==";
    const client = { id: "client-1", name: "Ari", company: "Acme", website: "", email: "ari@example.test", phone: "", address: "Pristina", country: "Kosovo", type: "Business" as const, taxId: "", currency: "EUR" as const, paymentTerms: 14, notes: "", logo };
    data.clients = [client];
    const invoice = createInvoice(data);
    invoice.client = { ...client };
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));

    const assertNoClientLogoAndClientDetails = () => {
      const clientDocuments = Array.from(document.querySelectorAll(".document-client"));
      expect(clientDocuments.length).toBeGreaterThan(0);
      expect(clientDocuments.some(clientDocument => clientDocument.textContent?.includes("Acme"))).toBe(true);
      expect(document.querySelector(".document-client-logo")).not.toBeInTheDocument();
    };
    const first = render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} /></StudioProvider>);
    await waitFor(assertNoClientLogoAndClientDetails);
    expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices?.[0]?.client?.logo).toBe(logo);
    expect(screen.queryByText("Client images for this item")).not.toBeInTheDocument();

    first.unmount();
    render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} /></StudioProvider>);
    await waitFor(assertNoClientLogoAndClientDetails);
    expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices?.[0]?.client?.logo).toBe(logo);
  });

  it("saves an edited draft from the explicit Save Draft action", async () => {
    let invoiceId = "";
    render(<NewDraftStudio onReady={id => { invoiceId = id; }} />);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("Invoice name"), { target: { value: "Explicitly saved draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}");
      expect(saved.invoices?.find((invoice: { id: string }) => invoice.id === invoiceId)?.name).toBe("Explicitly saved draft");
    });
  });

  it("issues a draft through the editor action", async () => {
    let invoiceId = "";
    render(<NewDraftStudio onReady={id => { invoiceId = id; }} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Issue Invoice" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Issue Invoice" }));

    await waitFor(() => {
      const issued = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices
        ?.find((invoice: { id: string }) => invoice.id === invoiceId);
      expect(issued).toMatchObject({ status: "Sent", issueDate: expect.any(String), dueDate: expect.any(String) });
      expect(issued.issuedAt).toBeTruthy();
    });
  });

  it("places confirmed individual and bulk deletion controls beside Create Invoice", async () => {
    window.localStorage.clear();
    render(<StudioProvider><SeededStudio onReady={() => {}} /><InvoiceStudio invoiceId={undefined} /></StudioProvider>);
    await waitFor(() => expect(screen.getByRole("button", { name: "Delete all invoices" })).toBeInTheDocument());

    const actions = document.querySelector(".page-title-actions");
    expect(actions?.firstElementChild).toHaveAccessibleName("Delete all invoices");
    expect(actions?.lastElementChild).toHaveAccessibleName("Create Invoice");
    fireEvent.click(screen.getByRole("button", { name: "Delete all invoices" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText("This permanently removes every invoice record from your workspace.")).toBeInTheDocument();
  });

  it("applies text formatting independently to a selected heading", async () => {
    let invoiceId = "";
    const editor = render(<NewDraftStudio onReady={id => { invoiceId = id; }} />);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Services heading" }));
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    fireEvent.click(screen.getByRole("button", { name: "Italic" }));
    fireEvent.click(screen.getByRole("button", { name: "Underline" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Font size" }), { target: { value: "48" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Line height" }), { target: { value: "1.2" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Letter spacing" }), { target: { value: "0.5" } });
    fireEvent.change(screen.getByLabelText("Text color"), { target: { value: "#a12345" } });

    const heading = document.querySelector('.kind-heading [data-typography-key="content"]');
    await waitFor(() => expect(heading).toHaveStyle({
      fontSize: "48px",
      fontWeight: "700",
      fontStyle: "italic",
      textDecoration: "underline",
      lineHeight: "1.2",
      letterSpacing: "0.5px",
      color: "rgb(161, 35, 69)",
    }));
    expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "true");

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}");
      const savedHeading = saved.invoices?.find((invoice: { id: string }) => invoice.id === invoiceId)
        ?.elements.find((element: { kind: string }) => element.kind === "heading");
      expect(savedHeading.textStyles.content).toMatchObject({ fontSize: 48, fontWeight: 700, italic: true, underline: true, lineHeight: 1.2, letterSpacing: 0.5, color: "#a12345" });
    }, { timeout: 3000 });

    editor.unmount();
    render(<StudioProvider><InvoiceStudio invoiceId={invoiceId} /></StudioProvider>);
    await waitFor(() => expect(document.querySelector('.kind-heading [data-typography-key="content"]')).toHaveStyle({
      fontSize: "48px",
      fontWeight: "700",
      fontStyle: "italic",
      textDecoration: "underline",
      lineHeight: "1.2",
      letterSpacing: "0.5px",
      color: "rgb(161, 35, 69)",
    }));
  });

  it("applies service typography across all rows and allows an individual item override", async () => {
    render(<NewDraftStudio onReady={() => {}} />);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Line items" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Text element" }));
    fireEvent.click(screen.getByRole("option", { name: "All service text" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Font size" }), { target: { value: "20" } });

    const description = document.querySelector(".studio-canvas .kind-services [data-typography-key$='.description']");
    const details = document.querySelector(".studio-canvas .kind-services [data-typography-key$='.detail']");
    await waitFor(() => {
      expect(description).toHaveStyle({ fontSize: "20px" });
      expect(details).toHaveStyle({ fontSize: "20px" });
    });

    fireEvent.click(screen.getByRole("combobox", { name: "Text element" }));
    fireEvent.click(screen.getByRole("option", { name: "Item 1 · description" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Font size" }), { target: { value: "24" } });
    await waitFor(() => expect(description).toHaveStyle({ fontSize: "24px" }));
    expect(details).toHaveStyle({ fontSize: "20px" });
  });
});

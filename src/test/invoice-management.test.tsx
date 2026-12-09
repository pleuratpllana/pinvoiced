import { createElement, useEffect, useRef, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClientsPage, InvoicesPage, SettingsPage } from "@/components/invoice/pages";
import { InvoiceStudio } from "@/components/invoice/studio";
import { StudioProvider, useStudio } from "@/lib/invoice/store";
import { createInvoice, emptyClient, initialData, today } from "@/lib/invoice/model";
import { InvoiceDocument } from "@/components/invoice/document";

vi.mock("@/integrations/supabase/client", async () => import("./mock-supabase"));
import { GlobalRecordSearch } from "@/components/invoice/global-record-search";
import { Workspace } from "@/components/invoice/workspace";

const { navigateMock } = vi.hoisted(() => ({ navigateMock: vi.fn() }));

vi.mock("@tanstack/react-router", async importOriginal => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => navigateMock,
    Link: ({ to, params, children, ...props }: {
      to: string;
      params?: { invoiceId?: string; clientId?: string };
      children: ReactNode;
      [key: string]: unknown;
    }) => createElement("a", {
      ...props,
      href: to.replace("$invoiceId", params?.invoiceId ?? "").replace("$clientId", params?.clientId ?? ""),
    }, children),
  };
});

function SeedInvoice() {
  const { ready, newInvoice } = useStudio();
  const seeded = useRef(false);
  useEffect(() => {
    if (!ready || seeded.current) return;
    seeded.current = true;
    newInvoice();
  }, [ready, newInvoice]);
  return null;
}

async function chooseSelectOption(label: string, optionLabel: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  const option = await screen.findByRole("option", { name: optionLabel });
  const listbox = option.closest("[role='listbox']");
  expect(listbox).toHaveStyle({ zIndex: "1000" });
  expect(listbox?.querySelector("[data-radix-select-viewport]")?.getAttribute("class")).not.toContain("h-[var(--radix-select-trigger-height)]");
  fireEvent.click(option);
}

describe("invoice management links", () => {
  beforeEach(() => {
    window.localStorage.clear();
    navigateMock.mockClear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("paginates invoice and client tables while applying search before slicing the current page", async () => {
    const invoiceData = initialData();
    invoiceData.invoices = Array.from({ length: 23 }, (_, index) => {
      const invoice = createInvoice(invoiceData);
      Object.assign(invoice, {
        id: `table-invoice-${index + 1}`,
        number: `INV-TABLE-${String(index + 1).padStart(2, "0")}`,
        name: `Table invoice ${index + 1}`,
      });
      return invoice;
    });
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(invoiceData));

    const invoiceView = render(<StudioProvider><InvoicesPage /></StudioProvider>);
    expect(await screen.findAllByRole("link", { name: /Open invoice .* for editing/ })).toHaveLength(10);
    const invoicePagination = screen.getByRole("navigation", { name: "Invoice table pagination" });
    expect(invoicePagination).toHaveTextContent("Showing 1–10 of 23");
    fireEvent.click(within(invoicePagination).getByRole("button", { name: "Next page" }));
    expect(await screen.findByRole("link", { name: "Open invoice INV-TABLE-11 for editing" })).toBeInTheDocument();
    expect(invoicePagination).toHaveTextContent("Showing 11–20 of 23");

    fireEvent.change(screen.getByRole("searchbox", { name: "Search invoices" }), { target: { value: "Table invoice 23" } });
    expect(await screen.findByRole("link", { name: "Open invoice INV-TABLE-23 for editing" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Invoice table pagination" })).toHaveTextContent("Page 1 of 1");
    invoiceView.unmount();

    const clientData = initialData();
    clientData.clients = Array.from({ length: 13 }, (_, index) => ({
      ...emptyClient,
      id: `table-client-${index + 1}`,
      company: `Table client ${index + 1}`,
      name: `Contact ${index + 1}`,
      email: `client${index + 1}@example.com`,
    }));
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(clientData));
    render(<StudioProvider><ClientsPage /></StudioProvider>);
    expect(await screen.findAllByRole("link", { name: /Open Table client .* for editing/ })).toHaveLength(10);

    const clientPagination = screen.getByRole("navigation", { name: "Client table pagination" });
    fireEvent.click(within(clientPagination).getByRole("button", { name: "Next page" }));
    expect(await screen.findByRole("link", { name: "Open Table client 11 for editing" })).toBeInTheDocument();
    expect(clientPagination).toHaveTextContent("Showing 11–13 of 13");

    fireEvent.click(within(clientPagination).getByRole("combobox", { name: "Rows per page" }));
    fireEvent.click(await screen.findByRole("option", { name: "25" }));
    expect(clientPagination).toHaveTextContent("Showing 1–13 of 13");
    expect(clientPagination).toHaveTextContent("Page 1 of 1");
  });

  it("selects invoices on the current page and offers a separate all-matching action", async () => {
    const data = initialData();
    data.invoices = Array.from({ length: 23 }, (_, index) => {
      const invoice = createInvoice(data);
      Object.assign(invoice, { id: `select-invoice-${index + 1}`, number: `INV-SELECT-${index + 1}` });
      return invoice;
    });
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><InvoicesPage /></StudioProvider>);

    const pageCheckbox = await screen.findByRole("checkbox", { name: "Select all invoices on this page" });
    fireEvent.click(pageCheckbox);
    expect(await screen.findByRole("button", { name: "Select all 23 matching invoices" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Select all 23 matching invoices" }));
    expect(screen.getByRole("button", { name: "Delete selected · 23" })).toBeInTheDocument();

    const pagination = screen.getByRole("navigation", { name: "Invoice table pagination" });
    fireEvent.click(within(pagination).getByRole("button", { name: "Next page" }));
    expect(await screen.findByRole("checkbox", { name: "Select all invoices on this page" })).toBeChecked();
  });

  it("summarizes invoice value, collections, and remaining balances from current invoice data", async () => {
    const data = initialData();
    const makeInvoice = (id: string, status: "Draft" | "Sent", price: number, currency: "EUR" | "USD" | "GBP", statusOverride?: "Paid" | "Partially Paid", paid = 0) => {
      const invoice = createInvoice(data);
      Object.assign(invoice, {
        id,
        status,
        statusOverride,
        currency,
        issueDate: today(),
        items: [{ ...invoice.items[0]!, price, quantity: 1 }],
        payments: paid ? [{ id: `${id}-payment`, amount: paid, date: today(), method: "Bank transfer", notes: "" }] : [],
      });
      return invoice;
    };
    data.invoices = [
      makeInvoice("summary-draft", "Draft", 50, "USD"),
      makeInvoice("summary-paid", "Sent", 200, "EUR", "Paid", 200),
      makeInvoice("summary-partial", "Sent", 100, "GBP", "Partially Paid", 40),
      makeInvoice("summary-unpaid", "Sent", 75, "USD"),
    ];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));

    render(<StudioProvider><Workspace /></StudioProvider>);

    const metrics = await screen.findByRole("region", { name: "Invoice overview" });
    expect(within(metrics).getAllByRole("article").map(card => card.getAttribute("aria-label"))).toEqual([
      "Total invoices: 4", "Paid invoices: 1", "Unpaid invoices: 2", "Total invoiced: 4",
    ]);
    const totalCard = within(metrics).getByRole("article", { name: "Total invoices: 4" });
    const paidCard = screen.getByRole("article", { name: "Paid invoices: 1" });
    const unpaidCard = screen.getByRole("article", { name: "Unpaid invoices: 2" });
    const totalValueCard = within(metrics).getByRole("article", { name: "Total invoiced: 4" });
    expect(within(totalCard).getByText("4", { selector: ".metric-amount" })).toBeInTheDocument();
    expect(within(totalCard).queryByText(/US\$|€|£/)).not.toBeInTheDocument();
    expect(within(totalCard).getByText("4 invoices this month")).toBeInTheDocument();
    expect(within(paidCard).getByText("€200.00")).toBeInTheDocument();
    expect(within(paidCard).getByText("From 1 invoice this month")).toBeInTheDocument();
    expect(within(unpaidCard).getByText("£60.00")).toBeInTheDocument();
    expect(within(unpaidCard).getByText("US$75.00")).toBeInTheDocument();
    expect(within(unpaidCard).getByText("From 2 invoices this month")).toBeInTheDocument();
    expect(within(totalValueCard).getByText("US$125.00")).toBeInTheDocument();
    expect(within(totalValueCard).getByText("€200.00")).toBeInTheDocument();
    expect(within(totalValueCard).getByText("£100.00")).toBeInTheDocument();
  });

  it("opens each invoice directly in its editor from the invoice number or name", async () => {
    render(<StudioProvider><SeedInvoice /><InvoicesPage /></StudioProvider>);

    const openLink = await screen.findByRole("link", { name: /Open invoice .* for editing/ });
    expect(openLink.getAttribute("href")).toMatch(/^\/invoices\/[^/]+\/edit$/);
    expect(openLink).toHaveTextContent(/INV-/);
    fireEvent.click(openLink.closest("tr")!.children[2]!);
    expect(navigateMock).toHaveBeenCalledWith({ to: "/invoices/$invoiceId/edit", params: { invoiceId: openLink.getAttribute("href")!.split("/")[2] } });

    fireEvent.keyDown(await screen.findByRole("button", { name: /Actions for invoice/ }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
    expect(navigateMock).toHaveBeenLastCalledWith({ to: "/invoices/$invoiceId/edit", params: { invoiceId: openLink.getAttribute("href")!.split("/")[2] } });
  });

  it("confirms individual invoice deletion from the row actions menu", async () => {
    const data = initialData();
    const invoice = createInvoice(data);
    Object.assign(invoice, { id: "invoice-delete-single", number: "INV-DELETE-ONE", name: "Single delete" });
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><InvoicesPage /></StudioProvider>);

    fireEvent.keyDown(await screen.findByRole("button", { name: "Actions for invoice INV-DELETE-ONE" }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    expect(await screen.findByRole("heading", { name: "Delete this invoice?" })).toBeInTheDocument();
    expect(navigateMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices).toHaveLength(1);

    fireEvent.keyDown(await screen.findByRole("button", { name: "Actions for invoice INV-DELETE-ONE" }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete invoice" }));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices).toHaveLength(0));
  });

  it("confirms bulk invoice deletion independently of row actions", async () => {
    const data = initialData();
    data.invoices = ["INV-DELETE-BULK-1", "INV-DELETE-BULK-2"].map((number, index) => {
      const invoice = createInvoice(data);
      Object.assign(invoice, { id: `invoice-delete-bulk-${index + 1}`, number, name: `Bulk delete ${index + 1}` });
      return invoice;
    });
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><InvoicesPage /></StudioProvider>);

    fireEvent.click(await screen.findByRole("checkbox", { name: "Select all invoices on this page" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete selected · 2" }));
    expect(await screen.findByRole("heading", { name: "Delete selected invoices?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete 2 invoices" }));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices).toHaveLength(0));
  });

  it("combines invoice search and filters while selecting only visible rows", async () => {
    const data = initialData();
    const acme = { ...emptyClient, id: "client-acme", company: "Acme Studio", name: "Ari", email: "ari@acme.test" };
    const beta = { ...emptyClient, id: "client-beta", company: "Beta Labs", name: "Bo" };
    data.clients = [acme, beta];
    const paidInvoice = createInvoice(data);
    Object.assign(paidInvoice, { id: "invoice-paid", number: "INV-ACME", name: "Tracking service", issueDate: "2026-01-15", dueDate: "2026-01-22", status: "Sent", statusOverride: "Paid", currency: "EUR", client: acme, items: [{ id: "acme-line", description: "Tracking implementation", detail: "", quantity: 1, price: 120 }] });
    const draftInvoice = createInvoice(data);
    Object.assign(draftInvoice, { id: "invoice-draft", number: "INV-BETA", name: "Tracking setup", issueDate: "2026-01-18", dueDate: "2026-01-25", currency: "USD", exchangeRate: 0.9, client: beta, items: [{ id: "beta-line", description: "Tracking implementation", detail: "", quantity: 1, price: 120 }] });
    data.invoices = [paidInvoice, draftInvoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));

    render(<StudioProvider><InvoicesPage /></StudioProvider>);
    await screen.findByRole("link", { name: "Open invoice INV-ACME for editing" });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search invoices" }), { target: { value: "Acme" } });
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByLabelText("Paid"));
    await chooseSelectOption("Filter invoices by client", "Acme Studio");
    await chooseSelectOption("Invoice date to filter", "Due date");
    await chooseSelectOption("Invoice date to filter", "Issue date");
    fireEvent.change(screen.getByLabelText("Invoice date from"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("Invoice date to"), { target: { value: "2026-01-31" } });
    fireEvent.change(screen.getByLabelText("Minimum invoice amount in EUR"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Maximum invoice amount in EUR"), { target: { value: "130" } });

    expect(screen.getByRole("link", { name: "Open invoice INV-ACME for editing" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open invoice INV-BETA for editing" })).not.toBeInTheDocument();
    const selectVisible = screen.getByRole("checkbox", { name: "Select all invoices on this page" });
    fireEvent.click(selectVisible);
    expect(selectVisible).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "Delete selected · 1" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search invoices" }), { target: { value: "Beta" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all invoices on this page" }));
    expect(screen.getByRole("button", { name: "Delete selected · 2" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1 selected outside current filters");
  });

  it("filters clients by accent-insensitive search, type, and country and offers a clear empty state", async () => {
    const data = initialData();
    data.clients = [
      { ...emptyClient, id: "client-zoe", name: "Zoë Smith", company: "Acme Studio", type: "Business", country: "Kosovo" },
      { ...emptyClient, id: "client-other", name: "Morgan Lee", company: "Other Studio", type: "Individual", country: "Germany" },
    ];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><ClientsPage /></StudioProvider>);
    const acmeClient = await screen.findByRole("link", { name: "Open Acme Studio for editing" });
    expect(acmeClient).toHaveClass("client-table-identity");
    expect(screen.queryByText("Zoë Smith")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search clients" }), { target: { value: "zoe" } });
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    await chooseSelectOption("Filter clients by type", "Business");
    await chooseSelectOption("Filter clients by country", "Kosovo");
    expect(screen.getByRole("link", { name: "Open Acme Studio for editing" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open Other Studio for editing" })).not.toBeInTheDocument();
    await chooseSelectOption("Filter clients by country", "Germany");
    expect(screen.getByText("No matching records")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(screen.getByRole("link", { name: "Open Other Studio for editing" })).toBeInTheDocument();
  });

  it("does not expose saved filter views on invoices or clients", async () => {
    const data = initialData();
    data.invoices = [createInvoice(data)];
    data.clients = [{ ...emptyClient, id: "saved-view-client", company: "Saved View Client" }];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><InvoicesPage /></StudioProvider>);
    expect(await screen.findByRole("searchbox", { name: "Search invoices" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save view/i })).not.toBeInTheDocument();

    cleanup();
    render(<StudioProvider><ClientsPage /></StudioProvider>);
    expect(await screen.findByRole("searchbox", { name: "Search clients" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save view/i })).not.toBeInTheDocument();
  });

  it("opens global search with Ctrl+K and navigates from an invoice result", async () => {
    vi.stubGlobal("ResizeObserver", class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    const data = initialData();
    const client = { ...emptyClient, id: "client-global", company: "Acme Studio", email: "billing@acme.test" };
    data.clients = [client];
    const invoice = createInvoice(data);
    Object.assign(invoice, { id: "invoice-global", number: "INV-GLOBAL", client, items: [{ id: "line-global", description: "Acme tracking", detail: "", quantity: 1, price: 75 }] });
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><GlobalRecordSearch /></StudioProvider>);

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const search = await screen.findByPlaceholderText("Search invoices and clients…");
    fireEvent.change(search, { target: { value: "Acme" } });
    const result = await screen.findByRole("option", { name: /INV-GLOBAL/ });
    expect(screen.getByRole("combobox", { name: "Change status for invoice INV-GLOBAL" })).toHaveTextContent("Draft");
    fireEvent.click(result);
    expect(navigateMock).toHaveBeenCalledWith({ to: "/invoices/$invoiceId/edit", params: { invoiceId: "invoice-global" } });

    fireEvent.click(screen.getByRole("button", { name: "Search invoices and clients" }));
    fireEvent.change(await screen.findByPlaceholderText("Search invoices and clients…"), { target: { value: "Kosovo" } });
    fireEvent.click(await screen.findByRole("option", { name: /Acme Studio/ }));
    expect(navigateMock).toHaveBeenLastCalledWith({ to: "/clients/$clientId/edit", params: { clientId: "client-global" } });
  });

  it("opens an existing client from its list row for editing", async () => {
    const data = initialData();
    data.clients = [{ ...emptyClient, id: "client-row", name: "Ari", company: "Acme" }];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><ClientsPage /></StudioProvider>);

    const openLink = await screen.findByRole("link", { name: "Open Acme for editing" });
    expect(openLink.getAttribute("href")).toBe("/clients/client-row/edit");
    fireEvent.click(openLink.closest("tr")!.children[1]!);
    expect(navigateMock).toHaveBeenCalledWith({ to: "/clients/$clientId/edit", params: { clientId: "client-row" } });

    fireEvent.keyDown(await screen.findByRole("button", { name: "Actions for client Acme" }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
    expect(navigateMock).toHaveBeenLastCalledWith({ to: "/clients/$clientId/edit", params: { clientId: "client-row" } });
  });

  it("bulk deletes selected clients and preserves invoice recipient snapshots", async () => {
    const data = initialData();
    const client = { ...emptyClient, id: "client-delete-one", name: "Ari", company: "Acme" };
    data.clients = [client, { ...emptyClient, id: "client-delete-two", name: "Lee", company: "Beta" }];
    const invoice = createInvoice(data);
    Object.assign(invoice, { id: "invoice-recipient-snapshot", number: "INV-KEEP", client });
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><ClientsPage /></StudioProvider>);

    fireEvent.click(await screen.findByRole("checkbox", { name: "Select all clients on this page" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete selected · 2" }));
    expect(await screen.findByRole("heading", { name: "Delete selected clients?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete 2 clients" }));

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}");
      expect(saved.clients).toHaveLength(0);
      expect(saved.invoices).toHaveLength(1);
      expect(saved.invoices[0].client).toMatchObject({ id: client.id, company: client.company });
    });
  });

  it("confirms individual client deletion from the shared row action", async () => {
    const data = initialData();
    data.clients = [{ ...emptyClient, id: "client-delete-single", name: "Ari", company: "Acme" }];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><ClientsPage /></StudioProvider>);

    fireEvent.keyDown(await screen.findByRole("button", { name: "Actions for client Acme" }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    expect(await screen.findByRole("heading", { name: "Delete this client?" })).toBeInTheDocument();
    expect(navigateMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").clients).toHaveLength(1);

    fireEvent.keyDown(await screen.findByRole("button", { name: "Actions for client Acme" }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete client" }));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").clients).toHaveLength(0));
  });

  it("changes draft and issued invoice status directly in the invoice list and keeps revisions", async () => {
    const data = initialData();
    const draft = createInvoice(data);
    Object.assign(draft, { id: "invoice-status-draft", number: "INV-DRAFT-STATUS" });
    const issued = createInvoice(data);
    Object.assign(issued, { id: "invoice-status-issued", number: "INV-ISSUED-STATUS", status: "Sent", issuedAt: "2026-01-10T12:00:00.000Z" });
    data.invoices = [draft, issued];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));

    const view = render(<StudioProvider><InvoicesPage /></StudioProvider>);
    const draftStatus = await screen.findByRole("combobox", { name: "Change status for invoice INV-DRAFT-STATUS" });
    fireEvent.click(draftStatus);
    fireEvent.click(await screen.findByRole("option", { name: "Paid" }));
    expect(navigateMock).not.toHaveBeenCalled();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices;
      expect(saved).toHaveLength(2);
      expect(saved.find((invoice: { id: string }) => invoice.id === draft.id)).toMatchObject({ id: draft.id, number: draft.number, status: "Sent", statusOverride: "Paid", payments: [] });
    });

    fireEvent.click(screen.getByRole("combobox", { name: "Change status for invoice INV-ISSUED-STATUS" }));
    fireEvent.click(await screen.findByRole("option", { name: "Partially Paid" }));
    expect(navigateMock).not.toHaveBeenCalled();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices.find((invoice: { id: string }) => invoice.id === issued.id);
      expect(saved).toMatchObject({ id: issued.id, number: issued.number, status: "Sent", statusOverride: "Partially Paid", issuedAt: issued.issuedAt });
      expect(saved.revisions ?? []).toHaveLength(0);
    });

    view.unmount();
    render(<StudioProvider><InvoicesPage /></StudioProvider>);
    expect(await screen.findByRole("combobox", { name: "Change status for invoice INV-DRAFT-STATUS" })).toHaveTextContent("Paid");
    expect(screen.getByRole("combobox", { name: "Change status for invoice INV-ISSUED-STATUS" })).toHaveTextContent("Partially Paid");
  });

  it("keeps status changes from adding noise to invoice revision history", async () => {
    const data = initialData();
    const invoice = createInvoice(data);
    Object.assign(invoice, { id: "invoice-status-history", number: "INV-HISTORY", status: "Sent", statusOverride: "Unpaid" });
    invoice.revisions = Array.from({ length: 8 }, (_, index) => ({ recordedAt: `2026-01-${String(index + 1).padStart(2, "0")}`, snapshot: JSON.stringify({ status: "Sent", statusOverride: "Unpaid", index }) }));
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));

    render(<StudioProvider><InvoicesPage /></StudioProvider>);
    const status = await screen.findByRole("combobox", { name: "Change status for invoice INV-HISTORY" });
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices[0];
      expect(saved.revisions).toHaveLength(5);
    });

    fireEvent.click(status);
    fireEvent.click(await screen.findByRole("option", { name: "Paid" }));
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices[0];
      expect(saved.statusOverride).toBe("Paid");
      expect(saved.revisions).toHaveLength(5);
    });
  });

  it("keeps the invoice status selector synchronized between the invoice list and Workspace", async () => {
    const data = initialData();
    const invoice = createInvoice(data);
    Object.assign(invoice, { id: "invoice-shared-status", number: "INV-SHARED-STATUS", status: "Sent", issuedAt: "2026-01-10T12:00:00.000Z" });
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));

    render(<StudioProvider><InvoicesPage /><Workspace /></StudioProvider>);
    const controls = await screen.findAllByRole("combobox", { name: "Change status for invoice INV-SHARED-STATUS" });
    expect(controls).toHaveLength(2);
    expect(controls[0]).toHaveTextContent("Unpaid");
    expect(controls[1]).toHaveTextContent("Unpaid");

    fireEvent.click(controls[0]!);
    fireEvent.click(await screen.findByRole("option", { name: "Paid" }));
    await waitFor(() => {
      expect(controls[0]).toHaveTextContent("Paid");
      expect(controls[1]).toHaveTextContent("Paid");
    });
    expect(navigateMock).not.toHaveBeenCalled();
    expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices).toHaveLength(1);
  });

  it("saves a draft status change from the Invoice Editor", async () => {
    const data = initialData();
    const invoice = createInvoice(data);
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} editMode /></StudioProvider>);
    await screen.findByLabelText("Invoice name");
    fireEvent.click(screen.getByRole("combobox", { name: "Invoice status" }));
    fireEvent.click(await screen.findByRole("option", { name: "Paid" }));
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices[0];
      expect(saved).toMatchObject({ id: invoice.id, number: invoice.number, status: "Sent", statusOverride: "Paid" });
    }, { timeout: 4000 });
  });

  it("loads and saves an existing issued invoice without changing its identity or other data", async () => {
    const data = initialData();
    const invoice = createInvoice(data);
    invoice.status = "Sent";
    invoice.issuedAt = "2025-03-04T12:00:00.000Z";
    invoice.client = { ...emptyClient, id: "client-edit", company: "Existing client", name: "Existing contact" };
    invoice.items = [{ id: "item-existing", description: "Existing service", detail: "Existing scope", quantity: 2, price: 125 }];
    invoice.notes = "Keep this note";
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));

    render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} editMode /></StudioProvider>);
    const name = await screen.findByLabelText("Invoice name");
    fireEvent.change(name, { target: { value: "Updated existing invoice" } });

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}");
      expect(saved.invoices).toHaveLength(1);
      expect(saved.invoices[0]).toMatchObject({
        id: invoice.id,
        name: "Updated existing invoice",
        number: invoice.number,
        status: "Sent",
        issuedAt: invoice.issuedAt,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        client: { id: "client-edit", company: "Existing client" },
        items: [{ id: "item-existing", description: "Existing service", detail: "Existing scope", quantity: 2, price: 125 }],
        notes: "Keep this note",
      });
    }, { timeout: 4000 });
  });

  it("manually sets invoice status without creating payment records", async () => {
    const data = initialData();
    const invoice = createInvoice(data);
    invoice.status = "Sent";
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} editMode /></StudioProvider>);

    fireEvent.click(await screen.findByRole("combobox", { name: "Invoice status" }));
    fireEvent.click(await screen.findByRole("option", { name: "Paid" }));
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices[0];
      expect(saved.statusOverride).toBe("Paid");
      expect(saved.payments).toEqual([]);
    });
  });

  it("renders invoice detail labels and values with independent typography", () => {
    const data = initialData();
    const invoice = createInvoice(data);
    const meta = invoice.elements.find(element => element.kind === "meta")!;
    meta.textStyles = {
      "meta.number.label": { fontWeight: 400, fontSize: 8 },
      "meta.number.value": { fontWeight: 700, fontSize: 14, color: "#8b2d44" },
    };
    render(<InvoiceDocument invoice={invoice} />);

    const numberLabel = document.querySelector('[data-typography-key="meta.number.label"]') as HTMLElement;
    const numberValue = document.querySelector('[data-typography-key="meta.number.value"]') as HTMLElement;
    expect(numberLabel.style.fontWeight).toBe("400");
    expect(numberLabel.style.fontSize).toBe("8px");
    expect(numberValue.style.fontWeight).toBe("700");
    expect(numberValue.style.fontSize).toBe("14px");
    expect(numberValue.style.color).toBe("rgb(139, 45, 68)");
  });

  it("updates one selected invoice text element without changing its sibling", async () => {
    const data = initialData();
    const invoice = createInvoice(data);
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} /></StudioProvider>);
    await screen.findByLabelText("Invoice name");

    fireEvent.click(screen.getByRole("button", { name: /^Invoice details$/ }));
    fireEvent.click(screen.getByRole("combobox", { name: "Text element" }));
    fireEvent.click(await screen.findByRole("option", { name: "Invoice number · value" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Font weight" }));
    fireEvent.click(await screen.findByRole("option", { name: "Bold" }));

    let numberLabel = document.querySelector(".studio-canvas [data-typography-key='meta.number.label']") as HTMLElement;
    let numberValue = document.querySelector(".studio-canvas [data-typography-key='meta.number.value']") as HTMLElement;
    await waitFor(() => expect(numberValue.style.fontWeight).toBe("700"));
    expect(numberLabel.style.fontWeight).toBe("");

    fireEvent.click(screen.getByRole("combobox", { name: "Text element" }));
    fireEvent.click(await screen.findByRole("option", { name: "Invoice number · label" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Font weight" }));
    fireEvent.click(await screen.findByRole("option", { name: "Regular" }));
    numberLabel = document.querySelector(".studio-canvas [data-typography-key='meta.number.label']") as HTMLElement;
    numberValue = document.querySelector(".studio-canvas [data-typography-key='meta.number.value']") as HTMLElement;
    await waitFor(() => expect(numberLabel.style.fontWeight).toBe("400"));
    expect(numberValue.style.fontWeight).toBe("700");
  });

  it("shows only the selected settings tab and preserves unsaved values while switching", async () => {
    render(<StudioProvider><SettingsPage /></StudioProvider>);
    expect(await screen.findByRole("heading", { name: /Business Settings/ })).toBeInTheDocument();
    expect(screen.queryByText("Account email")).not.toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Business settings sections" })).toBeInTheDocument();
    const businessName = await screen.findByLabelText("Business name");
    fireEvent.change(businessName, { target: { value: "My studio" } });

    fireEvent.click(screen.getByRole("tab", { name: "Tax profile" }));
    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "panel-settings-tax");
    expect(screen.queryByRole("textbox", { name: "Business name" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Legal entity" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Invoice defaults" }));
    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "panel-settings-payment");
    expect(screen.getByRole("textbox", { name: "Bank name" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Legal entity" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Data portability" }));
    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "panel-settings-portability");
    expect(screen.getByRole("button", { name: "Export data" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Business" }));
    expect(screen.getByRole("textbox", { name: "Business name" })).toHaveValue("My studio");
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}");
      expect(saved.business.name).toBe("My studio");
    });
  });

  it("uses one shared create-invoice button with a page-specific label", async () => {
    const workspaceView = render(<StudioProvider><Workspace /></StudioProvider>);
    const workspaceButtons = await screen.findAllByRole("button", { name: "Create New Invoice" });
    expect(workspaceButtons.length).toBeGreaterThan(0);
    workspaceButtons.forEach(button => expect(button).toHaveClass("create-invoice-button"));
    workspaceView.unmount();

    const invoicesView = render(<StudioProvider><InvoicesPage /></StudioProvider>);
    const invoicesButtons = await screen.findAllByRole("button", { name: "Create New Invoice" });
    expect(invoicesButtons.length).toBeGreaterThan(0);
    invoicesButtons.forEach(button => expect(button).toHaveClass("create-invoice-button"));
    invoicesView.unmount();

    render(<StudioProvider><InvoiceStudio invoiceId={undefined} /></StudioProvider>);
    const studioButtons = await screen.findAllByRole("button", { name: "Create Invoice" });
    expect(studioButtons.length).toBeGreaterThan(0);
    studioButtons.forEach(button => expect(button).toHaveClass("create-invoice-button"));
    expect(screen.queryByRole("button", { name: "Create New Invoice" })).not.toBeInTheDocument();
  });
});

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InvoiceStudio } from "@/components/invoice/studio";
import { Workspace } from "@/components/invoice/workspace";
import { InvoicesPage } from "@/components/invoice/pages";
import { supabase } from "@/integrations/supabase/client";
import { createInvoice, emptyClient, initialData, type StudioData } from "@/lib/invoice/model";
import { StudioProvider, useStudio } from "@/lib/invoice/store";

const navigation = vi.hoisted(() => ({
  listeners: new Set<(options: { to: string; search?: { invoice?: string } }) => void>(),
  calls: [] as Array<{ to: string; search?: { invoice?: string } }>,
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: React.ReactNode; [key: string]: unknown }) => <a href={to} {...props}>{children}</a>,
  useNavigate: () => (options: { to: string; search?: { invoice?: string } }) => {
    navigation.calls.push(options);
    navigation.listeners.forEach(listener => listener(options));
  },
}));
vi.mock("@/integrations/supabase/client", async () => import("./mock-supabase"));

function createWorkspaceData(): StudioData {
  const data = initialData();
  const client = { ...emptyClient, id: "saved-customer-id", name: "Saved Customer", company: "Saved Customer", currency: "USD" as const, paymentTerms: 14 };
  data.clients = [client];
  const previousInvoice = createInvoice(data);
  Object.assign(previousInvoice, {
    id: "previous-invoice",
    client,
    status: "Sent",
    currency: "USD",
    items: [{ id: "previous-service", description: "Monthly Maintenance", detail: "Previously saved service scope", quantity: 1, price: 100 }],
  });
  data.invoices = [previousInvoice];
  return data;
}

let currentStore: ReturnType<typeof useStudio> | undefined;
function StoreCapture() {
  currentStore = useStudio();
  return null;
}

function RoutedInvoiceCreation({ entry }: { entry: "workspace" | "invoices" }) {
  const [invoiceId, setInvoiceId] = useState<string>();
  useEffect(() => {
    const onNavigate = (options: { to: string; search?: { invoice?: string } }) => setInvoiceId(options.search?.invoice);
    navigation.listeners.add(onNavigate);
    return () => { navigation.listeners.delete(onNavigate); };
  }, []);
  return <>
    <StoreCapture />
    {invoiceId ? <InvoiceStudio invoiceId={invoiceId} /> : entry === "workspace" ? <Workspace /> : <InvoicesPage />}
  </>;
}

describe("AI proposal to invoice editor handoff", () => {
  beforeEach(() => {
    window.localStorage.clear();
    navigation.listeners.clear();
    navigation.calls = [];
    currentStore = undefined;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it.each(["workspace", "invoices"] as const)("opens a populated editor after proposal approval from the %s page", async entry => {
    const initial = createWorkspaceData();
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(initial));
    vi.spyOn(supabase.auth, "getSession").mockResolvedValue({
      data: { session: { user: { id: "test-user" }, access_token: "test-access-token" } },
    } as Awaited<ReturnType<typeof supabase.auth.getSession>>);

    const proposal = {
      clientId: "saved-customer-id",
      clientMatch: "matched",
      currency: "USD",
      issueDate: null,
      dueDate: null,
      paymentTermsDays: 14,
      requestedTotal: null,
      items: [
        { description: "Generated monthly maintenance", detail: "Routine care and updates", quantity: 2, unitPrice: 125 },
        { description: "Generated security monitoring", detail: "Monthly uptime and security review", quantity: 1, unitPrice: 75 },
      ],
      missingDetails: [],
    };
    const fetchMock = vi.fn(async () => Response.json({ proposal }));
    vi.stubGlobal("fetch", fetchMock);

    render(<StudioProvider><RoutedInvoiceCreation entry={entry} /></StudioProvider>);
    await waitFor(() => expect(currentStore?.ready).toBe(true));

    const createButton = screen.getAllByRole("button", { name: "Create New Invoice" })[0]!;
    fireEvent.click(createButton);
    fireEvent.click(await screen.findByRole("button", { name: /Local bank account/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Describe with AI/ }));
    fireEvent.click(screen.getByRole("button", { name: /Monthly Maintenance Invoice, Dorrington Media/ }));
    await screen.findByRole("heading", { name: "Review invoice proposal" });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Approve and open draft" })); });

    await waitFor(() => expect(navigation.calls).toHaveLength(1));
    expect(navigation.calls[0]).toMatchObject({ to: "/studio", search: { invoice: expect.any(String) } });
    const invoiceId = navigation.calls[0]!.search!.invoice!;
    await screen.findByRole("combobox", { name: "Client" });
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Client" })).toHaveTextContent("Saved Customer"));

    const created = currentStore!.data.invoices.find(invoice => invoice.id === invoiceId)!;
    expect(created.client?.id).toBe("saved-customer-id");
    expect(created.items.map(({ description, detail, quantity, price }) => ({ description, detail, quantity, price }))).toEqual([
      { description: "Generated monthly maintenance", detail: "Routine care and updates", quantity: 2, price: 125 },
      { description: "Generated security monitoring", detail: "Monthly uptime and security review", quantity: 1, price: 75 },
    ]);

    const itemEditors = document.querySelectorAll("details.studio-item-disclosure");
    expect(itemEditors).toHaveLength(2);
    expect(within(itemEditors[0]!).getByRole("textbox", { name: "Description" })).toHaveValue("Generated monthly maintenance");
    expect(within(itemEditors[0]!).getByRole("spinbutton", { name: "Quantity" })).toHaveValue(2);
    expect(within(itemEditors[0]!).getByRole("spinbutton", { name: "Unit price" })).toHaveValue(125);

    fireEvent.click(within(itemEditors[1]!).getByText("Item 2").closest("summary")!);
    expect(within(itemEditors[1]!).getByRole("textbox", { name: "Description" })).toHaveValue("Generated security monitoring");
    expect(within(itemEditors[1]!).getByRole("spinbutton", { name: "Quantity" })).toHaveValue(1);
    expect(within(itemEditors[1]!).getByRole("spinbutton", { name: "Unit price" })).toHaveValue(75);

    const request = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(request).toMatchObject({ mode: "invoice-draft", quickPromptId: "dorrington-maintenance" });
  });
});

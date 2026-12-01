import { createElement, useEffect, useRef, type ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClientsPage, InvoicesPage, SettingsPage } from "@/components/invoice/pages";
import { InvoiceStudio } from "@/components/invoice/studio";
import { StudioProvider, useStudio } from "@/lib/invoice/store";
import { createInvoice, emptyClient, initialData } from "@/lib/invoice/model";
import { InvoiceDocument } from "@/components/invoice/document";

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

describe("invoice management links", () => {
  beforeEach(() => {
    window.localStorage.clear();
    navigateMock.mockClear();
    Element.prototype.scrollIntoView = vi.fn();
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

  it("opens an existing client from its list row for editing", async () => {
    const data = initialData();
    data.clients = [{ ...emptyClient, id: "client-row", name: "Ari", company: "Acme" }];
    window.localStorage.setItem("personal-invoice-studio.v1", JSON.stringify(data));
    render(<StudioProvider><ClientsPage /></StudioProvider>);

    const openLink = await screen.findByRole("link", { name: "Open Acme for editing" });
    expect(openLink.getAttribute("href")).toBe("/clients/client-row/edit");
    fireEvent.click(openLink.closest("tr")!.children[1]!);
    expect(navigateMock).toHaveBeenCalledWith({ to: "/clients/$clientId/edit", params: { clientId: "client-row" } });

    fireEvent.keyDown(await screen.findByRole("button", { name: "Actions for client Acme" }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
    expect(navigateMock).toHaveBeenLastCalledWith({ to: "/clients/$clientId/edit", params: { clientId: "client-row" } });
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
    window.localStorage.setItem("personal-invoice-studio.v1", JSON.stringify(data));

    render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} editMode /></StudioProvider>);
    const name = await screen.findByLabelText("Invoice name");
    fireEvent.change(name, { target: { value: "Updated existing invoice" } });

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "{}");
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
    window.localStorage.setItem("personal-invoice-studio.v1", JSON.stringify(data));
    render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} editMode /></StudioProvider>);

    fireEvent.click(await screen.findByRole("combobox", { name: "Invoice status" }));
    fireEvent.click(await screen.findByRole("option", { name: "Paid" }));
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "{}").invoices[0];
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
    window.localStorage.setItem("personal-invoice-studio.v1", JSON.stringify(data));
    render(<StudioProvider><InvoiceStudio invoiceId={invoice.id} /></StudioProvider>);
    await screen.findByLabelText("Invoice name");

    fireEvent.click(screen.getByRole("button", { name: "Invoice details", exact: true }));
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
    expect(screen.getByRole("heading", { name: /Business Settings/ })).toBeInTheDocument();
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
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "{}");
      expect(saved.business.name).toBe("My studio");
    });
  });
});

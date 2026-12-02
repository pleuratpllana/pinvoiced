import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ClientEditPage } from "@/components/invoice/client-edit-page";
import { StudioProvider } from "@/lib/invoice/store";
import { createInvoice, initialData } from "@/lib/invoice/model";

vi.mock("@/integrations/supabase/client", async () => import("./mock-supabase"));

const { navigate, prepareLogoImage } = vi.hoisted(() => ({ navigate: vi.fn(), prepareLogoImage: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  useNavigate: () => navigate,
}));
vi.mock("@/lib/invoice/logo-image", async importOriginal => ({
  ...(await importOriginal<typeof import("@/lib/invoice/logo-image")>()),
  prepareLogoImage,
}));

describe("ClientEditPage", () => {
  beforeEach(() => {
    navigate.mockReset();
    prepareLogoImage.mockReset();
    window.localStorage.clear();
  });

  it("saves edited client details and returns to the client list", async () => {
    const data = initialData();
    data.clients = [{ id: "client-1", name: "Ari", company: "Acme", website: "", email: "ari@example.test", phone: "", address: "Pristina", country: "Kosovo", type: "Business", taxId: "", currency: "EUR", paymentTerms: 14, notes: "" }];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    const { unmount } = render(<StudioProvider><ClientEditPage clientId="client-1" /></StudioProvider>);
    const company = await screen.findByDisplayValue("Acme");
    fireEvent.change(company, { target: { value: "Acme Design" } });
    fireEvent.click(screen.getByRole("button", { name: "Save client" }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/clients" }));
    const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "null") as typeof data;
    expect(saved.clients[0]?.company).toBe("Acme Design");
    unmount();
    render(<StudioProvider><ClientEditPage clientId="client-1" /></StudioProvider>);
    expect(await screen.findByDisplayValue("Acme Design")).toBeInTheDocument();
  });

  it("creates a client with the same full-page form and persists it", async () => {
    const data = initialData();
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><ClientEditPage /></StudioProvider>);

    expect(await screen.findByRole("heading", { name: /New client/ })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveClass("client-edit-page");
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Rina Example" } });
    fireEvent.change(screen.getByLabelText("Billing address"), { target: { value: "1 Main Street" } });
    fireEvent.click(screen.getByRole("button", { name: "Create client" }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/clients" }));
    const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "null") as typeof data;
    expect(saved.clients).toHaveLength(1);
    expect(saved.clients[0]).toMatchObject({ name: "Rina Example", address: "1 Main Street", country: "Kosovo" });
  });

  it("prefills a new client from a file and keeps the existing review and save flow", async () => {
    const data = initialData();
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><ClientEditPage /></StudioProvider>);
    await screen.findByRole("heading", { name: /New client/ });

    const file = new File(["Name,Company,Email,Address\nRina Example,Acme,rina@example.test,1 Main Street"], "client.csv", { type: "text/csv" });
    fireEvent.change(screen.getByLabelText("Import client details from file"), { target: { files: [file] } });
    expect(await screen.findByDisplayValue("Rina Example")).toBeInTheDocument();
    expect(screen.getByLabelText("Company name")).toHaveValue("Acme");
    expect(screen.getByLabelText("Email")).toHaveValue("rina@example.test");
    expect(screen.getByLabelText("Billing address")).toHaveValue("1 Main Street");
    expect(screen.getByLabelText("Phone")).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent(/4 fields filled/i);

    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "+1 555 0100" } });
    fireEvent.click(screen.getByRole("button", { name: "Create client" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/clients" }));
    const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "null") as typeof data;
    expect(saved.clients[0]).toMatchObject({ name: "Rina Example", company: "Acme", email: "rina@example.test", address: "1 Main Street", phone: "+1 555 0100" });
  });

  it("uploads one client logo and stores it only when the client is saved", async () => {
    const data = initialData();
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    prepareLogoImage.mockResolvedValue("data:image/webp;base64,AA==");
    render(<StudioProvider><ClientEditPage /></StudioProvider>);
    await screen.findByRole("heading", { name: /New client/ });

    const file = new File(["image"], "company.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Upload client logo"), { target: { files: [file] } });
    expect(await screen.findByRole("img", { name: "Client logo preview" })).toHaveAttribute("src", "data:image/webp;base64,AA==");
    expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "null").clients).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Rina Example" } });
    fireEvent.change(screen.getByLabelText("Billing address"), { target: { value: "1 Main Street" } });
    fireEvent.click(screen.getByRole("button", { name: "Create client" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/clients" }));
    const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "null");
    expect(saved.clients[0].logo).toBe("data:image/webp;base64,AA==");
    expect(saved.imageAssets).toBeUndefined();
  });

  it("migrates one legacy client image into a logo and removes image-library data", async () => {
    const data = initialData();
    const image = { id: "image-1", name: "reference.webp" };
    const asset = { dataUrl: "data:image/webp;base64,AA==", width: 320, height: 240 };
    const client = { id: "client-1", name: "Ari", company: "Acme", website: "", email: "ari@example.test", phone: "", address: "Pristina", country: "Kosovo", type: "Business" as const, taxId: "", currency: "EUR" as const, paymentTerms: 14, notes: "", images: [image] };
    const invoice = createInvoice(data);
    invoice.client = { ...client };
    data.clients = [client as (typeof data.clients)[number]];
    data.invoices = [invoice];
    (data as typeof data & { imageAssets: Record<string, typeof asset> }).imageAssets = { [image.id]: asset };
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    render(<StudioProvider><ClientEditPage clientId="client-1" /></StudioProvider>);

    expect(await screen.findByRole("img", { name: "Client logo preview" })).toHaveAttribute("src", asset.dataUrl);
    fireEvent.click(screen.getByRole("button", { name: "Save client" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/clients" }));
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "null");
      expect(saved.clients[0]?.logo).toBe(asset.dataUrl);
      expect(saved.clients[0]?.images).toBeUndefined();
      expect(saved.imageAssets).toBeUndefined();
      expect(saved.invoices[0]?.client?.logo).toBe(asset.dataUrl);
      expect(saved.invoices[0]?.items[0]?.images).toBeUndefined();
    });
  });
});

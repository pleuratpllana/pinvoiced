import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ClientEditPage } from "@/components/invoice/client-edit-page";
import { StudioProvider } from "@/lib/invoice/store";
import { createInvoice, initialData } from "@/lib/invoice/model";

const { navigate, prepareClientImage } = vi.hoisted(() => ({ navigate: vi.fn(), prepareClientImage: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  useNavigate: () => navigate,
}));
vi.mock("@/lib/invoice/client-images", async importOriginal => ({
  ...(await importOriginal<typeof import("@/lib/invoice/client-images")>()),
  prepareClientImage,
}));

describe("ClientEditPage", () => {
  beforeEach(() => {
    navigate.mockReset();
    prepareClientImage.mockReset();
    window.localStorage.clear();
  });

  it("saves edited client details and returns to the client list", async () => {
    const data = initialData();
    data.clients = [{ id: "client-1", name: "Ari", company: "Acme", website: "", email: "ari@example.test", phone: "", address: "Pristina", country: "Kosovo", type: "Business", taxId: "", currency: "EUR", paymentTerms: 14, notes: "" }];
    window.localStorage.setItem("personal-invoice-studio.v1", JSON.stringify(data));
    const { unmount } = render(<StudioProvider><ClientEditPage clientId="client-1" /></StudioProvider>);
    const company = await screen.findByDisplayValue("Acme");
    fireEvent.change(company, { target: { value: "Acme Design" } });
    fireEvent.click(screen.getByRole("button", { name: "Save client" }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/clients" }));
    const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "null") as typeof data;
    expect(saved.clients[0]?.company).toBe("Acme Design");
    unmount();
    render(<StudioProvider><ClientEditPage clientId="client-1" /></StudioProvider>);
    expect(await screen.findByDisplayValue("Acme Design")).toBeInTheDocument();
  });

  it("creates a client with the same full-page form and persists it", async () => {
    const data = initialData();
    window.localStorage.setItem("personal-invoice-studio.v1", JSON.stringify(data));
    render(<StudioProvider><ClientEditPage /></StudioProvider>);

    expect(await screen.findByRole("heading", { name: /New client/ })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveClass("client-edit-page");
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Rina Example" } });
    fireEvent.change(screen.getByLabelText("Billing address"), { target: { value: "1 Main Street" } });
    fireEvent.click(screen.getByRole("button", { name: "Create client" }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/clients" }));
    const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "null") as typeof data;
    expect(saved.clients).toHaveLength(1);
    expect(saved.clients[0]).toMatchObject({ name: "Rina Example", address: "1 Main Street", country: "Kosovo" });
  });

  it("adds a validated image to the client library before explicit save", async () => {
    const data = initialData();
    window.localStorage.setItem("personal-invoice-studio.v1", JSON.stringify(data));
    prepareClientImage.mockResolvedValue({ id: "asset-1", name: "product.png", asset: { dataUrl: "data:image/webp;base64,AA==", width: 320, height: 240 } });
    render(<StudioProvider><ClientEditPage /></StudioProvider>);
    await screen.findByRole("heading", { name: /New client/ });

    const file = new File(["image"], "product.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Upload client images"), { target: { files: [file] } });
    expect(await screen.findByText("product.png")).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "null").clients).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Rina Example" } });
    fireEvent.change(screen.getByLabelText("Billing address"), { target: { value: "1 Main Street" } });
    fireEvent.click(screen.getByRole("button", { name: "Create client" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/clients" }));
    const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "null");
    expect(saved.clients[0].images).toEqual([{ id: "asset-1", name: "product.png" }]);
    expect(saved.imageAssets["asset-1"]).toEqual({ dataUrl: "data:image/webp;base64,AA==", width: 320, height: 240 });
  });

  it("saves client images once and preserves invoice image references when a client image is removed", async () => {
    const data = initialData();
    const image = { id: "image-1", name: "reference.webp" };
    const asset = { dataUrl: "data:image/webp;base64,AA==", width: 320, height: 240 };
    const client = { id: "client-1", name: "Ari", company: "Acme", website: "", email: "ari@example.test", phone: "", address: "Pristina", country: "Kosovo", type: "Business" as const, taxId: "", currency: "EUR" as const, paymentTerms: 14, notes: "", images: [image] };
    const invoice = createInvoice(data);
    invoice.client = { ...client, images: [] };
    invoice.items[0]!.images = [image];
    data.clients = [client];
    data.invoices = [invoice];
    data.imageAssets = { [image.id]: asset };
    window.localStorage.setItem("personal-invoice-studio.v1", JSON.stringify(data));
    render(<StudioProvider><ClientEditPage clientId="client-1" /></StudioProvider>);

    await screen.findByDisplayValue("Acme");
    fireEvent.click(screen.getByRole("button", { name: "Remove reference.webp" }));
    fireEvent.click(screen.getByRole("button", { name: "Save client" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/clients" }));

    const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "null") as typeof data;
    expect(saved.clients[0]?.images).toEqual([]);
    expect(saved.invoices[0]?.items[0]?.images).toEqual([image]);
    expect(saved.imageAssets?.[image.id]).toEqual(asset);
  });
});

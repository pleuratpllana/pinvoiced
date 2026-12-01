import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ClientEditPage } from "@/components/invoice/client-edit-page";
import { StudioProvider } from "@/lib/invoice/store";
import { initialData } from "@/lib/invoice/model";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  useNavigate: () => navigate,
}));

describe("ClientEditPage", () => {
  beforeEach(() => {
    navigate.mockReset();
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
});

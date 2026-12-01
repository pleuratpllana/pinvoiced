import { createElement, useEffect, useRef, type ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InvoicesPage } from "@/components/invoice/pages";
import { StudioProvider, useStudio } from "@/lib/invoice/store";

vi.mock("@tanstack/react-router", async importOriginal => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    Link: ({ to, params, children, ...props }: {
      to: string;
      params?: { invoiceId?: string };
      children: ReactNode;
      [key: string]: unknown;
    }) => createElement("a", {
      ...props,
      href: to.replace("$invoiceId", params?.invoiceId ?? ""),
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
  it("opens each invoice directly in its editor from the invoice number or name", async () => {
    window.localStorage.clear();
    render(<StudioProvider><SeedInvoice /><InvoicesPage /></StudioProvider>);

    const openLink = await screen.findByRole("link", { name: /Open invoice .* for editing/ });
    expect(openLink.getAttribute("href")).toMatch(/^\/invoices\/[^/]+\/edit$/);
    expect(openLink).toHaveTextContent(/INV-/);
  });
});

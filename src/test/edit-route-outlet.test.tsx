import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const routeState = vi.hoisted(() => ({ pathname: "" }));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => options,
  Outlet: () => <div>Nested editor outlet</div>,
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) =>
    select({ location: { pathname: routeState.pathname } }),
}));

vi.mock("@/components/invoice/pages", () => ({
  ClientsPage: () => <div>Clients list</div>,
  InvoicesPage: () => <div>Invoices list</div>,
}));

import { ClientsRoute } from "@/routes/clients";
import { InvoicesRoute } from "@/routes/invoices";

describe("client and invoice route outlets", () => {
  beforeEach(() => {
    routeState.pathname = "";
  });

  it("renders the client list at its index path and the editor outlet for child paths", () => {
    routeState.pathname = "/clients";
    const { rerender } = render(<ClientsRoute />);
    expect(screen.getByText("Clients list")).toBeInTheDocument();

    routeState.pathname = "/clients/client-1/edit";
    rerender(<ClientsRoute />);
    expect(screen.getByText("Nested editor outlet")).toBeInTheDocument();
    expect(screen.queryByText("Clients list")).not.toBeInTheDocument();
  });

  it("renders the invoice list at its index path and the editor outlet for child paths", () => {
    routeState.pathname = "/invoices";
    const { rerender } = render(<InvoicesRoute />);
    expect(screen.getByText("Invoices list")).toBeInTheDocument();

    routeState.pathname = "/invoices/invoice-1/edit";
    rerender(<InvoicesRoute />);
    expect(screen.getByText("Nested editor outlet")).toBeInTheDocument();
    expect(screen.queryByText("Invoices list")).not.toBeInTheDocument();
  });
});

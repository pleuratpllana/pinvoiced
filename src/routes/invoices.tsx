import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { InvoicesPage } from "@/components/invoice/pages";

export function InvoicesRoute() {
  const pathname = useRouterState({ select: state => state.location.pathname.replace(/\/$/, "") });
  return pathname === "/invoices" ? <InvoicesPage /> : <Outlet />;
}

export const Route = createFileRoute("/invoices")({ component: InvoicesRoute });

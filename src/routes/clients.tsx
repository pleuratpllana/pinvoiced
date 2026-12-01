import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { ClientsPage } from "@/components/invoice/pages";

export function ClientsRoute() {
  const pathname = useRouterState({ select: state => state.location.pathname.replace(/\/$/, "") });
  return pathname === "/clients" ? <ClientsPage /> : <Outlet />;
}

export const Route = createFileRoute("/clients")({ component: ClientsRoute });

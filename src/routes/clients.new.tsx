import { createFileRoute } from "@tanstack/react-router";
import { ClientEditPage } from "@/components/invoice/client-edit-page";

export const Route = createFileRoute("/clients/new")({
  component: () => <ClientEditPage />,
});

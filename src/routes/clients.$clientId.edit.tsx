import { createFileRoute } from "@tanstack/react-router";
import { ClientEditPage } from "@/components/invoice/client-edit-page";

export const Route = createFileRoute("/clients/$clientId/edit")({
  component: ClientEditRoute,
});

function ClientEditRoute() {
  const { clientId } = Route.useParams();
  return <ClientEditPage clientId={clientId} />;
}

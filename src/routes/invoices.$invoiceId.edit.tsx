import { createFileRoute } from "@tanstack/react-router";
import { InvoiceStudio } from "@/components/invoice/studio";

export const Route = createFileRoute("/invoices/$invoiceId/edit")({
  component: InvoiceEditRoute,
});

function InvoiceEditRoute() {
  const { invoiceId } = Route.useParams();
  return <InvoiceStudio invoiceId={invoiceId} editMode />;
}

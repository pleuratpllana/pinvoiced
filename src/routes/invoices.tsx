import { createFileRoute } from "@tanstack/react-router";
import { InvoicesPage } from "@/components/invoice/pages";
export const Route = createFileRoute("/invoices")({ component: InvoicesPage });

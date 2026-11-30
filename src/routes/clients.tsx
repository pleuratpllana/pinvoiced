import { createFileRoute } from "@tanstack/react-router";
import { ClientsPage } from "@/components/invoice/pages";
export const Route = createFileRoute("/clients")({ component: ClientsPage });

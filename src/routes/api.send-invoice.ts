import { createFileRoute } from "@tanstack/react-router";
import { sendInvoiceRequest } from "@/lib/invoice/send-invoice.server";

export const Route = createFileRoute("/api/send-invoice")({
  server: {
    handlers: {
      POST: async ({ request }) => sendInvoiceRequest(request),
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import { runInvoiceAiAssist } from "@/lib/ai/assist.server";

export const Route = createFileRoute("/api/ai-assist")({
  server: {
    handlers: {
      POST: async ({ request }) => runInvoiceAiAssist(request),
    },
  },
});

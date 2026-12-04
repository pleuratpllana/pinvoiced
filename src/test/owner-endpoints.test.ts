import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ claims: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getClaims: auth.claims } }),
}));

import { runInvoiceAiAssist } from "@/lib/ai/assist.server";
import { DORRINGTON_MAINTENANCE_ITEMS } from "@/lib/ai/quick-prompts";
import { sendInvoiceRequest } from "@/lib/invoice/send-invoice.server";

const OWNER_ID = "30154964-9fa3-49c7-ab8f-e2a0fc6f3862";
const OTHER_ID = "other-user-id";

function authRequest(path: string, userId?: string) {
  return new Request(`https://invoicely.example${path}`, {
    method: "POST",
    headers: {
      Origin: "https://invoicely.example",
      ...(userId ? { Authorization: "Bearer header.payload.signature" } : {}),
    },
  });
}

describe("owner authorization for service endpoints", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://supabase.example");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-publishable-key");
    vi.stubEnv("INVOICE_OWNER_USER_ID", OWNER_ID);
    auth.claims.mockReset();
    auth.claims.mockImplementation(async () => ({ data: { claims: { sub: OWNER_ID } }, error: null }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([
    ["AI", (request: Request) => runInvoiceAiAssist(request)],
    ["email", (request: Request) => sendInvoiceRequest(request)],
  ])("requires a valid session for the %s endpoint", async (_name, handle) => {
    const response = await handle(authRequest("/api/service"));
    expect(response.status).toBe(401);
  });

  it.each([
    ["AI", (request: Request) => runInvoiceAiAssist(request)],
    ["email", (request: Request) => sendInvoiceRequest(request)],
  ])("rejects a valid non-owner session on the %s endpoint", async (_name, handle) => {
    auth.claims.mockResolvedValue({ data: { claims: { sub: OTHER_ID } }, error: null });
    const response = await handle(authRequest("/api/service", OTHER_ID));
    expect(response.status).toBe(403);
  });

  it("fails closed when the owner allowlist is not configured", async () => {
    vi.stubEnv("INVOICE_OWNER_USER_ID", "");
    const response = await runInvoiceAiAssist(authRequest("/api/ai-assist", OWNER_ID));
    expect(response.status).toBe(503);
  });

  it("allows the owner to continue through AI assistance", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    const output = JSON.stringify({ subject: "Invoice INV-1", message: "Please find your invoice attached." });
    const providerFetch = vi.fn(async () => Response.json({
      output: [{ type: "message", content: [{ type: "output_text", text: output }] }],
    }));
    vi.stubGlobal("fetch", providerFetch);

    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: {
        Origin: "https://invoicely.example",
        Authorization: "Bearer header.payload.signature",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        mode: "email-writing",
        invoice: { number: "INV-1", clientName: "Client", businessName: "Studio", currency: "EUR", total: "€100", dueDate: "2026-12-30" },
      }),
    });

    const response = await runInvoiceAiAssist(request);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(providerFetch).toHaveBeenCalledOnce();
  });

  it("accepts a Treehill Partners invoice proposal when the model's client label disagrees with its safe client ID", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    const proposal = {
      clientId: "treehill-client",
      clientMatch: "not_found",
      currency: null,
      issueDate: null,
      dueDate: null,
      paymentTermsDays: null,
      requestedTotal: null,
      items: [{ description: "Services for Treehill Partners", detail: "", quantity: 1, unitPrice: 45 }],
      missingDetails: [],
    };
    const providerFetch = vi.fn(async () => Response.json({
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(proposal) }] }],
    }));
    vi.stubGlobal("fetch", providerFetch);
    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: {
        Origin: "https://invoicely.example",
        Authorization: "Bearer header.payload.signature",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        mode: "invoice-draft",
        description: "Create an invoice for Treehill Partners. Price 45",
        clients: [{ id: "treehill-client", name: "Treehill Partners", company: "", currency: "EUR" }],
      }),
    });

    const response = await runInvoiceAiAssist(request);
    const result = await response.json() as { proposal: { clientId: string | null; clientMatch: string; items: { unitPrice: number | null }[] } };
    expect(response.status).toBe(200);
    expect(result.proposal).toMatchObject({ clientId: null, clientMatch: "not_found", items: [{ unitPrice: 45 }] });
    expect(providerFetch).toHaveBeenCalledOnce();
  });

  it("builds the Dorrington quick prompt from the exact saved client and stated defaults without model drift", async () => {
    const providerFetch = vi.fn();
    vi.stubGlobal("fetch", providerFetch);
    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: {
        Origin: "https://invoicely.example",
        Authorization: "Bearer header.payload.signature",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        mode: "invoice-draft",
        quickPromptId: "dorrington-maintenance",
        description: "Invoice date: 2026-12-04.",
        clients: [
          { id: "saved-dorrington", name: "Dorrington Media", company: "Dorrington Media", currency: "USD" },
          { id: "similar-client", name: "Dorrington Media Design", company: "", currency: "EUR" },
        ],
      }),
    });

    const response = await runInvoiceAiAssist(request);
    const result = await response.json() as { proposal: Record<string, unknown> };
    expect(response.status).toBe(200);
    expect(result.proposal).toMatchObject({
      clientId: "saved-dorrington",
      clientMatch: "matched",
      currency: "USD",
      issueDate: "2026-12-04",
      dueDate: "2026-12-11",
      paymentTermsDays: 7,
      requestedTotal: null,
      items: DORRINGTON_MAINTENANCE_ITEMS,
      missingDetails: [],
    });
    expect(providerFetch).not.toHaveBeenCalled();
  });

  it("allows the owner to continue through Brevo email sending", async () => {
    vi.stubEnv("BREVO_API_KEY", "test-brevo-key");
    vi.stubEnv("BREVO_SENDER_EMAIL", "sender@example.test");
    vi.stubEnv("BREVO_SENDER_NAME", "Invoice Studio");
    const providerFetch = vi.fn(async () => Response.json({ messageId: "test-message-id" }, { status: 201 }));
    vi.stubGlobal("fetch", providerFetch);

    const form = new FormData();
    form.set("recipient", "client@example.test");
    form.set("subject", "Invoice INV-1");
    form.set("message", "Please find the invoice attached.");
    const attachment = new File(["%PDF-1.4\n%%EOF"], "invoice.pdf", { type: "application/pdf" });
    Object.defineProperty(attachment, "arrayBuffer", {
      value: async () => new TextEncoder().encode("%PDF-1.4\n%%EOF").buffer,
    });
    form.set("attachment", attachment);
    const request = new Request("https://invoicely.example/api/send-invoice", {
      method: "POST",
      headers: { Origin: "https://invoicely.example", Authorization: "Bearer header.payload.signature" },
    });
    Object.defineProperty(request, "formData", { value: async () => form });

    const response = await sendInvoiceRequest(request);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(providerFetch).toHaveBeenCalledOnce();
  });
});

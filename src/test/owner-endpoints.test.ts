import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ claims: vi.fn() }));
const database = vi.hoisted(() => ({ snapshot: null as unknown }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { getClaims: auth.claims },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: database.snapshot ? { data: database.snapshot } : null, error: null }) }) }) }),
  }),
}));

import { runInvoiceAiAssist } from "@/lib/ai/assist.server";
import type { InvoiceDraftProposal } from "@/lib/ai/assist-types";
import { QUICK_PROMPTS } from "@/lib/ai/quick-prompts";
import { createInvoice, emptyClient, initialData } from "@/lib/invoice/model";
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
    database.snapshot = initialData();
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
    const studio = initialData();
    studio.clients = [{ ...emptyClient, id: "treehill-client", name: "Treehill Partners", currency: "EUR" }];
    database.snapshot = studio;
    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: {
        Origin: "https://invoicely.example",
        Authorization: "Bearer header.payload.signature",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        mode: "invoice-draft",
        selectedClientId: "treehill-client",
        description: "Create an invoice for Treehill Partners. Price 45",
        clients: [{ id: "treehill-client", name: "Treehill Partners", company: "", currency: "EUR" }],
      }),
    });

    const response = await runInvoiceAiAssist(request);
    const result = await response.json() as { proposal: { clientId: string | null; clientMatch: string; items: { unitPrice: number | null }[] } };
    expect(response.status).toBe(200);
    expect(result.proposal).toMatchObject({ clientId: "treehill-client", clientMatch: "matched", currency: "EUR", items: [{ unitPrice: 45 }] });
    expect(providerFetch).toHaveBeenCalledOnce();
  });

  it("resolves the Treehill quick prompt to its saved ID and uses its own sent invoice line", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    const studio = initialData();
    const client = { ...emptyClient, id: "treehill-saved-id", name: "Treehill Partners", currency: "EUR" as const, paymentTerms: 21 };
    studio.clients = [client];
    const prior = createInvoice(studio);
    Object.assign(prior, { id: "treehill-prior", client, currency: "EUR", status: "Sent", items: [{ id: "treehill-service", description: "Monthly advisory", detail: "Monthly reporting and review", quantity: 3, price: 250 }] });
    studio.invoices = [prior];
    database.snapshot = studio;
    const proposal = {
      clientId: client.id, clientMatch: "matched", currency: "EUR", issueDate: null, dueDate: null, paymentTermsDays: null,
      requestedTotal: null, items: [{ description: "Generated monthly advisory", detail: "Generated from saved scope", quantity: 99, unitPrice: 999 }], missingDetails: [],
    };
    const providerFetch = vi.fn(async () => Response.json({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(proposal) }] }] }));
    vi.stubGlobal("fetch", providerFetch);
    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: { Origin: "https://invoicely.example", Authorization: "Bearer header.payload.signature", "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "invoice-draft", quickPromptId: "treehill-monthly", description: QUICK_PROMPTS[1].prompt }),
    });
    const response = await runInvoiceAiAssist(request);
    const result = await response.json() as { proposal: InvoiceDraftProposal };
    expect(response.status).toBe(200);
    expect(result.proposal).toMatchObject({
      clientId: client.id, clientMatch: "matched", currency: "EUR", paymentTermsDays: 21,
      items: [{ description: "Generated monthly advisory", quantity: 3, unitPrice: 250 }],
    });
    expect(providerFetch).toHaveBeenCalledOnce();
  });

  it("keeps the existing-client prompt and requires an actual saved client before generating", async () => {
    const studio = initialData();
    studio.clients = [{ ...emptyClient, id: "existing-client-id", name: "Saved Client" }];
    database.snapshot = studio;
    const providerFetch = vi.fn();
    vi.stubGlobal("fetch", providerFetch);
    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: { Origin: "https://invoicely.example", Authorization: "Bearer header.payload.signature", "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "invoice-draft", quickPromptId: "existing-client", selectedClientId: "existing-client-id", description: QUICK_PROMPTS[2].prompt }),
    });
    const response = await runInvoiceAiAssist(request);
    const result = await response.json() as { proposal: InvoiceDraftProposal };
    expect(response.status).toBe(200);
    expect(result.proposal).toMatchObject({ clientId: "existing-client-id", clientMatch: "matched", items: [], missingDetails: [expect.stringContaining("No saved invoice line items")] });
    expect(providerFetch).not.toHaveBeenCalled();
  });

  it("generates a line item description using an authorized client and saved service history", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    const studio = initialData();
    const client = { ...emptyClient, id: "client-description", name: "Saved Client", currency: "EUR" as const };
    studio.clients = [client];
    const prior = createInvoice(studio);
    Object.assign(prior, { id: "prior-service", client, status: "Sent", items: [{ id: "prior-line", description: "Monthly support", detail: "Routine updates", quantity: 1, price: 80 }] });
    studio.invoices = [prior];
    database.snapshot = studio;
    const providerFetch = vi.fn(async () => Response.json({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ description: "Professional monthly support and routine updates." }) }] }] }));
    vi.stubGlobal("fetch", providerFetch);
    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: { Origin: "https://invoicely.example", Authorization: "Bearer header.payload.signature", "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "line-item-description", clientId: client.id, invoiceId: "current-invoice", itemId: "current-line", description: "Monthly support", detail: "Routine updates" }),
    });

    const response = await runInvoiceAiAssist(request);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ itemId: "current-line", description: "Professional monthly support and routine updates." });
    const payload = JSON.parse(String(providerFetch.mock.calls[0]?.[0] && (providerFetch.mock.calls[0]?.[1] as RequestInit).body)) as { input: Array<{ content: Array<{ text: string }> }> };
    expect(payload.input[1]?.content[0]?.text).toContain("Saved Client");
    expect(payload.input[1]?.content[0]?.text).toContain("Routine updates");
  });

  it("rejects a line item request for a client outside the authenticated workspace", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    const providerFetch = vi.fn();
    vi.stubGlobal("fetch", providerFetch);
    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: { Origin: "https://invoicely.example", Authorization: "Bearer header.payload.signature", "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "line-item-description", clientId: "foreign-client", invoiceId: "current-invoice", itemId: "item-1", description: "Consulting", detail: "Advisory work" }),
    });
    const response = await runInvoiceAiAssist(request);
    expect(response.status).toBe(404);
    expect(providerFetch).not.toHaveBeenCalled();
  });

  it("reports quota errors distinctly without logging provider response bodies", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    const providerFetch = vi.fn(async () => Response.json({ error: { code: "insufficient_quota", message: "sensitive provider details" } }, { status: 429 }));
    vi.stubGlobal("fetch", providerFetch);
    const spy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const studio = initialData();
    studio.clients = [{ ...emptyClient, id: "treehill", name: "Treehill Partners" }];
    database.snapshot = studio;
    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: { Origin: "https://invoicely.example", Authorization: "Bearer header.payload.signature", "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "invoice-draft", selectedClientId: "treehill", description: "Create an invoice for support service with fee 45" }),
    });
    const response = await runInvoiceAiAssist(request);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: expect.stringContaining("quota") });
    expect(JSON.stringify(spy.mock.calls)).not.toContain("sensitive provider details");
    spy.mockRestore();
  });

  it("returns rate limit failures as retryable provider responses", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    const providerFetch = vi.fn(async () => Response.json({ error: { code: "rate_limit_exceeded" } }, { status: 429 }));
    vi.stubGlobal("fetch", providerFetch);
    const studio = initialData();
    studio.clients = [{ ...emptyClient, id: "treehill-rate", name: "Treehill Partners" }];
    database.snapshot = studio;
    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: { Origin: "https://invoicely.example", Authorization: "Bearer header.payload.signature", "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "invoice-draft", selectedClientId: "treehill-rate", description: "Prepare consulting work and fee 45" }),
    });
    const response = await runInvoiceAiAssist(request);
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ error: expect.stringContaining("rate limited") });
  });

  it("retrieves exact saved Dorrington maintenance items and asks OpenAI to write their descriptions", async () => {
    const generated = {
      clientId: "saved-dorrington", clientMatch: "matched", currency: "USD", issueDate: null, dueDate: null, paymentTermsDays: null,
      requestedTotal: null,
      items: [
        { description: "Generated monthly website support", detail: "Generated scope based on the saved item", quantity: 99, unitPrice: 999 },
        { description: "Generated portfolio maintenance", detail: "Generated scope based on the saved item", quantity: 99, unitPrice: 999 },
      ],
      missingDetails: [],
    };
    const providerFetch = vi.fn(async () => Response.json({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(generated) }] }] }));
    vi.stubGlobal("fetch", providerFetch);
    const studio = initialData();
    const client = { ...emptyClient, id: "saved-dorrington", name: "Dorrington Media", company: "Dorrington Media", currency: "USD" as const };
    studio.clients = [client];
    const prior = createInvoice(studio);
    Object.assign(prior, { id: "saved-invoice", client, currency: "USD", status: "Sent", updatedAt: "2026-10-01T00:00:00.000Z", items: [
      { id: "service-one", description: "Website maintenance A", detail: "Saved WordPress updates", quantity: 1, price: 100 },
      { id: "service-two", description: "Website maintenance B", detail: "Saved security monitoring", quantity: 1, price: 100 },
    ] });
    studio.invoices = [prior];
    database.snapshot = studio;
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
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
      dueDate: null,
      paymentTermsDays: 14,
      requestedTotal: null,
      items: [
        { description: "Generated monthly website support", detail: "Generated scope based on the saved item", quantity: 1, unitPrice: 100 },
        { description: "Generated portfolio maintenance", detail: "Generated scope based on the saved item", quantity: 1, unitPrice: 100 },
      ],
    });
    expect(providerFetch).toHaveBeenCalledOnce();
  });

  it("asks for Dorrington service details instead of falling back to a hardcoded invoice", async () => {
    const studio = initialData();
    studio.clients = [{ ...emptyClient, id: "saved-dorrington-empty", name: "Dorrington Media", company: "Dorrington Media", currency: "USD" }];
    database.snapshot = studio;
    const providerFetch = vi.fn();
    vi.stubGlobal("fetch", providerFetch);
    const request = new Request("https://invoicely.example/api/ai-assist", {
      method: "POST",
      headers: { Origin: "https://invoicely.example", Authorization: "Bearer header.payload.signature", "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "invoice-draft", quickPromptId: "dorrington-maintenance", description: QUICK_PROMPTS[0].prompt }),
    });
    const response = await runInvoiceAiAssist(request);
    const result = await response.json() as { proposal: InvoiceDraftProposal };
    expect(response.status).toBe(200);
    expect(result.proposal).toMatchObject({ clientId: "saved-dorrington-empty", currency: "USD", items: [], missingDetails: [expect.stringContaining("No saved invoice line items")] });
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

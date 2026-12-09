import { authorizeInvoiceOwner } from "@/lib/invoice/owner-auth.server";
import { createClient } from "@supabase/supabase-js";
import { validBackup, type StudioData } from "@/lib/invoice/model";
import type { EmailWritingSuggestion, InvoiceDraftProposal } from "./assist-types";
import { QUICK_PROMPTS, type QuickPromptClientCandidate } from "./quick-prompts";

const OPENAI_ENDPOINT = "https://api.openai.com/v1/responses";
const MAX_REQUEST_BYTES = 24 * 1024;
const DORRINGTON_EDITABLE_USD_DEFAULTS = { quantity: 1, unitPrice: 100 } as const;

type ClientCandidate = QuickPromptClientCandidate;

function invoiceSchema(clients: ClientCandidate[]) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["clientId", "clientMatch", "currency", "issueDate", "dueDate", "paymentTermsDays", "requestedTotal", "items", "missingDetails"],
    properties: {
      clientId: { type: ["string", "null"], enum: [...clients.map(client => client.id), null] },
      clientMatch: { type: "string", enum: ["matched", "ambiguous", "not_found"] },
      currency: { type: ["string", "null"], enum: ["EUR", "USD", "GBP", "CHF", null] },
      issueDate: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      dueDate: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      paymentTermsDays: { type: ["integer", "null"], minimum: 0, maximum: 365 },
      requestedTotal: { type: ["number", "null"], minimum: 0, maximum: 1_000_000_000 },
      items: {
        type: "array",
        minItems: 0,
        maxItems: 30,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["description", "detail", "quantity", "unitPrice"],
          properties: {
            description: { type: "string", minLength: 1, maxLength: 300 },
            detail: { type: "string", maxLength: 1000 },
            quantity: { type: ["number", "null"], exclusiveMinimum: 0, maximum: 1_000_000 },
            unitPrice: { type: ["number", "null"], minimum: 0, maximum: 1_000_000_000 },
          },
        },
      },
      missingDetails: { type: "array", maxItems: 12, items: { type: "string", maxLength: 240 } },
    },
  };
}

const emailSchema = {
  type: "object",
  additionalProperties: false,
  required: ["subject", "message"],
  properties: { subject: { type: "string" }, message: { type: "string" } },
};

const descriptionSchema = {
  type: "object",
  additionalProperties: false,
  required: ["description"],
  properties: { description: { type: "string", minLength: 1, maxLength: 1000 } },
};

type SavedService = { description: string; detail: string; quantity: number | null; unitPrice: number | null; currency: string };
class AiProviderError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function loadStudioData(request: Request, userId: string): Promise<StudioData> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const token = request.headers.get("authorization")?.slice("Bearer ".length) ?? "";
  if (!url || !key || !token) throw new Error("Workspace data is not available. Sign in again and retry.");
  const client = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.from("studio_state").select("data").eq("user_id", userId).maybeSingle();
  if (error) {
    console.warn("[AI assist] workspace read failed", { code: error.code ?? "unknown" });
    throw new Error("Saved customer and invoice information could not be loaded.");
  }
  if (!data || !validBackup(data.data)) throw new Error("Saved customer and invoice information is unavailable.");
  return data.data;
}

function clientCandidates(data: StudioData): QuickPromptClientCandidate[] {
  return data.clients.map(client => ({ id: client.id, name: client.name, company: client.company, currency: client.currency, paymentTerms: client.paymentTerms }));
}

function savedServicesForClient(data: StudioData, clientId: string, excludeInvoiceId?: string): SavedService[] {
  const invoices = data.invoices.filter(invoice => invoice.client?.id === clientId && invoice.status === "Sent" && invoice.id !== excludeInvoiceId)
    .sort((a, b) => (Date.parse(b.updatedAt || b.issueDate) || 0) - (Date.parse(a.updatedAt || a.issueDate) || 0));
  const services: SavedService[] = [];
  const seen = new Set<string>();
  for (const invoice of invoices) for (const item of invoice.items) {
    const description = item.description.trim();
    const detail = item.detail.trim();
    if (!description && !detail) continue;
    const signature = `${description.toLocaleLowerCase()}|${detail.toLocaleLowerCase()}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    services.push({ description, detail, quantity: Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : null,
      unitPrice: Number.isFinite(item.price) && item.price >= 0 ? item.price : null, currency: invoice.currency });
    if (services.length >= 12) return services;
  }
  return services;
}

function resolvePromptClient(promptId: string | undefined, selectedClientId: unknown, clients: QuickPromptClientCandidate[]) {
  const exactName = promptId === "dorrington-maintenance" ? "Dorrington Media" : promptId === "treehill-monthly" ? "Treehill Partners" : null;
  if (exactName) {
    const matches = clients.filter(client => client.name.trim() === exactName || client.company.trim() === exactName);
    return matches.length === 1 ? matches[0] : null;
  }
  return typeof selectedClientId === "string" ? clients.find(client => client.id === selectedClientId) ?? null : null;
}

function emptyProposal(client: QuickPromptClientCandidate | null, missingDetails: string[], currency: InvoiceDraftProposal["currency"] = null): InvoiceDraftProposal {
  return { clientId: client?.id ?? null, clientMatch: client ? "matched" : "not_found", currency,
    issueDate: null, dueDate: null, paymentTermsDays: null, requestedTotal: null, items: [], missingDetails: missingDetails.slice(0, 12) };
}

function explicitAmount(text: string, label: "price" | "quantity" | "total") {
  const labels = label === "price" ? "(?:unit\\s+)?price|rate|fee|cost|amount" : label === "quantity" ? "quantity|qty|hours|units" : "total|subtotal|amount due";
  const match = text.match(new RegExp(`\\b(?:${labels})\\b\\s*(?:is|of|:|=)?\\s*(?:USD|EUR|GBP|CHF|[$€£])?\\s*([0-9]+(?:[.,][0-9]+)?)`, "i"));
  if (!match?.[1]) return null;
  const amount = Number(match[1].replace(",", "."));
  return Number.isFinite(amount) ? amount : null;
}

function explicitDate(text: string, label: "issue" | "due") {
  const labelPattern = label === "issue" ? "invoice date|issue date" : "due date";
  return text.match(new RegExp(`\\b(?:${labelPattern})\\s*(?:is|:)?\\s*(\\d{4}-\\d{2}-\\d{2})`, "i"))?.[1] ?? null;
}

function explicitTerms(text: string) {
  const match = text.match(/(?:payment terms|net)\s*(?:of|:)?\s*(\d{1,3})\s*days?/i) ?? text.match(/due in\s*(\d{1,3})\s*days?/i);
  return match?.[1] ? Number(match[1]) : null;
}

function explicitCurrency(text: string): InvoiceDraftProposal["currency"] {
  const currency = text.match(/\b(EUR|USD|GBP|CHF)\b|([€$£])/i);
  if (!currency) return null;
  const token = (currency[1] ?? currency[2]).toUpperCase();
  return token === "€" ? "EUR" : token === "$" ? "USD" : token === "£" ? "GBP" : token as InvoiceDraftProposal["currency"];
}

function jsonResponse(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function validDate(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validNonNegative(value: unknown, max = 1_000_000_000): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max);
}

function validateInvoiceProposal(value: unknown, clients: ClientCandidate[]): value is InvoiceDraftProposal {
  if (!isRecord(value) || !Array.isArray(value["items"]) || !Array.isArray(value["missingDetails"])) return false;
  const clientId = value["clientId"];
  if (clientId !== null && (typeof clientId !== "string" || !clients.some(client => client.id === clientId))) return false;
  if (!["matched", "ambiguous", "not_found"].includes(String(value["clientMatch"]))) return false;
  if (value["clientMatch"] === "matched" ? typeof clientId !== "string" : clientId !== null) return false;
  if (value["currency"] !== null && !["EUR", "USD", "GBP", "CHF"].includes(String(value["currency"]))) return false;
  if (!validDate(value["issueDate"]) || !validDate(value["dueDate"])) return false;
  if (value["paymentTermsDays"] !== null && (!Number.isInteger(value["paymentTermsDays"]) || Number(value["paymentTermsDays"]) < 0 || Number(value["paymentTermsDays"]) > 365)) return false;
  if (!validNonNegative(value["requestedTotal"])) return false;
  const items = value["items"];
  const missingDetails = value["missingDetails"];
  if (items.length > 30 || missingDetails.length > 12 || (items.length === 0 && missingDetails.length === 0)) return false;
  if (!missingDetails.every(item => typeof item === "string" && item.length <= 240)) return false;
  return items.every(item => isRecord(item) && typeof item["description"] === "string" && item["description"].trim().length > 0 && item["description"].length <= 300 &&
    typeof item["detail"] === "string" && item["detail"].length <= 1000 &&
    (item["quantity"] === null || (typeof item["quantity"] === "number" && Number.isFinite(item["quantity"]) && item["quantity"] > 0 && item["quantity"] <= 1_000_000)) &&
    validNonNegative(item["unitPrice"]));
}

function normalizeClientMatch(value: unknown, clients: ClientCandidate[]): unknown {
  if (!isRecord(value)) return value;
  const clientId = value["clientId"];
  const clientMatch = value["clientMatch"];
  const isSuppliedClient = typeof clientId === "string" && clients.some(client => client.id === clientId);
  if (isSuppliedClient && clientMatch === "matched") return value;
  if (clientId === null && (clientMatch === "ambiguous" || clientMatch === "not_found")) return value;

  // Model classifications can disagree with the selected ID. Never guess a client:
  // clear the selection and keep only a safe, reviewable match state.
  return {
    ...value,
    clientId: null,
    clientMatch: clientMatch === "ambiguous" ? "ambiguous" : "not_found",
  };
}

function responseText(payload: unknown): string | null {
  if (!isRecord(payload) || !Array.isArray(payload["output"])) return null;
  for (const item of payload["output"]) {
    if (!isRecord(item) || item["type"] !== "message" || !Array.isArray(item["content"])) continue;
    for (const content of item["content"]) {
      if (isRecord(content) && content["type"] === "output_text" && typeof content["text"] === "string") return content["text"];
    }
  }
  return null;
}

async function requestOpenAi(apiKey: string, instructions: string, input: string, schemaName: string, schema: object): Promise<unknown> {
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    response = await fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: "gpt-6-luna",
        reasoning: { effort: "none" },
        store: false,
        max_output_tokens: 1800,
        input: [
          { role: "system", content: [{ type: "input_text", text: instructions }] },
          { role: "user", content: [{ type: "input_text", text: input }] },
        ],
        text: { format: { type: "json_schema", name: schemaName, strict: true, schema } },
      }),
    });
  } catch (error) {
    clearTimeout(timeout);
    console.warn("[AI assist] provider request failed", { category: error instanceof Error && error.name === "AbortError" ? "timeout" : "network" });
    throw new AiProviderError(error instanceof Error && error.name === "AbortError" ? "AI assistance timed out. Please try again." : "AI assistance is temporarily unavailable. Check your connection and retry.", error instanceof Error && error.name === "AbortError" ? 504 : 503);
  }
  if (!response.ok) {
    const status = response.status;
    const errorPayload: unknown = await response.json().catch(() => null);
    clearTimeout(timeout);
    const providerCode = isRecord(errorPayload) && isRecord(errorPayload["error"]) && typeof errorPayload["error"]["code"] === "string"
      ? errorPayload["error"]["code"].slice(0, 60).replace(/[^a-z0-9_-]/gi, "") : "";
    const category = status === 401 || status === 403 ? "authentication" : status === 429 ? (providerCode.includes("quota") ? "quota" : "rate-limit") : status === 400 || status === 404 ? "invalid-request-or-model" : status >= 500 ? "provider-server" : "provider-rejection";
    console.warn("[AI assist] provider rejected request", { status, category, ...(providerCode ? { providerCode } : {}) });
    if (status === 401 || status === 403) throw new AiProviderError("The AI provider rejected its server credentials. Check the server configuration.", 502);
    if (status === 429 && category === "quota") throw new AiProviderError("The AI provider account has no available quota. Check its billing or usage limit.", 503);
    if (status === 429) throw new AiProviderError("The AI provider is rate limited. Wait a moment and try again.", 429);
    if (status === 400 || status === 404) throw new AiProviderError("The AI provider rejected the request or model configuration. Review the model and request settings.", 502);
    throw new AiProviderError("The AI provider is temporarily unavailable. Please try again.", 502);
  }
  let payload: unknown;
  try { payload = await response.json(); } catch (error) {
    clearTimeout(timeout);
    if (error instanceof Error && error.name === "AbortError") throw new AiProviderError("AI assistance timed out while reading the provider response. Please try again.", 504);
    throw new Error("AI assistance returned an unreadable response.");
  }
  clearTimeout(timeout);
  const text = responseText(payload);
  if (!text) throw new Error("AI assistance could not create a usable suggestion.");
  try { return JSON.parse(text) as unknown; } catch { throw new Error("AI assistance returned an invalid suggestion."); }
}

export async function runInvoiceAiAssist(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return jsonResponse(403, { error: "This request is not allowed." });

  const owner = await authorizeInvoiceOwner(request);
  if (!owner.authorized) return owner.response;

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) return jsonResponse(413, { error: "The AI request is too large." });

  let rawBody: string;
  try { rawBody = await request.text(); } catch { return jsonResponse(400, { error: "The AI request could not be read." }); }
  if (new TextEncoder().encode(rawBody).byteLength > MAX_REQUEST_BYTES) return jsonResponse(413, { error: "The AI request is too large." });
  let body: unknown;
  try { body = JSON.parse(rawBody) as unknown; } catch { return jsonResponse(400, { error: "The AI request could not be read." }); }
  if (!isRecord(body)) return jsonResponse(400, { error: "The AI request is invalid." });

  try {
    if (body["mode"] === "invoice-draft") {
      if (typeof body["description"] !== "string" || !body["description"].trim() || body["description"].length > 5000) {
        return jsonResponse(400, { error: "Enter an invoice description and try again." });
      }
      const promptId = body["quickPromptId"] === undefined ? undefined : body["quickPromptId"];
      if (promptId !== undefined && (typeof promptId !== "string" || !QUICK_PROMPTS.some(prompt => prompt.id === promptId))) {
        return jsonResponse(400, { error: "Choose a supported invoice quick prompt." });
      }
      const studioData = await loadStudioData(request, owner.userId);
      const clients = clientCandidates(studioData);
      const client = resolvePromptClient(promptId, body["selectedClientId"], clients);
      if (body["selectedClientId"] !== undefined && (!client || typeof body["selectedClientId"] !== "string")) return jsonResponse(400, { error: "Choose a saved client from your workspace." });
      if (promptId === "existing-client" && !client) return jsonResponse(400, { error: "Select one of your saved clients before preparing this proposal." });
      if ((promptId === "dorrington-maintenance" || promptId === "treehill-monthly") && !client) {
        const requested = promptId === "dorrington-maintenance" ? "Dorrington Media" : "Treehill Partners";
        const proposal = emptyProposal(null, [`No unique saved customer named ${requested} was found. Select the correct saved customer before continuing.`]);
        return jsonResponse(200, { proposal });
      }
      const allSavedServices = client ? savedServicesForClient(studioData, client.id) : [];
      const services = promptId === "dorrington-maintenance"
        ? allSavedServices.filter(service => /mainten|website|technical support/i.test(`${service.description} ${service.detail}`)).slice(0, 2)
        : allSavedServices;
      const isCatalogPrompt = promptId === "dorrington-maintenance" || promptId === "treehill-monthly" || promptId === "existing-client";
      const description = body["description"].trim();
      const savedPromptText = QUICK_PROMPTS.find(prompt => prompt.id === promptId)?.prompt;
      const hasUserProvidedWork = !isCatalogPrompt || (typeof savedPromptText === "string" && description !== savedPromptText);
      if (client && isCatalogPrompt && services.length === 0 && !hasUserProvidedWork) {
        const label = client.company || client.name;
        const proposal = emptyProposal(client, [`No saved invoice line items were found for ${label}. Enter the service or work details before generating a proposal.`], promptId === "dorrington-maintenance" ? "USD" : (client.currency as InvoiceDraftProposal["currency"]));
        return jsonResponse(200, { proposal });
      }
      const apiKey = process.env["OPENAI_API_KEY"];
      if (!apiKey) return jsonResponse(503, { error: "AI assistance is not configured for the app server." });
      const context = { description,
        savedCustomerCandidates: clients.map(candidate => ({ id: candidate.id, name: candidate.name, company: candidate.company, currency: candidate.currency, paymentTerms: candidate.paymentTerms })),
        selectedCustomer: client ? { id: client.id, name: client.name, company: client.company, currency: client.currency, paymentTerms: client.paymentTerms } : null,
        savedServices: services.map(service => ({ description: service.description, detail: service.detail, quantity: service.quantity, unitPrice: service.unitPrice, currency: service.currency })) };
      const generatedProposal = await requestOpenAi(apiKey,
        "Prepare an invoice proposal using only the supplied user request and verified saved data. Never invent a service, client, price, quantity, tax rate, currency, date, or payment term. Use prior line items only when relevant; professionally rewrite descriptions without expanding scope. When service details are insufficient, return items as an empty array and explain what is missing. Preserve a saved client ID only if it is supplied. A requested USD default for the Dorrington prompt is editable; do not fabricate prices or quantities. Use null for every unspecified financial or date field.",
        JSON.stringify(context), "invoice_draft", invoiceSchema(clients));
      const normalized = normalizeClientMatch(generatedProposal, clients);
      const modelClientId = isRecord(normalized) && typeof normalized["clientId"] === "string" ? normalized["clientId"] : null;
      const resolvedClient = client ?? clients.find(candidate => candidate.id === modelClientId) ?? null;
      const explicitPrice = explicitAmount(description, "price");
      const explicitQuantity = explicitAmount(description, "quantity");
      const explicitTotal = explicitAmount(description, "total");
      const explicitCurrencyValue = explicitCurrency(description);
      const explicitIssueDate = explicitDate(description, "issue");
      const explicitDueDate = explicitDate(description, "due");
      const explicitPaymentTerms = explicitTerms(description);
      const proposalCurrency = promptId === "dorrington-maintenance" ? "USD" : (explicitCurrencyValue ?? resolvedClient?.currency ?? null);
      const proposal = isRecord(normalized) ? {
        ...normalized,
        clientId: resolvedClient?.id ?? null,
        clientMatch: resolvedClient ? "matched" : (normalized["clientMatch"] === "ambiguous" ? "ambiguous" : "not_found"),
        currency: proposalCurrency,
        issueDate: explicitIssueDate,
        dueDate: explicitDueDate,
        paymentTermsDays: explicitPaymentTerms ?? resolvedClient?.paymentTerms ?? null,
        requestedTotal: explicitTotal,
        items: Array.isArray(normalized["items"]) ? normalized["items"].slice(0, isCatalogPrompt && services.length ? services.length : 30).map((item: unknown, index: number) => {
          if (!isRecord(item)) return item;
          const saved = services[index];
          const savedUsdPrice = saved?.currency === proposalCurrency ? saved.unitPrice : null;
          return { ...item,
            quantity: saved?.quantity ?? (promptId === "dorrington-maintenance" ? DORRINGTON_EDITABLE_USD_DEFAULTS.quantity : item["quantity"] === explicitQuantity ? item["quantity"] : null),
            unitPrice: savedUsdPrice ?? (promptId === "dorrington-maintenance" ? DORRINGTON_EDITABLE_USD_DEFAULTS.unitPrice : item["unitPrice"] === explicitPrice ? item["unitPrice"] : null),
          };
        }) : normalized["items"],
        missingDetails: [
          ...(Array.isArray(normalized["missingDetails"]) ? normalized["missingDetails"] : []),
          ...(promptId === "dorrington-maintenance" && services.length < 2 ? ["A second saved monthly maintenance item was not found. Add or verify the missing service before issuing the invoice."] : []),
          ...(promptId === "dorrington-maintenance" && services.some(service => service.quantity === null || service.unitPrice === null || service.currency !== "USD") ? ["The existing editable Dorrington USD defaults were used where saved invoice details were unavailable; review each default before issuing."] : []),
          ...(Array.isArray(normalized["items"]) && normalized["items"].some((item: unknown) => isRecord(item) && (item["quantity"] === null || item["unitPrice"] === null)) ? ["Confirm any quantity or price that was not available in saved invoice data or explicitly stated in your request."] : []),
          ...(!explicitIssueDate ? ["Invoice date was not stated; review the invoice date in the draft before issuing."] : []),
          ...(!explicitDueDate && explicitTerms === null && resolvedClient?.paymentTerms === undefined ? ["Payment terms and due date were not available; review them in the draft before issuing."] : []),
        ].slice(0, 12),
      } as unknown : normalized;
      if (isRecord(proposal) && Array.isArray(proposal["items"]) && proposal["items"].length === 0 && Array.isArray(proposal["missingDetails"]) && proposal["missingDetails"].length === 0) {
        proposal["missingDetails"] = ["Add a service or work description before creating this invoice."];
      }
      if (!validateInvoiceProposal(proposal, clients)) return jsonResponse(502, { error: "The invoice proposal failed validation. Please try again or enter it manually." });
      return jsonResponse(200, { proposal });
    }

    if (body["mode"] === "line-item-description") {
      const clientId = body["clientId"];
      const invoiceId = body["invoiceId"];
      const itemId = body["itemId"];
      const serviceDescription = body["description"];
      const serviceDetail = body["detail"];
      if (typeof clientId !== "string" || clientId.length > 100 || typeof invoiceId !== "string" || invoiceId.length > 100 || typeof itemId !== "string" || itemId.length > 100 ||
        typeof serviceDescription !== "string" || serviceDescription.length > 300 || typeof serviceDetail !== "string" || serviceDetail.length > 1000 ||
        (!serviceDescription.trim() && !serviceDetail.trim())) {
        return jsonResponse(400, { error: "Choose a saved client and enter the service or work details first." });
      }
      const studioData = await loadStudioData(request, owner.userId);
      const client = studioData.clients.find(item => item.id === clientId);
      if (!client) return jsonResponse(404, { error: "That saved client was not found in your workspace. Refresh and try again." });
      const relatedServices = savedServicesForClient(studioData, clientId, invoiceId).slice(0, 5).map(service => ({ description: service.description, detail: service.detail }));
      const apiKey = process.env["OPENAI_API_KEY"];
      if (!apiKey) return jsonResponse(503, { error: "AI assistance is not configured for the app server." });
      const generated = await requestOpenAi(apiKey,
        "Write one concise, professional invoice line item description. Use only the selected service title and work details plus relevant saved line item examples. Do not claim work was performed if that is not in the selected details. Do not add scope, deliverables, dates, prices, quantities, taxes, or guarantees. If the details do not describe any service or work, return a short request for the user to add details rather than inventing a description.",
        JSON.stringify({ customer: { name: client.name, company: client.company }, selectedService: { description: serviceDescription.trim(), detail: serviceDetail.trim() }, savedServiceExamples: relatedServices }),
        "invoice_line_description", descriptionSchema);
      if (!isRecord(generated) || typeof generated["description"] !== "string" || !generated["description"].trim() || generated["description"].length > 1000) {
        return jsonResponse(502, { error: "The AI returned an invalid line item description. Please try again." });
      }
      return jsonResponse(200, { itemId, description: generated["description"].trim() });
    }

    if (body["mode"] === "email-writing") {
      const apiKey = process.env["OPENAI_API_KEY"];
      if (!apiKey) return jsonResponse(503, { error: "AI assistance is not configured for the app server." });
      if (!isRecord(body["invoice"])) return jsonResponse(400, { error: "The invoice details are invalid." });
      const invoice = body["invoice"];
      const fields = ["number", "clientName", "businessName", "currency", "total", "dueDate"] as const;
      if (fields.some(key => typeof invoice[key] !== "string" || String(invoice[key]).length > 300) ||
        typeof invoice["total"] !== "string" || !/^[\p{Sc}\p{L}\d.,\s-]{1,80}$/u.test(invoice["total"]) ||
        !validDate(invoice["dueDate"] === "" ? null : invoice["dueDate"])) {
        return jsonResponse(400, { error: "The invoice details are invalid." });
      }
      const suggestion = await requestOpenAi(apiKey,
        "Write a concise, professional invoice delivery email subject and message. Use only supplied facts; do not change, add, or infer amounts, dates, references, or client details. The recipient and attachment are handled separately by the app. Return editable copy only.",
        JSON.stringify({ invoice }), "email_suggestion", emailSchema);
      if (!isRecord(suggestion) || typeof suggestion["subject"] !== "string" || !suggestion["subject"].trim() || suggestion["subject"].length > 200 ||
        typeof suggestion["message"] !== "string" || !suggestion["message"].trim() || suggestion["message"].length > 5000) {
        return jsonResponse(502, { error: "The email suggestion failed validation. Please try again." });
      }
      return jsonResponse(200, { suggestion: { subject: suggestion["subject"], message: suggestion["message"] } as EmailWritingSuggestion });
    }
    return jsonResponse(400, { error: "Choose a supported AI assistance task." });
  } catch (error) {
    return jsonResponse(error instanceof AiProviderError ? error.status : 502, { error: error instanceof Error ? error.message : "AI assistance is temporarily unavailable. Please try again." });
  }
}

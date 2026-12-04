import { authorizeInvoiceOwner } from "@/lib/invoice/owner-auth.server";
import type { EmailWritingSuggestion, InvoiceDraftProposal } from "./assist-types";
import { createDorringtonMaintenanceProposal, type QuickPromptClientCandidate } from "./quick-prompts";

const OPENAI_ENDPOINT = "https://api.openai.com/v1/responses";
const MAX_REQUEST_BYTES = 24 * 1024;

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
        minItems: 1,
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
  if (items.length < 1 || items.length > 30 || missingDetails.length > 12) return false;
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
  try {
    response = await fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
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
  } catch {
    throw new Error("AI assistance is temporarily unavailable. Please try again.");
  }
  if (!response.ok) throw new Error("AI assistance could not complete the request. Please try again.");
  let payload: unknown;
  try { payload = await response.json(); } catch { throw new Error("AI assistance returned an unreadable response."); }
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
      if (typeof body["description"] !== "string" || !body["description"].trim() || body["description"].length > 5000 || !Array.isArray(body["clients"]) || body["clients"].length > 100) {
        return jsonResponse(400, { error: "Enter an invoice description and try again." });
      }
      const clients: ClientCandidate[] = [];
      for (const value of body["clients"]) {
        if (!isRecord(value) || typeof value["id"] !== "string" || value["id"].length > 100 || typeof value["name"] !== "string" || value["name"].length > 200 ||
          typeof value["company"] !== "string" || value["company"].length > 200 || typeof value["currency"] !== "string" || !["EUR", "USD", "GBP", "CHF"].includes(value["currency"])) {
          return jsonResponse(400, { error: "The saved client list is invalid." });
        }
        clients.push({ id: value["id"], name: value["name"], company: value["company"], currency: value["currency"] });
      }
      if (body["quickPromptId"] !== undefined && body["quickPromptId"] !== "dorrington-maintenance") {
        return jsonResponse(400, { error: "Choose a supported invoice quick prompt." });
      }
      if (body["quickPromptId"] === "dorrington-maintenance") {
        const proposal = createDorringtonMaintenanceProposal(body["description"], clients);
        if (!validateInvoiceProposal(proposal, clients)) return jsonResponse(502, { error: "The invoice proposal failed validation. Please try again or enter it manually." });
        return jsonResponse(200, { proposal });
      }
      const apiKey = process.env["OPENAI_API_KEY"];
      if (!apiKey) return jsonResponse(503, { error: "AI assistance is not configured for the app server." });
      const generatedProposal = await requestOpenAi(apiKey,
        "Prepare an invoice proposal using only facts stated in the user's description. Never invent client identity, prices, quantities, tax, dates, or payment terms. Select a client only by an exact unambiguous match to a supplied candidate ID; otherwise return null and label the match ambiguous or not_found. Return only explicit currency/date/terms values. For a due-in-N-days instruction, return paymentTermsDays=N and leave dueDate null. For an overall total without an explicit item allocation, keep requestedTotal and leave unsupported item unitPrice/quantity null; do not divide or assign it. Do not calculate tax or discounts. Rewrite service descriptions professionally without adding scope. List missing financial or client details for review.",
        JSON.stringify({ description: body["description"].trim(), clientCandidates: clients }), "invoice_draft", invoiceSchema(clients));
      const proposal = normalizeClientMatch(generatedProposal, clients);
      if (!validateInvoiceProposal(proposal, clients)) return jsonResponse(502, { error: "The invoice proposal failed validation. Please try again or enter it manually." });
      return jsonResponse(200, { proposal });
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
    return jsonResponse(502, { error: error instanceof Error ? error.message : "AI assistance is temporarily unavailable. Please try again." });
  }
}

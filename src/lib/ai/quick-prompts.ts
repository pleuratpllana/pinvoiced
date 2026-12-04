import { dueDate } from "@/lib/invoice/model";
import type { InvoiceDraftProposal } from "./assist-types";

const DORRINGTON_MAINTENANCE_DESCRIPTION = "Monthly website maintenance and technical support, including regular WordPress core, theme and plugin updates, website security monitoring and checks, routine backups, website performance monitoring, troubleshooting of technical issues, and general maintenance to ensure the website remains secure, stable, up to date and functioning correctly.";

export const DORRINGTON_MAINTENANCE_ITEMS = [
  { description: "Dorrington Media, Monthly Website Maintenance", detail: DORRINGTON_MAINTENANCE_DESCRIPTION, quantity: 1, unitPrice: 100 },
  { description: "Luke Dorrington Portfolio, Monthly Website Maintenance", detail: DORRINGTON_MAINTENANCE_DESCRIPTION, quantity: 1, unitPrice: 100 },
] as const;

export type QuickPromptClientCandidate = { id: string; name: string; company: string; currency: string };

export function createDorringtonMaintenanceProposal(description: string, clients: QuickPromptClientCandidate[]): InvoiceDraftProposal {
  const exactClientIds = new Set(clients.filter(client => client.name.trim() === "Dorrington Media" || client.company.trim() === "Dorrington Media").map(client => client.id));
  const issueDate = description.match(/Invoice date:\s*(\d{4}-\d{2}-\d{2})\./)?.[1] ?? null;
  const clientId = exactClientIds.size === 1 ? [...exactClientIds][0]! : null;
  return {
    clientId,
    clientMatch: clientId ? "matched" : exactClientIds.size > 1 ? "ambiguous" : "not_found",
    currency: "USD",
    issueDate,
    dueDate: issueDate ? dueDate(issueDate, 7) : null,
    paymentTermsDays: 7,
    requestedTotal: null,
    items: DORRINGTON_MAINTENANCE_ITEMS.map(item => ({ ...item })),
    missingDetails: clientId ? [] : ["Select the exact saved client Dorrington Media before creating this invoice."],
  };
}

export const QUICK_PROMPTS = [
  {
    id: "dorrington-maintenance",
    title: "Monthly Maintenance Invoice, Dorrington Media",
    description: "Prepare the two monthly website maintenance items using editable USD defaults.",
    prompt: `Create a monthly website maintenance invoice for the existing saved client named exactly "Dorrington Media".

Client selection rules:
- Match the exact existing client name "Dorrington Media".
- Only select the client if an exact, unambiguous match exists in the supplied saved client candidates.
- Never create a new client.
- Never select another client with a similar name.
- If the exact client cannot be matched, leave the client unselected and make this clear in the proposal so I can select the correct client manually.

Invoice defaults:
- Invoice date: {{LOCAL_DATE}}.
- Payment terms: 7 days.
- Due date: exactly 7 calendar days after the invoice date.
- Currency: USD.
- No discounts.
- Do not invent additional taxes or services.

Create exactly these two line items:

Line item 1
Title: ${DORRINGTON_MAINTENANCE_ITEMS[0].description}
Description: ${DORRINGTON_MAINTENANCE_ITEMS[0].detail}
Quantity: ${DORRINGTON_MAINTENANCE_ITEMS[0].quantity}
Initial unit price: ${DORRINGTON_MAINTENANCE_ITEMS[0].unitPrice} USD

Line item 2
Title: ${DORRINGTON_MAINTENANCE_ITEMS[1].description}
Description: ${DORRINGTON_MAINTENANCE_ITEMS[1].detail}
Quantity: ${DORRINGTON_MAINTENANCE_ITEMS[1].quantity}
Initial unit price: ${DORRINGTON_MAINTENANCE_ITEMS[1].unitPrice} USD

Initial expected subtotal: 200 USD.

These are initial suggested values, not permanently fixed settings. I must be able to change either line item's price independently, as well as quantities, descriptions, currency, payment terms and invoice dates. I must be able to add or remove line items. If I change the first service to 120 USD, the second service must remain 100 USD unless I change it separately. Do not force the invoice to retain a 200 USD total. Do not add extra services, development work, redesigns or other line items unless I explicitly request them. The service description covers routine website maintenance, not unlimited development or additional projects.`,
  },
  {
    id: "treehill-monthly",
    title: "Monthly Invoice, Treehill Partners",
    description: "Use saved client details where available and flag missing invoice information.",
    prompt: `Create a monthly invoice for the existing saved client named exactly "Treehill Partners".

Client selection rules:
- Match the exact existing client name "Treehill Partners".
- Only select the client if an exact, unambiguous match exists in the supplied saved client candidates.
- Never create a new client.
- Never select another client with a similar name.
- If the exact client cannot be matched, leave the client unselected and explain that manual selection is required.

Use available saved client information as a reference.

Do not assume that this client has the same services, prices, descriptions, quantities, currency or payment terms as Dorrington Media.

The AI request does not include historical invoices or client notes. Do not pretend that historical invoice information has been retrieved. Do not invent services, prices, quantities or payment terms. If required information is unavailable, identify what is missing rather than making assumptions. Use the client's saved currency when appropriate. Treat any proposed values as editable defaults, not permanently fixed settings. Allow me to change descriptions, prices, quantities, currency, payment terms and dates.

If the existing application cannot provide enough information to prepare a reliable invoice, make the missing information clear so I can complete it manually.`,
  },
  {
    id: "existing-client",
    title: "Create Invoice for Existing Client",
    description: "Start a proposal for another saved client without inventing missing details.",
    prompt: `Help me create a new invoice for an existing saved client.

Requirements:
- I must select an existing client from the saved client records.
- Never create a new client.
- Never invent a client or substitute another client.
- Use the saved client information supplied to the AI as reference.
- If an exact client match cannot be established, leave the client unselected so I can select it manually.
- Ask me for missing information rather than inventing it.

The invoice should allow me to specify services and line item descriptions, quantities, unit prices, currency, invoice date, payment terms, due date, taxes or discounts when applicable. All proposed values must remain editable.

Create a draft proposal for review. Never automatically send, issue or finalize an invoice.`,
  },
] as const;

export const MAX_INVOICE_DESCRIPTION_LENGTH = 5000;

export function resolveQuickPrompt(prompt: string, date = new Date()) {
  const localDate = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  return prompt.replaceAll("{{LOCAL_DATE}}", localDate);
}

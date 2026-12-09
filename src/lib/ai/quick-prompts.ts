export type QuickPromptClientCandidate = { id: string; name: string; company: string; currency: string; paymentTerms?: number };

export const QUICK_PROMPTS = [
  {
    id: "dorrington-maintenance",
    title: "Monthly Maintenance Invoice, Dorrington Media",
    description: "Prepare the two monthly website maintenance items using editable USD defaults.",
    prompt: `Create a monthly website maintenance invoice for the existing saved client named exactly "Dorrington Media".

Use only the exact saved customer and the two relevant monthly maintenance line items retrieved from prior saved invoices. Rewrite their descriptions professionally without adding scope. Preserve the editable USD defaults when present in the saved data. Leave unavailable quantities, prices, dates, or payment terms empty and flag them for review. Never invent services, financial values, taxes, dates, or terms.`,
  },
  {
    id: "treehill-monthly",
    title: "Monthly Invoice, Treehill Partners",
    description: "Use saved client details where available and flag missing invoice information.",
    prompt: `Create a monthly invoice for the existing saved client named exactly "Treehill Partners".

Use only the exact saved customer and relevant service information retrieved from prior saved invoices. Do not assume that this client has the same services, prices, descriptions, quantities, currency or payment terms as another client. Do not invent services, prices, quantities, dates, or payment terms. If the saved information is insufficient, return an empty item list and clearly identify what is missing.`,
  },
  {
    id: "existing-client",
    title: "Create Invoice for Existing Client",
    description: "Start a proposal for another saved client without inventing missing details.",
    prompt: `Help me create a new invoice for an existing saved client selected from saved client records.

Use the saved client and relevant service information retrieved from prior saved invoices. Never create a new client, substitute another client, or invent service details, prices, quantities, currency, dates, payment terms, tax or discounts. If information is unavailable, return an empty item list and list what I need to provide. Create a draft proposal for review; never send, issue or finalize an invoice.`,
  },
] as const;

export const MAX_INVOICE_DESCRIPTION_LENGTH = 5000;

export function resolveQuickPrompt(prompt: string, _date = new Date()) {
  return prompt;
}

export type InvoiceDraftProposal = {
  clientId: string | null;
  clientMatch: "matched" | "ambiguous" | "not_found";
  currency: "EUR" | "USD" | "GBP" | "CHF" | null;
  issueDate: string | null;
  dueDate: string | null;
  paymentTermsDays: number | null;
  requestedTotal: number | null;
  items: {
    description: string;
    detail: string;
    quantity: number | null;
    unitPrice: number | null;
  }[];
  missingDetails: string[];
};

export type EmailWritingSuggestion = {
  subject: string;
  message: string;
};

function validIsoDate(value: string | null | undefined) {
  if (value === null) return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isInvoiceDraftProposal(value: unknown): value is InvoiceDraftProposal {
  if (!value || typeof value !== "object") return false;
  const proposal = value as Partial<InvoiceDraftProposal>;
  const currency = proposal.currency;
  return (
    (proposal.clientId === null || typeof proposal.clientId === "string") &&
    (proposal.clientMatch === "matched" || proposal.clientMatch === "ambiguous" || proposal.clientMatch === "not_found") &&
    (currency === null || currency === "EUR" || currency === "USD" || currency === "GBP" || currency === "CHF") &&
    validIsoDate(proposal.issueDate) && validIsoDate(proposal.dueDate) &&
    (proposal.paymentTermsDays === null || (typeof proposal.paymentTermsDays === "number" && Number.isInteger(proposal.paymentTermsDays) && proposal.paymentTermsDays >= 0 && proposal.paymentTermsDays <= 365)) &&
    (proposal.requestedTotal === null || (typeof proposal.requestedTotal === "number" && Number.isFinite(proposal.requestedTotal) && proposal.requestedTotal >= 0 && proposal.requestedTotal <= 1_000_000_000)) &&
    Array.isArray(proposal.items) && proposal.items.length > 0 && proposal.items.length <= 30 &&
    proposal.items.every(item =>
      !!item && typeof item.description === "string" && item.description.trim().length > 0 && item.description.length <= 300 &&
      typeof item.detail === "string" && item.detail.length <= 1000 &&
      (item.quantity === null || (Number.isFinite(item.quantity) && item.quantity > 0 && item.quantity <= 1_000_000)) &&
      (item.unitPrice === null || (Number.isFinite(item.unitPrice) && item.unitPrice >= 0 && item.unitPrice <= 1_000_000_000)),
    ) &&
    Array.isArray(proposal.missingDetails) && proposal.missingDetails.length <= 12 &&
    proposal.missingDetails.every(item => typeof item === "string" && item.length <= 240)
  );
}

export function isEmailWritingSuggestion(value: unknown): value is EmailWritingSuggestion {
  if (!value || typeof value !== "object") return false;
  const suggestion = value as Partial<EmailWritingSuggestion>;
  return typeof suggestion.subject === "string" && suggestion.subject.trim().length > 0 && suggestion.subject.length <= 200 &&
    typeof suggestion.message === "string" && suggestion.message.trim().length > 0 && suggestion.message.length <= 5000;
}

import { calculate, invoiceStatus, type Client, type Invoice, type Status } from "./model";

export interface InvoiceSearchFilters {
  query: string;
  statuses: Status[];
  clientId: string;
  dateField: "issueDate" | "dueDate";
  dateFrom: string;
  dateTo: string;
  amountMin: string;
  amountMax: string;
}

export interface ClientSearchFilters {
  query: string;
  type: Client["type"] | "";
  country: string;
}

export function normalizeSearchText(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase().trim();
}

function includesQuery(values: Array<string | undefined | null>, query: string) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;
  return values.some(value => normalizeSearchText(value ?? "").includes(normalizedQuery));
}

export function invoiceMatchesSearch(invoice: Invoice, query: string) {
  return includesQuery([
    invoice.number,
    invoice.name,
    invoice.client?.company,
    invoice.client?.name,
    invoice.client?.email,
    ...invoice.items.flatMap(item => [item.description, item.detail]),
  ], query);
}

export function clientMatchesSearch(client: Client, query: string) {
  return includesQuery([
    client.company,
    client.name,
    client.email,
    client.phone,
    client.country,
    client.address,
    client.taxId,
  ], query);
}

export function invoiceEuroTotal(invoice: Invoice): number | null {
  const total = calculate(invoice).total;
  if (invoice.currency === "EUR") return total;
  if (!Number.isFinite(invoice.exchangeRate) || invoice.exchangeRate <= 0) return null;
  return total * invoice.exchangeRate;
}

function amountValue(value: string) {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function filterInvoices(invoices: Invoice[], filters: InvoiceSearchFilters) {
  const min = amountValue(filters.amountMin);
  const max = amountValue(filters.amountMax);
  return invoices.filter(invoice => {
    if (!invoiceMatchesSearch(invoice, filters.query)) return false;
    if (filters.statuses.length && !filters.statuses.includes(invoiceStatus(invoice))) return false;
    if (filters.clientId && invoice.client?.id !== filters.clientId) return false;
    const date = invoice[filters.dateField];
    if (filters.dateFrom && (!date || date < filters.dateFrom)) return false;
    if (filters.dateTo && (!date || date > filters.dateTo)) return false;
    if (min !== null || max !== null) {
      const total = invoiceEuroTotal(invoice);
      if (total === null || (min !== null && total < min) || (max !== null && total > max)) return false;
    }
    return true;
  });
}

export function filterClients(clients: Client[], filters: ClientSearchFilters) {
  const country = normalizeSearchText(filters.country);
  return clients.filter(client => {
    if (!clientMatchesSearch(client, filters.query)) return false;
    if (filters.type && client.type !== filters.type) return false;
    if (country && normalizeSearchText(client.country) !== country) return false;
    return true;
  });
}

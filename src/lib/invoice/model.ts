import Decimal from "decimal.js";

export type Currency = "EUR" | "USD" | "GBP" | "CHF";
export type Treatment =
  "standard" | "reduced" | "zero" | "exempt" | "outside" | "reverse" | "unregistered";
export type Status = "Draft" | "Issued" | "Pending" | "Unpaid" | "Partially Paid" | "Paid" | "Overdue" | "Cancelled";
export type ManualInvoiceStatus = Exclude<Status, "Draft" | "Cancelled">;
export const INVOICE_STATUS_OPTIONS: Status[] = ["Draft", "Unpaid", "Pending", "Paid", "Issued", "Partially Paid", "Overdue", "Cancelled"];
export type LegalEntityType = "individual-business" | "company" | "partnership";
export type IncomeTaxRegime = "unconfigured" | "gross-turnover" | "net-profit" | "corporate";
export type BusinessActivity = "services" | "trade" | "other";
export type PaymentMethod = "bank" | "payoneer";
export interface Business {
  name: string;
  address: string;
  email: string;
  phone: string;
  website: string;
  logo: string;
  registrationNumber: string;
  fiscalNumber: string;
  vatNumber: string;
  vatRegistered: boolean;
  vatDate: string;
  standardVatRate: number;
  reducedVatRate: number;
  vatRegistrationThreshold: number;
  defaultTreatment: Treatment;
  pricesInclusive: boolean;
  bankName: string;
  iban: string;
  swift: string;
  payoneerEmail: string;
  payoneerCustomerId: string;
  payoneerInstructions: string;
  currency: Currency;
  prefix: string;
  nextNumber: number;
  paymentTerms: number;
  notes: string;
  defaultTemplate: string;
  legalTerms: string;
  legalEntityType: LegalEntityType;
  incomeTaxRegime: IncomeTaxRegime;
  activityType: BusinessActivity;
  annualGrossIncome: number;
  grossTaxRate: number;
  incomeTaxRate: number;
  pensionRate: number;
  estimatedQuarterlyPensionBase: number;
  estimatedQuarterlyTaxableProfit: number;
  minimumQuarterlyPension: number;
}
export interface Client {
  id: string;
  name: string;
  company: string;
  email: string;
  website: string;
  phone: string;
  address: string;
  country: string;
  type: "Business" | "Individual";
  taxId: string;
  currency: Currency;
  paymentTerms: number;
  notes: string;
  logo?: string;
}
export interface LineItem {
  id: string;
  description: string;
  detail: string;
  quantity: number;
  price: number;
}
export interface Payment {
  id: string;
  amount: number;
  date: string;
  method: string;
  notes: string;
}
export interface InvoiceTerm {
  id: string;
  text: string;
}
export type PaymentSummaryField = "subtotal" | "discount" | "net" | "taxes" | "total" | "amountPaid" | "balanceDue";
export interface CustomPaymentSummaryRow { id: string; label: string; value: string; }
export type ElementKind =
  | "business"
  | "meta"
  | "client"
  | "heading"
  | "services"
  | "totals"
  | "bank"
  | "terms"
  | "footer"
  | "text"
  | "divider"
  | "logo"
  | "spacer";
export type IssuerField = "logo" | "name" | "website" | "email" | "phone" | "address" | "registrationNumber" | "fiscalNumber" | "vatNumber";
export type RecipientField = "company" | "website" | "email" | "phone" | "address" | "name" | "country" | "type" | "taxId";
export interface Element {
  id: string;
  kind: ElementKind;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  fontFamily: string;
  fontWeight: number;
  italic?: boolean;
  underline?: boolean;
  lineHeight?: number;
  letterSpacing: number;
  textStyles?: Record<string, TypographyStyle>;
  align: "left" | "center" | "right";
  color: string;
  background: string;
  padding: number;
  hidden: boolean;
  locked: boolean;
}
export interface TypographyStyle {
  fontSize?: number;
  fontWeight?: number;
  italic?: boolean;
  underline?: boolean;
  lineHeight?: number;
  letterSpacing?: number;
  align?: "left" | "center" | "right";
  color?: string;
}
export interface Template {
  id: string;
  name: string;
  description: string;
  elements: Element[];
  paper: string;
}
export interface Invoice {
  id: string;
  name: string;
  number: string;
  issueDate: string;
  dueDate: string;
  client: Client | null;
  currency: Currency;
  items: LineItem[];
  discount: number;
  treatment: Treatment;
  pricesInclusive: boolean;
  taxBasis: string;
  taxReviewed: boolean;
  qualifyingTurnover: boolean;
  exchangeRate: number;
  notes: string;
  paymentInstructions: string;
  paymentMethod: PaymentMethod;
  paymentTerms: number;
  legalTerms: string;
  terms: InvoiceTerm[];
  paymentSummaryFields: PaymentSummaryField[];
  paymentSummaryLabels?: Partial<Record<PaymentSummaryField, string>>;
  customPaymentSummary?: CustomPaymentSummaryRow[];
  issuerFields: IssuerField[];
  recipientFields: RecipientField[];
  business: Business;
  elements: Element[];
  paper: string;
  status: "Draft" | "Sent" | "Cancelled";
  statusOverride?: ManualInvoiceStatus | undefined;
  issuedAt: string;
  payments: Payment[];
  createdAt: string;
  updatedAt: string;
  revisions?: { recordedAt: string; snapshot: string }[];
}
export interface TaxPaymentRecord {
  year: number;
  quarter: number;
  incomeTaxPaid: number;
  pensionPaid: number;
  updatedAt: string;
}
export interface StudioData {
  version: 1;
  syncVersion?: { counter: number; writer: string };
  business: Business;
  clients: Client[];
  invoices: Invoice[];
  templates: Template[];
  taxPayments: TaxPaymentRecord[];
}
export const VAT_THRESHOLD = 30000;
export const treatments: Record<Treatment, string> = {
  standard: "Standard VAT · 18%",
  reduced: "Reduced VAT · 8%",
  zero: "Zero-rated · 0%",
  exempt: "VAT exempt",
  outside: "Outside Kosovo VAT scope",
  reverse: "Reverse charge",
  unregistered: "Not VAT registered",
};
export const serviceSuggestions = [
  "Website design",
  "UI/UX design",
  "Frontend development",
  "Website development",
  "Landing page development",
  "Website maintenance",
  "Design systems",
  "Custom development",
  "Monthly retainer",
  "Consulting",
];
export const emptyBusiness: Business = {
  name: "Pleurat Pllana",
  address: "",
  email: "",
  phone: "",
  website: "",
  logo: "",
  registrationNumber: "",
  fiscalNumber: "",
  vatNumber: "",
  vatRegistered: false,
  vatDate: "",
  standardVatRate: 18,
  reducedVatRate: 8,
  vatRegistrationThreshold: VAT_THRESHOLD,
  defaultTreatment: "standard",
  pricesInclusive: false,
  bankName: "",
  iban: "",
  swift: "",
  payoneerEmail: "",
  payoneerCustomerId: "",
  payoneerInstructions: "",
  currency: "EUR",
  prefix: "INV-",
  nextNumber: 1,
  paymentTerms: 14,
  notes: "",
  defaultTemplate: "editorial",
  legalTerms: "",
  legalEntityType: "individual-business",
  incomeTaxRegime: "unconfigured",
  activityType: "services",
  annualGrossIncome: 0,
  grossTaxRate: 9,
  incomeTaxRate: 10,
  pensionRate: 10,
  estimatedQuarterlyPensionBase: 0,
  estimatedQuarterlyTaxableProfit: 0,
  minimumQuarterlyPension: 150,
};
export const emptyClient: Omit<Client, "id"> = {
  name: "",
  company: "",
  email: "",
  website: "",
  phone: "",
  address: "",
  country: "Kosovo",
  type: "Business",
  taxId: "",
  currency: "EUR",
  paymentTerms: 14,
  notes: "",
  logo: "",
};
export const uid = () => crypto.randomUUID();
export const DEFAULT_INVOICE_TERMS = [
  "Payment: Payment is due within 7 days of the invoice date.",
  "Service suspension: Non payment may result in suspension or removal of the implemented tracking service until the outstanding balance is settled.",
] as const;
export const DEFAULT_INVOICE_PAYMENT_TERMS = 7;
export const today = () => new Date().toISOString().slice(0, 10);
export function dueDate(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const money = (v: Decimal.Value) => new Decimal(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
export function calculate(
  invoice: Pick<
    Invoice,
    "items" | "discount" | "treatment" | "pricesInclusive" | "business" | "payments"
  >,
) {
  const rate = invoice.business.vatRegistered
    ? invoice.treatment === "standard"
      ? invoice.business.standardVatRate
      : invoice.treatment === "reduced"
        ? invoice.business.reducedVatRate
        : 0
    : 0;
  const grossLines = invoice.items.map((i) =>
    money(
      new Decimal(Number.isFinite(i.price) ? i.price : 0).mul(
        Number.isFinite(i.quantity) ? i.quantity : 0,
      ),
    ),
  );
  const original = grossLines.reduce((a, b) => a.add(b), new Decimal(0));
  const discountPercent = Math.min(
    100,
    Math.max(0, Number.isFinite(invoice.discount) ? invoice.discount : 0),
  );
  const discount = money(original.mul(new Decimal(discountPercent).div(100)));
  const discounted = money(original.sub(discount));
  const net =
    rate && invoice.pricesInclusive
      ? money(discounted.div(new Decimal(1).add(new Decimal(rate).div(100))))
      : discounted;
  const vat = rate
    ? invoice.pricesInclusive
      ? money(discounted.sub(net))
      : money(net.mul(rate).div(100))
    : new Decimal(0);
  const total = money(net.add(vat));
  const paid = money(
    invoice.payments.reduce(
      (a, p) => a.add(Number.isFinite(p.amount) ? p.amount : 0),
      new Decimal(0),
    ),
  );
  return {
    subtotal: original.toNumber(),
    discount: discount.toNumber(),
    net: net.toNumber(),
    vat: vat.toNumber(),
    total: total.toNumber(),
    paid: paid.toNumber(),
    balance: Decimal.max(0, total.sub(paid)).toNumber(),
    rate,
    showVat: true,
  };
}
export function formatMoney(amount: number, currency: Currency = "EUR") {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(amount);
}
export function displayDate(date: string) {
  return date
    ? new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";
}
export function invoiceStatus(invoice: Invoice, _now = today()): Status {
  if (invoice.status === "Draft" || invoice.status === "Cancelled") return invoice.status;
  return invoice.statusOverride ?? "Unpaid";
}
export function applyInvoiceStatus(invoice: Invoice, value: Status): Invoice {
  if (value === "Cancelled") return { ...invoice, status: "Cancelled", statusOverride: undefined };
  if (value === "Draft") return { ...invoice, status: "Draft", statusOverride: undefined, issuedAt: "" };
  return { ...invoice, status: "Sent", issuedAt: invoice.issuedAt || new Date().toISOString(), statusOverride: value };
}
export function availableInvoiceStatuses(invoice: Invoice): Status[] {
  return INVOICE_STATUS_OPTIONS.filter(status => status !== "Draft" || invoice.status === "Draft");
}
export function taxSuggestion(
  business: Business,
  client: Client | null,
): { treatment: Treatment; review: boolean; reason: string } {
  if (!business.vatRegistered)
    return {
      treatment: "unregistered",
      review: false,
      reason: "No VAT is charged because your business is not VAT registered.",
    };
  if (!client || client.country.trim().toLowerCase() === "kosovo")
    return {
      treatment: "standard",
      review: false,
      reason: `Ordinary domestic supplies: standard ${business.standardVatRate}% VAT unless a reduced, exempt, or zero-rated supply applies.`,
    };
  if (client.type === "Business")
    return {
      treatment: "outside",
      review: true,
      reason:
        "International B2B service: suggested outside Kosovo VAT scope under the general place-of-supply rule. Verify business status, service exceptions, and any reverse-charge wording.",
    };
  return {
    treatment: "standard",
    review: true,
    reason:
      "International individual: general B2C rules may apply, but electronically supplied services and other exceptions need review. Confirm the service and place of supply.",
  };
}
export function turnover(invoices: Invoice[], year = new Date().getFullYear(), threshold = VAT_THRESHOLD) {
  const value = invoices
    .filter(
      (i) =>
        i.status === "Sent" && i.qualifyingTurnover && Number(i.issueDate.slice(0, 4)) === year,
    )
    .reduce(
      (sum, i) =>
        sum.add(new Decimal(calculate(i).net).mul(i.currency === "EUR" ? 1 : i.exchangeRate)),
      new Decimal(0),
    );
  const amount = money(value).toNumber();
  return {
    amount,
    remaining: Math.max(0, threshold - amount),
    percent: (amount / threshold) * 100,
    exceeded: amount > threshold,
    approaching: amount >= threshold * 0.8,
  };
}

/** Estimate business liabilities separately from customer invoice totals. */
export function quarterlyTaxEstimate(
  business: Business,
  invoices: Invoice[],
  year = new Date().getFullYear(),
) {
  const realizedAnnualGrossIncome = money(
    invoices
      .filter(
        (invoice) =>
          invoice.status === "Sent" &&
          invoice.qualifyingTurnover &&
          Number(invoice.issueDate.slice(0, 4)) === year,
      )
      .reduce(
        (sum, invoice) =>
          sum.add(
            new Decimal(calculate(invoice).net).mul(
              invoice.currency === "EUR" ? 1 : invoice.exchangeRate,
            ),
          ),
        new Decimal(0),
      ),
  ).toNumber();
  const annualGrossIncome = Math.max(business.annualGrossIncome || 0, realizedAnnualGrossIncome);
  const eligible =
    business.incomeTaxRegime === "gross-turnover" &&
    ((business.legalEntityType === "individual-business" && annualGrossIncome <= 50_000) ||
      (business.legalEntityType === "company" && annualGrossIncome <= 30_000));
  const rate = Math.max(0, Math.min(100, business.grossTaxRate || 0));
  const netRate = Math.max(0, Math.min(100, business.incomeTaxRate || 0));
  const pensionRate = Math.max(0, Math.min(100, business.pensionRate || 0));
  const quarters = [1, 2, 3, 4].map((quarter) => {
    const amount = money(
      invoices
        .filter((invoice) => {
          const month = Number(invoice.issueDate.slice(5, 7));
          return (
            invoice.status === "Sent" &&
            invoice.qualifyingTurnover &&
            Number(invoice.issueDate.slice(0, 4)) === year &&
            Math.ceil(month / 3) === quarter
          );
        })
        .reduce(
          (sum, invoice) =>
            sum.add(
              new Decimal(calculate(invoice).net).mul(
                invoice.currency === "EUR" ? 1 : invoice.exchangeRate,
              ),
            ),
          new Decimal(0),
        ),
    ).toNumber();
    const taxableProfit = Math.max(0, business.estimatedQuarterlyTaxableProfit || 0);
    const incomeTax = eligible
      ? amount > 0 ? Math.max(37.5, amount * rate / 100) : 0
      : business.incomeTaxRegime === "net-profit" || business.incomeTaxRegime === "corporate"
        ? money(taxableProfit * netRate / 100).toNumber()
        : null;
    const pensionBase = Math.max(0, business.estimatedQuarterlyPensionBase || 0);
    const pension = business.legalEntityType === "individual-business"
      ? eligible
        ? amount > 0 ? Math.max(business.minimumQuarterlyPension || 0, (incomeTax ?? 0) / 3) : 0
        : business.incomeTaxRegime === "net-profit"
          ? pensionBase > 0 ? Math.max(business.minimumQuarterlyPension || 0, pensionBase * Math.max(10, Math.min(30, pensionRate)) / 100) : 0
          : 0
      : 0;
    return {
      quarter,
      grossIncome: amount,
      incomeTax: incomeTax === null ? null : money(incomeTax).toNumber(),
      pensionBase,
      pension: money(pension).toNumber(),
    };
  });
  return {
    eligible,
    configured: business.incomeTaxRegime !== "unconfigured",
    annualGrossIncome,
    quarters,
    incomeTaxTotal: quarters.reduce((sum, quarter) => sum + (quarter.incomeTax ?? 0), 0),
    pensionTotal: quarters.reduce((sum, quarter) => sum + quarter.pension, 0),
  };
}
function el(
  kind: ElementKind,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  text = "",
  fontSize = 12,
): Element {
  return {
    id: kind,
    kind,
    name,
    x,
    y,
    width,
    height,
    text,
    fontSize,
    fontFamily: "Geist",
    fontWeight: 400,
    letterSpacing: 0,
    align: "left",
    color: "ink",
    background: kind === "business" ? "ink" : "transparent",
    padding: kind === "business" ? 14 : 0,
    hidden: false,
    locked: kind === "business",
  };
}
export const editorialTemplate: Template = {
  id: "editorial",
  name: "The Editorial",
  description: "Quiet confidence. Precise by design.",
  paper: "white",
  elements: [
    el("business", "Business information", 32, 32, 200, 360),
    el("meta", "Invoice details", 290, 32, 472, 58),
    el("client", "Bill to", 290, 110, 310, 142),
    el("heading", "Services heading", 32, 380, 730, 48, "Services", 34),
    el("services", "Line items", 32, 444, 730, 250),
    el("totals", "Invoice totals", 470, 725, 292, 144),
    el("bank", "Bank details", 32, 930, 335, 130),
    el("terms", "Terms & notes", 425, 930, 337, 130),
    el("footer", "Footer", 32, 1086, 730, 16),
  ],
};
export const DEFAULT_ISSUER_FIELDS: IssuerField[] = ["logo", "name", "website", "email", "phone", "address", "registrationNumber"];
export const DEFAULT_RECIPIENT_FIELDS: RecipientField[] = ["company", "website", "email", "phone", "address"];
function withCompanyLogoElement(elements: Element[]): Element[] {
  if (elements.some((element) => element.kind === "logo")) return normalizeIssuerLogoPosition(elements);
  const issuer = elements.find((element) => element.kind === "business");
  return [
    ...structuredClone(elements),
    el(
      "logo",
      "Company logo",
      (issuer?.x ?? 32) + 14,
      (issuer?.y ?? 32) + 14,
      Math.min(140, (issuer?.width ?? 178) - 28),
      46,
    ),
  ];
}
export function normalizeIssuerLogoPosition(elements: Element[]): Element[] {
  const next = structuredClone(elements);
  const issuer = next.find((element) => element.kind === "business");
  const logo = next.find((element) => element.kind === "logo");
  // Older defaults reserved a heading above the logo. Move only that original
  // default placement; deliberately positioned logos remain user-controlled.
  if (issuer && logo && logo.x === issuer.x + 14 && logo.y === issuer.y + 38) {
    logo.y = issuer.y + 14;
  }
  return next;
}
export function initialData(): StudioData {
  return {
    version: 1,
    business: { ...emptyBusiness },
    clients: [],
    invoices: [],
    templates: [structuredClone(editorialTemplate)],
    taxPayments: [],
  };
}
export function previewInvoice(data: StudioData): Invoice {
  const template =
    data.templates.find((t) => t.id === data.business.defaultTemplate) ?? editorialTemplate;
  return {
    id: "template-preview",
    name: "Preview",
    number: "INV-0001",
    issueDate: "",
    dueDate: "",
    client: null,
    currency: data.business.currency,
    items: [
      { id: "preview-line", description: "Website design", detail: "", quantity: 1, price: 0 },
    ],
    discount: 0,
    treatment: data.business.vatRegistered ? data.business.defaultTreatment : "unregistered",
    pricesInclusive: data.business.pricesInclusive,
    taxBasis: "",
    taxReviewed: false,
    qualifyingTurnover: false,
    exchangeRate: 1,
    notes: "",
    paymentInstructions: data.business.notes,
    paymentMethod: "bank",
    paymentTerms: data.business.paymentTerms,
    legalTerms: data.business.legalTerms,
    terms: [],
    paymentSummaryFields: ["subtotal", "taxes", "total"],
    customPaymentSummary: [],
    issuerFields: [...DEFAULT_ISSUER_FIELDS],
    recipientFields: [...DEFAULT_RECIPIENT_FIELDS],
    business: structuredClone(data.business),
    elements: withCompanyLogoElement(template.elements),
    paper: template.paper,
    status: "Draft",
    issuedAt: "",
    payments: [],
    createdAt: "",
    updatedAt: "",
  };
}
export function createInvoice(data: StudioData, base?: Invoice, paymentMethod: PaymentMethod = "bank"): Invoice {
  const template =
    data.templates.find((t) => t.id === data.business.defaultTemplate) ?? editorialTemplate;
  const date = today();
  const paymentTerms = base?.paymentTerms ?? DEFAULT_INVOICE_PAYMENT_TERMS;
  const terms = base
    ? structuredClone(base.terms)
    : [
        ...DEFAULT_INVOICE_TERMS.map(text => ({ id: uid(), text })),
        ...data.business.legalTerms
          .split(/\r?\n/)
          .map(text => text.trim())
          .filter(text => text && !DEFAULT_INVOICE_TERMS.some(defaultTerm => defaultTerm.toLowerCase() === text.toLowerCase()))
          .map(text => ({ id: uid(), text })),
      ];
  return {
    id: uid(),
    name: base ? `${base.name} · copy` : "Untitled invoice",
    number: `${data.business.prefix}${String(data.business.nextNumber).padStart(4, "0")}`,
    issueDate: date,
    dueDate: dueDate(date, paymentTerms),
    client: base?.client ? structuredClone(base.client) : null,
    currency: base?.currency ?? data.business.currency,
    items: base
      ? structuredClone(base.items)
      : [{ id: uid(), description: "Website design", detail: "", quantity: 1, price: 0 }],
    discount: base?.discount ?? 0,
    treatment: data.business.vatRegistered ? data.business.defaultTreatment : "unregistered",
    pricesInclusive: data.business.pricesInclusive,
    taxBasis: "",
    taxReviewed: false,
    qualifyingTurnover: true,
    exchangeRate: 1,
    notes: base?.notes ?? "",
    paymentInstructions: base?.paymentInstructions ?? (paymentMethod === "payoneer" ? data.business.payoneerInstructions : data.business.notes),
    paymentMethod: base?.paymentMethod ?? paymentMethod,
    paymentTerms,
    legalTerms: base?.legalTerms ?? data.business.legalTerms,
    terms,
    paymentSummaryFields: [...(base?.paymentSummaryFields ?? ["subtotal", "taxes", "total"])],
    customPaymentSummary: structuredClone(base?.customPaymentSummary ?? []),
    issuerFields: [...(base?.issuerFields ?? DEFAULT_ISSUER_FIELDS)],
    recipientFields: [...(base?.recipientFields ?? DEFAULT_RECIPIENT_FIELDS)],
    business: structuredClone(data.business),
    elements: withCompanyLogoElement(base?.elements ?? template.elements),
    paper: base?.paper ?? template.paper,
    status: "Draft",
    issuedAt: "",
    payments: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function createInvoiceFromIssued(data: StudioData, source: Invoice, paymentMethod: PaymentMethod): Invoice {
  const draft = createInvoice(data, source, paymentMethod);
  const sourceBusiness = source.business;
  const business = structuredClone({
    ...data.business,
    ...sourceBusiness,
    bankName: sourceBusiness.bankName || data.business.bankName,
    iban: sourceBusiness.iban || data.business.iban,
    swift: sourceBusiness.swift || data.business.swift,
    payoneerEmail: sourceBusiness.payoneerEmail || data.business.payoneerEmail,
    payoneerCustomerId: sourceBusiness.payoneerCustomerId || data.business.payoneerCustomerId,
    payoneerInstructions: sourceBusiness.payoneerInstructions || data.business.payoneerInstructions,
    notes: sourceBusiness.notes || data.business.notes,
  });
  const paymentInstructions = source.paymentMethod === paymentMethod
    ? source.paymentInstructions
    : paymentMethod === "payoneer"
      ? business.payoneerInstructions
      : business.notes;

  return {
    ...draft,
    treatment: source.treatment,
    pricesInclusive: source.pricesInclusive,
    taxBasis: source.taxBasis,
    taxReviewed: false,
    qualifyingTurnover: source.qualifyingTurnover,
    exchangeRate: source.exchangeRate,
    paymentMethod,
    paymentInstructions,
    business,
  };
}
export function updateDraft(existing: Invoice, next: Invoice): Invoice {
  if (existing.status !== "Draft")
    throw new Error("Issued invoices cannot be edited. Create a new version instead.");
  return { ...next, id: existing.id, updatedAt: new Date().toISOString() };
}
export function addPayment(invoice: Invoice, payment: Payment): Invoice {
  if (invoice.status !== "Sent") throw new Error("Only issued invoices can receive payments.");
  if (
    !Number.isFinite(payment.amount) ||
    payment.amount <= 0 ||
    money(payment.amount).gt(calculate(invoice).balance)
  )
    throw new Error("Payment must be positive and cannot exceed the remaining balance.");
  return {
    ...invoice,
    payments: [...invoice.payments, payment],
    updatedAt: new Date().toISOString(),
  };
}
export function validBackup(raw: unknown): raw is StudioData {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as Record<string, unknown>;
  const object = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === "object" && !Array.isArray(value);
  const has = (value: unknown, fields: string[]): value is Record<string, unknown> =>
    object(value) && fields.every((field) => field in value);
  const validImageRefs = (value: unknown) => value === undefined || (Array.isArray(value) && value.length <= 12 && value.every(image => has(image, ["id", "name"]) && typeof image["id"] === "string" && typeof image["name"] === "string"));
  if (
    r["version"] !== 1 ||
    !has(r["business"], ["name", "currency", "vatRegistered", "nextNumber"]) ||
    !Array.isArray(r["clients"]) ||
    !Array.isArray(r["invoices"]) ||
    !Array.isArray(r["templates"])
  )
    return false;
  if (!r["clients"].every((c) => has(c, ["id", "name", "country", "currency"]))) return false;
  if (!r["clients"].every(c => validImageRefs((c as Record<string, unknown>)["images"]))) return false;
  if (r["imageAssets"] !== undefined) {
    if (!object(r["imageAssets"])) return false;
    let storedChars = 0;
    for (const asset of Object.values(r["imageAssets"])) {
      if (!has(asset, ["dataUrl", "width", "height"]) || typeof asset["dataUrl"] !== "string" || !asset["dataUrl"].startsWith("data:image/webp;base64,") || asset["dataUrl"].length > 160_000 || typeof asset["width"] !== "number" || asset["width"] < 1 || asset["width"] > 600 || typeof asset["height"] !== "number" || asset["height"] < 1 || asset["height"] > 600) return false;
      storedChars += asset["dataUrl"].length;
    }
    if (storedChars > 1_500_000) return false;
  }
  if (
    !r["templates"].every(
      (t) => has(t, ["id", "name", "elements", "paper"]) && Array.isArray(t["elements"]),
    )
  )
    return false;
  return r["invoices"].every((i) => {
    if (!(has(i, ["id", "number", "status", "items", "payments", "business", "elements", "currency"]) &&
      Array.isArray(i["items"]) && Array.isArray(i["payments"]) && Array.isArray(i["elements"]) &&
      has(i["business"], ["name", "currency", "vatRegistered"]))) return false;
    return (i["items"] as unknown[]).every(item => validImageRefs((item as Record<string, unknown>)["images"]));
  });
}

const sameData = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Three-way merge for cross-tab saves; unchanged leaves take the other tab's latest value. */
export function mergeConcurrentState<T>(base: T, local: T, remote: T): T {
  const merge = (before: unknown, ours: unknown, theirs: unknown): unknown => {
    if (sameData(ours, before)) return theirs;
    if (sameData(theirs, before) || sameData(ours, theirs)) return ours;
    if (Array.isArray(before) && Array.isArray(ours) && Array.isArray(theirs)) {
      const identify = (rows: unknown[]) => rows.every(row => isRecord(row) && typeof row["id"] === "string");
      if (identify(before) && identify(ours) && identify(theirs)) {
        const beforeMap = new Map(before.map(row => [(row as { id: string }).id, row]));
        const ourMap = new Map(ours.map(row => [(row as { id: string }).id, row]));
        const theirMap = new Map(theirs.map(row => [(row as { id: string }).id, row]));
        const ids = new Set([...beforeMap.keys(), ...ourMap.keys(), ...theirMap.keys()]);
        const result = new Map<string, unknown>();
        for (const id of ids) {
          const b = beforeMap.get(id), l = ourMap.get(id), r = theirMap.get(id);
          if (b !== undefined && l === undefined) {
            if (r !== undefined && !sameData(r, b)) result.set(id, r);
            continue;
          }
          if (b !== undefined && r === undefined) {
            if (l !== undefined && !sameData(l, b)) result.set(id, l);
            continue;
          }
          if (l !== undefined && r !== undefined) result.set(id, merge(b, l, r));
          else if (l !== undefined) result.set(id, l);
          else if (r !== undefined) result.set(id, r);
        }
        const baseOrder = before.map(row => (row as { id: string }).id).filter(id => ourMap.has(id));
        const ourOrder = ours.map(row => (row as { id: string }).id).filter(id => beforeMap.has(id));
        const localReordered = !sameData(baseOrder, ourOrder);
        const preferred = localReordered ? ours : theirs;
        const secondary = localReordered ? theirs : ours;
        return [...new Set([
          ...preferred.map(row => (row as { id: string }).id),
          ...secondary.map(row => (row as { id: string }).id),
        ])].flatMap(id => result.has(id) ? [result.get(id)] : []);
      }
      return ours;
    }
    if (isRecord(before) && isRecord(ours) && isRecord(theirs)) {
      const merged: Record<string, unknown> = {};
      for (const key of new Set([...Object.keys(before), ...Object.keys(ours), ...Object.keys(theirs)])) {
        const bHas = Object.hasOwn(before, key), lHas = Object.hasOwn(ours, key), rHas = Object.hasOwn(theirs, key);
        const b = before[key], l = ours[key], r = theirs[key];
        if (bHas && !lHas) {
          if (rHas && !sameData(r, b)) merged[key] = r;
        } else if (bHas && !rHas) {
          if (lHas && !sameData(l, b)) merged[key] = l;
        } else if (lHas && rHas) merged[key] = merge(b, l, r);
        else if (lHas) merged[key] = l;
        else if (rHas) merged[key] = r;
      }
      return merged;
    }
    return ours;
  };
  return merge(base, local, remote) as T;
}

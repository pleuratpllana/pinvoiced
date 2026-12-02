import { strFromU8, unzipSync } from "fflate";
import type { Client, Currency } from "./model";

export type ImportedClientValues = Partial<Omit<Client, "id" | "logo">>;
export interface ClientImportResult { values: ImportedClientValues; fieldsFound: number; multipleRecords: boolean }

const aliases: Record<keyof ImportedClientValues, string[]> = {
  name: ["name", "full name", "contact name", "contact person", "client name", "primary contact"],
  company: ["company", "company name", "business", "business name", "organization", "organisation", "legal name"],
  email: ["email", "e mail", "email address", "contact email"],
  website: ["website", "web site", "url", "company website"],
  phone: ["phone", "telephone", "mobile", "phone number", "contact number"],
  address: ["address", "billing address", "street", "street address", "postal address"],
  country: ["country", "billing country"],
  type: ["type", "client type", "customer type"],
  taxId: ["tax id", "tax number", "vat", "vat number", "vat id", "tax identification number", "tin"],
  currency: ["currency", "default currency"],
  paymentTerms: ["payment terms", "payment terms days", "terms", "due in days"],
  notes: ["notes", "note", "memo", "additional information", "description"],
};
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const aliasLookup = new Map(Object.entries(aliases).flatMap(([field, names]) => names.map(name => [normalize(name), field as keyof ImportedClientValues] as const)));
const valueText = (value: unknown) => typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
async function readText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read file text."));
    reader.onerror = () => reject(new Error("Could not read file text."));
    reader.readAsText(file);
  });
}
async function readBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === "function") return new Uint8Array(await file.arrayBuffer());
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => reader.result instanceof ArrayBuffer ? resolve(new Uint8Array(reader.result)) : reject(new Error("Could not read file data."));
    reader.onerror = () => reject(new Error("Could not read file data."));
    reader.readAsArrayBuffer(file);
  });
}

function mapRows(rows: Array<[string, unknown]>): ClientImportResult {
  const values: ImportedClientValues = {};
  const parts: string[] = [];
  for (const [rawKey, rawValue] of rows) {
    const key = normalize(rawKey);
    const text = valueText(rawValue);
    if (!text) continue;
    const field = aliasLookup.get(key);
    if (field === "address") values.address = text;
    else if (field === "name") values.name = text;
    else if (field === "company") values.company = text;
    else if (field === "email") values.email = text;
    else if (field === "website") values.website = text;
    else if (field === "phone") values.phone = text;
    else if (field === "country") values.country = text;
    else if (field === "taxId") values.taxId = text;
    else if (field === "notes") values.notes = text;
    else if (field === "type") {
      if (/individual|person/i.test(text)) values.type = "Individual";
      else if (/business|company|organization/i.test(text)) values.type = "Business";
    }
    else if (field === "currency" && ["EUR", "USD", "GBP", "CHF"].includes(text.toUpperCase())) values.currency = text.toUpperCase() as Currency;
    else if (field === "paymentTerms") {
      const days = Number.parseInt(text, 10);
      if (Number.isFinite(days) && days >= 0 && days <= 365) values.paymentTerms = days;
    } else if (["street", "street address", "city", "town", "state", "province", "postal code", "zip", "zip code"].includes(key)) parts.push(text);
  }
  if (!values.address && parts.length) values.address = parts.join(", ");
  const count = Object.values(values).filter(value => value !== undefined && value !== "").length;
  return { values, fieldsFound: count, multipleRecords: false };
}

function flatten(value: unknown, prefix = ""): Array<[string, unknown]> {
  if (Array.isArray(value)) return value.length ? flatten(value[0], prefix) : [];
  if (!value || typeof value !== "object") return prefix ? [[prefix, value]] : [];
  return Object.entries(value).flatMap(([key, child]) => {
    const next = prefix ? `${prefix} ${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) return flatten(child, next);
    return [[key, child] as [string, unknown]];
  });
}

function parseDelimited(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [",", "\t", ";"].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0]!;
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === '"' && quoted && text[i + 1] === '"') { cell += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (!quoted && char === delimiter) { row.push(cell.trim()); cell = ""; }
    else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}
function rowsToPairs(rows: string[][]): Array<[string, unknown]> {
  if (!rows.length) return [];
  const first = rows[0]!;
  const knownHeaders = first.filter(cell => aliasLookup.has(normalize(cell))).length;
  if (knownHeaders > 0 && rows.length > 1) return first.flatMap((header, index) => aliasLookup.has(normalize(header)) ? [[header, rows[1]?.[index] ?? ""] as [string, unknown]] : []);
  return rows.flatMap(row => row.length >= 2 ? [[row[0]!, row.slice(1).join(" ")] as [string, unknown]] : []);
}
function xml(text: string): XMLDocument {
  const document = new DOMParser().parseFromString(text, "application/xml");
  if (document.querySelector("parsererror")) throw new Error("The uploaded file could not be read.");
  return document;
}
function xmlText(element: Element): string { return Array.from(element.getElementsByTagNameNS("*", "t")).map(item => item.textContent ?? "").join(""); }

function parseXlsx(bytes: Uint8Array): string[][] {
  const files = unzipSync(bytes, { filter: file => {
    if (!/^(xl\/sharedStrings\.xml|xl\/workbook\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/worksheets\/sheet\d+\.xml)$/.test(file.name)) return false;
    if (file.originalSize > 16 * 1024 * 1024) throw new Error("This Excel file contains an oversized worksheet.");
    return true;
  } });
  const stringsXml = files["xl/sharedStrings.xml"];
  const shared = stringsXml ? Array.from(xml(strFromU8(stringsXml)).getElementsByTagNameNS("*", "si")).map(xmlText) : [];
  const workbook = files["xl/workbook.xml"];
  if (!workbook) throw new Error("No worksheet was found in this Excel file.");
  const sheetTag = xml(strFromU8(workbook)).getElementsByTagNameNS("*", "sheet")[0];
  const relationId = sheetTag?.getAttribute("r:id");
  const relsBytes = files["xl/_rels/workbook.xml.rels"];
  const rel = relsBytes && relationId ? Array.from(xml(strFromU8(relsBytes)).getElementsByTagNameNS("*", "Relationship")).find(item => item.getAttribute("Id") === relationId) : undefined;
  const target = rel?.getAttribute("Target") ?? "worksheets/sheet1.xml";
  const path = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  const sheet = files[path];
  if (!sheet) throw new Error("The first worksheet in this Excel file could not be read.");
  const doc = xml(strFromU8(sheet));
  return Array.from(doc.getElementsByTagNameNS("*", "row")).slice(0, 3).map(row => Array.from(row.getElementsByTagNameNS("*", "c")).map(cell => {
    const raw = cell.getElementsByTagNameNS("*", "v")[0]?.textContent ?? "";
    return cell.getAttribute("t") === "s" ? shared[Number(raw)] ?? "" : cell.getAttribute("t") === "inlineStr" ? xmlText(cell) : raw;
  }));
}

async function extractPdf(file: File): Promise<string> {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const document = await pdfjs.getDocument({ data: await readBytes(file) }).promise;
  if (document.numPages > 30) throw new Error("This PDF has too many pages to import. Please use a file with 30 pages or fewer.");
  const pages: string[] = [];
  for (let i = 1; i <= document.numPages; i++) {
    const page = await document.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map(item => "str" in item ? `${item.str}${item.hasEOL ? "\n" : " "}` : "").join(""));
  }
  return pages.join("\n");
}

async function textFromFile(file: File, ext: string): Promise<string> {
  if (ext === "pdf") return extractPdf(file);
  if (ext === "docx") {
    const files = unzipSync(await readBytes(file), { filter: entry => {
      if (entry.name !== "word/document.xml") return false;
      if (entry.originalSize > 16 * 1024 * 1024) throw new Error("This Word document contains oversized content.");
      return true;
    } });
    const document = files["word/document.xml"];
    if (!document) throw new Error("No readable Word document content was found.");
    const doc = xml(strFromU8(document));
    const paragraphs = Array.from(doc.getElementsByTagNameNS("*", "p")).map(paragraph => Array.from(paragraph.getElementsByTagNameNS("*", "t")).map(item => item.textContent ?? "").join(""));
    const tableRows = Array.from(doc.getElementsByTagNameNS("*", "tr")).map(row => Array.from(row.getElementsByTagNameNS("*", "tc")).map(cell => Array.from(cell.getElementsByTagNameNS("*", "t")).map(item => item.textContent ?? "").join(" ")).filter(Boolean).join(": "));
    return [...paragraphs, ...tableRows].filter(Boolean).join("\n");
  }
  return readText(file);
}

function parsePlainText(text: string): Array<[string, unknown]> {
  const rows: Array<[string, unknown]> = [];
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const match = line.match(/^\s*([^:|\t]{2,50})\s*[:|\t]\s*(.*?)\s*$/);
    if (match && aliasLookup.has(normalize(match[1]!))) rows.push([match[1]!, match[2]!]);
    else if (aliasLookup.has(normalize(line)) && lines[i + 1]) rows.push([line, lines[i + 1]!]);
  }
  if (!rows.some(([key]) => normalize(key) === "email")) {
    const email = text.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/)?.[0]; if (email) rows.push(["email", email]);
  }
  if (!rows.some(([key]) => normalize(key) === "website")) {
    const website = text.match(/https?:\/\/[^\s,;]+/)?.[0]; if (website) rows.push(["website", website.replace(/[.)]+$/, "")]);
  }
  return rows;
}

export async function importClientFile(file: File): Promise<ClientImportResult> {
  if (file.size > 10 * 1024 * 1024) throw new Error("Choose a file smaller than 10 MB.");
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!["json", "csv", "tsv", "xlsx", "pdf", "docx"].includes(ext)) {
    if (["xls", "doc"].includes(ext)) throw new Error("Please save this file as .xlsx or .docx, then upload it again.");
    throw new Error("Unsupported file type. Use JSON, XLSX, CSV, PDF, or DOCX.");
  }
  try {
    let pairs: Array<[string, unknown]> = [];
    let multipleRecords = false;
    if (ext === "json") {
      const parsed: unknown = JSON.parse(await readText(file));
      const record = Array.isArray(parsed) ? parsed[0] : parsed;
      multipleRecords = Array.isArray(parsed) && parsed.length > 1;
      pairs = flatten(record);
    } else if (["csv", "tsv"].includes(ext)) pairs = rowsToPairs(parseDelimited(await readText(file)));
    else if (ext === "xlsx") pairs = rowsToPairs(parseXlsx(await readBytes(file)));
    else pairs = parsePlainText(await textFromFile(file, ext));
    const result = mapRows(pairs);
    if (!result.fieldsFound) throw new Error("No client details were recognized. You can still enter the information manually.");
    return { ...result, multipleRecords };
  } catch (error) {
    if (error instanceof Error && (error.message.startsWith("No client") || error.message.startsWith("Please save") || error.message.startsWith("Unsupported") || error.message.startsWith("Choose") || error.message.startsWith("This PDF") || error.message.startsWith("This Excel") || error.message.startsWith("This Word"))) throw error;
    throw new Error("This file could not be read. Try another file or enter the details manually.");
  }
}

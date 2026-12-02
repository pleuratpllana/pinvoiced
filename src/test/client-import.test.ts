import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { importClientFile } from "@/lib/invoice/client-import";

describe("importClientFile", () => {
  it("maps a JSON client record and only returns available fields", async () => {
    const result = await importClientFile(new File([JSON.stringify({ company_name: "Acme", email: "billing@acme.test", "VAT number": "X123" })], "client.json"));
    expect(result.values).toMatchObject({ company: "Acme", email: "billing@acme.test", taxId: "X123" });
    expect(result.values.name).toBeUndefined();
    expect(result.fieldsFound).toBe(3);
  });

  it("maps the first data row in a CSV with quoted values", async () => {
    const result = await importClientFile(new File(['Name,Company,Email,Address\n"Rina Example","Acme, Inc.",rina@example.test,"1 Main Street, Pristina"'], "client.csv"));
    expect(result.values).toMatchObject({ name: "Rina Example", company: "Acme, Inc.", email: "rina@example.test", address: "1 Main Street, Pristina" });
  });

  it("reads contact fields from the first worksheet in an Excel file", async () => {
    const bytes = zipSync({
      "xl/workbook.xml": strToU8('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Clients" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      "xl/_rels/workbook.xml.rels": strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
      "xl/worksheets/sheet1.xml": strToU8('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row><c t="inlineStr"><is><t>Name</t></is></c><c t="inlineStr"><is><t>Email</t></is></c></row><row><c t="inlineStr"><is><t>Rina</t></is></c><c t="inlineStr"><is><t>rina@example.test</t></is></c></row></sheetData></worksheet>'),
    });
    const result = await importClientFile(new File([bytes], "client.xlsx"));
    expect(result.values).toMatchObject({ name: "Rina", email: "rina@example.test" });
  });

  it("reads client details from Word document tables", async () => {
    const bytes = zipSync({ "word/document.xml": strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Company</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Acme</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>') });
    const result = await importClientFile(new File([bytes], "client.docx"));
    expect(result.values.company).toBe("Acme");
  });

  it("provides actionable feedback for unsupported and unrecognized files", async () => {
    await expect(importClientFile(new File(["data"], "old.doc"))).rejects.toThrow(/save this file as .xlsx or .docx/i);
    await expect(importClientFile(new File(["random contents"], "client.csv"))).rejects.toThrow(/No client details were recognized/i);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, statSync, unlinkSync } from "node:fs";
import { containImage, createInvoicePdf, downloadInvoicePdf } from "@/components/invoice/document";
import { emptyClient, initialData, previewInvoice } from "@/lib/invoice/model";

afterEach(() => vi.clearAllMocks());

describe("invoice PDF download", () => {
  it("contains square, landscape, and portrait logos without changing their aspect ratios", () => {
    expect(containImage(100, 100, 140, 46)).toEqual({ width: 46, height: 46, offsetX: 47, offsetY: 0 });
    expect(containImage(400, 200, 140, 46)).toEqual({ width: 92, height: 46, offsetX: 24, offsetY: 0 });
    expect(containImage(200, 400, 140, 46)).toEqual({ width: 23, height: 46, offsetX: 58.5, offsetY: 0 });
  });

  it("builds a vector PDF from invoice data without canvas or DOM rendering", async () => {
    const canvasExport = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL");
    const invoice = previewInvoice(initialData());
    invoice.number = "VECTOR-001";
    invoice.business.name = "Northwind Studio";
    invoice.client = {
      ...emptyClient,
      id: "client-1",
      name: "Alex Buyer",
      company: "Buyer Co",
    };
    invoice.business.registrationNumber = "FBN-123";
    invoice.paymentInstructions = "Use PO-42 as the payment reference";
    invoice.customPaymentSummary = [{ id: "custom-1", label: "Purchase order", value: "PO-42" }];
    invoice.items = [
      {
        id: "1",
        description: "Design services",
        detail: "Website refresh",
        quantity: 2,
        price: 500,
      },
      ...Array.from({ length: 12 }, (_, i) => ({
        id: String(i + 2),
        description: `Additional service ${i}`,
        detail: "",
        quantity: 1,
        price: 10,
      })),
    ];
    invoice.elements = invoice.elements.map((element) =>
      element.kind === "heading" ? { ...element, color: "oklch(45% 0.12 250)" } : element,
    );
    const pdf = await createInvoicePdf(invoice);

    expect(pdf.output("arraybuffer")).toBeInstanceOf(ArrayBuffer);
    expect(pdf.output("arraybuffer").byteLength).toBeGreaterThan(1000);
    expect(pdf.internal.getNumberOfPages()).toBeGreaterThan(1);
    const pdfPageCommands = pdf.internal.pages.flat().join("\n");
    expect(pdfPageCommands).toContain("Buyer Co");
    expect(pdfPageCommands).toContain("FBN-123");
    expect(pdfPageCommands).toContain("Purchase order");
    expect(pdfPageCommands).toContain("Use PO-42 as the payment reference");
    expect(canvasExport).not.toHaveBeenCalled();
    expect(document.querySelector(".invoice-pdf-export-host")).toBeNull();
  });

  it("downloads with the invoice number filename", async () => {
    const invoice = previewInvoice(initialData());
    invoice.number = "INV/0001";
    await expect(downloadInvoicePdf(invoice)).resolves.toBeUndefined();
    try {
      expect(statSync("INV-0001.pdf").size).toBeGreaterThan(1000);
    } finally {
      if (existsSync("INV-0001.pdf")) unlinkSync("INV-0001.pdf");
    }
  });
});

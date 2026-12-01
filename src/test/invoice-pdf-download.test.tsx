import { afterEach, describe, expect, it, vi } from "vitest";
import { statSync, unlinkSync } from "node:fs";
import { createInvoicePdf, downloadInvoicePdf } from "@/components/invoice/document";
import { initialData, previewInvoice } from "@/lib/invoice/model";

afterEach(() => vi.clearAllMocks());

describe("invoice PDF download", () => {
  it("builds a vector PDF from invoice data without canvas or DOM rendering", async () => {
    const canvasExport = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL");
    const invoice = previewInvoice(initialData());
    invoice.number = "VECTOR-001";
    invoice.business.name = "Northwind Studio";
    invoice.client = {
      ...initialData().clients[0],
      id: "client-1",
      name: "Alex Buyer",
      company: "Buyer Co",
    };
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
      unlinkSync("INV-0001.pdf");
    }
  });
});

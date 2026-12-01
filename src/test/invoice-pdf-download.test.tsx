import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadInvoicePdf } from "@/components/invoice/document";
import { initialData, previewInvoice } from "@/lib/invoice/model";

const { renderPage, addPage, addImage, save } = vi.hoisted(() => ({
  renderPage: vi.fn(),
  addPage: vi.fn(),
  addImage: vi.fn(),
  save: vi.fn(),
}));

vi.mock("html2canvas", () => ({ default: renderPage }));
vi.mock("jspdf", () => ({
  default: class MockPdf {
    addPage = addPage;
    addImage = addImage;
    save = save;
  },
}));

afterEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = "";
});

describe("invoice PDF download", () => {
  it("renders with the browser CSS engine and saves the resulting PDF", async () => {
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: Promise.resolve() },
    });
    renderPage.mockResolvedValue({
      width: 1588,
      height: 2246,
      toDataURL: () => "data:image/jpeg;base64,rendered-invoice",
    });

    await downloadInvoicePdf(previewInvoice(initialData()));

    expect(renderPage).toHaveBeenCalledOnce();
    const options = renderPage.mock.calls[0]?.[1];
    expect(options).toMatchObject({
      scale: 2,
      foreignObjectRendering: true,
      backgroundColor: null,
    });
    const clonedDocument = document.implementation.createHTMLDocument("PDF clone");
    options?.onclone?.(clonedDocument);
    expect(clonedDocument.documentElement.style.backgroundColor).toBe("transparent");
    expect(clonedDocument.body.style.backgroundColor).toBe("transparent");
    expect(addImage).toHaveBeenCalledWith(
      "data:image/jpeg;base64,rendered-invoice",
      "JPEG",
      0,
      0,
      210,
      297,
      undefined,
      "FAST",
    );
    expect(save).toHaveBeenCalledWith("INV-0001.pdf");
    expect(document.querySelector(".invoice-pdf-export-host")).toBeNull();
  });
});

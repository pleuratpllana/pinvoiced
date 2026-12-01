import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadInvoicePdf } from "@/components/invoice/document";
import { initialData, previewInvoice } from "@/lib/invoice/model";

const { addImage, save, addPage, drawImage } = vi.hoisted(() => ({
  addImage: vi.fn(),
  save: vi.fn(),
  addPage: vi.fn(),
  drawImage: vi.fn(),
}));

vi.mock("jspdf", () => ({
  default: class MockPdf {
    addPage = addPage;
    addImage = addImage;
    save = save;
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("invoice PDF download", () => {
  it("renders the invoice through SVG foreignObject and saves the PDF", async () => {
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: Promise.resolve() },
    });
    let serializedSvg = "";
    const oldCreateObjectURL = URL.createObjectURL;
    const oldRevokeObjectURL = URL.revokeObjectURL;
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn((blob: Blob) => {
        const reader = new FileReader();
        reader.onload = () => { serializedSvg = String(reader.result); };
        reader.readAsText(blob);
        return "blob:invoice-pdf";
      }),
    });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });

    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) { queueMicrotask(() => this.onload?.()); }
    }
    vi.stubGlobal("Image", MockImage);

    const context = { drawImage } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/jpeg;base64,rendered-invoice");

    await downloadInvoicePdf(previewInvoice(initialData()));

    await vi.waitFor(() => expect(serializedSvg).toContain("<foreignObject"));
    expect(serializedSvg).toContain("paper-warm");
    expect(drawImage).toHaveBeenCalledOnce();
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
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: oldCreateObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: oldRevokeObjectURL });
  });
});

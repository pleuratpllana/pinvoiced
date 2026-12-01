import { describe, expect, it } from "vitest";
import { resolveModernColors } from "@/components/invoice/document";

describe("PDF CSS color conversion", () => {
  it("converts modern colors nested in gradients while retaining the surrounding CSS", () => {
    let fillStyle = "";
    const context = {
      get fillStyle() { return fillStyle; },
      set fillStyle(value: string) { fillStyle = value.startsWith("oklch(") ? "rgb(100, 120, 140)" : value; },
      clearRect() {},
      fillRect() {},
      getImageData() { return { data: new Uint8ClampedArray([100, 120, 140, 255]) }; },
    } as unknown as CanvasRenderingContext2D;

    expect(resolveModernColors("linear-gradient(oklch(60% 0.1 240), transparent)", context))
      .toBe("linear-gradient(rgba(100, 120, 140, 1), transparent)");
  });

  it("resolves color-mix functions containing OKLCH through the browser CSS parser", () => {
    let fillStyle = "";
    const probe = {
      style: { color: "", position: "", visibility: "" },
      remove() {},
    };
    const doc = {
      createElement: () => probe,
      body: { append() {} },
      defaultView: { getComputedStyle: () => ({ color: "rgb(44, 55, 66)" }) },
    } as unknown as Document;
    const context = {
      canvas: { ownerDocument: doc },
      get fillStyle() { return fillStyle; },
      set fillStyle(value: string) { fillStyle = value.startsWith("oklch(") ? "rgb(100, 120, 140)" : value; },
      clearRect() {},
      fillRect() {},
      getImageData() { return { data: new Uint8ClampedArray([44, 55, 66, 255]) }; },
    } as unknown as CanvasRenderingContext2D;

    expect(resolveModernColors("color-mix(in oklab, oklch(60% 0.1 240), white)", context))
      .toBe("rgba(44, 55, 66, 1)");
  });

  it("converts OKLCH mathematically when the canvas does not support it", () => {
    let fillStyle = "";
    const context = {
      get fillStyle() { return fillStyle; },
      set fillStyle(value: string) {
        if (value === "#010203") fillStyle = "rgb(1, 2, 3)";
        else if (value.startsWith("rgba(")) fillStyle = value;
      },
      clearRect() {},
      fillRect() {},
      getImageData() { return { data: new Uint8ClampedArray([100, 120, 140, 255]) }; },
    } as unknown as CanvasRenderingContext2D;

    const converted = resolveModernColors("oklch(60% 0.1 240)", context);
    expect(converted).toMatch(/^rgba\(\d+, \d+, \d+, 1\)$/);
    expect(converted).not.toContain("oklch");
  });
});

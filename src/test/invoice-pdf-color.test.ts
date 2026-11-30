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
});

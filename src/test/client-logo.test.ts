import { describe, expect, it } from "vitest";
import { prepareLogoImage } from "@/lib/invoice/logo-image";

describe("logo image validation", () => {
  it("rejects unsupported executable file types before attempting image decoding", async () => {
    const file = new File(["MZ"], "payload.exe", { type: "application/x-msdownload" });
    await expect(prepareLogoImage(file)).rejects.toThrow("Choose a PNG, JPG, WebP, or GIF logo.");
  });

  it("rejects oversized image files before decoding", async () => {
    const file = new File([new Uint8Array(2 * 1024 * 1024 + 1)], "picture.png", { type: "image/png" });
    await expect(prepareLogoImage(file)).rejects.toThrow("Logo files must be 2 MB or smaller.");
  });
});

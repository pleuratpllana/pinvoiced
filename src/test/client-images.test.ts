import { describe, expect, it } from "vitest";
import { prepareClientImage } from "@/lib/invoice/client-images";

describe("client image validation", () => {
  it("rejects unsupported executable file types before attempting image decoding", async () => {
    const file = new File(["MZ"], "payload.exe", { type: "application/x-msdownload" });
    await expect(prepareClientImage(file)).rejects.toThrow("Choose a PNG, JPG, WebP, or GIF image.");
  });

  it("rejects files whose content does not match the declared image type", async () => {
    const file = new File(["not a png"], "picture.png", { type: "image/png" });
    await expect(prepareClientImage(file)).rejects.toThrow("image content does not match");
  });
});

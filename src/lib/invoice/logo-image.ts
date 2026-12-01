/** Prepare a business or client logo using the same limits and treatment. */
export async function prepareLogoImage(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
    throw new Error("Choose a PNG, JPG, WebP, or GIF logo.");
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error("Logo files must be 2 MB or smaller.");
  }
  const original = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read logo"));
    reader.onerror = () => reject(new Error("Could not read logo"));
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = original;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40_000_000) {
    throw new Error("This logo has invalid or excessive dimensions.");
  }
  const scale = Math.min(1, 1200 / image.naturalWidth, 800 / image.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not process logo");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const logo = canvas.toDataURL("image/webp", 0.88);
  if (logo.length > 1_200_000) throw new Error("This logo is too detailed. Choose a smaller image file.");
  return logo;
}

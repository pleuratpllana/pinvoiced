import { uid, type ClientImageAsset } from "./model";

export const MAX_CLIENT_IMAGES = 12;
export const MAX_CLIENT_IMAGE_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_CLIENT_IMAGE_ASSET_CHARS = 160_000;
export const MAX_WORKSPACE_IMAGE_ASSET_CHARS = 1_500_000;

function matchesSignature(bytes: Uint8Array, type: string): boolean {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value);
  if (type === "image/gif") return String.fromCharCode(...bytes.slice(0, 6)) === "GIF87a" || String.fromCharCode(...bytes.slice(0, 6)) === "GIF89a";
  if (type === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("The image could not be read."));
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });
}

function readHeader(file: File): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => reader.result instanceof ArrayBuffer ? resolve(new Uint8Array(reader.result)) : reject(new Error("The image could not be validated."));
    reader.onerror = () => reject(new Error("The image could not be validated."));
    reader.readAsArrayBuffer(file.slice(0, 12));
  });
}

export async function prepareClientImage(file: File): Promise<{ id: string; name: string; asset: ClientImageAsset }> {
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
    throw new Error("Choose a PNG, JPG, WebP, or GIF image.");
  }
  if (file.size <= 0 || file.size > MAX_CLIENT_IMAGE_FILE_BYTES) {
    throw new Error("Each image must be 5 MB or smaller.");
  }
  if (!matchesSignature(await readHeader(file), file.type)) {
    throw new Error("The image content does not match its file type.");
  }

  const source = await readAsDataUrl(file);
  const image = new Image();
  image.src = source;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40_000_000) {
    throw new Error("This image has invalid or excessive dimensions.");
  }
  const scale = Math.min(1, 600 / image.naturalWidth, 600 / image.naturalHeight);
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The image could not be processed.");
  context.drawImage(image, 0, 0, width, height);
  const dataUrl = canvas.toDataURL("image/webp", 0.76);
  if (!dataUrl.startsWith("data:image/webp;base64,") || dataUrl.length > MAX_CLIENT_IMAGE_ASSET_CHARS) {
    throw new Error("This image could not be reduced enough to store safely. Choose a simpler or smaller image.");
  }
  return {
    id: uid(),
    name: file.name.slice(0, 160) || "Client image",
    asset: { dataUrl, width, height },
  };
}

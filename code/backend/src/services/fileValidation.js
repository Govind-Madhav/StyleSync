import { fileTypeFromFile } from "file-type";

const allowedMimes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function assertImageFile(filePath) {
  const detected = await fileTypeFromFile(filePath);
  if (!detected || !allowedMimes.has(detected.mime)) {
    throw new Error("Unsupported image type. Allowed: jpg, png, webp");
  }

  return detected.mime;
}

import { config } from "../config.js";
import fs from "node:fs/promises";

async function toBase64(filePath) {
  const data = await fs.readFile(filePath);
  const ext = filePath.split(".").pop().toLowerCase();
  const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png";
  return `data:${mime};base64,${data.toString("base64")}`;
}

export async function runInference({ jobId, personPath, clothPath, outputPath }) {
  if (!config.falKey) {
    throw new Error("FAL_KEY is missing from environment variables");
  }

  const personBase64 = await toBase64(personPath);
  const clothBase64 = await toBase64(clothPath);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.inferenceTimeoutMs);

  const response = await fetch("https://fal.run/fal-ai/idm-vton", {
    method: "POST",
    headers: {
      "Authorization": `Key ${config.falKey}`,
      "Content-Type": "application/json",
    },
    signal: controller.signal,
    body: JSON.stringify({
      human_image_url: personBase64,
      garment_image_url: clothBase64,
      description: "A photorealistic try-on",
      category: "upper_body" // usually required for IDM-VTON
    }),
  });

  clearTimeout(timeout);

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Fal.ai API failed (${response.status}): ${details}`);
  }

  const result = await response.json();
  
  if (!result.image || !result.image.url) {
    throw new Error("Fal.ai response missing image URL");
  }

  // Download the result image
  const imgResponse = await fetch(result.image.url);
  if (!imgResponse.ok) {
    throw new Error(`Failed to download result image from Fal.ai: ${imgResponse.statusText}`);
  }
  
  const arrayBuffer = await imgResponse.arrayBuffer();
  await fs.writeFile(outputPath, Buffer.from(arrayBuffer));

  return { jobId, resultPath: outputPath };
}

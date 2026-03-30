import { config } from "../config.js";
import fs from "node:fs/promises";

async function toBase64(filePath) {
  const data = await fs.readFile(filePath);
  const ext = filePath.split(".").pop().toLowerCase();
  const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png";
  return `data:${mime};base64,${data.toString("base64")}`;
}

function getPredictionOutputUrl(output) {
  if (!output) {
    return null;
  }

  if (typeof output === "string") {
    return output;
  }

  if (Array.isArray(output)) {
    for (const item of output) {
      if (typeof item === "string") {
        return item;
      }
      if (item && typeof item === "object") {
        if (typeof item.url === "string") {
          return item.url;
        }
        if (item.image && typeof item.image.url === "string") {
          return item.image.url;
        }
      }
    }
    return null;
  }

  if (typeof output === "object") {
    if (typeof output.url === "string") {
      return output.url;
    }
    if (output.image && typeof output.image.url === "string") {
      return output.image.url;
    }
  }

  return null;
}

export async function runInference({ jobId, personPath, clothPath, outputPath }) {
  if (!config.replicateApiToken) {
    throw new Error("REPLICATE_API_TOKEN is missing from environment variables");
  }

  if (!config.replicateModel && !config.replicateVersion) {
    throw new Error("Set REPLICATE_MODEL or REPLICATE_VERSION in environment variables");
  }

  const personBase64 = await toBase64(personPath);
  const clothBase64 = await toBase64(clothPath);

  const inputPayload = {
    [config.replicatePersonInputKey]: personBase64,
    [config.replicateClothInputKey]: clothBase64,
  };

  if (config.replicateCategory) {
    inputPayload.category = config.replicateCategory;
  }

  // IDM-VTON suggests using force_dc with dresses.
  if (String(config.replicateCategory).toLowerCase() === "dresses") {
    inputPayload.force_dc = true;
  }

  if (config.replicateForceDc) {
    inputPayload.force_dc = true;
  }

  if (config.replicateGarmentDescription) {
    inputPayload.garment_des = config.replicateGarmentDescription;
  }

  if (config.replicateCrop) {
    inputPayload.crop = true;
  }

  const createPayload = {
    input: inputPayload,
  };

  if (config.replicateVersion) {
    createPayload.version = config.replicateVersion;
  } else {
    createPayload.model = config.replicateModel;
  }

  const createResponse = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: {
      "Authorization": `Token ${config.replicateApiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(createPayload),
  });

  if (!createResponse.ok) {
    const details = await createResponse.text();
    throw new Error(`Replicate create prediction failed (${createResponse.status}): ${details}`);
  }

  let prediction = await createResponse.json();
  const startedAt = Date.now();

  while (prediction.status !== "succeeded") {
    if (prediction.status === "failed" || prediction.status === "canceled") {
      throw new Error(
        `Replicate prediction ${prediction.status}: ${prediction.error || "unknown error"}`,
      );
    }

    if (Date.now() - startedAt > config.inferenceTimeoutMs) {
      throw new Error("Replicate prediction timed out");
    }

    if (!prediction.urls?.get) {
      throw new Error("Replicate prediction missing status URL");
    }

    await new Promise((resolve) => setTimeout(resolve, config.replicatePollMs));

    const statusResponse = await fetch(prediction.urls.get, {
      headers: {
        "Authorization": `Token ${config.replicateApiToken}`,
      },
    });

    if (!statusResponse.ok) {
      const details = await statusResponse.text();
      throw new Error(`Replicate status check failed (${statusResponse.status}): ${details}`);
    }

    prediction = await statusResponse.json();
  }

  const outputUrl = getPredictionOutputUrl(prediction.output);
  if (!outputUrl) {
    throw new Error("Replicate response missing output image URL");
  }

  const imgResponse = await fetch(outputUrl);
  if (!imgResponse.ok) {
    throw new Error(`Failed to download result image from Replicate: ${imgResponse.statusText}`);
  }

  const arrayBuffer = await imgResponse.arrayBuffer();
  await fs.writeFile(outputPath, Buffer.from(arrayBuffer));

  return { jobId, resultPath: outputPath };
}

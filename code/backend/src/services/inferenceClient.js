import { config } from "../config.js";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";

async function toBase64(filePath) {
  const data = await fs.readFile(filePath);
  const ext = filePath.split(".").pop().toLowerCase();
  const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png";
  return `data:${mime};base64,${data.toString("base64")}`;
}

function getItemUrl(item) {
  if (typeof item === "string") {
    return item;
  }
  if (!item || typeof item !== "object") {
    return null;
  }
  if (typeof item.url === "string") {
    return item.url;
  }
  if (item.image && typeof item.image.url === "string") {
    return item.image.url;
  }
  return null;
}

function getPredictionOutputUrl(output) {
  if (!output) return null;
  if (Array.isArray(output)) {
    for (const item of output) {
      const url = getItemUrl(item);
      if (url) return url;
    }
    return null;
  }
  return getItemUrl(output);
}

async function resolveReplicateVersionFromModel(modelSlug) {
  const [owner, name] = String(modelSlug || "").split("/");
  if (!owner || !name) {
    throw new Error("REPLICATE_MODEL must be in owner/model format");
  }

  const modelResponse = await fetch(`https://api.replicate.com/v1/models/${owner}/${name}`, {
    headers: {
      "Authorization": `Token ${config.replicateApiToken}`,
    },
  });

  if (!modelResponse.ok) {
    const details = await modelResponse.text();
    throw new Error(
      `Replicate model lookup failed (${modelResponse.status}): ${details}`,
    );
  }

  const modelJson = await modelResponse.json();
  const version = modelJson?.latest_version?.id;
  if (!version) {
    throw new Error("Replicate model lookup did not return latest_version.id");
  }

  return version;
}

function ensureInferenceConfig() {
  if (!config.replicateApiToken) {
    throw new Error("REPLICATE_API_TOKEN is missing from environment variables");
  }

  if (!config.replicateModel && !config.replicateVersion) {
    throw new Error("Set REPLICATE_MODEL or REPLICATE_VERSION in environment variables");
  }
}

function normalizeCategory(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "upper_body" || normalized === "lower_body" || normalized === "dresses") {
    return normalized;
  }
  return "upper_body";
}

function defaultGarmentDescriptionFor(category) {
  if (category === "upper_body") {
    return "upper-body shirt/top only, realistic waist-length hem, no dress extension";
  }
  if (category === "lower_body") {
    return "lower-body garment only (pants/skirt), preserve upper body clothing";
  }
  return "full length dress";
}

function buildInputPayload(personBase64, clothBase64, options = {}) {
  const selectedCategory = normalizeCategory(options.garmentCategory || config.replicateCategory || "upper_body");

  const inputPayload = {
    [config.replicatePersonInputKey]: personBase64,
    [config.replicateClothInputKey]: clothBase64,
    category: selectedCategory,
  };

  // Always set this explicitly to avoid model-side default drift.
  inputPayload.force_dc = selectedCategory === "dresses" || config.replicateForceDc;

  inputPayload.garment_des =
    config.replicateGarmentDescription || defaultGarmentDescriptionFor(selectedCategory);

  if (config.replicateCrop) {
    inputPayload.crop = true;
  }

  return inputPayload;
}

async function createPrediction(inputPayload) {
  const createPayload = { input: inputPayload };
  createPayload.version = config.replicateVersion
    ? config.replicateVersion
    : await resolveReplicateVersionFromModel(config.replicateModel);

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

  return createResponse.json();
}

function ensurePredictionActive(prediction, startedAt) {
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
}

async function fetchPredictionStatus(statusUrl) {
  const statusResponse = await fetch(statusUrl, {
    headers: {
      "Authorization": `Token ${config.replicateApiToken}`,
    },
  });

  if (!statusResponse.ok) {
    const details = await statusResponse.text();
    throw new Error(`Replicate status check failed (${statusResponse.status}): ${details}`);
  }

  return statusResponse.json();
}

async function waitForPredictionCompletion(initialPrediction) {
  let prediction = initialPrediction;
  const startedAt = Date.now();

  while (prediction.status !== "succeeded") {
    ensurePredictionActive(prediction, startedAt);
    await new Promise((resolve) => setTimeout(resolve, config.replicatePollMs));
    prediction = await fetchPredictionStatus(prediction.urls.get);
  }

  return prediction;
}

export async function runInference({ jobId, personPath, clothPath, outputPath, options = {} }) {
  ensureInferenceConfig();

  const personBase64 = await toBase64(personPath);
  const clothBase64 = await toBase64(clothPath);
  const inputPayload = buildInputPayload(personBase64, clothBase64, options);
  const createdPrediction = await createPrediction(inputPayload);
  const prediction = await waitForPredictionCompletion(createdPrediction);

  const outputUrl = getPredictionOutputUrl(prediction.output);
  if (!outputUrl) {
    throw new Error("Replicate response missing output image URL");
  }

  const imgResponse = await fetch(outputUrl);
  if (!imgResponse.ok) {
    throw new Error(`Failed to download result image from Replicate: ${imgResponse.statusText}`);
  }

  const arrayBuffer = await imgResponse.arrayBuffer();
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw new Error("Downloaded image is empty");
  }

  await fs.writeFile(outputPath, Buffer.from(arrayBuffer));

  // Verify file was written successfully
  if (!existsSync(outputPath)) {
    throw new Error(`Failed to save image to ${outputPath}: file does not exist after write`);
  }

  const stats = await fs.stat(outputPath);
  if (stats.size === 0) {
    throw new Error(`Image file saved but is empty at ${outputPath}`);
  }

  return { jobId, resultPath: outputPath };
}

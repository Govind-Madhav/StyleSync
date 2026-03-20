import { config } from "../config.js";

export async function runInference({ jobId, personPath, clothPath, outputPath }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.inferenceTimeoutMs);

  const response = await fetch(`${config.inferenceServiceUrl}/infer`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-inference-secret": config.inferenceSharedSecret,
    },
    signal: controller.signal,
    body: JSON.stringify({
      jobId,
      personPath,
      clothPath,
      outputPath,
    }),
  });

  clearTimeout(timeout);

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Inference request failed (${response.status}): ${details}`);
  }

  return response.json();
}

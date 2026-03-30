import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { config } from "../config.js";

const ALLOWED_GARMENT_CATEGORIES = new Set(["upper_body", "lower_body", "dresses"]);

function optionsFilePath(jobId) {
  return join(config.uploadsDir, `${jobId}.options.json`);
}

export function normalizeGarmentCategory(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return ALLOWED_GARMENT_CATEGORIES.has(normalized) ? normalized : "upper_body";
}

export async function saveJobOptions(jobId, options) {
  const payload = {
    garmentCategory: normalizeGarmentCategory(options?.garmentCategory),
  };

  await writeFile(optionsFilePath(jobId), JSON.stringify(payload), "utf8");
}

export async function loadJobOptions(jobId) {
  try {
    const content = await readFile(optionsFilePath(jobId), "utf8");
    const parsed = JSON.parse(content);
    return {
      garmentCategory: normalizeGarmentCategory(parsed?.garmentCategory),
    };
  } catch {
    return {
      garmentCategory: "upper_body",
    };
  }
}

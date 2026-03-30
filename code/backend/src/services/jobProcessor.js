import { join } from "node:path";
import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";
import { runInference } from "./inferenceClient.js";
import { loadJobOptions } from "./jobOptionsStore.js";

export async function processTryOnJob(job) {
  const outputFileName = `${job.id}.png`;
  const outputPath = join(config.outputDir, outputFileName);

  try {
    const options = await loadJobOptions(job.id);

    await runInference({
      jobId: job.id,
      personPath: job.personPath,
      clothPath: job.clothPath,
      outputPath,
      options,
    });

    await prisma.tryOnJob.update({
      where: { id: job.id },
      data: {
        status: "COMPLETED",
        resultUrl: `/output/${outputFileName}`,
        errorMessage: null,
        processingStartedAt: null,
      },
    });
  } catch (err) {
    const shouldRetry = job.attempts < config.maxJobAttempts;
    const errorMessage = err instanceof Error ? err.message : "Unknown processing error";

    await prisma.tryOnJob.update({
      where: { id: job.id },
      data: {
        status: shouldRetry ? "QUEUED" : "FAILED",
        errorMessage: shouldRetry
          ? `Attempt ${job.attempts} failed, re-queued: ${errorMessage}`
          : `Attempt ${job.attempts} failed, max retries reached: ${errorMessage}`,
        processingStartedAt: null,
      },
    });
  }
}

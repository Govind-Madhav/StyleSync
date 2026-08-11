import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";
import { processTryOnJob } from "./jobProcessor.js";

let active = false;

async function recoverStaleProcessingJobs() {
  const staleBefore = new Date(Date.now() - config.processingTimeoutMs);

  const staleJobs = await prisma.tryOnJob.findMany({
    where: {
      status: "PROCESSING",
      processingStartedAt: {
        lt: staleBefore,
      },
    },
    select: {
      id: true,
      attempts: true,
    },
  });

  for (const stale of staleJobs) {
    const shouldRetry = stale.attempts < config.maxJobAttempts;
    await prisma.tryOnJob.update({
      where: { id: stale.id },
      data: {
        status: shouldRetry ? "QUEUED" : "FAILED",
        processingStartedAt: null,
        errorMessage: shouldRetry
          ? "Recovered stale processing job and re-queued"
          : "Job exceeded maximum retry attempts after stale processing",
      },
    });
  }
}

async function claimNextQueuedJob() {
  const next = await prisma.tryOnJob.findFirst({
    where: {
      status: "QUEUED",
      attempts: {
        lt: config.maxJobAttempts,
      },
    },
    orderBy: { createdAt: "asc" },
  });

  if (!next) {
    return null;
  }

  const claimed = await prisma.tryOnJob.updateMany({
    where: {
      id: next.id,
      status: "QUEUED",
    },
    data: {
      status: "PROCESSING",
      attempts: { increment: 1 },
      lastAttemptAt: new Date(),
      processingStartedAt: new Date(),
      errorMessage: null,
    },
  });

  if (claimed.count === 0) {
    return null;
  }

  return prisma.tryOnJob.findUnique({ where: { id: next.id } });
}

export async function runWorkerTick() {
  if (active) {
    return;
  }

  active = true;
  try {
    await recoverStaleProcessingJobs();

    const job = await claimNextQueuedJob();
    if (!job) {
      return;
    }

    await processTryOnJob(job);
  } finally {
    active = false;
  }
}
 
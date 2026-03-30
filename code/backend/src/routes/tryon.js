import express from "express";
import multer from "multer";
import { mkdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { basename, join } from "node:path";
import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";
import { assertImageFile } from "../services/fileValidation.js";
import { normalizeGarmentCategory, saveJobOptions } from "../services/jobOptionsStore.js";

const router = express.Router();

mkdirSync(config.uploadsDir, { recursive: true });
mkdirSync(config.outputDir, { recursive: true });

const upload = multer({
  dest: config.uploadsDir,
  limits: {
    fileSize: config.maxUploadMb * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("Only image uploads are supported"));
      return;
    }
    cb(null, true);
  },
});

function toApiStatus(dbStatus) {
  switch (dbStatus) {
    case "QUEUED":
      return "queued";
    case "PROCESSING":
      return "processing";
    case "COMPLETED":
      return "completed";
    case "FAILED":
      return "failed";
    default:
      return "processing";
  }
}

const allowedStatusFilter = new Set(["QUEUED", "PROCESSING", "COMPLETED", "FAILED"]);

function toApiJob(job) {
  return {
    jobId: job.id,
    status: toApiStatus(job.status),
    resultUrl: job.resultUrl,
    resultAbsoluteUrl: job.resultUrl ? `${config.publicBaseUrl}${job.resultUrl}` : null,
    error: job.errorMessage,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}

router.get("/jobs", async (req, res) => {
  try {
    const ownerId = req.identity?.id;
    if (!ownerId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const requestedLimit = Number(req.query.limit || config.defaultListLimit);
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(1, Math.min(config.maxListLimit, requestedLimit))
      : config.defaultListLimit;

    const cursor = typeof req.query.cursor === "string" && req.query.cursor.length > 0
      ? req.query.cursor
      : null;

    const statusFilter =
      typeof req.query.status === "string" && req.query.status.length > 0
        ? req.query.status.toUpperCase()
        : null;

    if (statusFilter && !allowedStatusFilter.has(statusFilter)) {
      return res.status(400).json({
        error: "Invalid status filter. Allowed: queued, processing, completed, failed",
      });
    }

    const where = {
      ownerId,
      ...(statusFilter ? { status: statusFilter } : {}),
    };

    const jobs = await prisma.tryOnJob.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...(cursor
        ? {
            cursor: { id: cursor },
            skip: 1,
          }
        : {}),
      take: limit + 1,
    });

    const hasMore = jobs.length > limit;
    const page = hasMore ? jobs.slice(0, limit) : jobs;
    const nextCursor = hasMore ? page[page.length - 1].id : null;

    return res.json({
      jobs: page.map(toApiJob),
      nextCursor,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to fetch jobs",
    });
  }
});

router.post(
  "/jobs",
  upload.fields([
    { name: "personImage", maxCount: 1 },
    { name: "clothImage", maxCount: 1 },
  ]),
  async (req, res) => {
    const ownerId = req.identity?.id;
    if (!ownerId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const person = req.files?.personImage?.[0];
    const cloth = req.files?.clothImage?.[0];

    if (!person || !cloth) {
      return res.status(400).json({
        error: "personImage and clothImage are required",
      });
    }

    try {
      const garmentCategory = normalizeGarmentCategory(req.body?.garmentCategory);
      const personMimeType = await assertImageFile(person.path);
      const clothMimeType = await assertImageFile(cloth.path);

      const job = await prisma.tryOnJob.create({
        data: {
          ownerId,
          status: "QUEUED",
          personPath: person.path,
          clothPath: cloth.path,
          personOriginalName: person.originalname,
          clothOriginalName: cloth.originalname,
          personMimeType,
          clothMimeType,
        },
      });

      await saveJobOptions(job.id, { garmentCategory });

      return res.status(202).json({ jobId: job.id, status: "queued" });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to create job",
      });
    }
  },
);

router.get("/jobs/:jobId", async (req, res) => {
  try {
    const ownerId = req.identity?.id;
    if (!ownerId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const job = await prisma.tryOnJob.findUnique({
      where: { id: req.params.jobId },
    });

    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    if (job.ownerId !== ownerId) {
      return res.status(404).json({ error: "Job not found" });
    }

    res.set("Cache-Control", "no-store");
    return res.json(toApiJob(job));
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to fetch job",
    });
  }
});

router.get("/jobs/:jobId/result", async (req, res) => {
  try {
    const ownerId = req.identity?.id;
    if (!ownerId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const job = await prisma.tryOnJob.findUnique({
      where: { id: req.params.jobId },
    });

    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    if (job.ownerId !== ownerId) {
      return res.status(404).json({ error: "Job not found" });
    }

    if (!job.resultUrl) {
      return res.status(409).json({
        error: "Result not ready",
        status: toApiStatus(job.status),
      });
    }

    return res.redirect(job.resultUrl);
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to fetch job result",
    });
  }
});

router.delete("/jobs/:jobId", async (req, res) => {
  try {
    const ownerId = req.identity?.id;
    if (!ownerId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const job = await prisma.tryOnJob.findUnique({
      where: { id: req.params.jobId },
    });

    if (!job || job.ownerId !== ownerId) {
      return res.status(404).json({ error: "Job not found" });
    }

    if (job.status === "PROCESSING") {
      return res.status(409).json({ error: "Cannot cancel a processing job" });
    }

    await prisma.tryOnJob.delete({ where: { id: job.id } });

    const cleanup = [job.personPath, job.clothPath];
    cleanup.push(join(config.uploadsDir, `${job.id}.options.json`));
    if (job.resultUrl) {
      cleanup.push(join(config.outputDir, basename(job.resultUrl)));
    }

    await Promise.all(
      cleanup.map(async (file) => {
        if (!file) {
          return;
        }
        await rm(file, { force: true }).catch(() => {});
      }),
    );

    return res.status(204).send();
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to cancel job",
    });
  }
});

router.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }
  if (err instanceof Error) {
    return res.status(400).json({ error: err.message });
  }
  return res.status(500).json({ error: "Unexpected upload error" });
});

export default router;

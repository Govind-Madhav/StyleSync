import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  tryOnJob: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
  },
};

vi.mock("../../src/lib/prisma.js", () => ({
  prisma: prismaMock,
}));

vi.mock("../../src/services/fileValidation.js", () => ({
  assertImageFile: vi.fn(async () => "image/png"),
}));

vi.mock("../../src/services/jobOptionsStore.js", () => ({
  normalizeGarmentCategory: vi.fn((value) => {
    const normalized = String(value || "").trim().toLowerCase();
    if (["upper_body", "lower_body", "dresses"].includes(normalized)) {
      return normalized;
    }
    return "upper_body";
  }),
  saveJobOptions: vi.fn(async () => {}),
}));

const { default: tryonRouter } = await import("../../src/routes/tryon.js");

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (req.headers.authorization === "Bearer test-token") {
      req.identity = { id: "user-1" };
    }
    next();
  });
  app.use("/api/tryon", tryonRouter);
  return app;
}

describe("tryon router parameter validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.tryOnJob.findMany.mockResolvedValue([]);
  });

  it("rejects /jobs without auth", async () => {
    const app = buildApp();

    const response = await request(app).get("/api/tryon/jobs");

    expect(response.statusCode).toBe(401);
    expect(response.body.error).toBe("Unauthorized");
  });

  it("rejects /jobs invalid status parameter", async () => {
    const app = buildApp();

    const response = await request(app)
      .get("/api/tryon/jobs?status=not_valid")
      .set("Authorization", "Bearer test-token");

    expect(response.statusCode).toBe(400);
    expect(response.body.error).toContain("Invalid status filter");
  });

  it("returns empty jobs list for valid parameters", async () => {
    const app = buildApp();

    const response = await request(app)
      .get("/api/tryon/jobs?status=queued&limit=5")
      .set("Authorization", "Bearer test-token");

    expect(response.statusCode).toBe(200);
    expect(response.body.jobs).toEqual([]);
    expect(response.body.nextCursor).toBeNull();
    expect(prismaMock.tryOnJob.findMany).toHaveBeenCalledTimes(1);
  });

  it("rejects /jobs creation when files are missing", async () => {
    const app = buildApp();

    const response = await request(app)
      .post("/api/tryon/jobs")
      .set("Authorization", "Bearer test-token")
      .field("garmentCategory", "upper_body");

    expect(response.statusCode).toBe(400);
    expect(response.body.error).toContain("personImage and clothImage are required");
  });

  it("rejects /jobs/:jobId for foreign owner", async () => {
    const app = buildApp();

    prismaMock.tryOnJob.findUnique.mockResolvedValue({
      id: "job-1",
      ownerId: "other-user",
      status: "COMPLETED",
      resultUrl: "/output/job-1.png",
      errorMessage: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const response = await request(app)
      .get("/api/tryon/jobs/job-1")
      .set("Authorization", "Bearer test-token");

    expect(response.statusCode).toBe(404);
    expect(response.body.error).toBe("Job not found");
  });

  it("returns /jobs/:jobId for owner", async () => {
    const app = buildApp();

    prismaMock.tryOnJob.findUnique.mockResolvedValue({
      id: "job-2",
      ownerId: "user-1",
      status: "COMPLETED",
      resultUrl: "/output/job-2.png",
      errorMessage: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const response = await request(app)
      .get("/api/tryon/jobs/job-2")
      .set("Authorization", "Bearer test-token");

    expect(response.statusCode).toBe(200);
    expect(response.body.jobId).toBe("job-2");
    expect(response.body.status).toBe("completed");
    expect(response.body.resultUrl).toBe("/output/job-2.png");
  });
});

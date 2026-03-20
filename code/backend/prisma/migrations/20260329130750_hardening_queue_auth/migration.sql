-- CreateEnum
CREATE TYPE "TryOnJobStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "TryOnJob" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "status" "TryOnJobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "processingStartedAt" TIMESTAMP(3),
    "lastAttemptAt" TIMESTAMP(3),
    "personPath" TEXT NOT NULL,
    "clothPath" TEXT NOT NULL,
    "personOriginalName" TEXT,
    "clothOriginalName" TEXT,
    "personMimeType" TEXT,
    "clothMimeType" TEXT,
    "resultUrl" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TryOnJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TryOnJob_ownerId_createdAt_idx" ON "TryOnJob"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "TryOnJob_status_createdAt_idx" ON "TryOnJob"("status", "createdAt");

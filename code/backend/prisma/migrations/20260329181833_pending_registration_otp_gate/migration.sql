-- CreateTable
CREATE TABLE "auth_pending_registrations" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT,
    "phone_number" TEXT,
    "metadata" TEXT NOT NULL DEFAULT '{}',
    "otp_token_hash" TEXT NOT NULL,
    "otp_expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auth_pending_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "auth_pending_registrations_identifier_key" ON "auth_pending_registrations"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "auth_pending_registrations_otp_token_hash_key" ON "auth_pending_registrations"("otp_token_hash");

-- CreateIndex
CREATE INDEX "auth_pending_registrations_identifier_idx" ON "auth_pending_registrations"("identifier");

-- CreateIndex
CREATE INDEX "auth_pending_registrations_otp_expires_at_idx" ON "auth_pending_registrations"("otp_expires_at");

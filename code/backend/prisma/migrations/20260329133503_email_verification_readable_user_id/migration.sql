-- AlterTable
ALTER TABLE "auth_users" ADD COLUMN     "email_verified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "email_verified_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "auth_email_verification_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_email_verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "auth_email_verification_tokens_token_hash_key" ON "auth_email_verification_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "auth_email_verification_tokens_user_id_idx" ON "auth_email_verification_tokens"("user_id");

-- CreateIndex
CREATE INDEX "auth_email_verification_tokens_expires_at_idx" ON "auth_email_verification_tokens"("expires_at");

-- AddForeignKey
ALTER TABLE "auth_email_verification_tokens" ADD CONSTRAINT "auth_email_verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Email login: users may have an email instead of (or as well as) a mobile number.
ALTER TABLE "User" ALTER COLUMN "phone" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "email" TEXT;
ALTER TABLE "User" ADD COLUMN "contactPhone" TEXT;
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- Login codes can go to a mobile number or an email address.
ALTER TABLE "OtpCode" RENAME COLUMN "phone" TO "target";
ALTER INDEX "OtpCode_phone_createdAt_idx" RENAME TO "OtpCode_target_createdAt_idx";

ALTER TABLE "Provider" ADD COLUMN "email" TEXT;

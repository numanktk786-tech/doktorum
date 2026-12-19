-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ProviderType" ADD VALUE 'HOMEOPATH';
ALTER TYPE "ProviderType" ADD VALUE 'PSYCHOLOGIST';

-- AlterTable
ALTER TABLE "Provider" ADD COLUMN     "bio" TEXT,
ADD COLUMN     "hospitalId" TEXT,
ADD COLUMN     "sourceUrl" TEXT,
ADD COLUMN     "timingsNote" TEXT;

-- CreateTable
CREATE TABLE "Hospital" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tagline" TEXT,
    "about" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "appointmentPhone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "hours" TEXT NOT NULL,
    "branches" TEXT[],
    "partner" BOOLEAN NOT NULL DEFAULT false,
    "partnerSince" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Hospital_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HospitalService" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "HospitalService_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Hospital_slug_key" ON "Hospital"("slug");

-- CreateIndex
CREATE INDEX "HospitalService_hospitalId_idx" ON "HospitalService"("hospitalId");

-- CreateIndex
CREATE INDEX "Provider_hospitalId_idx" ON "Provider"("hospitalId");

-- AddForeignKey
ALTER TABLE "Provider" ADD CONSTRAINT "Provider_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HospitalService" ADD CONSTRAINT "HospitalService_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE CASCADE ON UPDATE CASCADE;

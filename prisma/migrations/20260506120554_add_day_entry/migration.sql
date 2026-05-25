-- CreateEnum
CREATE TYPE "DayStance" AS ENUM ('ACTIVE', 'REDUCED', 'SIT_OUT');

-- CreateTable
CREATE TABLE "DayEntry" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "stance" "DayStance" NOT NULL DEFAULT 'ACTIVE',
    "stanceNote" TEXT,
    "preMarket" TEXT,
    "postMarket" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DayEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DayEntry_date_key" ON "DayEntry"("date");

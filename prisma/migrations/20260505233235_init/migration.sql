-- CreateEnum
CREATE TYPE "SetupType" AS ENUM ('ONE_A', 'ONE_B', 'ONE_C', 'TWO', 'THREE', 'FOUR', 'FIVE_A', 'FIVE_B');

-- CreateEnum
CREATE TYPE "TradeDecision" AS ENUM ('TAKEN', 'PASSED');

-- CreateEnum
CREATE TYPE "ReviewType" AS ENUM ('WEEKLY', 'MONTHLY');

-- CreateTable
CREATE TABLE "AccountSettings" (
    "id" TEXT NOT NULL,
    "accountValue" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trade" (
    "id" TEXT NOT NULL,
    "ticker" TEXT NOT NULL,
    "setupType" "SetupType" NOT NULL,
    "decision" "TradeDecision" NOT NULL DEFAULT 'TAKEN',
    "date" TIMESTAMP(3) NOT NULL,
    "entryPrice" DECIMAL(14,4),
    "stopPrice" DECIMAL(14,4),
    "shares" INTEGER,
    "riskDollars" DECIMAL(14,2),
    "riskPercent" DECIMAL(6,3),
    "exitDate" TIMESTAMP(3),
    "exitPrice" DECIMAL(14,4),
    "pnlDollars" DECIMAL(14,2),
    "rMultiple" DECIMAL(8,3),
    "setupGrade" TEXT,
    "ruleBreak" BOOLEAN NOT NULL DEFAULT false,
    "ruleBreakNote" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "type" "ReviewType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "calculatedMetrics" JSONB NOT NULL DEFAULT '{}',
    "shortAnswers" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

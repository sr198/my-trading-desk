-- CreateEnum
CREATE TYPE "PositionStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('BUY', 'SELL');

-- CreateEnum
CREATE TYPE "PinnedItemCategory" AS ENUM ('PRINCIPLE', 'REMINDER');

-- CreateTable
CREATE TABLE "Position" (
    "id" TEXT NOT NULL,
    "ticker" TEXT NOT NULL,
    "setupType" "SetupType" NOT NULL,
    "initialEntry" DECIMAL(14,4) NOT NULL,
    "initialStop" DECIMAL(14,4) NOT NULL,
    "currentStop" DECIMAL(14,4),
    "status" "PositionStatus" NOT NULL DEFAULT 'OPEN',
    "openedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "setupGrade" TEXT,
    "ruleBreak" BOOLEAN NOT NULL DEFAULT false,
    "ruleBreakNote" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Position_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" TEXT NOT NULL,
    "positionId" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "price" DECIMAL(14,4) NOT NULL,
    "shares" INTEGER NOT NULL,
    "pnlDollars" DECIMAL(14,2),
    "rMultiple" DECIMAL(8,3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassedSetup" (
    "id" TEXT NOT NULL,
    "ticker" TEXT NOT NULL,
    "setupType" "SetupType" NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PassedSetup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketState" (
    "id" TEXT NOT NULL,
    "regime" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MarketState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PinnedItem" (
    "id" TEXT NOT NULL,
    "category" "PinnedItemCategory" NOT NULL,
    "text" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PinnedItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeekEntry" (
    "id" TEXT NOT NULL,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "content" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WeekEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WeekEntry_weekStart_key" ON "WeekEntry"("weekStart");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_positionId_fkey"
    FOREIGN KEY ("positionId") REFERENCES "Position"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migrate TAKEN trades with full data → Position
INSERT INTO "Position" (
    "id", "ticker", "setupType",
    "initialEntry", "initialStop", "currentStop",
    "status", "openedAt", "closedAt",
    "setupGrade", "ruleBreak", "ruleBreakNote", "notes",
    "createdAt", "updatedAt"
)
SELECT
    t."id",
    t."ticker",
    t."setupType",
    t."entryPrice",
    t."stopPrice",
    t."stopPrice",
    CASE WHEN t."exitDate" IS NOT NULL AND t."exitPrice" IS NOT NULL
         THEN 'CLOSED'::"PositionStatus"
         ELSE 'OPEN'::"PositionStatus" END,
    t."date",
    t."exitDate",
    t."setupGrade",
    t."ruleBreak",
    t."ruleBreakNote",
    t."notes",
    t."createdAt",
    t."updatedAt"
FROM "Trade" t
WHERE t."decision" = 'TAKEN'
  AND t."entryPrice" IS NOT NULL
  AND t."stopPrice"  IS NOT NULL
  AND t."shares"     IS NOT NULL;

-- BUY transactions
INSERT INTO "Transaction" (
    "id", "positionId", "type", "date", "price", "shares", "createdAt", "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    t."id",
    'BUY'::"TransactionType",
    t."date",
    t."entryPrice",
    t."shares",
    t."createdAt",
    t."updatedAt"
FROM "Trade" t
WHERE t."decision" = 'TAKEN'
  AND t."entryPrice" IS NOT NULL
  AND t."stopPrice"  IS NOT NULL
  AND t."shares"     IS NOT NULL;

-- SELL transactions for closed TAKEN trades
INSERT INTO "Transaction" (
    "id", "positionId", "type", "date", "price", "shares",
    "pnlDollars", "rMultiple", "createdAt", "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    t."id",
    'SELL'::"TransactionType",
    t."exitDate",
    t."exitPrice",
    t."shares",
    t."pnlDollars",
    t."rMultiple",
    t."createdAt",
    t."updatedAt"
FROM "Trade" t
WHERE t."decision" = 'TAKEN'
  AND t."exitDate"   IS NOT NULL
  AND t."exitPrice"  IS NOT NULL
  AND t."entryPrice" IS NOT NULL
  AND t."stopPrice"  IS NOT NULL
  AND t."shares"     IS NOT NULL;

-- Migrate PASSED trades → PassedSetup
INSERT INTO "PassedSetup" ("id", "ticker", "setupType", "date", "notes", "createdAt", "updatedAt")
SELECT "id", "ticker", "setupType", "date", "notes", "createdAt", "updatedAt"
FROM "Trade"
WHERE "decision" = 'PASSED';

-- Drop Trade table and TradeDecision enum
DROP TABLE "Trade";
DROP TYPE "TradeDecision";

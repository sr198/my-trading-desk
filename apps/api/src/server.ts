import cors from "@fastify/cors";
import Fastify from "fastify";
import {
  AddTransactionSchema,
  CreatePassedSetupSchema,
  CreatePinnedItemSchema,
  CreateReviewSchema,
  HealthResponseSchema,
  OpenPositionSchema,
  UpdateAccountSettingsSchema,
  UpdatePinnedItemSchema,
  UpdatePositionSchema,
  UpsertDayEntrySchema,
  UpsertMarketStateSchema,
  UpsertWeekEntrySchema
} from "@my-trading-desk/contracts";
import { DEFAULT_ACCOUNT_VALUE } from "@my-trading-desk/application";
import {
  calculateReviewMetrics,
  computePositionSummary,
  computeSellMetrics,
  getTradeFlags
} from "@my-trading-desk/domain";
import { createPrismaClient } from "@my-trading-desk/persistence";
import { fromPrismaSetupType, toPrismaSetupType } from "./prisma-mappers.js";

export async function buildServer() {
  const server = Fastify({ logger: true });
  const prisma = createPrismaClient();

  server.addHook("onClose", async () => {
    await prisma.$disconnect();
  });

  await server.register(cors, { origin: true });

  server.get("/health", async () => {
    return HealthResponseSchema.parse({ status: "ok", service: "api" });
  });

  // ── Account Settings ──────────────────────────────────────────────────

  server.get("/settings/account", async () => {
    const existing = await prisma.accountSettings.findFirst({ orderBy: { createdAt: "asc" } });
    if (existing) return existing;
    return prisma.accountSettings.create({ data: { accountValue: DEFAULT_ACCOUNT_VALUE } });
  });

  server.put("/settings/account", async (request) => {
    const body = UpdateAccountSettingsSchema.parse(request.body);
    const existing = await prisma.accountSettings.findFirst({ orderBy: { createdAt: "asc" } });
    if (!existing) return prisma.accountSettings.create({ data: body });
    return prisma.accountSettings.update({ where: { id: existing.id }, data: body });
  });

  // ── Market State ──────────────────────────────────────────────────────

  server.get("/market-state", async () => {
    const state = await prisma.marketState.findFirst({ orderBy: { createdAt: "desc" } });
    return state ?? null;
  });

  server.put("/market-state", async (request) => {
    const body = UpsertMarketStateSchema.parse(request.body);
    const existing = await prisma.marketState.findFirst({ orderBy: { createdAt: "desc" } });
    if (!existing) return prisma.marketState.create({ data: body });
    return prisma.marketState.update({ where: { id: existing.id }, data: body });
  });

  // ── Pinned Items ──────────────────────────────────────────────────────

  server.get("/pinned-items", async () => {
    return prisma.pinnedItem.findMany({ orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }] });
  });

  server.post("/pinned-items", async (request) => {
    const body = CreatePinnedItemSchema.parse(request.body);
    return prisma.pinnedItem.create({ data: body });
  });

  server.patch("/pinned-items/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = UpdatePinnedItemSchema.parse(request.body);
    const existing = await prisma.pinnedItem.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ message: "Item not found." });
    return prisma.pinnedItem.update({ where: { id }, data: body });
  });

  server.delete("/pinned-items/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.pinnedItem.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ message: "Item not found." });
    await prisma.pinnedItem.delete({ where: { id } });
    return { deleted: true };
  });

  // ── Positions ─────────────────────────────────────────────────────────

  server.get("/positions", async () => {
    const positions = await prisma.position.findMany({
      include: { transactions: { orderBy: { date: "asc" } } },
      orderBy: [{ openedAt: "desc" }, { createdAt: "desc" }]
    });
    return positions.map(mapPosition);
  });

  server.post("/positions", async (request) => {
    const body = OpenPositionSchema.parse(request.body);
    const openedAt = new Date(body.openedAt);

    const position = await prisma.position.create({
      data: {
        ticker: body.ticker.toUpperCase(),
        setupType: toPrismaSetupType(body.setupType),
        initialEntry: body.initialEntry,
        initialStop: body.initialStop,
        currentStop: body.initialStop,
        openedAt,
        notes: body.notes ?? null,
        transactions: {
          create: {
            type: "BUY",
            date: openedAt,
            price: body.initialEntry,
            shares: body.shares
          }
        }
      },
      include: { transactions: { orderBy: { date: "asc" } } }
    });

    return mapPosition(position);
  });

  server.patch("/positions/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = UpdatePositionSchema.parse(request.body);
    const existing = await prisma.position.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ message: "Position not found." });

    const position = await prisma.position.update({
      where: { id },
      data: {
        currentStop: body.currentStop ?? undefined,
        setupGrade: body.setupGrade ?? undefined,
        ruleBreak: body.ruleBreak ?? undefined,
        ruleBreakNote: body.ruleBreak === false ? null : body.ruleBreakNote ?? undefined,
        notes: body.notes ?? undefined
      },
      include: { transactions: { orderBy: { date: "asc" } } }
    });

    return mapPosition(position);
  });

  server.delete("/positions/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.position.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ message: "Position not found." });
    await prisma.position.delete({ where: { id } });
    return { deleted: true };
  });

  // ── Transactions ──────────────────────────────────────────────────────

  server.post("/positions/:positionId/transactions", async (request, reply) => {
    const { positionId } = request.params as { positionId: string };
    const body = AddTransactionSchema.parse(request.body);

    const position = await prisma.position.findUnique({
      where: { id: positionId },
      include: { transactions: { orderBy: { date: "asc" } } }
    });
    if (!position) return reply.code(404).send({ message: "Position not found." });

    const txnInputs = position.transactions.map((t) => ({
      type: t.type as "BUY" | "SELL",
      price: Number(t.price),
      shares: t.shares,
      pnlDollars: t.pnlDollars ? Number(t.pnlDollars) : null,
      rMultiple: t.rMultiple ? Number(t.rMultiple) : null
    }));

    const summary = computePositionSummary(txnInputs);

    let pnlDollars: number | null = null;
    let rMultiple: number | null = null;

    if (body.type === "SELL") {
      const metrics = computeSellMetrics(
        body.price,
        body.shares,
        summary.avgCostBasis,
        Number(position.initialEntry),
        Number(position.initialStop)
      );
      pnlDollars = metrics.pnlDollars;
      rMultiple = metrics.rMultiple;
    }

    const newTxn = await prisma.transaction.create({
      data: {
        positionId,
        type: body.type,
        date: new Date(body.date),
        price: body.price,
        shares: body.shares,
        pnlDollars: pnlDollars ?? null,
        rMultiple: rMultiple ?? null,
        notes: body.notes ?? null
      }
    });

    // Auto-close position if fully exited
    if (body.type === "SELL") {
      const newTotalSold = summary.totalSold + body.shares;
      if (newTotalSold >= summary.totalBought) {
        await prisma.position.update({
          where: { id: positionId },
          data: { status: "CLOSED", closedAt: new Date(body.date) }
        });
      }
    }

    const updated = await prisma.position.findUnique({
      where: { id: positionId },
      include: { transactions: { orderBy: { date: "asc" } } }
    });

    return mapPosition(updated!);
  });

  server.delete("/positions/:positionId/transactions/:txnId", async (request, reply) => {
    const { positionId, txnId } = request.params as { positionId: string; txnId: string };
    const txn = await prisma.transaction.findUnique({ where: { id: txnId } });
    if (!txn || txn.positionId !== positionId) return reply.code(404).send({ message: "Transaction not found." });

    await prisma.transaction.delete({ where: { id: txnId } });

    // Re-evaluate position status after deletion
    const position = await prisma.position.findUnique({
      where: { id: positionId },
      include: { transactions: { orderBy: { date: "asc" } } }
    });
    if (position) {
      const txnInputs = position.transactions.map((t) => ({
        type: t.type as "BUY" | "SELL",
        price: Number(t.price),
        shares: t.shares,
        pnlDollars: t.pnlDollars ? Number(t.pnlDollars) : null,
        rMultiple: t.rMultiple ? Number(t.rMultiple) : null
      }));
      const summary = computePositionSummary(txnInputs);
      if (summary.sharesHeld > 0 && position.status === "CLOSED") {
        await prisma.position.update({ where: { id: positionId }, data: { status: "OPEN", closedAt: null } });
      }
    }

    return { deleted: true };
  });

  // ── Passed Setups ─────────────────────────────────────────────────────

  server.get("/passed-setups", async (request) => {
    const query = request.query as { from?: string; to?: string };
    const where: Record<string, unknown> = {};
    if (query.from || query.to) {
      where.date = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: endOfDay(new Date(query.to)) } : {})
      };
    }
    return prisma.passedSetup.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }] });
  });

  server.post("/passed-setups", async (request) => {
    const body = CreatePassedSetupSchema.parse(request.body);
    return prisma.passedSetup.create({
      data: {
        ticker: body.ticker.toUpperCase(),
        setupType: toPrismaSetupType(body.setupType),
        date: new Date(body.date),
        notes: body.notes ?? null
      }
    });
  });

  server.delete("/passed-setups/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.passedSetup.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ message: "Passed setup not found." });
    await prisma.passedSetup.delete({ where: { id } });
    return { deleted: true };
  });

  // ── Calendar ──────────────────────────────────────────────────────────

  server.get("/calendar", async (request) => {
    const query = request.query as { year?: string; month?: string };
    const now = new Date();
    const year = query.year ? parseInt(query.year) : now.getFullYear();
    const month = query.month ? parseInt(query.month) : now.getMonth() + 1;

    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0, 23, 59, 59, 999);

    const [positions, passedSetups] = await Promise.all([
      prisma.position.findMany({
        where: {
          openedAt: { lte: lastDay },
          OR: [{ closedAt: null }, { closedAt: { gte: firstDay } }]
        },
        include: { transactions: { orderBy: { date: "asc" } } }
      }),
      prisma.passedSetup.findMany({
        where: { date: { gte: firstDay, lte: lastDay } }
      })
    ]);

    const daysInMonth = new Date(year, month, 0).getDate();
    const days = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dayStart = new Date(year, month - 1, d);
      const dayEnd = new Date(year, month - 1, d, 23, 59, 59, 999);
      const dayStr = dayStart.toISOString().slice(0, 10);

      const sellsToday: { positionId: string; ticker: string; setupType: string; pnl: number; rMultiple: number | null }[] = [];
      const entriesToday: { id: string; ticker: string; setupType: string }[] = [];
      const openOnDay: string[] = [];

      for (const pos of positions) {
        const ticker = pos.ticker;
        const setupType = fromPrismaSetupType(pos.setupType);
        const openedAt = new Date(pos.openedAt);
        const closedAt = pos.closedAt ? new Date(pos.closedAt) : null;

        // Position was open on this day
        if (openedAt <= dayEnd && (closedAt === null || closedAt > dayEnd)) {
          openOnDay.push(ticker);
        }

        for (const txn of pos.transactions) {
          const txnDate = new Date(txn.date);
          if (txnDate < dayStart || txnDate > dayEnd) continue;

          if (txn.type === "BUY") {
            // First BUY = position entry
            const isFirst = pos.transactions.filter((t) => t.type === "BUY").indexOf(txn) === 0;
            if (isFirst) entriesToday.push({ id: txn.id, ticker, setupType });
          } else if (txn.type === "SELL") {
            sellsToday.push({
              positionId: pos.id,
              ticker,
              setupType,
              pnl: txn.pnlDollars ? Number(txn.pnlDollars) : 0,
              rMultiple: txn.rMultiple ? Number(txn.rMultiple) : null
            });
          }
        }
      }

      const passedToday = passedSetups
        .filter((p) => {
          const d = new Date(p.date);
          return d >= dayStart && d <= dayEnd;
        })
        .map((p) => ({
          id: p.id,
          ticker: p.ticker,
          setupType: fromPrismaSetupType(p.setupType),
          notes: p.notes
        }));

      const realizedPnl = sellsToday.reduce((s, t) => s + t.pnl, 0);
      const hasActivity = sellsToday.length > 0 || entriesToday.length > 0 || passedToday.length > 0;

      days.push({
        date: dayStr,
        realizedPnl,
        hasActivity,
        openTickers: openOnDay,
        exits: sellsToday.map((e) => ({ id: e.positionId, ticker: e.ticker, setupType: e.setupType, pnl: e.pnl, rMultiple: e.rMultiple })),
        entries: entriesToday,
        passed: passedToday
      });
    }

    const sellsThisMonth = positions.flatMap((pos) =>
      pos.transactions.filter((t) => {
        if (t.type !== "SELL") return false;
        const d = new Date(t.date);
        return d >= firstDay && d <= lastDay;
      }).map((t) => ({ pnlDollars: t.pnlDollars ? Number(t.pnlDollars) : 0, ticker: pos.ticker }))
    );

    return {
      year,
      month,
      days,
      monthStats: {
        realizedPnl: sellsThisMonth.reduce((s, t) => s + t.pnlDollars, 0),
        winCount: sellsThisMonth.filter((t) => t.pnlDollars > 0).length,
        lossCount: sellsThisMonth.filter((t) => t.pnlDollars < 0).length,
        openCount: positions.filter((p) => p.status === "OPEN").length,
        passedCount: passedSetups.length
      }
    };
  });

  // ── Reviews ───────────────────────────────────────────────────────────

  server.get("/reviews", async () => {
    return prisma.review.findMany({ orderBy: [{ periodEnd: "desc" }, { createdAt: "desc" }] });
  });

  server.get("/reviews/metrics", async (request) => {
    const query = request.query as { from?: string; to?: string };
    const periodStart = query.from ? new Date(query.from) : startOfCurrentWeek();
    const periodEnd = query.to ? endOfDay(new Date(query.to)) : endOfDay(new Date());

    return computeReviewMetrics(prisma, periodStart, periodEnd);
  });

  server.post("/reviews", async (request) => {
    const body = CreateReviewSchema.parse(request.body);
    const periodStart = new Date(body.periodStart);
    const periodEnd = endOfDay(new Date(body.periodEnd));

    const calculatedMetrics = await computeReviewMetrics(prisma, periodStart, periodEnd);

    return prisma.review.create({
      data: {
        type: body.type,
        periodStart,
        periodEnd,
        calculatedMetrics: JSON.parse(JSON.stringify(calculatedMetrics)),
        shortAnswers: body.shortAnswers
      }
    });
  });

  server.delete("/reviews/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.review.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ message: "Review not found." });
    await prisma.review.delete({ where: { id } });
    return { deleted: true };
  });

  // ── Day Entries ───────────────────────────────────────────────────────

  server.get("/day-entries/:date", async (request, reply) => {
    const { date } = request.params as { date?: string };
    if (!date) return reply.code(400).send({ message: "Date is required." });
    const dateObj = parseISODate(date);
    if (!dateObj) return reply.code(400).send({ message: "Invalid date. Use YYYY-MM-DD." });
    const entry = await prisma.dayEntry.findUnique({ where: { date: dateObj } });
    if (!entry) return reply.code(404).send({ message: "No entry for this date." });
    return entry;
  });

  server.put("/day-entries/:date", async (request, reply) => {
    const { date } = request.params as { date?: string };
    if (!date) return reply.code(400).send({ message: "Date is required." });
    const dateObj = parseISODate(date);
    if (!dateObj) return reply.code(400).send({ message: "Invalid date. Use YYYY-MM-DD." });
    const body = UpsertDayEntrySchema.parse(request.body);
    return prisma.dayEntry.upsert({
      where: { date: dateObj },
      create: { date: dateObj, ...body },
      update: body
    });
  });

  // ── Week Entries ──────────────────────────────────────────────────────

  server.get("/week-entries/:weekStart", async (request, reply) => {
    const { weekStart } = request.params as { weekStart?: string };
    if (!weekStart) return reply.code(400).send({ message: "weekStart is required." });
    const dateObj = parseISODate(weekStart);
    if (!dateObj) return reply.code(400).send({ message: "Invalid date. Use YYYY-MM-DD." });
    const entry = await prisma.weekEntry.findUnique({ where: { weekStart: dateObj } });
    if (!entry) return reply.code(404).send({ message: "No entry for this week." });
    return entry;
  });

  server.put("/week-entries/:weekStart", async (request, reply) => {
    const { weekStart } = request.params as { weekStart?: string };
    if (!weekStart) return reply.code(400).send({ message: "weekStart is required." });
    const dateObj = parseISODate(weekStart);
    if (!dateObj) return reply.code(400).send({ message: "Invalid date. Use YYYY-MM-DD." });
    const body = UpsertWeekEntrySchema.parse(request.body);
    return prisma.weekEntry.upsert({
      where: { weekStart: dateObj },
      create: { weekStart: dateObj, ...body },
      update: body
    });
  });

  // ── Export ────────────────────────────────────────────────────────────

  server.get("/export", async () => {
    const [accountSettings, positions, passedSetups, reviews, dayEntries, weekEntries] = await Promise.all([
      prisma.accountSettings.findMany(),
      prisma.position.findMany({ include: { transactions: true }, orderBy: { openedAt: "desc" } }),
      prisma.passedSetup.findMany({ orderBy: { date: "desc" } }),
      prisma.review.findMany({ orderBy: { periodEnd: "desc" } }),
      prisma.dayEntry.findMany({ orderBy: { date: "desc" } }),
      prisma.weekEntry.findMany({ orderBy: { weekStart: "desc" } })
    ]);

    return {
      exportedAt: new Date().toISOString(),
      accountSettings,
      positions: positions.map(mapPosition),
      passedSetups,
      reviews,
      dayEntries,
      weekEntries
    };
  });

  return server;
}

// ── Helpers ───────────────────────────────────────────────────────────────

type PrismaPosition = {
  id: string;
  ticker: string;
  setupType: string;
  initialEntry: unknown;
  initialStop: unknown;
  currentStop: unknown;
  status: string;
  openedAt: Date;
  closedAt: Date | null;
  setupGrade: string | null;
  ruleBreak: boolean;
  ruleBreakNote: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  transactions: {
    id: string;
    positionId: string;
    type: string;
    date: Date;
    price: unknown;
    shares: number;
    pnlDollars: unknown;
    rMultiple: unknown;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
  }[];
};

function mapPosition(pos: PrismaPosition) {
  const txnInputs = pos.transactions.map((t) => ({
    type: t.type as "BUY" | "SELL",
    price: Number(t.price),
    shares: t.shares,
    pnlDollars: t.pnlDollars ? Number(t.pnlDollars) : null,
    rMultiple: t.rMultiple ? Number(t.rMultiple) : null
  }));

  const summary = computePositionSummary(txnInputs);

  const flags = getTradeFlags({
    rMultiple: summary.weightedR,
    setupGrade: pos.setupGrade,
    ruleBreak: pos.ruleBreak
  });

  return {
    id: pos.id,
    ticker: pos.ticker,
    setupType: fromPrismaSetupType(pos.setupType),
    initialEntry: Number(pos.initialEntry),
    initialStop: Number(pos.initialStop),
    currentStop: pos.currentStop ? Number(pos.currentStop) : null,
    status: pos.status,
    openedAt: pos.openedAt.toISOString(),
    closedAt: pos.closedAt ? pos.closedAt.toISOString() : null,
    setupGrade: pos.setupGrade,
    ruleBreak: pos.ruleBreak,
    ruleBreakNote: pos.ruleBreakNote,
    notes: pos.notes,
    createdAt: pos.createdAt.toISOString(),
    // computed
    sharesHeld: summary.sharesHeld,
    totalBought: summary.totalBought,
    totalSold: summary.totalSold,
    avgCostBasis: summary.avgCostBasis,
    realizedPnl: summary.realizedPnl,
    weightedR: summary.weightedR,
    flags,
    transactions: pos.transactions.map((t) => ({
      id: t.id,
      positionId: t.positionId,
      type: t.type,
      date: t.date.toISOString(),
      price: Number(t.price),
      shares: t.shares,
      pnlDollars: t.pnlDollars ? Number(t.pnlDollars) : null,
      rMultiple: t.rMultiple ? Number(t.rMultiple) : null,
      notes: t.notes
    }))
  };
}

async function computeReviewMetrics(
  prisma: ReturnType<typeof createPrismaClient>,
  periodStart: Date,
  periodEnd: Date
) {
  const [positions, passedSetups] = await Promise.all([
    prisma.position.findMany({
      where: { openedAt: { gte: periodStart, lte: periodEnd } },
      include: { transactions: true }
    }),
    prisma.passedSetup.findMany({
      where: { date: { gte: periodStart, lte: periodEnd } }
    })
  ]);

  const reviewTrades = [
    ...positions.map((pos) => {
      const txnInputs = pos.transactions.map((t) => ({
        type: t.type as "BUY" | "SELL",
        price: Number(t.price),
        shares: t.shares,
        pnlDollars: t.pnlDollars ? Number(t.pnlDollars) : null,
        rMultiple: t.rMultiple ? Number(t.rMultiple) : null
      }));
      const summary = computePositionSummary(txnInputs);

      // Compute overall R from total realized P&L / initial risk
      const firstBuy = pos.transactions.find((t) => t.type === "BUY");
      const initialRiskPerShare = Number(pos.initialEntry) - Number(pos.initialStop);
      const initialShares = firstBuy ? firstBuy.shares : 0;
      const initialRiskDollars = initialRiskPerShare * initialShares;
      const overallR = summary.realizedPnl !== 0 && initialRiskDollars > 0
        ? summary.realizedPnl / initialRiskDollars
        : summary.weightedR;

      return {
        ticker: pos.ticker,
        setupType: fromPrismaSetupType(pos.setupType),
        pnlDollars: summary.realizedPnl !== 0 ? summary.realizedPnl : null,
        rMultiple: overallR,
        ruleBreak: pos.ruleBreak,
        setupGrade: pos.setupGrade,
        decision: "TAKEN" as const
      };
    }),
    ...passedSetups.map((p) => ({
      ticker: p.ticker,
      setupType: fromPrismaSetupType(p.setupType),
      pnlDollars: null,
      rMultiple: null,
      ruleBreak: false,
      setupGrade: null,
      decision: "PASSED" as const
    }))
  ];

  return calculateReviewMetrics(reviewTrades);
}

function parseISODate(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return isNaN(date.getTime()) ? null : date;
}

function startOfCurrentWeek(): Date {
  const date = new Date();
  const day = date.getDay();
  const diff = date.getDate() - day;
  return new Date(date.getFullYear(), date.getMonth(), diff);
}

function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

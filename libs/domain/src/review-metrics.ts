import type { SetupType } from "@my-trading-desk/contracts";

export interface ReviewTrade {
  ticker: string;
  setupType: SetupType;
  pnlDollars: number | null;
  rMultiple: number | null;
  ruleBreak: boolean;
  setupGrade: string | null;
  decision: "TAKEN" | "PASSED";
}

export interface ReviewMetrics {
  totalTaken: number;
  totalPassed: number;
  winRate: number;
  averageWinnerR: number | null;
  averageLoserR: number | null;
  netR: number;
  pnlDollars: number;
  gradeATradePercent: number;
  ruleBreakCount: number;
  setupCountByType: Record<SetupType, number>;
  setupContribution: Record<SetupType, { trades: number; netR: number; pnlDollars: number }>;
  bestTrade: string | null;
  worstTrade: string | null;
  redFlags: string[];
}

const SETUP_TYPES: SetupType[] = ["1A", "1B", "1C", "2", "3", "4", "5A", "5B"];

export function calculateReviewMetrics(trades: ReviewTrade[]): ReviewMetrics {
  const taken = trades.filter((t) => t.decision === "TAKEN");
  const closedTrades = taken.filter((t) => t.rMultiple !== null);
  const winners = closedTrades.filter((t) => Number(t.rMultiple) > 0);
  const losers = closedTrades.filter((t) => Number(t.rMultiple) < 0);
  const gradeATrades = taken.filter((t) => t.setupGrade === "A");
  const ruleBreakCount = taken.filter((t) => t.ruleBreak).length;
  const setupCountByType = initializeSetupCounts();
  const setupContribution = initializeSetupContribution();

  for (const trade of taken) {
    setupCountByType[trade.setupType] += 1;
    setupContribution[trade.setupType].trades += 1;
    setupContribution[trade.setupType].netR += trade.rMultiple ?? 0;
    setupContribution[trade.setupType].pnlDollars += trade.pnlDollars ?? 0;
  }

  const best = closedTrades.reduce<ReviewTrade | null>(
    (cur, t) => (cur === null || Number(t.rMultiple) > Number(cur.rMultiple) ? t : cur),
    null
  );
  const worst = closedTrades.reduce<ReviewTrade | null>(
    (cur, t) => (cur === null || Number(t.rMultiple) < Number(cur.rMultiple) ? t : cur),
    null
  );

  const metrics: ReviewMetrics = {
    totalTaken: taken.length,
    totalPassed: trades.filter((t) => t.decision === "PASSED").length,
    winRate: closedTrades.length > 0 ? (winners.length / closedTrades.length) * 100 : 0,
    averageWinnerR: averageR(winners),
    averageLoserR: averageR(losers),
    netR: sumR(closedTrades),
    pnlDollars: taken.reduce((sum, t) => sum + (t.pnlDollars ?? 0), 0),
    gradeATradePercent: taken.length > 0 ? (gradeATrades.length / taken.length) * 100 : 0,
    ruleBreakCount,
    setupCountByType,
    setupContribution,
    bestTrade: best ? `${best.ticker} ${formatR(best.rMultiple)}` : null,
    worstTrade: worst ? `${worst.ticker} ${formatR(worst.rMultiple)}` : null,
    redFlags: []
  };

  metrics.redFlags = buildRedFlags(metrics);
  return metrics;
}

function initializeSetupCounts(): Record<SetupType, number> {
  return Object.fromEntries(SETUP_TYPES.map((s) => [s, 0])) as Record<SetupType, number>;
}

function initializeSetupContribution(): Record<SetupType, { trades: number; netR: number; pnlDollars: number }> {
  return Object.fromEntries(SETUP_TYPES.map((s) => [s, { trades: 0, netR: 0, pnlDollars: 0 }])) as Record<
    SetupType,
    { trades: number; netR: number; pnlDollars: number }
  >;
}

function averageR(trades: ReviewTrade[]): number | null {
  if (trades.length === 0) return null;
  return sumR(trades) / trades.length;
}

function sumR(trades: ReviewTrade[]): number {
  return trades.reduce((sum, t) => sum + (t.rMultiple ?? 0), 0);
}

function formatR(value: number | null): string {
  if (value === null) return "-";
  return `${Number(value.toFixed(2))}R`;
}

function buildRedFlags(metrics: ReviewMetrics): string[] {
  const flags: string[] = [];

  if (metrics.averageLoserR !== null && metrics.averageLoserR < -1) {
    flags.push("Average loser worse than -1R.");
  }
  if (metrics.totalTaken >= 3 && metrics.winRate < 15) {
    flags.push("Win rate below 15%; tighten setup quality.");
  }
  if (metrics.ruleBreakCount > 1) {
    flags.push("More than one rule break.");
  }

  for (const [setupType, count] of Object.entries(metrics.setupCountByType)) {
    if (metrics.totalTaken > 0 && count / metrics.totalTaken >= 0.8) {
      flags.push(`80%+ of trades came from setup ${setupType}.`);
    }
  }

  return flags;
}

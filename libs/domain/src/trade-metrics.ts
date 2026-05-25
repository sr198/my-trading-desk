export interface TradeMetricsInput {
  accountValue: number;
  entryPrice: number;
  stopPrice: number;
  shares: number;
  exitPrice?: number | null;
}

export interface TradeMetricsResult {
  riskDollars: number;
  riskPercent: number;
  pnlDollars: number | null;
  rMultiple: number | null;
}

export function calculateTradeMetrics(input: TradeMetricsInput): TradeMetricsResult {
  const perShareRisk = input.entryPrice - input.stopPrice;
  const riskDollars = perShareRisk * input.shares;
  const riskPercent = input.accountValue > 0 ? (riskDollars / input.accountValue) * 100 : 0;

  if (!input.exitPrice) {
    return { riskDollars, riskPercent, pnlDollars: null, rMultiple: null };
  }

  const pnlDollars = (input.exitPrice - input.entryPrice) * input.shares;
  const rMultiple = perShareRisk > 0 ? (input.exitPrice - input.entryPrice) / perShareRisk : null;

  return { riskDollars, riskPercent, pnlDollars, rMultiple };
}

export function getTradeFlags(input: {
  rMultiple: number | null;
  setupGrade?: string | null;
  ruleBreak: boolean;
}): string[] {
  const flags: string[] = [];

  if (input.rMultiple !== null && input.rMultiple < -1) {
    flags.push("Loser worse than -1R.");
  }
  if (input.setupGrade === "C") {
    flags.push("C-grade trade.");
  }
  if (input.ruleBreak) {
    flags.push("Rule break.");
  }

  return flags;
}

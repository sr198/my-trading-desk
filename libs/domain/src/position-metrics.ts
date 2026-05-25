export interface TxnInput {
  type: "BUY" | "SELL";
  price: number;
  shares: number;
  pnlDollars: number | null;
  rMultiple: number | null;
}

export interface PositionSummary {
  totalBought: number;
  totalSold: number;
  sharesHeld: number;
  avgCostBasis: number;
  realizedPnl: number;
  weightedR: number | null;
}

export function computePositionSummary(transactions: TxnInput[]): PositionSummary {
  const buys = transactions.filter((t) => t.type === "BUY");
  const sells = transactions.filter((t) => t.type === "SELL");

  const totalBought = buys.reduce((s, t) => s + t.shares, 0);
  const totalSold = sells.reduce((s, t) => s + t.shares, 0);
  const sharesHeld = totalBought - totalSold;

  const totalCost = buys.reduce((s, t) => s + t.price * t.shares, 0);
  const avgCostBasis = totalBought > 0 ? totalCost / totalBought : 0;

  const realizedPnl = sells.reduce((s, t) => s + (t.pnlDollars ?? 0), 0);

  const sellsWithR = sells.filter((t) => t.rMultiple !== null);
  const weightedR =
    sellsWithR.length > 0
      ? sellsWithR.reduce((s, t) => s + (t.rMultiple ?? 0) * t.shares, 0) /
        sellsWithR.reduce((s, t) => s + t.shares, 0)
      : null;

  return { totalBought, totalSold, sharesHeld, avgCostBasis, realizedPnl, weightedR };
}

// Computes avg cost basis from BUY transactions up to (and including) a given index
export function avgCostBasisUpTo(transactions: TxnInput[], upToIndex: number): number {
  let totalShares = 0;
  let totalCost = 0;
  for (let i = 0; i <= upToIndex; i++) {
    const t = transactions[i];
    if (t.type === "BUY") {
      totalShares += t.shares;
      totalCost += t.price * t.shares;
    }
  }
  return totalShares > 0 ? totalCost / totalShares : 0;
}

export function computeSellMetrics(
  sellPrice: number,
  sellShares: number,
  avgCostBasis: number,
  initialEntry: number,
  initialStop: number
): { pnlDollars: number; rMultiple: number | null } {
  const pnlDollars = (sellPrice - avgCostBasis) * sellShares;
  const rUnit = initialEntry - initialStop;
  const rMultiple = rUnit > 0 ? (sellPrice - initialEntry) / rUnit : null;
  return { pnlDollars, rMultiple };
}
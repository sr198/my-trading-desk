import { describe, expect, it } from "vitest";
import { calculateTradeMetrics, getTradeFlags } from "./trade-metrics.js";

describe("calculateTradeMetrics", () => {
  it("calculates risk dollars and risk percent before exit", () => {
    const metrics = calculateTradeMetrics({
      accountValue: 100000,
      entryPrice: 25,
      stopPrice: 24,
      shares: 500
    });

    expect(metrics.riskDollars).toBe(500);
    expect(metrics.riskPercent).toBe(0.5);
    expect(metrics.pnlDollars).toBeNull();
    expect(metrics.rMultiple).toBeNull();
  });

  it("calculates pnl dollars and r multiple after exit", () => {
    const metrics = calculateTradeMetrics({
      accountValue: 100000,
      entryPrice: 25,
      stopPrice: 24,
      shares: 500,
      exitPrice: 27
    });

    expect(metrics.pnlDollars).toBe(1000);
    expect(metrics.rMultiple).toBe(2);
  });
});

describe("getTradeFlags", () => {
  it("flags execution problems", () => {
    expect(
      getTradeFlags({ rMultiple: -1.2, setupGrade: "C", ruleBreak: true })
    ).toEqual([
      "Loser worse than -1R.",
      "C-grade trade.",
      "Rule break."
    ]);
  });

  it("returns no flags for a clean trade", () => {
    expect(
      getTradeFlags({ rMultiple: 2, setupGrade: "A", ruleBreak: false })
    ).toEqual([]);
  });
});

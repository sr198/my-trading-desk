import { describe, expect, it } from "vitest";
import { calculateReviewMetrics } from "./review-metrics.js";

describe("calculateReviewMetrics", () => {
  it("calculates review metrics from trades", () => {
    const metrics = calculateReviewMetrics([
      {
        ticker: "RKLB",
        setupType: "1A",
        pnlDollars: 1000,
        rMultiple: 2,
        ruleBreak: false,
        setupGrade: "A",
        decision: "TAKEN"
      },
      {
        ticker: "BAD",
        setupType: "1A",
        pnlDollars: -750,
        rMultiple: -1.5,
        ruleBreak: true,
        setupGrade: "C",
        decision: "TAKEN"
      }
    ]);

    expect(metrics.totalTaken).toBe(2);
    expect(metrics.totalPassed).toBe(0);
    expect(metrics.winRate).toBe(50);
    expect(metrics.averageWinnerR).toBe(2);
    expect(metrics.averageLoserR).toBe(-1.5);
    expect(metrics.netR).toBe(0.5);
    expect(metrics.pnlDollars).toBe(250);
    expect(metrics.gradeATradePercent).toBe(50);
    expect(metrics.setupCountByType["1A"]).toBe(2);
    expect(metrics.bestTrade).toBe("RKLB 2R");
    expect(metrics.worstTrade).toBe("BAD -1.5R");
    expect(metrics.redFlags).toContain("Average loser worse than -1R.");
  });

  it("counts passed trades separately", () => {
    const metrics = calculateReviewMetrics([
      { ticker: "NVDA", setupType: "5A", pnlDollars: null, rMultiple: null, ruleBreak: false, setupGrade: null, decision: "PASSED" },
      { ticker: "AAPL", setupType: "1A", pnlDollars: 500, rMultiple: 1.5, ruleBreak: false, setupGrade: "A", decision: "TAKEN" }
    ]);

    expect(metrics.totalTaken).toBe(1);
    expect(metrics.totalPassed).toBe(1);
    expect(metrics.winRate).toBe(100);
  });
});

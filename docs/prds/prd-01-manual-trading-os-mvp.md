# PRD 1: Manual Trading OS MVP

## Status

Finalized for planning and implementation.

## Summary

Create the first usable version of My Trading Desk as a manual-first web app. The app should convert the written playbook into a structured workflow for:

- classifying market market climate
- maintaining a focused watchlist
- assigning weekly tiers
- evaluating setup candidates against checklists
- calculating risk and share size
- producing a one-sentence order plan
- logging trades with minimal effort
- reviewing weekly/monthly execution quality

This phase should not depend on broker APIs, paid market data APIs, DeepVue, or LLM providers. Manual entry is acceptable if the workflow is fast, structured, and faithful to the playbook.

## Problem

The playbook is detailed, but it currently lives as a document. The risk is that execution depends on manually remembering rules during moments when attention, emotional state, time zones, and market pressure are working against consistent behavior.

The first product version should externalize the rules into software. It should make the correct evening workflow obvious and make off-playbook trading feel structurally difficult.

## Goals

1. Support the Sunday evening review workflow.
2. Support the weekday evening scan and order-planning workflow.
3. Encode market climate, setup eligibility, checklist completion, and risk sizing rules.
4. Provide a simple trade journal matching the playbook fields.
5. Provide weekly and monthly review views based on journal data.
6. Keep all workflows usable with manual data entry.
7. Build a foundation that future PRDs can integrate with data providers, brokers, chart providers, and LLMs.

## Non-Goals

1. No live brokerage trading.
2. No automatic order submission.
3. No real-time market data requirement.
4. No DeepVue integration.
5. No LLM-generated trade recommendations.
6. No complex backtesting.
7. No social, community, education, or content features.
8. No mobile-first day-trading interface.

## Target User

Single-user app for Srijan, a swing-trading-focused trader with:

- ADHD-aware workflow needs
- travel and time-zone constraints
- a preference for evening analysis
- a system based on pre-set bracket orders
- a low tolerance for high-friction journaling
- a need for rule enforcement over stimulation

## Core User Workflows

### 1. Sunday Evening Review

User should be able to:

1. Open the dashboard.
2. Enter or update market climate inputs:
   - SPY vs daily 21EMA
   - QQQ vs daily 21EMA
   - VIX level
   - policy/macro event proximity
   - major geopolitical or tariff risk
3. Classify market climate as Green, Yellow, or Red.
4. Review every watchlist ticker.
5. Assign each ticker:
   - weekly tier: T1, T2, T3, No-Trade
   - RS tag: Leader, Neutral, Laggard
   - sector sensitivity: HST, MST, LST
   - active scan status
6. Write the weekly plan:
   - market climate
   - 2-3 names to watch
   - specific triggers
   - max risk for the week
   - explicit "no other trades" statement

### 2. Weekday Evening Scan and Order Planning

User should be able to:

1. Confirm or update current market climate.
2. Review active watchlist names by tier.
3. Create a setup candidate manually.
4. Select setup:
   - 1A Pullback Reclaim Breakout
   - 1B EMA Bounce Direct Entry
   - 1C 50 SMA First Pullback
   - 2 Gap-and-Go Continuation
   - 3 VWAP Break Day Trade
   - 4 ORB Day Trade
   - 5A VCP Base Breakout
   - 5B Early Pivot Entry
5. Complete the setup checklist.
6. See whether the setup is eligible.
7. Enter account value, entry price, stop price, and current live risk.
8. Get calculated:
   - per-share risk
   - risk %
   - dollar risk
   - suggested shares
   - total live risk after entry
   - whether the trade exceeds market climate risk caps
9. Save the candidate as:
   - Draft
   - Rejected
   - Approved for Order List
10. Generate tomorrow's one-sentence plan.

### 3. Pre-Market Abort Check

User should be able to open an approved order candidate and mark abort conditions:

- SPY/QQQ futures down more than 0.75%
- sector ETF down more than 1%
- material overnight news
- stock gap greater than 3%
- VIX spike above 25
- Category 1 headline event within 24 hours

If any abort condition is checked, the candidate status should become `Abort / Cancel Bracket`.

### 4. Trade Journal

User should be able to log a trade in 60 seconds using mostly structured fields:

- date
- ticker
- setup
- market climate
- weekly tier
- entry date
- entry price
- stop price
- shares
- risk dollars
- risk %
- exit date
- exit price
- R-multiple
- rule break: yes/no
- which rule, max 10 words
- setup grade: A/B/C

Risk dollars, risk %, and R-multiple should be calculated automatically when inputs are available.

### 5. Weekly Review

User should be able to generate or fill a weekly review with:

- number of trades
- win rate
- average R on winners
- average R on losers
- market climate traded
- grade A trade percentage
- rule breaks
- best trade
- worst trade
- setup count by type
- red-flag warnings from the playbook

### 6. Monthly Review

User should be able to view monthly stats:

- total trades
- win rate
- average winner R
- average loser R
- net R
- P&L dollars
- setup-level contribution
- rule-break frequency
- market climate retrospective
- cleanest execution
- worst execution
- one system change candidate

## Functional Requirements

### Dashboard

The dashboard must show:

- current market climate
- allowed setup families
- current live risk
- max allowed live risk
- open positions count
- max positions for current market climate
- approved order candidates
- pending journal items
- current weekly plan

### Market Climate Engine

The app must support manual market climate classification and rule hints.

Minimum market climate fields:

- SPY above rising 21EMA: yes/no
- QQQ above rising 21EMA: yes/no
- both held above 21EMA for 5+ sessions: yes/no
- VIX value
- VIX trend: lower/flat/higher
- SPY or QQQ below 200SMA: yes/no
- SPY moved 3%+ intraday for 2 consecutive sessions: yes/no
- policy event within 48 hours: yes/no
- policy event within 5 trading days: yes/no
- active tariff/geopolitical escalation: none/moderate/severe

The app should suggest a market climate from these fields, but the user may override it with a required note.

### Watchlist

Each watchlist item must support:

- ticker
- company name
- sector/theme
- sector ETF
- active/inactive
- watchlist status: Active, Monthly Review, Removed
- weekly tier
- RS tag
- sector sensitivity
- notes
- last reviewed date

The app should allow filtering by:

- active only
- weekly tier
- RS tag
- sector/theme
- setup candidate status

### Setup Candidate Engine

Each setup candidate must include:

- ticker
- setup type
- market climate
- weekly tier
- RS tag
- candidate date
- status
- entry price
- stop price
- target notes
- checklist responses
- disqualifying failures
- order plan sentence

Checklist behavior:

- All required checklist items must pass for candidate eligibility.
- Failed required items should mark candidate as ineligible.
- Borderline items may be allowed only if explicitly supported by the setup rules.
- The app should show "why not eligible" in plain language.

### Setup Eligibility Rules

For PRD 1, the rules can be implemented as structured checklist validation rather than automatic market-data validation.

The app must encode:

- universal swing filters
- setup-specific checklist items for 1A, 1B, 1C, 2, 3, 4, 5A, 5B
- market climate restrictions
- weekly tier restrictions
- day-trade risk cap
- no new swing entries in Red market climate
- Yellow market climate size multiplier
- max open swing positions by market climate
- max total live risk by market climate
- max 2 new swing entries per day

### Risk Calculator

Inputs:

- account value
- setup type
- weekly tier
- market climate
- entry price
- stop price
- current live risk %
- open swing positions

Outputs:

- base risk %
- market-climate-adjusted risk %
- dollar risk
- per-share risk
- share quantity
- resulting live risk %
- allowed/not allowed
- reason if blocked

Required formula:

```text
Shares = floor((Account * Risk%) / (Entry Price - Stop Price))
```

### Order Plan

Approved candidates should produce a one-sentence plan:

```text
If [TICKER] triggers [ENTRY], I am in at [RISK%] risk with stop [STOP]. No other trades outside approved orders.
```

The order list should group approved candidates by planned trade date.

### Journal

The journal must be fast, structured, and spreadsheet-like.

Required calculated fields:

- risk dollars
- risk %
- R-multiple
- P&L dollars

The app should flag:

- loser worse than -1R
- C-grade trade
- rule break
- setup traded in invalid market climate
- trade without linked setup candidate

### Reviews

The review screens should calculate metrics from journal entries.

The app should support manually entered short answers for the reflective questions, but should keep the review concise.

## Data Model: Initial Entities

### AccountSettings

- accountValue
- defaultBaseRisk
- maxGreenLiveRisk
- maxYellowLiveRisk
- maxRedLiveRisk
- maxGreenSwingPositions
- maxYellowSwingPositions
- maxRedSwingPositions

### Market ClimateSnapshot

- date
- suggestedMarket Climate
- selectedMarket Climate
- overrideNote
- spy21EmaStatus
- qqq21EmaStatus
- fiveSessionHold
- vixValue
- vixTrend
- below200Sma
- largeIntradayMoves
- policyEvent48h
- policyEvent5d
- escalationLevel

### WatchlistItem

- ticker
- companyName
- theme
- sectorEtf
- status
- weeklyTier
- rsTag
- sectorSensitivity
- activeScan
- notes
- lastReviewedAt

### SetupCandidate

- ticker
- setupType
- candidateDate
- plannedTradeDate
- market climate
- weeklyTier
- status
- entryPrice
- stopPrice
- accountValue
- baseRiskPercent
- adjustedRiskPercent
- shares
- riskDollars
- currentLiveRiskPercent
- resultingLiveRiskPercent
- checklist
- rejectionReasons
- orderPlanSentence
- linkedTradeId

### Trade

- ticker
- setupType
- market climate
- weeklyTier
- entryDate
- entryPrice
- stopPrice
- shares
- riskDollars
- riskPercent
- exitDate
- exitPrice
- pnlDollars
- rMultiple
- ruleBreak
- ruleBreakNote
- setupGrade
- linkedCandidateId

### Review

- type: Weekly or Monthly
- periodStart
- periodEnd
- calculatedMetrics
- shortAnswers

## UX Requirements

1. The app should open directly into the operating dashboard, not a marketing or landing page.
2. The design should feel calm, serious, and low-stimulation.
3. Market-hour views should show fewer actions than evening views.
4. Checklist completion should be fast and keyboard-friendly.
5. The UI should prefer structured controls over free text.
6. Important blocking reasons should be clear and prominent.
7. Avoid gamification, confetti, streaks, and dopamine-heavy UI.

## Suggested Navigation

- Today
- Market Climate
- Watchlist
- Candidates
- Order List
- Journal
- Reviews
- Settings

## Acceptance Criteria

PRD 1 is complete when:

1. User can classify and save a daily market climate snapshot.
2. User can create and maintain a watchlist.
3. User can assign weekly tiers and RS tags to watchlist names.
4. User can create setup candidates for all eight setups.
5. User can complete setup checklists and see eligibility.
6. User can calculate risk and share size using the playbook formula.
7. User is blocked or warned when market climate, tier, risk, or position caps are violated.
8. User can approve eligible candidates into an order list.
9. User can perform pre-market abort checks.
10. User can log trades using the required journal fields.
11. User can see weekly and monthly review metrics.
12. User can link a journaled trade back to a setup candidate.
13. No broker, data provider, chart provider, or LLM integration is required.

## Implementation Notes for Future Planning

Recommended first implementation shape:

- Single-user web app.
- Local-first persistence is acceptable for the initial build.
- Prefer a schema that can later migrate to Postgres.
- Rules should live in structured configuration where possible, not scattered across UI components.
- Keep setup definitions data-driven so checklists can evolve with the playbook.
- Build import/export early enough to avoid lock-in.

Potential stack options can be decided in the PRD 1 planning session.


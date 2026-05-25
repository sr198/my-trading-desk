# PRD 3: Position Monitoring + Alerts

## Status

High level. Requires separate planning session.

## Objective

Turn open positions into managed workflows with R milestones, stop updates, time stops, earnings warnings, and abort-condition alerts.

## Likely Scope

- Track open positions manually or from imported trades.
- Calculate current R based on latest price.
- Alert at +1R, +2R, +3R, +5R.
- Show required stop adjustment per setup.
- Track time stops:
  - 1A: 10 days with no progress
  - 5B: 15 trading days with no progress
- Flag earnings proximity.
- Flag QQQ/SPY 21EMA breaks and sector leadership loss.
- Provide a daily position-management checklist.

## Success Criteria

The app tells the user exactly what management action is due without requiring discretionary interpretation during the session.


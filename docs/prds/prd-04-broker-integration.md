# PRD 4: Broker Integration

## Status

High level. Requires separate planning session.

## Objective

Integrate with broker accounts to import positions, fills, orders, and eventually stage or submit bracket orders with explicit confirmation.

## Likely Scope

- Research feasible broker APIs.
- Import account value, positions, fills, and order status.
- Reconcile broker positions with app candidates and journal entries.
- Auto-create journal entries from fills.
- Stage bracket orders from approved candidates.
- Require explicit user confirmation before any live order submission.
- Log every order-related action.

## Safety Requirements

- No autonomous trading.
- No LLM order submission.
- No order modification without user confirmation.
- Clear distinction between simulated, staged, and live orders.

## Success Criteria

Manual journaling burden drops significantly, and approved order plans can be reconciled against real broker activity.


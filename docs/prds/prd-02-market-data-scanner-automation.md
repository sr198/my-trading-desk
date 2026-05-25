# PRD 2: Market Data + Scanner Automation

## Status

High level. Requires separate planning session.

## Objective

Reduce manual scanning effort by enriching watchlist names with market data and surfacing likely setup candidates.

## Likely Scope

- Connect to a market data provider.
- Pull OHLCV data for watchlist names, SPY, QQQ, sector ETFs, and VIX.
- Calculate moving averages, ATR %, relative strength, volume ratios, 52-week high distance, and basic trend state.
- Auto-suggest market climate from live data.
- Auto-detect preliminary candidates for Scans A-D and RS screen.
- Track earnings dates and block candidates inside earnings windows.

## Out of Scope for This Phase

- Broker order submission.
- LLM trade analysis.
- Fully automated VCP detection beyond candidate hints unless feasibility is proven.

## Success Criteria

The app can generate a candidate inbox that materially shortens Sunday and weekday scan time while keeping final approval manual.


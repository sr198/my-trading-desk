# Trade Journal — Setup Runbook

Everything you need to get a fresh instance running from zero.

---

## Prerequisites

- Node.js 20+
- pnpm 10+ (`npm install -g pnpm`)
- Docker with Compose support

---

## 1. Environment

Copy the env file if it doesn't exist yet:

```bash
cp .env.example .env   # skip if .env already exists
```

`.env` should look like this — defaults work out of the box:

```
DATABASE_URL="postgresql://trading_desk:trading_desk@localhost:5432/trading_desk?schema=public"
API_HOST="0.0.0.0"
API_PORT="4000"
```

---

## 2. Start Postgres

```bash
pnpm infra:up
```

Confirm it's healthy before continuing:

```bash
docker compose -f infra/docker-compose.yml ps
```

The `postgres` container should show `healthy`. If it's still starting, wait 10 seconds and check again.

---

## 3. Install Dependencies

```bash
pnpm install
```

---

## 4. Migrate the Database

**Fresh install** (no existing migrations or data):

```bash
pnpm db:migrate
# Migration name: init
pnpm db:generate
```

**After a schema refactor** (old migrations exist, old data in DB):
Prisma will refuse to add required columns to tables that already have rows.
Wipe everything and start clean — there's no prod data to lose:

```bash
pnpm exec prisma migrate reset --force   # drops all tables and data
rm -rf prisma/migrations/                # discard old migration history
pnpm db:migrate                          # generates fresh migration from current schema
# Migration name: init
pnpm db:generate                         # regenerates Prisma client
```

---

## 5. Start the Apps

Open two terminals and run each in its own:

```bash
# Terminal 1 — API (port 4000)
pnpm --filter @my-trading-desk/api dev

# Terminal 2 — Web (port 3000)
pnpm --filter @my-trading-desk/web dev
```

Or start everything in parallel from the root (output will be interleaved):

```bash
pnpm dev
```

Verify the API is up:

```bash
curl http://localhost:4000/health
# → {"status":"ok","service":"api"}
```

Open the journal at: **http://localhost:3000**

---

## 6. Seed Account Value

Set your actual account size so R-multiples and risk % calculate correctly:

```bash
curl -X PUT http://localhost:4000/settings/account \
  -H 'Content-Type: application/json' \
  -d '{"accountValue": 100000}'
```

---

## 7. Sample Data (Optional)

Log a completed swing trade:

```bash
curl -X POST http://localhost:4000/trades \
  -H 'Content-Type: application/json' \
  -d '{
    "ticker": "RKLB",
    "setupType": "1A",
    "decision": "TAKEN",
    "date": "2026-05-01",
    "accountValue": 100000,
    "entryPrice": 25.00,
    "stopPrice": 24.00,
    "shares": 500,
    "exitDate": "2026-05-03",
    "exitPrice": 27.00,
    "setupGrade": "A",
    "ruleBreak": false,
    "notes": "Clean breakout above prior high, held into strength."
  }'
```

Log a setup you saw but passed on:

```bash
curl -X POST http://localhost:4000/trades \
  -H 'Content-Type: application/json' \
  -d '{
    "ticker": "NVDA",
    "setupType": "5A",
    "decision": "PASSED",
    "date": "2026-05-02",
    "accountValue": 100000,
    "notes": "VCP looked right but volume was weak on the breakout day."
  }'
```

Log an open position (no exit yet):

```bash
curl -X POST http://localhost:4000/trades \
  -H 'Content-Type: application/json' \
  -d '{
    "ticker": "AAPL",
    "setupType": "1B",
    "decision": "TAKEN",
    "date": "2026-05-05",
    "accountValue": 100000,
    "entryPrice": 210.00,
    "stopPrice": 205.00,
    "shares": 100,
    "setupGrade": "B"
  }'
```

Check the journal:

```bash
curl http://localhost:4000/trades
```

Check the calendar:

```bash
curl "http://localhost:4000/calendar?year=2026&month=5"
```

---

## 8. Verification

```bash
pnpm test        # domain unit tests
pnpm typecheck   # type checks across all packages (api needs db:generate first)
pnpm build       # production build
```

---

## Troubleshooting

**Postgres won't start / port 5432 in use**
Change the host port in `infra/docker-compose.yml` and update `DATABASE_URL` in `.env` to match.

**Prisma can't connect**
Confirm `pnpm infra:up` ran and the container is healthy. Run `pnpm db:generate` if you see type errors.

**API typecheck fails with "decision does not exist on Trade"**
You need to regenerate the Prisma client after the migration: `pnpm db:generate`.

**`pnpm db:migrate` says "drift detected" or asks to reset**
This happens when the live schema doesn't match the migration history. For local dev, answer yes to reset. All data will be wiped — export first if needed: `curl http://localhost:4000/export > backup.json`.

**Workspace import errors**
Run `pnpm install` from the repo root, then `pnpm db:generate`.

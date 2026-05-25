"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import type { SetupType, DayStance } from "@my-trading-desk/contracts";

const API = "http://localhost:4000";

const SETUP_TYPES: SetupType[] = ["1A", "1B", "1C", "2", "3", "4", "5A", "5B"];

const SETUP_LABELS: Record<SetupType, string> = {
  "1A": "1A – Pullback Reclaim",
  "1B": "1B – EMA Bounce",
  "1C": "1C – 50 SMA Pullback",
  "2": "2 – Gap & Go",
  "3": "3 – VWAP Break",
  "4": "4 – ORB",
  "5A": "5A – VCP Breakout",
  "5B": "5B – Early Pivot"
};

const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

type View = "home" | "thoughts" | "journal" | "calendar" | "reviews" | "settings";

// ── Domain types ──────────────────────────────────────────────────────────

interface Txn {
  id: string;
  positionId: string;
  type: "BUY" | "SELL";
  date: string;
  price: number;
  shares: number;
  pnlDollars: number | null;
  rMultiple: number | null;
  notes: string | null;
}

interface Position {
  id: string;
  ticker: string;
  setupType: SetupType;
  initialEntry: number;
  initialStop: number;
  currentStop: number | null;
  status: "OPEN" | "CLOSED";
  openedAt: string;
  closedAt: string | null;
  setupGrade: string | null;
  ruleBreak: boolean;
  ruleBreakNote: string | null;
  notes: string | null;
  sharesHeld: number;
  totalBought: number;
  totalSold: number;
  avgCostBasis: number;
  realizedPnl: number;
  weightedR: number | null;
  flags: string[];
  transactions: Txn[];
}

interface PassedSetup {
  id: string;
  ticker: string;
  setupType: string;
  date: string;
  notes: string | null;
}

interface PinnedItem {
  id: string;
  category: "PRINCIPLE" | "REMINDER";
  text: string;
  sortOrder: number;
}

interface MarketState {
  id: string;
  regime: "GREEN" | "YELLOW" | "RED";
  note: string | null;
  updatedAt: string;
}

interface Review {
  id: string;
  type: "WEEKLY" | "MONTHLY";
  periodStart: string;
  periodEnd: string;
  calculatedMetrics: ReviewMetrics;
  shortAnswers: Record<string, string>;
  createdAt: string;
}

interface ReviewMetrics {
  totalTaken: number;
  totalPassed: number;
  winRate: number;
  averageWinnerR: number | null;
  averageLoserR: number | null;
  netR: number;
  pnlDollars: number;
  gradeATradePercent: number;
  ruleBreakCount: number;
  bestTrade: string | null;
  worstTrade: string | null;
  redFlags: string[];
  setupCountByType: Record<string, number>;
}

interface CalendarDay {
  date: string;
  realizedPnl: number;
  hasActivity: boolean;
  openTickers: string[];
  exits: { id: string; ticker: string; setupType: string; pnl: number; rMultiple: number | null }[];
  entries: { id: string; ticker: string; setupType: string }[];
  passed: { id: string; ticker: string; setupType: string; notes: string | null }[];
}

interface CalendarData {
  year: number;
  month: number;
  days: CalendarDay[];
  monthStats: { realizedPnl: number; winCount: number; lossCount: number; openCount: number; passedCount: number };
}

interface AccountSettings {
  id: string;
  accountValue: string;
}

interface DayEntry {
  id: string;
  date: string;
  stance: DayStance;
  stanceNote: string | null;
  preMarket: string | null;
  postMarket: string | null;
}

interface WeekEntry {
  id: string;
  weekStart: string;
  content: string | null;
}

// ── Formatters ────────────────────────────────────────────────────────────

function fmtPnl(n: number | null): string {
  if (n === null || n === undefined) return "—";
  const abs = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  return n >= 0 ? `+$${abs}` : `-$${abs}`;
}

function fmtR(n: number | null): string {
  if (n === null || n === undefined) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}R`;
}

function fmtPrice(n: number | null): string {
  if (n === null) return "—";
  return `$${n.toFixed(2)}`;
}

function fmtDate(s: string | null): string {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function fmtDateShort(s: string | null): string {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function pnlClass(n: number | null): string {
  if (n === null) return "pnl-zero";
  if (n > 0) return "pnl-pos";
  if (n < 0) return "pnl-neg";
  return "pnl-zero";
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function getWeekStart(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

function weekLabel(weekStart: string): string {
  const mon = new Date(weekStart + "T12:00:00");
  const sun = new Date(mon);
  sun.setDate(sun.getDate() + 6);
  return `Week of ${mon.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${sun.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

// ── Icons ─────────────────────────────────────────────────────────────────

const IconHome = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
    <path d="M8.354 1.146a.5.5 0 0 0-.708 0l-6 6-.003.004-.006.006A.5.5 0 0 0 1.5 8h.5v5a1 1 0 0 0 1 1H5a1 1 0 0 0 1-1v-3h2v3a1 1 0 0 0 1 1h2.5a1 1 0 0 0 1-1V8h.5a.5.5 0 0 0 .354-.854l-6-6z"/>
  </svg>
);

const IconThoughts = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
    <path d="M2.5 1A1.5 1.5 0 0 0 1 2.5v11A1.5 1.5 0 0 0 2.5 15h6.086a1.5 1.5 0 0 0 1.06-.44l4.915-4.914A1.5 1.5 0 0 0 15 8.586V2.5A1.5 1.5 0 0 0 13.5 1h-11zm6 8.5H4a.5.5 0 0 1 0-1h4.5a.5.5 0 0 1 0 1zm3-3H4a.5.5 0 0 1 0-1h7.5a.5.5 0 0 1 0 1zm0-3H4a.5.5 0 0 1 0-1h7.5a.5.5 0 0 1 0 1z"/>
  </svg>
);

const IconJournal = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
    <path d="M5 1a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V3a2 2 0 0 0-2-2H5zm1 3h4a.5.5 0 0 1 0 1H6a.5.5 0 0 1 0-1zm0 2h4a.5.5 0 0 1 0 1H6a.5.5 0 0 1 0-1zm0 2h2a.5.5 0 0 1 0 1H6a.5.5 0 0 1 0-1z"/>
  </svg>
);

const IconCalendar = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
    <path d="M3.5 0a.5.5 0 0 1 .5.5V1h8V.5a.5.5 0 0 1 1 0V1h1a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2h1V.5a.5.5 0 0 1 .5-.5zM1 4v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V4H1z"/>
  </svg>
);

const IconReview = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
    <path d="M1.5 2.5A1.5 1.5 0 0 1 3 1h10a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 13 15H3a1.5 1.5 0 0 1-1.5-1.5v-11zM3 2a.5.5 0 0 0-.5.5v11a.5.5 0 0 0 .5.5h10a.5.5 0 0 0 .5-.5v-11A.5.5 0 0 0 13 2H3zm4 4a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm1.5 0a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 0 1H9a.5.5 0 0 1-.5-.5zm0 3a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 0 1H9a.5.5 0 0 1-.5-.5zm0 3a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 0 1H9a.5.5 0 0 1-.5-.5zM5 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm-1 4a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/>
  </svg>
);

const IconSettings = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
    <path d="M8 4.754a3.246 3.246 0 1 0 0 6.492 3.246 3.246 0 0 0 0-6.492zM5.754 8a2.246 2.246 0 1 1 4.492 0 2.246 2.246 0 0 1-4.492 0z"/>
    <path d="M9.796 1.343c-.527-1.79-3.065-1.79-3.592 0l-.094.319a.873.873 0 0 1-1.255.52l-.292-.16c-1.64-.892-3.433.902-2.54 2.541l.159.292a.873.873 0 0 1-.52 1.255l-.319.094c-1.79.527-1.79 3.065 0 3.592l.319.094a.873.873 0 0 1 .52 1.255l-.16.292c-.892 1.64.901 3.434 2.541 2.54l.292-.159a.873.873 0 0 1 1.255.52l.094.319c.527 1.79 3.065 1.79 3.592 0l.094-.319a.873.873 0 0 1 1.255-.52l.292.16c1.64.893 3.434-.902 2.54-2.541l-.159-.292a.873.873 0 0 1 .52-1.255l.319-.094c1.79-.527 1.79-3.065 0-3.592l-.319-.094a.873.873 0 0 1-.52-1.255l.16-.292c.893-1.64-.902-3.433-2.541-2.54l-.292.159a.873.873 0 0 1-1.255-.52l-.094-.319zm-2.633.283c.246-.835 1.428-.835 1.674 0l.094.319a1.873 1.873 0 0 0 2.693 1.115l.291-.16c.764-.415 1.6.42 1.184 1.185l-.159.292a1.873 1.873 0 0 0 1.116 2.692l.318.094c.835.246.835 1.428 0 1.674l-.319.094a1.873 1.873 0 0 0-1.115 2.693l.16.291c.415.764-.42 1.6-1.185 1.184l-.291-.159a1.873 1.873 0 0 0-2.693 1.116l-.094.318c-.246.835-1.428.835-1.674 0l-.094-.319a1.873 1.873 0 0 0-2.692-1.115l-.292.16c-.764.415-1.6-.42-1.184-1.185l.159-.291A1.873 1.873 0 0 0 1.945 8.93l-.319-.094c-.835-.246-.835-1.428 0-1.674l.319-.094A1.873 1.873 0 0 0 3.06 4.474l-.16-.292c-.415-.764.42-1.6 1.185-1.184l.292.159a1.873 1.873 0 0 0 2.692-1.115l.094-.319z"/>
  </svg>
);

// ── Main App ──────────────────────────────────────────────────────────────

export default function App() {
  const [view, setView] = useState<View>("home");
  const [positions, setPositions] = useState<Position[]>([]);
  const [passedSetups, setPassedSetups] = useState<PassedSetup[]>([]);
  const [pinnedItems, setPinnedItems] = useState<PinnedItem[]>([]);
  const [marketState, setMarketState] = useState<MarketState | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [settings, setSettings] = useState<AccountSettings | null>(null);
  const [calendarData, setCalendarData] = useState<CalendarData | null>(null);
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);
  const [loading, setLoading] = useState(true);

  const loadPositions = useCallback(async () => {
    const res = await fetch(`${API}/positions`);
    if (res.ok) setPositions(await res.json());
  }, []);

  const loadPassedSetups = useCallback(async () => {
    const res = await fetch(`${API}/passed-setups`);
    if (res.ok) setPassedSetups(await res.json());
  }, []);

  const loadPinnedItems = useCallback(async () => {
    const res = await fetch(`${API}/pinned-items`);
    if (res.ok) setPinnedItems(await res.json());
  }, []);

  const loadMarketState = useCallback(async () => {
    const res = await fetch(`${API}/market-state`);
    if (res.ok) {
      const data = await res.json();
      setMarketState(data);
    }
  }, []);

  const loadReviews = useCallback(async () => {
    const res = await fetch(`${API}/reviews`);
    if (res.ok) setReviews(await res.json());
  }, []);

  const loadSettings = useCallback(async () => {
    const res = await fetch(`${API}/settings/account`);
    if (res.ok) setSettings(await res.json());
  }, []);

  const loadCalendar = useCallback(async (year: number, month: number) => {
    const res = await fetch(`${API}/calendar?year=${year}&month=${month}`);
    if (res.ok) setCalendarData(await res.json());
  }, []);

  useEffect(() => {
    Promise.all([
      loadPositions(), loadPassedSetups(), loadPinnedItems(),
      loadMarketState(), loadReviews(), loadSettings()
    ]).finally(() => setLoading(false));
  }, [loadPositions, loadPassedSetups, loadPinnedItems, loadMarketState, loadReviews, loadSettings]);

  useEffect(() => {
    if (view === "calendar") loadCalendar(calMonth.year, calMonth.month);
  }, [view, calMonth, loadCalendar]);

  const navTo = (v: View) => { setView(v); setSelectedDay(null); };

  if (loading) {
    return (
      <div className="shell">
        <div style={{ margin: "auto", color: "var(--text-muted)", fontSize: 13 }}>Loading…</div>
      </div>
    );
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-logo">Trading Desk</div>
        <nav className="sidebar-nav">
          {(["home", "thoughts", "journal", "calendar", "reviews", "settings"] as View[]).map((v) => (
            <button key={v} className={`nav-item ${view === v ? "active" : ""}`} onClick={() => navTo(v)}>
              {v === "home"     && <IconHome />}
              {v === "thoughts" && <IconThoughts />}
              {v === "journal"  && <IconJournal />}
              {v === "calendar" && <IconCalendar />}
              {v === "reviews"  && <IconReview />}
              {v === "settings" && <IconSettings />}
              {v === "home" ? "Home" : v.charAt(0).toUpperCase() + v.slice(1)}
            </button>
          ))}
        </nav>
        {marketState && (
          <div className="sidebar-regime">
            <span className={`regime-dot regime-${marketState.regime.toLowerCase()}`} />
            {marketState.regime}
          </div>
        )}
      </aside>

      <main className="main">
        {view === "home" && (
          <HomeView
            marketState={marketState}
            pinnedItems={pinnedItems}
            onMarketStateUpdated={loadMarketState}
            onPinnedItemsUpdated={loadPinnedItems}
          />
        )}
        {view === "thoughts" && <ThoughtsView />}
        {view === "journal" && (
          <JournalView
            positions={positions}
            passedSetups={passedSetups}
            onPositionsUpdated={loadPositions}
            onPassedSetupsUpdated={loadPassedSetups}
          />
        )}
        {view === "calendar" && (
          <CalendarView
            data={calendarData}
            calMonth={calMonth}
            onMonthChange={(y, m) => { setCalMonth({ year: y, month: m }); setSelectedDay(null); }}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
          />
        )}
        {view === "reviews" && (
          <ReviewsView reviews={reviews} onReviewAdded={loadReviews} onReviewDeleted={loadReviews} />
        )}
        {view === "settings" && (
          <SettingsView settings={settings} onSaved={loadSettings} />
        )}
      </main>
    </div>
  );
}

// ── Home View ─────────────────────────────────────────────────────────────

const REGIME_COLORS: Record<string, string> = {
  GREEN: "var(--green)",
  YELLOW: "var(--yellow, #c9a227)",
  RED: "var(--red)"
};

function HomeView({
  marketState,
  pinnedItems,
  onMarketStateUpdated,
  onPinnedItemsUpdated
}: {
  marketState: MarketState | null;
  pinnedItems: PinnedItem[];
  onMarketStateUpdated: () => void;
  onPinnedItemsUpdated: () => void;
}) {
  const [editingRegime, setEditingRegime] = useState(false);
  const [regime, setRegime] = useState<"GREEN" | "YELLOW" | "RED">(marketState?.regime ?? "GREEN");
  const [regimeNote, setRegimeNote] = useState(marketState?.note ?? "");
  const [savingRegime, setSavingRegime] = useState(false);

  useEffect(() => {
    if (marketState) {
      setRegime(marketState.regime);
      setRegimeNote(marketState.note ?? "");
    }
  }, [marketState]);

  const saveRegime = async () => {
    setSavingRegime(true);
    await fetch(`${API}/market-state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regime, note: regimeNote.trim() || null })
    });
    onMarketStateUpdated();
    setSavingRegime(false);
    setEditingRegime(false);
  };

  const principles = pinnedItems.filter((i) => i.category === "PRINCIPLE");
  const reminders = pinnedItems.filter((i) => i.category === "REMINDER");

  return (
    <>
      <div className="page-header">
        <div className="page-title">Home</div>
      </div>

      {/* Market State */}
      <div className="form-panel" style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: editingRegime ? 14 : 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="section-title" style={{ marginBottom: 0 }}>Market Regime</div>
            {!editingRegime && marketState && (
              <>
                <span style={{ fontWeight: 700, color: REGIME_COLORS[marketState.regime], fontSize: 14 }}>
                  {marketState.regime}
                </span>
                {marketState.note && (
                  <span style={{ color: "var(--text-muted)", fontSize: 12 }}>— {marketState.note}</span>
                )}
                <span style={{ color: "var(--text-dim)", fontSize: 11 }}>
                  Updated {fmtDate(marketState.updatedAt)}
                </span>
              </>
            )}
            {!editingRegime && !marketState && (
              <span style={{ color: "var(--text-dim)", fontSize: 12 }}>Not set</span>
            )}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => setEditingRegime(!editingRegime)}>
            {editingRegime ? "Cancel" : "Edit"}
          </button>
        </div>

        {editingRegime && (
          <div>
            <div className="stance-toggle" style={{ marginBottom: 10 }}>
              {(["GREEN", "YELLOW", "RED"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`stance-option ${regime === r ? `regime-active-${r.toLowerCase()}` : ""}`}
                  onClick={() => setRegime(r)}
                >
                  {r}
                </button>
              ))}
            </div>
            <input
              placeholder="One line note — e.g. VIX 22, choppy around 21EMA…"
              value={regimeNote}
              onChange={(e) => setRegimeNote(e.target.value)}
              maxLength={500}
              style={{ marginBottom: 10 }}
            />
            <button className="btn btn-primary btn-sm" onClick={saveRegime} disabled={savingRegime}>
              {savingRegime ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </div>

      {/* Principles */}
      <PinnedList
        title="Principles"
        category="PRINCIPLE"
        items={principles}
        onUpdated={onPinnedItemsUpdated}
      />

      {/* Reminders */}
      <PinnedList
        title="What I Cannot Forget"
        category="REMINDER"
        items={reminders}
        onUpdated={onPinnedItemsUpdated}
      />
    </>
  );
}

function PinnedList({
  title, category, items, onUpdated
}: {
  title: string;
  category: "PRINCIPLE" | "REMINDER";
  items: PinnedItem[];
  onUpdated: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [addingText, setAddingText] = useState("");
  const [adding, setAdding] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (adding && inputRef.current) inputRef.current.focus();
  }, [adding]);

  const startEdit = (item: PinnedItem) => {
    setEditingId(item.id);
    setEditText(item.text);
  };

  const saveEdit = async (id: string) => {
    if (!editText.trim()) return;
    await fetch(`${API}/pinned-items/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: editText.trim() })
    });
    setEditingId(null);
    onUpdated();
  };

  const deleteItem = async (id: string) => {
    await fetch(`${API}/pinned-items/${id}`, { method: "DELETE" });
    onUpdated();
  };

  const addItem = async () => {
    if (!addingText.trim()) return;
    await fetch(`${API}/pinned-items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, text: addingText.trim(), sortOrder: items.length })
    });
    setAddingText("");
    setAdding(false);
    onUpdated();
  };

  const moveItem = async (id: string, direction: -1 | 1) => {
    const idx = items.findIndex((i) => i.id === id);
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= items.length) return;

    const a = items[idx];
    const b = items[swapIdx];
    await Promise.all([
      fetch(`${API}/pinned-items/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder: b.sortOrder })
      }),
      fetch(`${API}/pinned-items/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder: a.sortOrder })
      })
    ]);
    onUpdated();
  };

  return (
    <div className="form-panel" style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div className="section-title" style={{ marginBottom: 0 }}>{title}</div>
        <button className="btn btn-ghost btn-sm" onClick={() => setAdding(true)}>+ Add</button>
      </div>

      {items.length === 0 && !adding && (
        <div style={{ color: "var(--text-dim)", fontSize: 12 }}>None yet — click + Add to create one.</div>
      )}

      <ol style={{ margin: 0, padding: "0 0 0 20px", listStyle: "decimal" }}>
        {items.map((item, idx) => (
          <li key={item.id} style={{ marginBottom: 8 }}>
            {editingId === item.id ? (
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") saveEdit(item.id); if (e.key === "Escape") setEditingId(null); }}
                  style={{ flex: 1 }}
                  autoFocus
                />
                <button className="btn btn-primary btn-sm" onClick={() => saveEdit(item.id)}>Save</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)}>Cancel</button>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                <span style={{ flex: 1, fontSize: 13, lineHeight: 1.5, color: "var(--text)" }}>{item.text}</span>
                <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => moveItem(item.id, -1)} disabled={idx === 0} style={{ padding: "1px 5px" }}>↑</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => moveItem(item.id, 1)} disabled={idx === items.length - 1} style={{ padding: "1px 5px" }}>↓</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => startEdit(item)}>Edit</button>
                  <button className="btn btn-danger btn-sm" onClick={() => deleteItem(item.id)}>Del</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>

      {adding && (
        <div style={{ display: "flex", gap: 6, marginTop: items.length > 0 ? 10 : 0 }}>
          <input
            ref={inputRef}
            value={addingText}
            onChange={(e) => setAddingText(e.target.value)}
            placeholder="Enter text…"
            onKeyDown={(e) => { if (e.key === "Enter") addItem(); if (e.key === "Escape") setAdding(false); }}
            style={{ flex: 1 }}
          />
          <button className="btn btn-primary btn-sm" onClick={addItem}>Add</button>
          <button className="btn btn-ghost btn-sm" onClick={() => { setAdding(false); setAddingText(""); }}>Cancel</button>
        </div>
      )}
    </div>
  );
}

// ── Thoughts View ─────────────────────────────────────────────────────────

const STANCE_LABELS: Record<DayStance, string> = { ACTIVE: "Active", REDUCED: "Reduced", SIT_OUT: "Sit Out" };
const STANCE_CLASS: Record<DayStance, string> = { ACTIVE: "stance-active", REDUCED: "stance-reduced", SIT_OUT: "stance-sitout" };

function ThoughtsView() {
  const [tab, setTab] = useState<"day" | "week">("day");
  const [date, setDate] = useState(todayISO);

  const weekStart = getWeekStart(date);

  const shiftDay = (delta: number) => {
    const d = new Date(date + "T12:00:00");
    d.setDate(d.getDate() + delta);
    setDate(d.toISOString().slice(0, 10));
  };

  const shiftWeek = (delta: number) => {
    const d = new Date(weekStart + "T12:00:00");
    d.setDate(d.getDate() + delta * 7);
    setDate(d.toISOString().slice(0, 10));
  };

  const isToday = date === todayISO();

  return (
    <>
      <div className="page-header">
        <div className="page-title">Thoughts</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="filter-tabs" style={{ marginBottom: 0 }}>
            <button className={`filter-tab ${tab === "day" ? "active" : ""}`} onClick={() => setTab("day")}>Day</button>
            <button className={`filter-tab ${tab === "week" ? "active" : ""}`} onClick={() => setTab("week")}>Week</button>
          </div>
          {tab === "day" ? (
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => shiftDay(-1)}>←</button>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 140 }} />
              <button className="btn btn-ghost btn-sm" onClick={() => shiftDay(1)}>→</button>
              {!isToday && <button className="btn btn-ghost btn-sm" onClick={() => setDate(todayISO())}>Today</button>}
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => shiftWeek(-1)}>←</button>
              <span style={{ fontSize: 13, color: "var(--text-muted)", minWidth: 180, textAlign: "center" }}>{weekLabel(weekStart)}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => shiftWeek(1)}>→</button>
            </div>
          )}
        </div>
      </div>

      {tab === "day" ? <DayTab date={date} /> : <WeekTab weekStart={weekStart} />}
    </>
  );
}

function DayTab({ date }: { date: string }) {
  const [stance, setStance] = useState<DayStance>("ACTIVE");
  const [stanceNote, setStanceNote] = useState("");
  const [preMarket, setPreMarket] = useState("");
  const [postMarket, setPostMarket] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async (d: string) => {
    setLoading(true);
    setSaved(false);
    const res = await fetch(`${API}/day-entries/${d}`);
    if (res.ok) {
      const data: DayEntry = await res.json();
      setStance(data.stance);
      setStanceNote(data.stanceNote ?? "");
      setPreMarket(data.preMarket ?? "");
      setPostMarket(data.postMarket ?? "");
    } else {
      setStance("ACTIVE"); setStanceNote(""); setPreMarket(""); setPostMarket("");
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(date); }, [date, load]);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    await fetch(`${API}/day-entries/${date}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stance, stanceNote: stanceNote.trim() || null, preMarket: preMarket.trim() || null, postMarket: postMarket.trim() || null })
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
    setSaving(false);
  };

  if (loading) return <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading…</div>;

  return (
    <div className="form-panel">
      <div style={{ marginBottom: 20 }}>
        <div className="section-title" style={{ marginBottom: 10 }}>Stance</div>
        <div className="stance-toggle">
          {(["ACTIVE", "REDUCED", "SIT_OUT"] as DayStance[]).map((s) => (
            <button key={s} type="button" className={`stance-option ${stance === s ? STANCE_CLASS[s] : ""}`} onClick={() => setStance(s)}>
              {STANCE_LABELS[s]}
            </button>
          ))}
        </div>
        <input style={{ marginTop: 8 }} placeholder="One line on why — VIX 24, Yellow regime, no quality setups…" value={stanceNote} onChange={(e) => setStanceNote(e.target.value)} maxLength={200} />
      </div>

      <div className="field" style={{ marginBottom: 20 }}>
        <div className="section-title" style={{ marginBottom: 8 }}>Pre-Market</div>
        <textarea placeholder={"Market & sector context\nOpen position reviews — stop moves, profit targets\nWhat you're watching today, specific levels…"} value={preMarket} onChange={(e) => setPreMarket(e.target.value)} style={{ minHeight: 180 }} />
      </div>

      <div className="field" style={{ marginBottom: 20 }}>
        <div className="section-title" style={{ marginBottom: 8 }}>Post-Market</div>
        <textarea placeholder={"What triggered, what didn't\nHow positions moved\nWhat changes for tomorrow…"} value={postMarket} onChange={(e) => setPostMarket(e.target.value)} style={{ minHeight: 140 }} />
      </div>

      <div className="form-actions">
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? "Saving…" : saved ? "Saved ✓" : "Save"}
        </button>
      </div>
    </div>
  );
}

function WeekTab({ weekStart }: { weekStart: string }) {
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async (ws: string) => {
    setLoading(true);
    setSaved(false);
    const res = await fetch(`${API}/week-entries/${ws}`);
    if (res.ok) {
      const data: WeekEntry = await res.json();
      setContent(data.content ?? "");
    } else {
      setContent("");
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(weekStart); }, [weekStart, load]);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    await fetch(`${API}/week-entries/${weekStart}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: content.trim() || null })
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
    setSaving(false);
  };

  if (loading) return <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading…</div>;

  return (
    <div className="form-panel">
      <textarea
        placeholder={"Sunday review: regime, names to watch, triggers, max risk, the plan sentence.\nWrite what you need to write."}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        style={{ minHeight: 400 }}
      />
      <div className="form-actions" style={{ marginTop: 14 }}>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? "Saving…" : saved ? "Saved ✓" : "Save"}
        </button>
      </div>
    </div>
  );
}

// ── Journal View ──────────────────────────────────────────────────────────

function JournalView({
  positions, passedSetups, onPositionsUpdated, onPassedSetupsUpdated
}: {
  positions: Position[];
  passedSetups: PassedSetup[];
  onPositionsUpdated: () => void;
  onPassedSetupsUpdated: () => void;
}) {
  const [showOpenPosition, setShowOpenPosition] = useState(false);
  const [showPassedForm, setShowPassedForm] = useState(false);
  const [journalTab, setJournalTab] = useState<"open" | "closed" | "passed">("open");

  const open = positions.filter((p) => p.status === "OPEN");
  const closed = positions.filter((p) => p.status === "CLOSED");

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Journal</div>
          {open.length > 0 && (
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
              {open.length} open position{open.length !== 1 ? "s" : ""}
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-ghost" onClick={() => { setShowPassedForm(!showPassedForm); setShowOpenPosition(false); }}>
            {showPassedForm ? "Cancel" : "+ Passed Setup"}
          </button>
          <button className="btn btn-primary" onClick={() => { setShowOpenPosition(!showOpenPosition); setShowPassedForm(false); }}>
            {showOpenPosition ? "Cancel" : "+ Open Position"}
          </button>
        </div>
      </div>

      {showOpenPosition && (
        <OpenPositionForm
          onSaved={() => { onPositionsUpdated(); setShowOpenPosition(false); }}
          onCancel={() => setShowOpenPosition(false)}
        />
      )}

      {showPassedForm && (
        <AddPassedSetupForm
          onSaved={() => { onPassedSetupsUpdated(); setShowPassedForm(false); }}
          onCancel={() => setShowPassedForm(false)}
        />
      )}

      <div className="filter-tabs">
        <button className={`filter-tab ${journalTab === "open" ? "active" : ""}`} onClick={() => setJournalTab("open")}>
          Open ({open.length})
        </button>
        <button className={`filter-tab ${journalTab === "closed" ? "active" : ""}`} onClick={() => setJournalTab("closed")}>
          Closed ({closed.length})
        </button>
        <button className={`filter-tab ${journalTab === "passed" ? "active" : ""}`} onClick={() => setJournalTab("passed")}>
          Passed ({passedSetups.length})
        </button>
      </div>

      {journalTab === "open" && (
        open.length === 0
          ? <Empty icon="📈" label="No open positions" hint="Click + Open Position to start tracking." />
          : open.map((p) => <PositionRow key={p.id} position={p} onUpdated={onPositionsUpdated} />)
      )}

      {journalTab === "closed" && (
        closed.length === 0
          ? <Empty icon="📒" label="No closed positions yet" hint="Positions auto-close when shares reach zero." />
          : closed.map((p) => <PositionRow key={p.id} position={p} onUpdated={onPositionsUpdated} />)
      )}

      {journalTab === "passed" && (
        passedSetups.length === 0
          ? <Empty icon="⏭" label="No passed setups" hint="Log setups you saw but chose not to take." />
          : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th><th>Ticker</th><th>Setup</th><th>Notes</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {passedSetups.map((p) => (
                    <tr key={p.id}>
                      <td style={{ whiteSpace: "nowrap", color: "var(--text-muted)", fontSize: 12 }}>{fmtDate(p.date)}</td>
                      <td style={{ fontWeight: 600 }}>{p.ticker}</td>
                      <td><span className="setup-type">{p.setupType}</span></td>
                      <td style={{ color: "var(--text-muted)", fontSize: 12 }}>{p.notes ?? "—"}</td>
                      <td>
                        <button className="btn btn-danger btn-sm" onClick={async () => {
                          if (!confirm("Delete?")) return;
                          await fetch(`${API}/passed-setups/${p.id}`, { method: "DELETE" });
                          onPassedSetupsUpdated();
                        }}>Del</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
      )}
    </>
  );
}

function PositionRow({ position: pos, onUpdated }: { position: Position; onUpdated: () => void }) {
  const [expanded, setExpanded] = useState(pos.status === "OPEN");
  const [showAddTxn, setShowAddTxn] = useState<"BUY" | "SELL" | null>(null);
  const [showUpdateStop, setShowUpdateStop] = useState(false);
  const [showEditMeta, setShowEditMeta] = useState(false);

  const rUnit = pos.initialEntry - pos.initialStop;

  return (
    <div className="position-card">
      {/* ── Header ── */}
      <div className="position-header" onClick={() => setExpanded(!expanded)}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1 }}>
          <span className={`badge badge-${pos.status === "OPEN" ? "open" : "closed"}`}>{pos.status}</span>
          <span style={{ fontWeight: 700, fontSize: 15 }}>{pos.ticker}</span>
          <span className="setup-type">{pos.setupType}</span>
          {pos.setupGrade && <span className={`badge badge-${pos.setupGrade}`}>{pos.setupGrade}</span>}
          {pos.ruleBreak && <span className="flag-chip">Rule break</span>}

          <span style={{ color: "var(--text-muted)", fontSize: 12 }}>
            {fmtDate(pos.openedAt)}
            {pos.closedAt ? ` → ${fmtDate(pos.closedAt)}` : ""}
          </span>
        </div>

        <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
          {pos.status === "OPEN" && (
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              <span style={{ fontWeight: 600, color: "var(--text)" }}>{pos.sharesHeld}</span> shares open
              &nbsp;·&nbsp; avg cost {fmtPrice(pos.avgCostBasis)}
              &nbsp;·&nbsp; stop {fmtPrice(pos.currentStop)}
            </div>
          )}
          <div style={{ fontSize: 12 }}>
            <span className={pnlClass(pos.realizedPnl)}>
              {fmtPnl(pos.realizedPnl)}
            </span>
            {pos.weightedR !== null && (
              <span className={`${pnlClass(pos.weightedR)} `} style={{ marginLeft: 6 }}>
                {fmtR(pos.weightedR)}
              </span>
            )}
          </div>
          <span style={{ color: "var(--text-dim)", fontSize: 11 }}>{expanded ? "▲" : "▼"}</span>
        </div>
      </div>

      {expanded && (
        <div className="position-body">
          {/* Risk baseline */}
          <div style={{ display: "flex", gap: 20, fontSize: 12, color: "var(--text-muted)", marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid var(--border)" }}>
            <span>Entry baseline: {fmtPrice(pos.initialEntry)}</span>
            <span>Initial stop: {fmtPrice(pos.initialStop)}</span>
            <span>1R = {fmtPrice(rUnit)} / share</span>
            <span>Total bought: {pos.totalBought} shares</span>
          </div>

          {/* Transactions */}
          <div style={{ marginBottom: 12 }}>
            {pos.transactions.map((txn, idx) => (
              <div key={txn.id} className="txn-row">
                <span className={`txn-type txn-${txn.type.toLowerCase()}`}>{txn.type}</span>
                <span style={{ color: "var(--text-muted)", fontSize: 12, minWidth: 80 }}>{fmtDateShort(txn.date)}</span>
                <span style={{ fontWeight: 600, minWidth: 60 }}>{txn.shares} sh</span>
                <span style={{ color: "var(--text-muted)", minWidth: 72 }}>@ {fmtPrice(txn.price)}</span>
                {txn.type === "SELL" && (
                  <>
                    <span className={pnlClass(txn.pnlDollars)} style={{ minWidth: 72 }}>{fmtPnl(txn.pnlDollars)}</span>
                    <span className={pnlClass(txn.rMultiple)} style={{ minWidth: 50 }}>{fmtR(txn.rMultiple)}</span>
                  </>
                )}
                {txn.type === "BUY" && idx > 0 && (
                  <span style={{ color: "var(--text-dim)", fontSize: 11 }}>avg-up</span>
                )}
                {txn.notes && <span style={{ color: "var(--text-dim)", fontSize: 11 }}>{txn.notes}</span>}
                <button
                  className="btn btn-danger btn-sm"
                  style={{ marginLeft: "auto" }}
                  onClick={async () => {
                    if (!confirm("Delete this transaction?")) return;
                    await fetch(`${API}/positions/${pos.id}/transactions/${txn.id}`, { method: "DELETE" });
                    onUpdated();
                  }}
                >
                  Del
                </button>
              </div>
            ))}
          </div>

          {/* Summary line for partial closes */}
          {pos.totalSold > 0 && pos.sharesHeld > 0 && (
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
              {pos.totalSold} sold · {pos.sharesHeld} remaining · realized {fmtPnl(pos.realizedPnl)} · {fmtR(pos.weightedR)} avg R
            </div>
          )}

          {/* Actions */}
          {pos.status === "OPEN" && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="btn btn-ghost btn-sm" onClick={() => { setShowAddTxn(showAddTxn === "SELL" ? null : "SELL"); }}>
                {showAddTxn === "SELL" ? "Cancel Exit" : "+ Sell"}
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => { setShowAddTxn(showAddTxn === "BUY" ? null : "BUY"); }}>
                {showAddTxn === "BUY" ? "Cancel Buy" : "+ Buy More"}
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowUpdateStop(!showUpdateStop)}>
                {showUpdateStop ? "Cancel" : "Update Stop"}
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowEditMeta(!showEditMeta)}>
                {showEditMeta ? "Cancel" : "Notes / Grade"}
              </button>
              <button className="btn btn-danger btn-sm" style={{ marginLeft: "auto" }} onClick={async () => {
                if (!confirm(`Delete position ${pos.ticker}? This deletes all transactions.`)) return;
                await fetch(`${API}/positions/${pos.id}`, { method: "DELETE" });
                onUpdated();
              }}>Delete</button>
            </div>
          )}
          {pos.status === "CLOSED" && (
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowEditMeta(!showEditMeta)}>
                {showEditMeta ? "Cancel" : "Edit Notes / Grade"}
              </button>
              <button className="btn btn-danger btn-sm" style={{ marginLeft: "auto" }} onClick={async () => {
                if (!confirm(`Delete position ${pos.ticker}?`)) return;
                await fetch(`${API}/positions/${pos.id}`, { method: "DELETE" });
                onUpdated();
              }}>Delete</button>
            </div>
          )}

          {showAddTxn && (
            <AddTransactionForm
              positionId={pos.id}
              type={showAddTxn}
              sharesHeld={pos.sharesHeld}
              onSaved={() => { onUpdated(); setShowAddTxn(null); }}
              onCancel={() => setShowAddTxn(null)}
            />
          )}

          {showUpdateStop && (
            <UpdateStopForm
              positionId={pos.id}
              currentStop={pos.currentStop}
              onSaved={() => { onUpdated(); setShowUpdateStop(false); }}
              onCancel={() => setShowUpdateStop(false)}
            />
          )}

          {showEditMeta && (
            <EditPositionMetaForm
              position={pos}
              onSaved={() => { onUpdated(); setShowEditMeta(false); }}
              onCancel={() => setShowEditMeta(false)}
            />
          )}
        </div>
      )}
    </div>
  );
}

function OpenPositionForm({ onSaved, onCancel }: { onSaved: () => void; onCancel: () => void }) {
  const [ticker, setTicker] = useState("");
  const [setupType, setSetupType] = useState<SetupType>("1A");
  const [initialEntry, setInitialEntry] = useState("");
  const [initialStop, setInitialStop] = useState("");
  const [shares, setShares] = useState("");
  const [openedAt, setOpenedAt] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const riskPerShare = initialEntry && initialStop ? Number(initialEntry) - Number(initialStop) : null;
  const riskDollars = riskPerShare && shares ? riskPerShare * Number(shares) : null;

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch(`${API}/positions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticker: ticker.toUpperCase(),
        setupType,
        initialEntry: parseFloat(initialEntry),
        initialStop: parseFloat(initialStop),
        shares: parseInt(shares),
        openedAt,
        notes: notes.trim() || undefined
      })
    });
    if (res.ok) { onSaved(); }
    else { const d = await res.json().catch(() => ({})); setError(d.message || "Failed to open position."); }
    setSaving(false);
  };

  return (
    <div className="form-panel">
      <div className="form-title">Open Position</div>
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="field">
            <label>Ticker</label>
            <input value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} placeholder="e.g. LRCX" required style={{ textTransform: "uppercase" }} />
          </div>
          <div className="field">
            <label>Setup</label>
            <select value={setupType} onChange={(e) => setSetupType(e.target.value as SetupType)}>
              {SETUP_TYPES.map((s) => <option key={s} value={s}>{SETUP_LABELS[s]}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Entry Date</label>
            <input type="date" value={openedAt} onChange={(e) => setOpenedAt(e.target.value)} required />
          </div>
          <div className="field">
            <label>Entry Price</label>
            <input type="number" step="0.01" placeholder="0.00" value={initialEntry} onChange={(e) => setInitialEntry(e.target.value)} required />
          </div>
          <div className="field">
            <label>Initial Stop</label>
            <input type="number" step="0.01" placeholder="0.00" value={initialStop} onChange={(e) => setInitialStop(e.target.value)} required />
          </div>
          <div className="field">
            <label>Shares Bought</label>
            <input type="number" step="1" placeholder="0" value={shares} onChange={(e) => setShares(e.target.value)} required />
          </div>
          {riskDollars !== null && (
            <div className="field field-full">
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Risk: {fmtPrice(riskPerShare)} / share · Total: {fmtPnl(-riskDollars).replace("+", "-")}
              </div>
            </div>
          )}
          <div className="field field-full">
            <label>Notes</label>
            <textarea placeholder="Optional…" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        {error && <div style={{ color: "var(--red)", fontSize: 13, marginTop: 10 }}>{error}</div>}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Open Position"}</button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function AddTransactionForm({
  positionId, type, sharesHeld, onSaved, onCancel
}: {
  positionId: string;
  type: "BUY" | "SELL";
  sharesHeld: number;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [date, setDate] = useState(todayISO());
  const [price, setPrice] = useState("");
  const [shares, setShares] = useState(type === "SELL" ? String(sharesHeld) : "");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setSaving(true);
    await fetch(`${API}/positions/${positionId}/transactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, date, price: parseFloat(price), shares: parseInt(shares), notes: notes.trim() || undefined })
    });
    onSaved();
    setSaving(false);
  };

  return (
    <div className="form-panel" style={{ marginTop: 12 }}>
      <div className="form-title">{type === "SELL" ? "Sell Shares" : "Buy More Shares"}</div>
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="field">
            <label>Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="field">
            <label>Price</label>
            <input type="number" step="0.01" placeholder="0.00" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </div>
          <div className="field">
            <label>Shares {type === "SELL" ? `(held: ${sharesHeld})` : ""}</label>
            <input type="number" step="1" min="1" max={type === "SELL" ? sharesHeld : undefined} value={shares} onChange={(e) => setShares(e.target.value)} required />
          </div>
          <div className="field field-full">
            <label>Notes</label>
            <input placeholder="Optional…" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
          </div>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : `Confirm ${type === "SELL" ? "Sell" : "Buy"}`}</button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function UpdateStopForm({
  positionId, currentStop, onSaved, onCancel
}: {
  positionId: string;
  currentStop: number | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [stop, setStop] = useState(currentStop !== null ? String(currentStop) : "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setSaving(true);
    await fetch(`${API}/positions/${positionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentStop: parseFloat(stop) })
    });
    onSaved();
    setSaving(false);
  };

  return (
    <div className="form-panel" style={{ marginTop: 12 }}>
      <div className="form-title">Update Trailing Stop</div>
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="field">
            <label>New Stop Price</label>
            <input type="number" step="0.01" placeholder="0.00" value={stop} onChange={(e) => setStop(e.target.value)} required autoFocus />
          </div>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Update Stop"}</button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function EditPositionMetaForm({
  position, onSaved, onCancel
}: {
  position: Position;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [setupGrade, setSetupGrade] = useState(position.setupGrade ?? "");
  const [ruleBreak, setRuleBreak] = useState(position.ruleBreak);
  const [ruleBreakNote, setRuleBreakNote] = useState(position.ruleBreakNote ?? "");
  const [notes, setNotes] = useState(position.notes ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setSaving(true);
    await fetch(`${API}/positions/${position.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        setupGrade: setupGrade || undefined,
        ruleBreak,
        ruleBreakNote: ruleBreak ? ruleBreakNote : undefined,
        notes: notes.trim() || undefined
      })
    });
    onSaved();
    setSaving(false);
  };

  return (
    <div className="form-panel" style={{ marginTop: 12 }}>
      <div className="form-title">Notes &amp; Grade</div>
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="field">
            <label>Setup Grade</label>
            <select value={setupGrade} onChange={(e) => setSetupGrade(e.target.value)}>
              <option value="">— grade —</option>
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
            </select>
          </div>
          <div className="field field-full">
            <div className="toggle-row">
              <input type="checkbox" id="rb" checked={ruleBreak} onChange={(e) => setRuleBreak(e.target.checked)} />
              <label htmlFor="rb" style={{ textTransform: "none", fontSize: 13, letterSpacing: 0, color: "var(--text-muted)" }}>Rule break</label>
            </div>
            {ruleBreak && (
              <input placeholder="Brief note on the rule break" value={ruleBreakNote} onChange={(e) => setRuleBreakNote(e.target.value)} maxLength={200} />
            )}
          </div>
          <div className="field field-full">
            <label>Notes</label>
            <textarea placeholder="Optional…" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function AddPassedSetupForm({ onSaved, onCancel }: { onSaved: () => void; onCancel: () => void }) {
  const [ticker, setTicker] = useState("");
  const [setupType, setSetupType] = useState<SetupType>("1A");
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setSaving(true);
    await fetch(`${API}/passed-setups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticker: ticker.toUpperCase(), setupType, date, notes: notes.trim() || undefined })
    });
    onSaved();
    setSaving(false);
  };

  return (
    <div className="form-panel">
      <div className="form-title">Log Passed Setup</div>
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="field">
            <label>Ticker</label>
            <input value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} placeholder="e.g. ASTS" required style={{ textTransform: "uppercase" }} />
          </div>
          <div className="field">
            <label>Setup</label>
            <select value={setupType} onChange={(e) => setSetupType(e.target.value as SetupType)}>
              {SETUP_TYPES.map((s) => <option key={s} value={s}>{SETUP_LABELS[s]}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="field field-full">
            <label>Why I passed</label>
            <textarea placeholder="Why did you pass this setup?" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function Empty({ icon, label, hint }: { icon: string; label: string; hint: string }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <div className="empty-label">{label}</div>
      <div className="empty-hint">{hint}</div>
    </div>
  );
}

// ── Calendar View ─────────────────────────────────────────────────────────

function CalendarView({ data, calMonth, onMonthChange, selectedDay, onSelectDay }: {
  data: CalendarData | null;
  calMonth: { year: number; month: number };
  onMonthChange: (y: number, m: number) => void;
  selectedDay: CalendarDay | null;
  onSelectDay: (d: CalendarDay | null) => void;
}) {
  const prevMonth = () => calMonth.month === 1 ? onMonthChange(calMonth.year - 1, 12) : onMonthChange(calMonth.year, calMonth.month - 1);
  const nextMonth = () => calMonth.month === 12 ? onMonthChange(calMonth.year + 1, 1) : onMonthChange(calMonth.year, calMonth.month + 1);

  const today = todayISO();
  const stats = data?.monthStats;
  const pnl = stats?.realizedPnl ?? 0;
  const firstDayOfMonth = data ? new Date(data.year, data.month - 1, 1).getDay() : 0;
  const emptyCells = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;

  return (
    <>
      <div className="calendar-nav">
        <button className="btn btn-ghost" onClick={prevMonth}>←</button>
        <div className="calendar-month-label">{MONTHS[calMonth.month - 1]} {calMonth.year}</div>
        <button className="btn btn-ghost" onClick={nextMonth}>→</button>
        {stats && (
          <div className="calendar-stats">
            <span className={`stat-pill ${pnl > 0 ? "pos" : pnl < 0 ? "neg" : ""}`}>P&L {fmtPnl(pnl)}</span>
            {stats.winCount > 0 && <span className="stat-pill pos">{stats.winCount}W</span>}
            {stats.lossCount > 0 && <span className="stat-pill neg">{stats.lossCount}L</span>}
            {stats.openCount > 0 && <span className="stat-pill">{stats.openCount} open</span>}
          </div>
        )}
      </div>

      {selectedDay?.hasActivity && (
        <div className="day-detail">
          <div className="day-detail-header">
            <div className="day-detail-title">{fmtDate(selectedDay.date)}</div>
            <button className="btn btn-ghost btn-sm" onClick={() => onSelectDay(null)}>✕</button>
          </div>
          {selectedDay.exits.length > 0 && (
            <div className="detail-section">
              <div className="detail-section-label">Sold</div>
              {selectedDay.exits.map((e, i) => (
                <div key={i} className="detail-row">
                  <strong>{e.ticker}</strong>
                  <span className="setup-type">{e.setupType}</span>
                  <span className={pnlClass(e.pnl)}>{fmtPnl(e.pnl)}</span>
                  <span className={pnlClass(e.rMultiple)}>{fmtR(e.rMultiple)}</span>
                </div>
              ))}
            </div>
          )}
          {selectedDay.entries.length > 0 && (
            <div className="detail-section">
              <div className="detail-section-label">Entered</div>
              {selectedDay.entries.map((e) => (
                <div key={e.id} className="detail-row">
                  <strong>{e.ticker}</strong>
                  <span className="setup-type">{e.setupType}</span>
                </div>
              ))}
            </div>
          )}
          {selectedDay.openTickers.length > 0 && (
            <div className="detail-section">
              <div className="detail-section-label">Swing open</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {selectedDay.openTickers.map((ticker) => (
                  <span key={ticker} className="badge badge-open">{ticker}</span>
                ))}
              </div>
            </div>
          )}
          {selectedDay.passed.length > 0 && (
            <div className="detail-section">
              <div className="detail-section-label">Passed</div>
              {selectedDay.passed.map((p) => (
                <div key={p.id} className="detail-row">
                  <strong>{p.ticker}</strong>
                  <span className="setup-type">{p.setupType}</span>
                  {p.notes && <span className="notes-text">{p.notes}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="calendar-grid">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="calendar-weekday">{d}</div>
        ))}
        {Array.from({ length: emptyCells }).map((_, i) => (
          <div key={`e-${i}`} className="calendar-cell empty" />
        ))}
        {(data?.days ?? []).map((day) => {
          const pnlVal = day.realizedPnl;
          const isToday = day.date === today;
          const isSelected = selectedDay?.date === day.date;
          const cls = [
            "calendar-cell",
            day.hasActivity ? "has-activity" : "",
            pnlVal > 0 && day.exits.length > 0 ? "green-day" : "",
            pnlVal < 0 && day.exits.length > 0 ? "red-day" : "",
            isToday ? "today" : "",
            isSelected ? "selected-day" : ""
          ].filter(Boolean).join(" ");

          return (
            <div key={day.date} className={cls} onClick={() => day.hasActivity ? onSelectDay(isSelected ? null : day) : undefined}>
              <div className="cell-day">{parseInt(day.date.slice(8))}</div>
              {day.exits.length > 0 && (
                <div className={`cell-pnl ${pnlClass(pnlVal)}`}>{fmtPnl(pnlVal)}</div>
              )}
              <div className="cell-indicators">
                {day.entries.map((e) => <span key={e.id} className="cell-dot dot-entry">{e.ticker}</span>)}
                {day.passed.map((p) => <span key={p.id} className="cell-dot dot-passed">{p.ticker}</span>)}
                {day.openTickers.length > 0 && (
                  <span className="cell-dot dot-open">
                    {day.openTickers.slice(0, 2).join(" ")}{day.openTickers.length > 2 ? ` +${day.openTickers.length - 2}` : ""}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ── Reviews View ──────────────────────────────────────────────────────────

function ReviewsView({ reviews, onReviewAdded, onReviewDeleted }: {
  reviews: Review[];
  onReviewAdded: () => void;
  onReviewDeleted: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [liveMetrics, setLiveMetrics] = useState<ReviewMetrics | null>(null);
  const [fromDate, setFromDate] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 7); return d.toISOString().slice(0, 10); });
  const [toDate, setToDate] = useState(todayISO());
  const [reviewType, setReviewType] = useState<"WEEKLY" | "MONTHLY">("WEEKLY");
  const [shortAnswers, setShortAnswers] = useState<Record<string, string>>({ bestTrade: "", worstTrade: "", ruleBreaks: "", adjustment: "" });
  const [saving, setSaving] = useState(false);
  const [expandedReview, setExpandedReview] = useState<string | null>(null);

  const calcMetrics = async () => {
    const res = await fetch(`${API}/reviews/metrics?from=${fromDate}&to=${toDate}`);
    if (res.ok) setLiveMetrics(await res.json());
  };

  const handleSave = async () => {
    setSaving(true);
    const res = await fetch(`${API}/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: reviewType, periodStart: fromDate, periodEnd: toDate, shortAnswers })
    });
    if (res.ok) { onReviewAdded(); setShowForm(false); setLiveMetrics(null); }
    setSaving(false);
  };

  return (
    <>
      <div className="page-header">
        <div className="page-title">Reviews</div>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); setLiveMetrics(null); }}>
          {showForm ? "Cancel" : "+ New Review"}
        </button>
      </div>

      {showForm && (
        <div className="form-panel">
          <div className="form-title">Review Period</div>
          <div className="form-grid">
            <div className="field"><label>From</label><input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></div>
            <div className="field"><label>To</label><input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></div>
            <div className="field">
              <label>Type</label>
              <select value={reviewType} onChange={(e) => setReviewType(e.target.value as "WEEKLY" | "MONTHLY")}>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
              </select>
            </div>
          </div>
          <button className="btn btn-ghost" style={{ marginTop: 12 }} onClick={calcMetrics}>Calculate Metrics</button>
          {liveMetrics && (
            <>
              <hr className="divider" />
              <MetricsDisplay metrics={liveMetrics} />
              <hr className="divider" />
              <div className="form-title" style={{ marginBottom: 14 }}>Short Answers</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {[
                  { key: "bestTrade", label: "Best trade — what went right?" },
                  { key: "worstTrade", label: "Worst trade — what went wrong?" },
                  { key: "ruleBreaks", label: "Rule breaks — what happened?" },
                  { key: "adjustment", label: "What changes next period?" }
                ].map(({ key, label }) => (
                  <div key={key} className="field">
                    <label>{label}</label>
                    <textarea value={shortAnswers[key] ?? ""} onChange={(e) => setShortAnswers((prev) => ({ ...prev, [key]: e.target.value }))} style={{ minHeight: 60 }} />
                  </div>
                ))}
              </div>
              <div className="form-actions">
                <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? "Saving…" : "Save Review"}</button>
              </div>
            </>
          )}
        </div>
      )}

      {reviews.length === 0 && !showForm ? (
        <Empty icon="📊" label="No reviews yet" hint="Create your first weekly or monthly review above." />
      ) : (
        reviews.map((review) => (
          <div key={review.id} className="review-card">
            <div className="review-card-header">
              <div>
                <div className="review-period">{fmtDate(review.periodStart)} – {fmtDate(review.periodEnd)}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>Saved {fmtDate(review.createdAt)}</div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="review-type-badge">{review.type}</span>
                <button className="btn btn-ghost btn-sm" onClick={() => setExpandedReview(expandedReview === review.id ? null : review.id)}>
                  {expandedReview === review.id ? "Collapse" : "View"}
                </button>
                <button className="btn btn-danger btn-sm" onClick={async () => {
                  if (!confirm("Delete this review?")) return;
                  await fetch(`${API}/reviews/${review.id}`, { method: "DELETE" });
                  onReviewDeleted();
                }}>Del</button>
              </div>
            </div>
            {expandedReview === review.id && (
              <>
                <MetricsDisplay metrics={review.calculatedMetrics} />
                {Object.keys(review.shortAnswers).length > 0 && (
                  <>
                    <hr className="divider" />
                    {Object.entries(review.shortAnswers).filter(([, v]) => v).map(([k, v]) => (
                      <div key={k} style={{ marginBottom: 12 }}>
                        <div className="detail-section-label" style={{ marginBottom: 4 }}>{k}</div>
                        <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{v}</div>
                      </div>
                    ))}
                  </>
                )}
              </>
            )}
          </div>
        ))
      )}
    </>
  );
}

function MetricsDisplay({ metrics }: { metrics: ReviewMetrics }) {
  return (
    <>
      <div className="metrics-grid">
        {[
          { label: "Trades taken", val: metrics.totalTaken, cls: "" },
          { label: "Passed", val: metrics.totalPassed, cls: "" },
          { label: "Win rate", val: `${metrics.winRate.toFixed(0)}%`, cls: metrics.winRate >= 40 ? "pnl-pos" : "" },
          { label: "Net R", val: `${metrics.netR >= 0 ? "+" : ""}${metrics.netR.toFixed(2)}R`, cls: metrics.netR > 0 ? "pnl-pos" : metrics.netR < 0 ? "pnl-neg" : "" },
          { label: "P&L", val: fmtPnl(metrics.pnlDollars), cls: pnlClass(metrics.pnlDollars) },
          { label: "Avg winner", val: metrics.averageWinnerR !== null ? `+${metrics.averageWinnerR.toFixed(2)}R` : "—", cls: "pnl-pos" },
          { label: "Avg loser", val: metrics.averageLoserR !== null ? `${metrics.averageLoserR.toFixed(2)}R` : "—", cls: "pnl-neg" },
          { label: "Grade A %", val: `${metrics.gradeATradePercent.toFixed(0)}%`, cls: "" },
          { label: "Rule breaks", val: metrics.ruleBreakCount, cls: metrics.ruleBreakCount > 0 ? "pnl-neg" : "" },
          ...(metrics.bestTrade ? [{ label: "Best", val: metrics.bestTrade, cls: "pnl-pos" }] : []),
          ...(metrics.worstTrade ? [{ label: "Worst", val: metrics.worstTrade, cls: "pnl-neg" }] : [])
        ].map(({ label, val, cls }) => (
          <div key={label} className="metric-cell">
            <div className="metric-label">{label}</div>
            <div className={`metric-value ${cls}`} style={{ fontSize: 13 }}>{String(val)}</div>
          </div>
        ))}
      </div>
      {metrics.redFlags.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {metrics.redFlags.map((flag, i) => <div key={i} className="red-flag">⚠ {flag}</div>)}
        </div>
      )}
    </>
  );
}

// ── Settings View ─────────────────────────────────────────────────────────

function SettingsView({ settings, onSaved }: { settings: AccountSettings | null; onSaved: () => void }) {
  const [accountValue, setAccountValue] = useState(settings ? Number(settings.accountValue).toFixed(0) : "100000");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => { if (settings) setAccountValue(Number(settings.accountValue).toFixed(0)); }, [settings]);

  const handleSubmit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setSaving(true);
    const res = await fetch(`${API}/settings/account`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountValue: parseFloat(accountValue) })
    });
    if (res.ok) { onSaved(); setSaved(true); setTimeout(() => setSaved(false), 2000); }
    setSaving(false);
  };

  return (
    <>
      <div className="page-header"><div className="page-title">Settings</div></div>
      <div className="form-panel" style={{ maxWidth: 400 }}>
        <div className="form-title">Account</div>
        <form onSubmit={handleSubmit}>
          <div className="field" style={{ marginBottom: 20 }}>
            <label>Account Value ($)</label>
            <input type="number" step="1" min="1" value={accountValue} onChange={(e) => setAccountValue(e.target.value)} required />
            <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 4 }}>Used to calculate risk % and R-multiples.</div>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : saved ? "Saved ✓" : "Save"}</button>
          </div>
        </form>
      </div>
      <div className="form-panel" style={{ maxWidth: 400 }}>
        <div className="form-title">Export</div>
        <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>Download all data as JSON.</p>
        <a className="btn btn-ghost" href={`${API}/export`} download="trading-desk-export.json">Export JSON</a>
      </div>
    </>
  );
}

const { useState, useMemo, useEffect, useRef } = React;

// ─── Date helpers ─────────────────────────────────────────────────────────────
const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);
const dayMs = 86400000;

function startOfWeek(d) {
  const x = new Date(d);
  const dow = x.getDay();
  // Week starts Monday
  const diff = (dow + 6) % 7;
  x.setDate(x.getDate() - diff);
  x.setHours(0, 0, 0, 0);
  return x;
}
function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function startOfYear(d) { return new Date(d.getFullYear(), 0, 1); }
function startOfQuarter(d) {
  const q = Math.floor(d.getMonth() / 3) * 3;
  return new Date(d.getFullYear(), q, 1);
}
function fmtDate(d) {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function fmtShortDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function countWeekdays(start, end) {
  const current = new Date(start);
  const last = new Date(end);
  current.setHours(0, 0, 0, 0);
  last.setHours(0, 0, 0, 0);

  let weekdays = 0;
  while (current <= last) {
    const dayOfWeek = current.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) weekdays++;
    current.setDate(current.getDate() + 1);
  }
  return weekdays;
}

const PERIODS = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "quarter", label: "This quarter" },
  { id: "ytd", label: "Year to date" },
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
  { id: "all", label: "All time" },
];

function getPeriodRange(id) {
  switch (id) {
    case "week": return [startOfWeek(TODAY), TODAY];
    case "month": return [startOfMonth(TODAY), TODAY];
    case "quarter": return [startOfQuarter(TODAY), TODAY];
    case "ytd": return [startOfYear(TODAY), TODAY];
    case "30d": return [new Date(TODAY.getTime() - 29 * dayMs), TODAY];
    case "90d": return [new Date(TODAY.getTime() - 89 * dayMs), TODAY];
    case "all": return [new Date(2025, 0, 1), TODAY];
    default: return [startOfMonth(TODAY), TODAY];
  }
}

// ─── Top bar ──────────────────────────────────────────────────────────────────
function TopBar({ period, setPeriod, range, totalVisits }) {
  return (
    <header className="topbar">
      <div className="topbar__left">
        <div className="topbar__crumb">
          <span className="topbar__sheet-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="18" height="18" rx="2" stroke="#0f9d58" strokeWidth="1.5"/>
              <path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke="#0f9d58" strokeWidth="1.2"/>
            </svg>
          </span>
          <span className="topbar__path">Technician Visits</span>
          <span className="topbar__sep">/</span>
          <span className="topbar__title">Dashboard</span>
        </div>
      </div>
      <div className="topbar__right">
        <div className="period-picker" role="tablist" aria-label="Time period">
          {PERIODS.map(p => (
            <button
              key={p.id}
              role="tab"
              aria-selected={period === p.id}
              className={`period-picker__btn ${period === p.id ? "is-active" : ""}`}
              onClick={() => setPeriod(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

// ─── KPI strip ────────────────────────────────────────────────────────────────
function StatCard({ label, value, sublabel, accent }) {
  return (
    <div className="stat">
      <div className="stat__label">{label}</div>
      <div className="stat__value">
        {value}
        {accent && <span className="stat__accent">{accent}</span>}
      </div>
      {sublabel && <div className="stat__sub">{sublabel}</div>}
    </div>
  );
}

function StatStrip({ visits, range }) {
  const stats = useMemo(() => {
    const total = visits.length;
    const uniqueClients = new Set(visits.map(v => v.client)).size;
    const uniqueStores = new Set(visits.filter(v => v.store).map(v => v.client + "::" + v.store)).size;
    const ladderCount = visits.filter(v => v.ladder === "Yes").length;
    const ladderPct = total > 0 ? Math.round((ladderCount / total) * 100) : 0;
    const days = Math.max(1, Math.round((range[1] - range[0]) / dayMs) + 1);
    const weekdays = countWeekdays(range[0], range[1]);
    const avgPerDay = weekdays > 0 ? (total / weekdays).toFixed(1) : "0.0";
    return { total, uniqueClients, uniqueStores, ladderCount, ladderPct, avgPerDay, days };
  }, [visits, range]);

  return (
    <div className="stat-strip">
      <StatCard label="Total visits" value={stats.total.toLocaleString()} sublabel={`over ${stats.days} day${stats.days===1?"":"s"}`} />
      <StatCard label="Avg / day" value={stats.avgPerDay} sublabel="weekdays only" />
      <StatCard label="Clients visited" value={stats.uniqueClients} sublabel={`of ${window.CLIENTS.length} total`} />
      <StatCard label="Stores visited" value={stats.uniqueStores} sublabel="distinct locations" />
      <StatCard label="Ladder used" value={`${stats.ladderPct}%`} sublabel={`${stats.ladderCount} visits`} />
    </div>
  );
}

// ─── Bar chart ────────────────────────────────────────────────────────────────
function BarChart({ data, total, max, emptyLabel }) {
  if (data.length === 0) {
    return <div className="bars__empty">{emptyLabel || "No visits in this period."}</div>;
  }
  return (
    <ol className="bars">
      {data.map((row, i) => {
        const pct = max > 0 ? (row.count / max) * 100 : 0;
        const sharePct = total > 0 ? (row.count / total) * 100 : 0;
        return (
          <li key={row.label} className="bars__row">
            <div className="bars__rank">{String(i + 1).padStart(2, "0")}</div>
            <div className="bars__label" title={row.label}>{row.label}</div>
            <div className="bars__track">
              <div className="bars__fill" style={{ width: `${pct}%` }} />
            </div>
            <div className="bars__count">{row.count}</div>
            <div className="bars__share">{sharePct.toFixed(1)}%</div>
          </li>
        );
      })}
    </ol>
  );
}

// ─── Visits-by-client section ─────────────────────────────────────────────────
function ClientChart({ visits }) {
  const data = useMemo(() => {
    const counts = new Map();
    for (const v of visits) {
      counts.set(v.client, (counts.get(v.client) || 0) + 1);
    }
    return [...counts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  }, [visits]);

  const max = data.length > 0 ? data[0].count : 0;
  const total = visits.length;

  return (
    <BarChart data={data} total={total} max={max} emptyLabel="No client visits in this period." />
  );
}

// ─── Visits-by-store section ──────────────────────────────────────────────────
function StoreChart({ visits, limit = 12 }) {
  const data = useMemo(() => {
    const counts = new Map();
    for (const v of visits) {
      if (!v.store) continue;
      const key = `${v.store} · ${v.client}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }, [visits, limit]);

  const max = data.length > 0 ? data[0].count : 0;
  const total = visits.filter(v => v.store).length;

  return (
    <BarChart data={data} total={total} max={max} emptyLabel="No store visits in this period." />
  );
}

// ─── Visits table ─────────────────────────────────────────────────────────────
function VisitsTable({ visits }) {
  const [sortBy, setSortBy] = useState({ key: "date", dir: "desc" });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 20;

  useEffect(() => { setPage(0); }, [search, visits]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return visits;
    return visits.filter(v =>
      v.client.toLowerCase().includes(q) ||
      v.store.toLowerCase().includes(q) ||
      v.workDone.toLowerCase().includes(q)
    );
  }, [visits, search]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    const { key, dir } = sortBy;
    arr.sort((a, b) => {
      let av = a[key], bv = b[key];
      if (av < bv) return dir === "asc" ? -1 : 1;
      if (av > bv) return dir === "asc" ? 1 : -1;
      return 0;
    });
    return arr;
  }, [filtered, sortBy]);

  const pageStart = page * PAGE_SIZE;
  const pageRows = sorted.slice(pageStart, pageStart + PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));

  function toggleSort(key) {
    setSortBy(prev =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "date" ? "desc" : "asc" }
    );
  }

  function SortHead({ k, children, align }) {
    const active = sortBy.key === k;
    return (
      <th className={`tbl__th ${align === "right" ? "tbl__th--right" : ""}`}>
        <button className={`tbl__sort ${active ? "is-active" : ""}`} onClick={() => toggleSort(k)}>
          <span>{children}</span>
          <span className="tbl__sort-icon" aria-hidden="true">
            {active ? (sortBy.dir === "asc" ? "↑" : "↓") : "↕"}
          </span>
        </button>
      </th>
    );
  }

  return (
    <div className="tbl-wrap">
      <div className="tbl-toolbar">
        <div className="tbl-search">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7"/>
            <path d="m20 20-3.5-3.5"/>
          </svg>
          <input
            type="text"
            placeholder="Search client, store, or work…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="tbl-meta">
          {sorted.length.toLocaleString()} visit{sorted.length === 1 ? "" : "s"}
        </div>
      </div>
      <div className="tbl-scroll">
        <table className="tbl">
          <thead>
            <tr>
              <SortHead k="date">Date</SortHead>
              <SortHead k="client">Client</SortHead>
              <SortHead k="store">Store</SortHead>
              <SortHead k="workDone">Work done</SortHead>
              <SortHead k="ladder">Ladder</SortHead>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((v, i) => (
              <tr key={pageStart + i}>
                <td className="tbl__date">{fmtShortDate(v.date)}<span className="tbl__year"> {v.date.slice(0,4)}</span></td>
                <td className="tbl__client">{v.client}</td>
                <td className="tbl__muted">{v.store || "—"}</td>
                <td>{v.workDone}</td>
                <td>
                  <span className={`pill ${v.ladder === "Yes" ? "pill--ladder" : "pill--neutral"}`}>
                    {v.ladder}
                  </span>
                </td>
              </tr>
            ))}
            {pageRows.length === 0 && (
              <tr><td colSpan="5" className="tbl__empty">No visits match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="tbl-pager">
          <button className="pager__btn" disabled={page === 0} onClick={() => setPage(p => p - 1)}>← Prev</button>
          <span className="pager__info">Page {page + 1} of {totalPages}</span>
          <button className="pager__btn" disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>Next →</button>
        </div>
      )}
    </div>
  );
}

// ─── Section wrapper ──────────────────────────────────────────────────────────
function Section({ title, eyebrow, action, children }) {
  return (
    <section className="section">
      <div className="section__head">
        <div>
          {eyebrow && <div className="section__eyebrow">{eyebrow}</div>}
          <h2 className="section__title">{title}</h2>
        </div>
        {action && <div className="section__action">{action}</div>}
      </div>
      <div className="section__body">{children}</div>
    </section>
  );
}

// ─── Main app ─────────────────────────────────────────────────────────────────
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "showStats": true,
  "showClientChart": true,
  "showStoreChart": true,
  "showTable": true,
  "storeLimit": 12
}/*EDITMODE-END*/;

function ConnectionBanner({ state, onRetry }) {
  if (!state || state.source === "sheet") return null;
  const isError = state.source === "error";
  return (
    <div className={`banner ${isError ? "banner--error" : "banner--info"}`}>
      <div className="banner__icon" aria-hidden="true">
        {isError ? "⚠" : "ℹ"}
      </div>
      <div className="banner__body">
        <div className="banner__title">
          {isError ? "Couldn't reach your Google Sheet" : "Sample data"}
        </div>
        <div className="banner__msg">{state.message}</div>
        {!window.SHEET_API_URL && (
          <div className="banner__hint">
            See <code>apps-script/Code.gs</code> for setup, then paste your Web app URL into <code>data.js</code>.
          </div>
        )}
        {isError && (
          <div className="banner__hint">
            Check that the Apps Script web app is deployed with “Anyone with the link” access.
          </div>
        )}
      </div>
      {isError && (
        <button className="banner__retry" onClick={onRetry}>Retry</button>
      )}
    </div>
  );
}

function LoadingScreen() {
  return (
    <div className="loading">
      <div className="loading__spinner" />
      <div className="loading__text">Loading visits from your sheet…</div>
    </div>
  );
}

function App() {
  const [period, setPeriod] = useState("month");
  const [loadState, setLoadState] = useState({ status: "loading" });
  const tweaks = window.useTweaks ? window.useTweaks(TWEAK_DEFAULTS) : null;
  const t = tweaks ? tweaks[0] : TWEAK_DEFAULTS;
  const setTweak = tweaks ? tweaks[1] : () => {};

  const load = React.useCallback(async () => {
    setLoadState({ status: "loading" });
    const result = await window.loadVisits();
    setLoadState({ status: "ready", ...result });
  }, []);

  useEffect(() => { load(); }, [load]);

  const allVisits = loadState.rows || [];
  const range = useMemo(() => getPeriodRange(period), [period]);
  const visits = useMemo(() => {
    const [s, e] = range;
    const sIso = s.toISOString().slice(0, 10);
    const eIso = e.toISOString().slice(0, 10);
    return allVisits.filter(v => v.date >= sIso && v.date <= eIso);
  }, [range, allVisits]);

  if (loadState.status === "loading") {
    return <LoadingScreen />;
  }

  return (
    <div className="app">
      <TopBar period={period} setPeriod={setPeriod} range={range} totalVisits={visits.length} />
      <main className="main">
        <ConnectionBanner state={loadState} onRetry={load} />
        <div className="main__head">
          <div>
            <div className="main__eyebrow">Showing</div>
            <h1 className="main__title">
              {fmtDate(range[0])} <span className="main__sep">→</span> {fmtDate(range[1])}
            </h1>
          </div>
          <div className="main__count">
            <span className="main__count-num">{visits.length.toLocaleString()}</span>
            <span className="main__count-lbl">visits</span>
          </div>
        </div>

        {t.showStats && <StatStrip visits={visits} range={range} />}

        <div className="grid">
          {t.showClientChart && (
            <Section
              eyebrow="By client"
              title="Visits per client"
              action={<span className="section__hint">All clients · sorted by volume</span>}
            >
              <ClientChart visits={visits} />
            </Section>
          )}

          {t.showStoreChart && (
            <Section
              eyebrow="By store"
              title="Most visited stores"
              action={<span className="section__hint">Top {t.storeLimit} · across all clients</span>}
            >
              <StoreChart visits={visits} limit={t.storeLimit} />
            </Section>
          )}
        </div>

        {t.showTable && (
          <Section
            eyebrow="Detail"
            title="All visits"
            action={<span className="section__hint">Sortable · searchable</span>}
          >
            <VisitsTable visits={visits} />
          </Section>
        )}
      </main>

      {window.TweaksPanel && (
        <window.TweaksPanel title="Tweaks">
          <window.TweakSection title="Sections" subtitle="Show or hide dashboard areas">
            <window.TweakToggle label="Stat strip" value={t.showStats} onChange={v => setTweak("showStats", v)} />
            <window.TweakToggle label="Visits per client" value={t.showClientChart} onChange={v => setTweak("showClientChart", v)} />
            <window.TweakToggle label="Most visited stores" value={t.showStoreChart} onChange={v => setTweak("showStoreChart", v)} />
            <window.TweakToggle label="All visits table" value={t.showTable} onChange={v => setTweak("showTable", v)} />
          </window.TweakSection>
          <window.TweakSection title="Store chart" subtitle="How many stores to show">
            <window.TweakSlider label="Top N stores" value={t.storeLimit} min={5} max={25} step={1} onChange={v => setTweak("storeLimit", v)} />
          </window.TweakSection>
        </window.TweaksPanel>
      )}
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);

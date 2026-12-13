import type { ReadinessReport } from "../features/knowledge-debt/types";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Handover } from "../../../backend/src/types/handover";
import { useWorkspace } from "../api/workspace";
import { Avatar, Icon, StatusBadge } from "../components/Elements";

interface DashboardPageProps {
  overview: boolean;
  unavailableReason?: string;
  onCreateNew: () => void;
  onSelectHandover: (handoverId: string) => void;
}

const tabs = ["All", "Incoming", "Outgoing"] as const;
const statuses = ["Draft", "Shared", "Acknowledged", "Archived"] as const;
const metrics = [
  { label: "Total visible", icon: "layers" },
  { label: "Drafts", icon: "edit", status: "Draft" },
  { label: "Shared", icon: "send", status: "Shared" },
  { label: "Acknowledged", icon: "check", status: "Acknowledged" },
] as const;

export function DashboardPage({ overview, unavailableReason, onCreateNew, onSelectHandover }: DashboardPageProps) {
  const { api, displayName } = useWorkspace();
  const [tab, setTab] = useState<typeof tabs[number]>("All");
  const [lists, setLists] = useState<{ Incoming: Handover[]; Outgoing: Handover[] }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (unavailableReason) return;
    let active = true;
    setError("");
    setLists(undefined);
    Promise.all([api.fetchHandovers("incoming"), api.fetchHandovers("outgoing")])
      .then(([Incoming, Outgoing]) => {
        if (active) setLists({ Incoming, Outgoing });
      })
      .catch(err => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load handovers.");
      });
    return () => { active = false; };
  }, [api, unavailableReason, attempt]);

  const all = [...new Map([...(lists?.Incoming ?? []), ...(lists?.Outgoing ?? [])]
    .map(h => [h.handover_id, h])).values()];
  const outgoing = new Set(lists?.Outgoing.map(h => h.handover_id));
  const groups = { All: all, Incoming: lists?.Incoming ?? [], Outgoing: lists?.Outgoing ?? [] };
  const search = query.trim().toLowerCase();
  const results = groups[tab].filter(h =>
    (!status || h.status === status) &&
    [h.title, h.category, h.description, displayName(h.sender_user_id), ...h.recipient_user_ids.map(displayName)]
      .join(" ").toLowerCase().includes(search)
  ).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  const recent = overview && !status && !search;
  const rows = recent ? results.slice(0, 5) : results;

  return (
    <main>
      <header className="page-heading">
        <div>
          <h1>{overview ? "Overview" : "Handovers"}</h1>
          <p>{overview ? "Your incoming and outgoing handovers at a glance." : "Find a draft, review a transfer or check its status."}</p>
        </div>
        <button onClick={onCreateNew}><Icon name="plus" />New handover</button>
      </header>

      {unavailableReason ? (
        <section className="panel empty" role="status">
          <Icon name="lock" size={30} /><h2>Live handovers unavailable</h2><p>{unavailableReason}</p>
        </section>
      ) : error ? (
        <section className="panel empty">
          <p role="alert">{error}</p>
          <button className="secondary" onClick={() => setAttempt(n => n + 1)}>Retry</button>
        </section>
      ) : !lists ? <div className="panel empty" role="status">Loading handovers…</div> : (
        <>
          {overview && (
            <section className="metrics" aria-label="Your visible handover totals, including archived records">
              {metrics.map(metric => (
                <div className="panel metric" key={metric.label}>
                  <span>{metric.label}</span>
                  <strong>{"status" in metric ? all.filter(h => h.status === metric.status).length : all.length}</strong>
                  <span className={"tile " + metric.icon}><Icon name={metric.icon} size={21} /></span>
                </div>
              ))}
            </section>
          )}
          {overview && <IntelligenceSummary />}
          <section className="panel vault" aria-label="Handover list">
            {overview && <header className="panel-head">
              <h2>{recent ? "Recent handovers" : "Matching handovers"}</h2>
              <Link to="/handovers">View all <Icon name="chevron" size={15} /></Link>
            </header>}
            <div className="toolbar">
              <div className="tabs" role="group" aria-label="Direction">
                {tabs.map(t => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                  {t} <span>{groups[t].length}</span>
                </button>)}
              </div>
              <div className="filters">
                <label><Icon name="search" size={17} />
                  <input type="search" aria-label="Search handovers" placeholder="Search handovers" value={query}
                    onChange={e => setQuery(e.target.value)} />
                </label>
                <label><Icon name="filter" size={17} />
                  <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}>
                    <option value="">All statuses</option>
                    {statuses.map(s => <option key={s}>{s}</option>)}
                  </select>
                </label>
              </div>
            </div>
            {rows.length === 0 ? (
              <div className="empty" role="status">
                <Icon name="folder" size={28} />
                <h2>{search || status ? "No matches" : "No handovers here yet"}</h2>
                {search || status ? <button className="secondary" onClick={() => { setQuery(""); setStatus(""); }}>Clear filters</button>
                  : <p>{tab === "Incoming" ? "Handovers shared with you will appear here." : "Create a handover to start a draft."}</p>}
              </div>
            ) : (
              <>
                <div className="list-grid column-labels" aria-hidden="true">
                  <span>Handover</span><span>Member</span><span>Status</span><span>Updated</span>
                </div>
                <ul className="records">
                  {rows.map(h => {
                    const sent = tab !== "Incoming" && outgoing.has(h.handover_id);
                    const person = sent ? h.recipient_user_ids.map(displayName).join(", ") : displayName(h.sender_user_id);
                    return <li key={h.handover_id}>
                      <button className="list-grid" onClick={() => onSelectHandover(h.handover_id)}>
                        <span className="record-title">
                          <span className="doc"><Icon name="file" /></span>
                          <span>{h.title || "Untitled draft"}<small>{h.category || "General"}</small></span>
                        </span>
                        <span className="member">
                          {person && <Avatar name={person} />}
                          <span>{person ? (sent ? "To " : "From ") + person : "No recipient"}</span>
                        </span>
                        <StatusBadge status={h.status} />
                        <time dateTime={h.updated_at}>{new Date(h.updated_at).toLocaleDateString(undefined,
                          { day: "numeric", month: "short", year: "numeric" })}</time>
                        <Icon name="chevron" size={16} />
                      </button>
                    </li>;
                  })}
                </ul>
              </>
            )}
            <footer aria-live="polite">Showing {rows.length} of {results.length} {results.length === 1 ? "handover" : "handovers"}</footer>
          </section>
        </>
      )}
    </main>
  );
}

function IntelligenceSummary() {
  const { intelligence, demo } = useWorkspace();
  const [report, setReport] = useState<ReadinessReport>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    intelligence.fetchReadiness().then(value => {
      if (active) setReport(value);
    }).catch(() => { if (active) setError("Readiness unavailable. Open Knowledge Debt to retry."); });
    return () => { active = false; };
  }, [intelligence]);
  return <section className="panel intelligence-summary" aria-label="Succession overview">
    <div>
      <h2><Icon name="chart" />Succession readiness{demo && <small>Fictional demo</small>}</h2>
      {error ? <p role="alert">{error}</p> : !report ? <p role="status">Loading readiness...</p>
        : !report.configured ? <p>No knowledge requirements configured.</p>
        : <div className="scores">
          <span><strong>{report.overall_readiness}%</strong> ready</span>
          <span><strong>{report.knowledge_debt}%</strong> Knowledge Debt</span>
          <span><strong>{report.missing_critical_requirements.length}</strong> critical gaps</span>
        </div>}
    </div>
    <div><Link to="/knowledge-debt">Review knowledge gaps <Icon name="chevron" /></Link>
      <Link to="/simulator">Simulate departures <Icon name="chevron" /></Link></div>
  </section>;
}

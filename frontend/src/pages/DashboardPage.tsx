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
  const archivedCount = all.filter(h => h.status === "Archived").length;
  const sharedPendingCount = all.filter(h => h.status === "Shared").length;

  return (
    <main>
      <header className="page-heading">
        <div>
          <h1>{overview ? "Overview" : "Handovers"}</h1>
          <p>{overview ? "Track organisational readiness, knowledge at risk, and active handovers." : "Find a draft, review a transfer or check its status."}</p>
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
      ) : !lists ? (
        <div className="panel loading-panel" role="status" aria-busy="true">
          <div className="loading-bar" aria-hidden="true" />
          <p>Loading handovers…</p>
        </div>
      ) : (
        <>
          {overview && <IntelligenceSummary pendingTransfers={sharedPendingCount} onSelectHandover={onSelectHandover} />}
          {overview && (
            <section className="metrics" aria-label="Your visible handover totals, including archived records">
              {metrics.map(metric => {
                const count = "status" in metric ? all.filter(h => h.status === metric.status).length : all.length;
                return (
                  <div className="panel metric" key={metric.label}>
                    <span>{metric.label}</span>
                    <strong>{count}</strong>
                    <span className={"tile " + metric.icon}><Icon name={metric.icon} size={20} /></span>
                    {metric.label === "Total visible" && archivedCount > 0 && (
                      <small>Includes {archivedCount} archived</small>
                    )}
                  </div>
                );
              })}
            </section>
          )}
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

function IntelligenceSummary({
  pendingTransfers,
  onSelectHandover,
}: {
  pendingTransfers: number;
  onSelectHandover: (handoverId: string) => void;
}) {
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

  const topGap = report?.missing_critical_requirements[0];
  const readinessTone =
    !report?.configured ? "" :
    report.risk_level === "ready" ? "intelligence-stat--ready" :
    report.risk_level === "critical" ? "intelligence-stat--critical" : "intelligence-stat--warning";

  return (
    <section className="panel intelligence-hero" aria-label="Succession overview">
      <div className="intelligence-hero-top">
        <div>
          <div className="intelligence-hero-title">
            <Icon name="chart" />
            <h2>Succession readiness</h2>
            {demo && <span className="meta-chip">Fictional demo</span>}
          </div>
          <p className="intelligence-hero-sub">
            {report?.configured
              ? `${report.organisation_name} · Only successor-acknowledged transfers count toward readiness.`
              : "Live organisational readiness and departure risk overview."}
          </p>
        </div>
        <div className="intelligence-hero-actions">
          <Link className="hero-action-btn primary" to="/knowledge-debt">
            Review knowledge gaps <Icon name="chevron" size={16} />
          </Link>
          <Link className="hero-action-btn" to="/simulator">
            Simulate departures <Icon name="chevron" size={16} />
          </Link>
        </div>
      </div>

      {error ? (
        <p role="alert">{error}</p>
      ) : !report ? (
        <div className="loading-panel" role="status" aria-busy="true">
          <div className="loading-bar" aria-hidden="true" />
          <p>Loading readiness...</p>
        </div>
      ) : !report.configured ? (
        <p>No knowledge requirements configured.</p>
      ) : (
        <>
          <div className="intelligence-stat-grid">
            <div className={`intelligence-stat ${readinessTone}`}>
              <span className="intelligence-stat-label">Organisation readiness</span>
              <strong className="intelligence-stat-value">{report.overall_readiness ?? 0}%</strong>
              <span className="intelligence-stat-note">
                {report.acknowledged_weight} / {report.total_weight} weight pts acknowledged
              </span>
            </div>

            <div className="intelligence-stat intelligence-stat--warning">
              <span className="intelligence-stat-label">Knowledge Debt</span>
              <strong className="intelligence-stat-value">{report.knowledge_debt ?? 0}%</strong>
              <span className="intelligence-stat-note">Unacknowledged knowledge weight</span>
            </div>

            <div className={`intelligence-stat ${report.missing_critical_requirements.length > 0 ? "intelligence-stat--critical" : "intelligence-stat--ready"}`}>
              <span className="intelligence-stat-label">Critical missing knowledge</span>
              <strong className="intelligence-stat-value">{report.missing_critical_requirements.length}</strong>
              <span className="intelligence-stat-note">Requires documented acknowledgement</span>
            </div>

            <div className="intelligence-stat">
              <span className="intelligence-stat-label">Pending acknowledgements</span>
              <strong className="intelligence-stat-value">{pendingTransfers}</strong>
              <span className="intelligence-stat-note">Shared handovers awaiting sign-off</span>
            </div>
          </div>

          <div className="intelligence-progress-row">
            <div className="intelligence-progress-meta">
              <span>Weighted handover coverage across {report.departments.length} departments</span>
              <strong>{report.overall_readiness ?? 0}% ready &middot; {report.knowledge_debt ?? 0}% debt</strong>
            </div>
            <div
              className="kd-bar-track"
              role="progressbar"
              aria-valuenow={report.overall_readiness ?? 0}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Overall organisation readiness"
            >
              <div
                className="kd-bar-fill"
                data-risk={report.risk_level}
                style={{ width: `${report.overall_readiness ?? 0}%` }}
              />
            </div>
          </div>

          {topGap && (
            <div className="intelligence-alert-strip">
              <span>
                <strong>Top critical gap:</strong> {topGap.title} ({topGap.department_name} &middot; {topGap.weight} pts &middot; {topGap.status})
              </span>
              {topGap.resolved_handover_id ? (
                <button type="button" className="secondary kd-btn-sm" onClick={() => onSelectHandover(topGap.resolved_handover_id!)}>
                  Open handover
                </button>
              ) : (
                <Link className="hero-action-btn" to="/knowledge-debt">Address gap</Link>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

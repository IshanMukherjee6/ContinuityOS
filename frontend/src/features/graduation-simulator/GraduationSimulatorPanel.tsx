import React, { useEffect, useState } from "react";
import "./graduationSimulator.css";
import type {
  SimulationRequest,
  SimulationResult,
  SimulatorContextResponse,
} from "./types";

export interface GraduationSimulatorPanelProps {
  /** When true (production AWS mode), strictly forbids falling back to local fixtures. */
  liveMode?: boolean;
  /** Optional live API fetcher (`GET /simulator/context`). */
  fetchContext?: () => Promise<SimulatorContextResponse>;
  /** Optional live API runner (`POST /simulator/run`). */
  runSimulation?: (request: SimulationRequest) => Promise<SimulationResult>;
  /** Navigate to an existing handover detail page to resolve risk. */
  onSelectHandover?: (handoverId: string) => void;
  /** Launch handover creation pre-linked to a missing dependency. */
  onCreateHandoverForRequirement?: (
    departmentId: string,
    requirementId: string
  ) => void;
  /** Explicit badge label distinguishing live AWS vs fictional local simulation. */
  modeLabel?: string;
}

export const GraduationSimulatorPanel: React.FC<
  GraduationSimulatorPanelProps
> = ({
  liveMode = false,
  fetchContext,
  runSimulation,
  onSelectHandover,
  onCreateHandoverForRequirement,
  modeLabel,
}) => {
  const [context, setContext] = useState<SimulatorContextResponse | null>(null);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [departmentId, setDepartmentId] = useState<string>("");
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [running, setRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (!fetchContext || !runSimulation) throw new Error("Simulator unavailable.");
        const ctx = await fetchContext();
        if (!ctx.members.length || !ctx.processes.length || !ctx.departments.length) {
          throw new Error("Add members, departments and processes before running a simulation.");
        }
        if (active) {
          setContext(ctx);
          setSelectedMemberIds([ctx.members[0].member_id]);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load the simulator.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [fetchContext, runSimulation, attempt]);

  function toggleMember(memberId: string) {
    setResult(null);
    setSelectedMemberIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  }

  async function handleRun() {
    setRunning(true);
    setError(null);
    const req: SimulationRequest = {
      departing_member_ids: selectedMemberIds,
      department_id: departmentId || undefined,
    };

    try {
      setResult(null);
      if (!runSimulation) throw new Error("Simulator unavailable.");
      setResult(await runSimulation(req));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Simulation execution failed."
      );
    } finally {
      setRunning(false);
    }
  }

  function handleReset() {
    setSelectedMemberIds(context?.members.slice(0, 1).map(member => member.member_id) ?? []);
    setDepartmentId("");
    setResult(null);
    setError(null);
  }

  if (loading) {
    return (
      <section className="gs-card loading-panel" aria-busy="true">
        <div className="loading-bar" aria-hidden="true" />
        <p>Loading Graduation Impact Simulator...</p>
      </section>
    );
  }

  if (!context) {
    return (
      <section className="gs-card" role="alert">
        <p>{error ?? "Simulator context unavailable."}</p>
        <button onClick={() => retry(n => n + 1)}>Retry</button>
      </section>
    );
  }

  const delta = result
    ? result.projected_operational_readiness - result.current_operational_readiness
    : 0;

  return (
    <section className="gs-root" aria-label="Graduation Impact Simulator">
      <div className="gs-header">
        <div>
          <p className="eyebrow">{context.organisation_name}</p>
          <h1>Graduation Impact Simulator</h1>
          <p>
            Select departing members to see which processes and responsibilities are at risk. No records will change.
          </p>
        </div>
        <span className="gs-mode-pill">
          {modeLabel ?? (liveMode ? "Live" : "Local demo")}
        </span>
      </div>

      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}

      {/* Scenario Controls */}
      <div className="gs-card gs-controls">
        <div>
          <span className="gs-kpi-label">
            1. Select Outgoing / Departing Members ({selectedMemberIds.length} selected)
          </span>
          <div className="gs-member-grid">
            {context.members.map((m) => {
              const checked = selectedMemberIds.includes(m.member_id);
              return (
                <label
                  key={m.member_id}
                  className="gs-member-option"
                  data-selected={checked}
                >
                  <input
                    type="checkbox"
                    disabled={running}
                    checked={checked}
                    onChange={() => toggleMember(m.member_id)}
                  />
                  <div>
                    <strong>{m.name}</strong>
                    <small>{m.role_title}</small>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div className="gs-actions">
          <label>
            Department Scope
            <select
              aria-label="Department Scope"
              value={departmentId}
              disabled={running}
              onChange={e => { setResult(null); setDepartmentId(e.target.value); }}
            >
              <option value="">Entire Organisation</option>
              {context.departments.map((d) => (
                <option key={d.department_id} value={d.department_id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>

          <button type="button" disabled={running} onClick={handleRun}>
            {running ? "Running Simulation..." : "Run Simulation"}
          </button>

          <button type="button" className="secondary" disabled={running} onClick={handleReset}>
            Reset Scenario
          </button>
        </div>
      </div>

      {/* Simulation Results */}
      {!result && !running && (
        <div className="gs-card empty" role="status">
          <h2>Ready to simulate</h2>
          <p>Choose departing members and click <strong>Run Simulation</strong> to compare operational continuity and knowledge coverage.</p>
        </div>
      )}

      {result && (
        <div className="gs-section-split">
          <div className="gs-kpi-grid" aria-label="Continuity and knowledge metrics">
            <div className="gs-card gs-kpi-card" data-tone="before">
              <div className="gs-kpi-label">Current Process Continuity</div>
              <div className="gs-kpi-value">
                {result.current_operational_readiness}%
              </div>
              <p>Before selected departures</p>
            </div>

            <div
              className="gs-card gs-kpi-card"
              data-tone={result.projected_operational_readiness < 50 ? "after" : "after-safe"}
            >
              <div className="gs-kpi-label">Post-Departure Continuity</div>
              <div
                className={`gs-kpi-value ${
                  result.projected_operational_readiness < 50
                    ? "gs-kpi-value--critical"
                    : result.projected_operational_readiness < 80
                      ? "gs-kpi-value--high"
                      : "gs-kpi-value--safe"
                }`}
              >
                {result.projected_operational_readiness}%
              </div>
              <span className="gs-kpi-delta" data-drop={delta < 0}>
                {delta === 0 ? "No change" : `${delta > 0 ? "+" : ""}${Number(delta.toFixed(2))} percentage points`} after {result.departing_member_ids.length} departure(s)
              </span>
            </div>

            <div className="gs-card gs-kpi-card" data-tone="coverage">
              <div className="gs-kpi-label">Stored Knowledge Coverage</div>
              <div className="gs-kpi-value">
                {result.projected_knowledge_readiness !== null
                  ? `${result.projected_knowledge_readiness}%`
                  : "N/A"}
              </div>
              <p>
                {result.survived_acknowledged_count} acknowledged item(s) survive
              </p>
            </div>

            <div className="gs-card gs-kpi-card" data-tone="risk">
              <div className="gs-kpi-label">Unassigned Responsibilities</div>
              <div className="gs-kpi-value gs-kpi-value--critical">
                {result.unassigned_responsibilities.length}
              </div>
              <p>
                {result.unacknowledged_transfers.length} unacknowledged transfer(s)
              </p>
            </div>
          </div>

          <div className="gs-card">
            <h3>
              Affected Operational Processes ({result.affected_processes.length})
            </h3>
            <div className="gs-process-list">
              {result.affected_processes.map((proc) => (
                <article
                  key={proc.process_id}
                  className="gs-process"
                  data-at-risk={proc.at_risk}
                >
                  <div className="gs-process-head">
                    <div>
                      <strong>{proc.process_name}</strong>
                      <div className="gs-process-meta">
                        <span className="meta-chip">{proc.department_name}</span>
                        <span>Owner: <strong>{proc.responsible_member_name}</strong></span>
                        <span>Successor: <strong>{proc.assigned_successor_name ?? "None assigned"}</strong></span>
                      </div>
                    </div>
                    <span
                      className="gs-severity"
                      data-severity={proc.severity}
                    >
                      {proc.at_risk
                        ? `At Risk (${proc.severity})`
                        : "Continuity Safe"}
                    </span>
                  </div>

                  {proc.reasons.length > 0 && (
                    <ul className="gs-reasons">
                      {proc.reasons.map((reason, idx) => (
                        <li key={`${proc.process_id}-reason-${idx}`}>
                          <span className="gs-reason-code">{reason.code.replaceAll("_", " ")}</span>
                          <span>{reason.explanation}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {proc.recommended_tasks.length > 0 && (
                    <div className="gs-task-row">
                      {proc.recommended_tasks.map((task, idx) =>
                        task.handover_id && onSelectHandover ? (
                          <button
                            key={`${proc.process_id}-task-${idx}`}
                            type="button"
                            className="secondary gs-btn-sm"
                            onClick={() => onSelectHandover(task.handover_id!)}
                          >
                            {task.title}
                          </button>
                        ) : task.requirement_id &&
                          onCreateHandoverForRequirement ? (
                          <button
                            key={`${proc.process_id}-task-${idx}`}
                            type="button"
                            className="gs-btn-sm"
                            onClick={() =>
                              onCreateHandoverForRequirement(
                                proc.department_id,
                                task.requirement_id!
                              )
                            }
                          >
                            {task.title}
                          </button>
                        ) : (
                          <span
                            key={`${proc.process_id}-task-${idx}`}
                            className="gs-advisory-note"
                          >
                            {task.title}
                          </span>
                        )
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>

          {result.missing_knowledge_dependencies.length > 0 && (
            <div className="gs-card">
              <h3>
                Missing or Unacknowledged Dependencies (
                {result.missing_knowledge_dependencies.length})
              </h3>
              <ul className="gs-dep-list">
                {result.missing_knowledge_dependencies.map((dep) => (
                  <li key={dep.requirement_id} className="gs-dep-item">
                    <div>
                      <strong>{dep.title}</strong>
                      <div className="gs-dep-meta">
                        <span>{dep.department_name}</span>
                        <span>&middot;</span>
                        <span>{dep.weight} pts</span>
                        <span className="badge" data-status={dep.status}>{dep.status}</span>
                      </div>
                    </div>
                    {dep.status === "Missing" && onCreateHandoverForRequirement && (
                      <button
                        type="button"
                        className="secondary gs-btn-sm"
                        onClick={() =>
                          onCreateHandoverForRequirement(dep.department_id, dep.requirement_id)
                        }
                      >
                        Create Handover
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

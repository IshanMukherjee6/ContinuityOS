import React, { useEffect, useState } from "react";
import "./graduationSimulator.css";
import { getLocalSimulatorContext, runLocalSimulation } from "./mockEngine";
import type {
  HandoverSummaryInput,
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
  /** Optional local handovers from DemoContext for offline simulation. */
  handovers?: HandoverSummaryInput[];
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
  handovers,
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

  const isLive = liveMode || Boolean(fetchContext && runSimulation);

  useEffect(() => {
    let active = true;
    async function loadContext() {
      setLoading(true);
      setError(null);
      if (isLive) {
        if (!fetchContext || !runSimulation) {
          if (active) {
            setContext(null);
            setError(
              "Live Graduation Simulator endpoints are not configured. Fictional fixtures are disabled in production mode."
            );
            setLoading(false);
          }
          return;
        }
        try {
          const ctx = await fetchContext();
          if (active) {
            setContext(ctx);
            setSelectedMemberIds(ctx.members.slice(0, 1).map(member => member.member_id));
          }
        } catch (err) {
          if (active) {
            setContext(null);
            setError(
              err instanceof Error
                ? err.message
                : "Failed to load simulator context."
            );
          }
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      if (active) {
        const local = getLocalSimulatorContext();
        setContext(local);
        setSelectedMemberIds(local.members.slice(0, 1).map(member => member.member_id));
        setLoading(false);
      }
    }

    void loadContext();
    return () => {
      active = false;
    };
  }, [isLive, fetchContext, runSimulation]);

  function toggleMember(memberId: string) {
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
      if (runSimulation) {
        const res = await runSimulation(req);
        setResult(res);
      } else {
        if (isLive) throw new Error("Live simulation endpoint unavailable.");
        setResult(runLocalSimulation(req, handovers));
      }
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
      <section className="gs-card" aria-busy="true">
        <p>Loading Graduation Impact Simulator...</p>
      </section>
    );
  }

  if (!context) {
    return (
      <section className="gs-card" role="alert">
        <p>{error ?? "Simulator context unavailable."}</p>
      </section>
    );
  }

  return (
    <section className="gs-root" aria-label="Graduation Impact Simulator">
      <div className="gs-header">
        <div>
          <p className="eyebrow">{context.organisation_name}</p>
          <h2>Graduation Impact Simulator</h2>
          <p>
            Deterministic scenario analysis over stored operational processes,
            knowledge dependencies, and successor assignments. Read-only: does
            not modify handover records.
          </p>
        </div>
        <span className="gs-mode-pill">
          {modeLabel ??
            (isLive
              ? "Live Backend Simulation"
              : "Fictional Local Simulation Fixtures")}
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
            1. Select Outgoing / Departing Members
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
              onChange={(e) => setDepartmentId(e.target.value)}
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

          <button type="button" className="quiet" onClick={handleReset}>
            Reset Scenario
          </button>
        </div>
      </div>

      {/* Simulation Results */}
      {result && (
        <>
          <div className="gs-kpi-grid">
            <div className="gs-card">
              <div className="gs-kpi-label">Current Process Continuity</div>
              <div className="gs-kpi-value">
                {result.current_operational_readiness}%
              </div>
              <p>Before selected departures</p>
            </div>

            <div className="gs-card">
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
              <p>
                After {result.departing_member_ids.length} member(s) depart
              </p>
            </div>

            <div className="gs-card">
              <div className="gs-kpi-label">Stored Knowledge Coverage</div>
              <div className="gs-kpi-value">
                {result.projected_knowledge_readiness !== null
                  ? `${result.projected_knowledge_readiness}%`
                  : "N/A"}
              </div>
              <p>
                {result.survived_acknowledged_count} acknowledged item(s) survive
                departure
              </p>
            </div>

            <div className="gs-card">
              <div className="gs-kpi-label">Unassigned Responsibilities</div>
              <div className="gs-kpi-value gs-kpi-value--critical">
                {result.unassigned_responsibilities.length}
              </div>
              <p>
                {result.unacknowledged_transfers.length} unacknowledged
                transfer(s)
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
                      <strong>{proc.process_name}</strong>{" "}
                      <small>
                        {proc.department_name} &middot; Owner:{" "}
                        {proc.responsible_member_name} &middot; Successor:{" "}
                        {proc.assigned_successor_name ?? "None assigned"}
                      </small>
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
                          <strong>[{reason.code}]</strong> {reason.explanation}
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
                            className="gs-btn-sm"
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
                            className="badge"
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
              <ul>
                {result.missing_knowledge_dependencies.map((dep) => (
                  <li key={dep.requirement_id}>
                    <strong>{dep.title}</strong> ({dep.department_name} &middot;{" "}
                    {dep.weight} pts) — Status: <strong>{dep.status}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
};

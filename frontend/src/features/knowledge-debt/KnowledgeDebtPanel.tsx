import React, { useEffect, useState } from "react";
import "./knowledgeDebt.css";
import type {
  KnowledgeRequirementView,
  ReadinessReport,
  RiskLevel,
} from "./types";

export interface KnowledgeDebtPanelProps {
  /** When true (production AWS mode), strictly forbids falling back to local fixtures. */
  liveMode?: boolean;
  /** Optional live API fetcher (`GET /readiness`). */
  fetchReadiness?: () => Promise<ReadinessReport>;
  /** Optional live API fetcher (`GET /requirements`). */
  fetchRequirements?: (
    departmentId?: string
  ) => Promise<KnowledgeRequirementView[]>;
  /** Navigate to an existing handover detail page. */
  onSelectHandover?: (handoverId: string) => void;
  /** Launch handover creation pre-linked to a missing requirement. */
  onCreateHandoverForRequirement?: (
    departmentId: string,
    requirementId: string
  ) => void;
  /** Optional explicit banner label distinguishing live AWS vs fictional fixtures. */
  modeLabel?: string;
}

const RISK_LABEL: Record<RiskLevel, string> = {
  critical: "Critical (<40%)",
  high: "High Risk (40–59%)",
  moderate: "Moderate (60–79%)",
  ready: "Ready (>=80%)",
  not_configured: "Not Configured",
};

export const KnowledgeDebtPanel: React.FC<KnowledgeDebtPanelProps> = ({
  liveMode = false,
  fetchReadiness,
  fetchRequirements,
  onSelectHandover,
  onCreateHandoverForRequirement,
  modeLabel,
}) => {
  const [report, setReport] = useState<ReadinessReport | null>(null);
  const [requirements, setRequirements] = useState<KnowledgeRequirementView[]>(
    []
  );
  const [departmentFilter, setDepartmentFilter] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (!fetchReadiness || !fetchRequirements) throw new Error("Knowledge services unavailable.");
        const [rep, reqs] = await Promise.all([fetchReadiness(), fetchRequirements()]);
        if (active) {
          setReport(rep);
          setRequirements(reqs);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Knowledge Debt.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [fetchReadiness, fetchRequirements, attempt]);

  if (loading) {
    return (
      <section className="kd-card loading-panel" aria-busy="true">
        <div className="loading-bar" aria-hidden="true" />
        <p>Calculating Knowledge Debt and succession readiness...</p>
      </section>
    );
  }

  if (error || !report) {
    return (
      <section className="kd-card" role="alert">
        <p>{error ?? "Knowledge Debt report unavailable."}</p>
        <button onClick={() => retry(n => n + 1)}>Retry</button>
      </section>
    );
  }

  const visibleRequirements = departmentFilter
    ? requirements.filter((r) => r.department_id === departmentFilter)
    : requirements;

  return (
    <section className="kd-root" aria-label="Knowledge Debt Dashboard">
      <div className="kd-header">
        <div>
          <p className="eyebrow">{report.organisation_name}</p>
          <h1>Knowledge Debt</h1>
          <p>
            Knowledge counts towards readiness when a successor acknowledges the transfer.
          </p>
        </div>
        <div className="kd-header-actions">
          {liveMode && (
            <span className="kd-mode-pill">
              {modeLabel ?? "Live"}
            </span>
          )}
          <button type="button" className="secondary kd-btn-sm" onClick={() => retry(n => n + 1)}>
            Refresh data
          </button>
        </div>
      </div>

      {!report.configured && <p className="notice">No weighted requirements are configured for this organisation.</p>}

      {/* KPI Summary */}
      <div className="kd-kpi-grid">
        <div className="kd-card kd-kpi-card" data-tone="readiness">
          <div className="kd-kpi-label">Overall Readiness</div>
          <div className="kd-kpi-value">
            {report.overall_readiness !== null
              ? `${report.overall_readiness}%`
              : "Not Configured"}
          </div>
          {report.overall_readiness !== null && (
            <div
              className="kd-bar-track"
              role="progressbar"
              aria-valuenow={report.overall_readiness}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Overall Knowledge Readiness"
            >
              <div
                className="kd-bar-fill"
                data-risk={report.risk_level}
                style={{ width: `${report.overall_readiness}%` }}
              />
            </div>
          )}
          <span className="kd-risk-badge" data-risk={report.risk_level}>
            {RISK_LABEL[report.risk_level]}
          </span>
        </div>

        <div className="kd-card kd-kpi-card" data-tone="debt">
          <div className="kd-kpi-label">Knowledge Debt</div>
          <div className="kd-kpi-value kd-kpi-value--debt">
            {report.knowledge_debt !== null
              ? `${report.knowledge_debt}%`
              : "N/A"}
          </div>
          <p>
            {report.acknowledged_weight} / {report.total_weight} weight points acknowledged
          </p>
        </div>

        <div className="kd-card kd-kpi-card" data-tone="critical">
          <div className="kd-kpi-label">Critical Unacknowledged Gaps</div>
          <div className="kd-kpi-value kd-kpi-value--critical">
            {report.missing_critical_requirements.length}
          </div>
          <p>Surfaced independently of aggregate score</p>
        </div>
      </div>

      <div className="kd-formula">
        <strong>Deterministic Formula:</strong> <span>{report.formula}</span>
      </div>

      {/* Department Readiness Comparison */}
      <div className="kd-card">
        <h3>Department Readiness Comparison</h3>
        <div className="kd-dept-bars">
          {report.departments.map((dept) => (
            <div key={dept.department_id} className="kd-bar-row">
              <div className="kd-bar-meta">
                <div className="kd-bar-title">
                  <strong>{dept.department_name}</strong>
                  <span className="kd-risk-badge" data-risk={dept.risk_level}>
                    {RISK_LABEL[dept.risk_level]}
                  </span>
                </div>
                <span className="kd-bar-score">
                  {dept.readiness_score !== null
                    ? `${dept.readiness_score}% Ready · ${dept.knowledge_debt}% Debt (${dept.acknowledged_weight}/${dept.total_weight} pts)`
                    : "Not Configured"}
                </span>
              </div>
              <div
                className="kd-bar-track"
                role="progressbar"
                aria-valuenow={dept.readiness_score ?? 0}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${dept.department_name} readiness`}
              >
                <div
                  className="kd-bar-fill"
                  data-risk={dept.risk_level}
                  style={{ width: `${dept.readiness_score ?? 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Missing Critical Requirements */}
      <div className="kd-card">
        <h3>Critical Knowledge Gaps ({report.missing_critical_requirements.length})</h3>
        {report.missing_critical_requirements.length === 0 ? (
          <p>{report.configured ? "All critical requirements are acknowledged." : "No critical requirements configured."}</p>
        ) : (
          <ul className="kd-critical-list">
            {report.missing_critical_requirements.map((req) => (
              <li key={req.requirement_id} className="kd-critical-item">
                <div>
                  <strong>{req.title}</strong>
                  <div className="kd-item-meta">
                    <span>{req.department_name}</span>
                    <span>&middot;</span>
                    <span>{req.weight} pts</span>
                    <span className="badge" data-status={req.status}>{req.status}</span>
                  </div>
                </div>
                {req.resolved_handover_id && onSelectHandover ? (
                  <button
                    type="button"
                    className="secondary kd-btn-sm"
                    onClick={() => onSelectHandover(req.resolved_handover_id!)}
                  >
                    Review Handover
                  </button>
                ) : onCreateHandoverForRequirement ? (
                  <button
                    type="button"
                    className="kd-btn-sm"
                    onClick={() =>
                      onCreateHandoverForRequirement(
                        req.department_id,
                        req.requirement_id
                      )
                    }
                  >
                    Create Handover
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {report.recommended_next_actions.length > 0 && (
        <div className="kd-card">
          <h3>Recommended Next Actions ({report.recommended_next_actions.length})</h3>
          <ul className="kd-critical-list">
            {report.recommended_next_actions.map(action => (
              <li key={action.action_id} className="kd-action-item">
                <div>
                  <strong>{action.title}</strong>
                  <small>{action.description}</small>
                </div>
                {action.handover_id ? (
                  <button type="button" className="secondary kd-btn-sm" onClick={() => onSelectHandover?.(action.handover_id!)}>
                    Review Handover
                  </button>
                ) : action.requirement_id ? (
                  <button type="button" className="secondary kd-btn-sm" onClick={() =>
                    onCreateHandoverForRequirement?.(action.department_id, action.requirement_id!)}>
                    Create Handover
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Required Knowledge Table */}
      {requirements.length > 0 && (
        <div className="kd-card">
          <div className="kd-filter-row">
            <h3>Required Knowledge Checklist ({visibleRequirements.length})</h3>
            <select
              aria-label="Filter requirements by department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
            >
              <option value="">All Departments</option>
              {report.departments.map((d) => (
                <option key={d.department_id} value={d.department_id}>
                  {d.department_name}
                </option>
              ))}
            </select>
          </div>

          <div className="kd-table-wrap" tabIndex={0} role="region" aria-label="Knowledge checklist">
            <table className="kd-table">
              <thead>
                <tr>
                  <th>Requirement</th>
                  <th>Department</th>
                  <th>Weight</th>
                  <th>Criticality</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleRequirements.map((req) => (
                  <tr key={req.requirement_id}>
                    <td>
                      <strong>{req.title}</strong>
                      <small>{req.description}</small>
                    </td>
                    <td className="kd-cell-nowrap">{req.department_name}</td>
                    <td className="kd-cell-nowrap">{req.weight} pts</td>
                    <td className="kd-cell-nowrap">
                      <span className="kd-crit-pill" data-critical={req.critical}>
                        {req.critical ? "Critical" : "Standard"}
                      </span>
                    </td>
                    <td className="kd-cell-nowrap">
                      <span className="badge" data-status={req.status}>
                        {req.status}
                      </span>
                    </td>
                    <td className="kd-cell-nowrap">
                      {req.resolved_handover_id && onSelectHandover ? (
                        <button
                          type="button"
                          className="secondary kd-btn-sm"
                          onClick={() =>
                            onSelectHandover(req.resolved_handover_id!)
                          }
                        >
                          Open Handover
                        </button>
                      ) : onCreateHandoverForRequirement ? (
                        <button
                          type="button"
                          className="quiet kd-btn-sm"
                          onClick={() =>
                            onCreateHandoverForRequirement(
                              req.department_id,
                              req.requirement_id
                            )
                          }
                        >
                          Create Handover
                        </button>
                      ) : (
                        <span>{req.status}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};

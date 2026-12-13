import type { Handover, HandoverStatus } from "../types/handover";

export type RiskLevel =
  | "critical"
  | "high"
  | "moderate"
  | "ready"
  | "not_configured";

export type RequirementLifecycleStatus = "Missing" | HandoverStatus;

export interface Department {
  department_id: string;
  name: string;
  description: string;
}

export interface SuccessionMember {
  member_id: string;
  organisation_id: string;
  name: string;
  email: string;
  role_title: string;
  designation: "outgoing" | "incoming" | "coordinator";
  department_id: string;
  /** Mapped Amazon Cognito `sub` UUID in deployed environments; null in local fixtures. */
  cognito_sub: string | null;
}

export interface KnowledgeRequirement {
  requirement_id: string;
  department_id: string;
  title: string;
  description: string;
  weight: number;
  critical: boolean;
  /** Explicit link to a handover record whose acknowledgement satisfies this requirement. */
  handover_id: string | null;
}

export interface KnowledgeRequirementView extends KnowledgeRequirement {
  department_name: string;
  status: RequirementLifecycleStatus;
  acknowledged: boolean;
  resolved_handover_id: string | null;
}

export interface DepartmentReadiness {
  department_id: string;
  department_name: string;
  configured: boolean;
  total_weight: number;
  acknowledged_weight: number;
  readiness_score: number | null;
  knowledge_debt: number | null;
  risk_level: RiskLevel;
  requirement_count: number;
  acknowledged_count: number;
  missing_critical_count: number;
}

export interface RecommendedAction {
  action_id: string;
  priority: "critical" | "high" | "moderate";
  title: string;
  description: string;
  department_id: string;
  requirement_id?: string;
  handover_id?: string | null;
}

export interface ReadinessReport {
  organisation_id: string;
  organisation_name: string;
  configured: boolean;
  overall_readiness: number | null;
  knowledge_debt: number | null;
  risk_level: RiskLevel;
  total_weight: number;
  acknowledged_weight: number;
  formula: string;
  departments: DepartmentReadiness[];
  missing_critical_requirements: KnowledgeRequirementView[];
  recommended_next_actions: RecommendedAction[];
  calculated_at: string;
}

export interface OperationalProcess {
  process_id: string;
  name: string;
  description: string;
  department_id: string;
  responsible_member_id: string;
  assigned_successor_id: string | null;
  required_requirement_ids: string[];
}

export type SimulationRiskReasonCode =
  | "role_unassigned"
  | "sole_owner_untransferred"
  | "unacknowledged_transfer"
  | "missing_mandatory_requirement";

export interface SimulationReason {
  code: SimulationRiskReasonCode;
  explanation: string;
  requirement_id?: string;
  handover_id?: string | null;
}

export interface AffectedProcessResult {
  process_id: string;
  process_name: string;
  department_id: string;
  department_name: string;
  responsible_member_id: string;
  responsible_member_name: string;
  assigned_successor_id: string | null;
  assigned_successor_name: string | null;
  at_risk: boolean;
  severity: "critical" | "high" | "safe";
  reasons: SimulationReason[];
  recommended_tasks: Array<{
    title: string;
    requirement_id?: string;
    handover_id?: string | null;
  }>;
}

export interface SimulationRequest {
  departing_member_ids: string[];
  department_id?: string;
}

export interface SimulationResult {
  scope_department_id: string | null;
  departing_member_ids: string[];
  current_operational_readiness: number;
  projected_operational_readiness: number;
  current_knowledge_readiness: number | null;
  projected_knowledge_readiness: number | null;
  survived_acknowledged_count: number;
  affected_processes: AffectedProcessResult[];
  missing_knowledge_dependencies: KnowledgeRequirementView[];
  unassigned_responsibilities: Array<{
    process_id: string;
    process_name: string;
    departing_member_name: string;
  }>;
  unacknowledged_transfers: Array<{
    requirement_id: string;
    title: string;
    handover_id: string | null;
  }>;
  recommended_corrective_actions: RecommendedAction[];
}

export interface SimulatorContextResponse {
  organisation_id: string;
  organisation_name: string;
  departments: Department[];
  members: Omit<SuccessionMember, "email" | "cognito_sub" | "organisation_id">[];
  processes: OperationalProcess[];
}

/** Optional forward-compatible handover field for requirement linkage. */
export type HandoverWithRequirements = Handover & {
  requirement_ids?: string[];
};

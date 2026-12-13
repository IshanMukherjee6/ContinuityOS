import type {
  HandoverSummaryInput,
  KnowledgeRequirementView,
  RecommendedAction,
} from "../knowledge-debt/types";

export interface SimulatorDepartment {
  department_id: string;
  name: string;
  description: string;
}

export interface SimulatorMember {
  member_id: string;
  organisation_id?: string;
  name: string;
  email?: string;
  role_title: string;
  designation: "outgoing" | "incoming" | "coordinator";
  department_id: string;
  cognito_sub?: string | null;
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

export interface SimulatorContextResponse {
  organisation_id: string;
  organisation_name: string;
  departments: SimulatorDepartment[];
  members: SimulatorMember[];
  processes: OperationalProcess[];
}

export interface SimulationRequest {
  departing_member_ids: string[];
  department_id?: string;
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

export type { HandoverSummaryInput };

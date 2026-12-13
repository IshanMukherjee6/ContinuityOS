export type RiskLevel =
  | "critical"
  | "high"
  | "moderate"
  | "ready"
  | "not_configured";

export type RequirementLifecycleStatus =
  | "Missing"
  | "Draft"
  | "Shared"
  | "Acknowledged"
  | "Archived";

export interface KnowledgeRequirementView {
  requirement_id: string;
  department_id: string;
  department_name: string;
  title: string;
  description: string;
  weight: number;
  critical: boolean;
  handover_id: string | null;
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

export interface HandoverSummaryInput {
  handover_id: string;
  status: string;
  acknowledged_at?: string | null;
  requirement_ids?: string[];
}

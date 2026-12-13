import type {
  AffectedProcessResult,
  Department,
  HandoverWithRequirements,
  KnowledgeRequirement,
  KnowledgeRequirementView,
  OperationalProcess,
  RecommendedAction,
  SimulationReason,
  SimulationResult,
  SuccessionMember,
} from "../succession/types";
import {
  calculateReadinessReport,
  resolveRequirementViews,
} from "./knowledgeDebt";

export interface RunSimulationInput {
  organisationId: string;
  organisationName: string;
  departments: Department[];
  members: SuccessionMember[];
  requirements: KnowledgeRequirement[];
  processes: OperationalProcess[];
  handovers: HandoverWithRequirements[];
  departingMemberIds: string[];
  departmentId?: string;
}

export function runGraduationSimulation(
  input: RunSimulationInput
): SimulationResult {
  const departingSet = new Set(input.departingMemberIds);
  const memberMap = new Map(input.members.map((m) => [m.member_id, m]));
  const deptMap = new Map(
    input.departments.map((d) => [d.department_id, d.name])
  );

  const scopedDepartments = input.departmentId
    ? input.departments.filter((d) => d.department_id === input.departmentId)
    : input.departments;

  const scopedRequirements = input.departmentId
    ? input.requirements.filter((r) => r.department_id === input.departmentId)
    : input.requirements;

  const scopedProcesses = input.departmentId
    ? input.processes.filter((p) => p.department_id === input.departmentId)
    : input.processes;

  const readinessReport = calculateReadinessReport({
    organisationId: input.organisationId,
    organisationName: input.organisationName,
    departments: scopedDepartments,
    requirements: scopedRequirements,
    handovers: input.handovers,
  });

  const requirementViews = resolveRequirementViews({
    departments: scopedDepartments,
    requirements: scopedRequirements,
    handovers: input.handovers,
  });
  const reqViewMap = new Map(
    requirementViews.map((rv) => [rv.requirement_id, rv])
  );

  // Acknowledged institutional knowledge survives the original author's departure.
  const survivedAcknowledgedCount = requirementViews.filter(
    (rv) => rv.acknowledged
  ).length;

  const affectedProcesses: AffectedProcessResult[] = [];
  const missingDependencyMap = new Map<string, KnowledgeRequirementView>();
  const unassignedResponsibilities: SimulationResult["unassigned_responsibilities"] = [];
  const unacknowledgedTransferMap = new Map<
    string,
    { requirement_id: string; title: string; handover_id: string | null }
  >();
  const correctiveActionMap = new Map<string, RecommendedAction>();

  let currentlyHealthy = 0;
  let postDepartureHealthy = 0;

  for (const proc of scopedProcesses) {
    const owner = memberMap.get(proc.responsible_member_id);
    const successor = proc.assigned_successor_id
      ? memberMap.get(proc.assigned_successor_id)
      : undefined;
    const deptName = deptMap.get(proc.department_id) ?? proc.department_id;

    const ownerDeparting = departingSet.has(proc.responsible_member_id);
    const successorDeparting =
      proc.assigned_successor_id !== null &&
      departingSet.has(proc.assigned_successor_id);

    const reasons: SimulationReason[] = [];
    const tasks: AffectedProcessResult["recommended_tasks"] = [];
    let hasPreDepartureMissingMandatory = false;

    if (ownerDeparting && (!proc.assigned_successor_id || successorDeparting)) {
      reasons.push({
        code: "role_unassigned",
        explanation: successorDeparting
          ? `Both ${owner?.name ?? proc.responsible_member_id} and assigned successor ${successor?.name ?? proc.assigned_successor_id} are departing, leaving "${proc.name}" unassigned.`
          : `${owner?.name ?? proc.responsible_member_id} is departing and no successor is assigned to "${proc.name}".`,
      });
      unassignedResponsibilities.push({
        process_id: proc.process_id,
        process_name: proc.name,
        departing_member_name: owner?.name ?? proc.responsible_member_id,
      });
      tasks.push({
        title: `Assign an active successor for "${proc.name}"`,
      });
    }

    for (const reqId of proc.required_requirement_ids) {
      const req = reqViewMap.get(reqId);
      if (!req) {
        hasPreDepartureMissingMandatory = true;
        reasons.push({
          code: "missing_mandatory_requirement",
          requirement_id: reqId,
          explanation: "Unresolved mandatory requirement: " + reqId,
        });
        continue;
      }

      if (req.acknowledged) {
        // Acknowledged knowledge survives leadership departures intact.
        continue;
      }

      missingDependencyMap.set(req.requirement_id, req);

      if (req.status === "Missing") {
        hasPreDepartureMissingMandatory = true;
        reasons.push({
          code: "missing_mandatory_requirement",
          explanation: `Mandatory knowledge "${req.title}" (${req.weight} pts) is missing.`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
        if (ownerDeparting) {
          reasons.push({
            code: "sole_owner_untransferred",
            explanation: `${owner?.name ?? proc.responsible_member_id} is leaving before "${req.title}" has been documented or transferred.`,
            requirement_id: req.requirement_id,
            handover_id: req.resolved_handover_id,
          });
        }
        tasks.push({
          title: `Document & transfer "${req.title}"`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
        correctiveActionMap.set(`fix-${req.requirement_id}`, {
          action_id: `sim-fix-${req.requirement_id}`,
          priority: req.critical ? "critical" : "high",
          title: `Create handover for "${req.title}"`,
          description: `Required by "${proc.name}" in ${deptName}.`,
          department_id: proc.department_id,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
      } else if (req.status === "Draft" || req.status === "Archived") {
        reasons.push({
          code: ownerDeparting
            ? "sole_owner_untransferred"
            : "missing_mandatory_requirement",
          explanation: ownerDeparting
            ? `"${req.title}" is only "${req.status}" and has not been transferred to a successor before ${owner?.name ?? proc.responsible_member_id} leaves.`
            : `"${req.title}" is currently "${req.status}" and has not been transferred.`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
        tasks.push({
          title: `Share "${req.title}" handover with successor`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
        correctiveActionMap.set(`share-${req.requirement_id}`, {
          action_id: `sim-share-${req.requirement_id}`,
          priority: req.critical ? "critical" : "high",
          title: `Share "${req.title}" with successor`,
          description: `Currently "${req.status}" for "${proc.name}".`,
          department_id: proc.department_id,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
      } else if (req.status === "Shared") {
        unacknowledgedTransferMap.set(req.requirement_id, {
          requirement_id: req.requirement_id,
          title: req.title,
          handover_id: req.resolved_handover_id,
        });
        reasons.push({
          code: "unacknowledged_transfer",
          explanation: `"${req.title}" has been shared but not yet acknowledged by the successor.`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
        tasks.push({
          title: `Acknowledge "${req.title}" receipt`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
        correctiveActionMap.set(`ack-${req.requirement_id}`, {
          action_id: `sim-ack-${req.requirement_id}`,
          priority: req.critical ? "critical" : "high",
          title: `Complete successor acknowledgement for "${req.title}"`,
          description: `Pending acknowledgement for "${proc.name}".`,
          department_id: proc.department_id,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
      }
    }

    // Coverage before the hypothetical departures cannot depend on the selected owners.
    if (!hasPreDepartureMissingMandatory) currentlyHealthy += 1;

    const atRisk = reasons.length > 0;
    if (!atRisk) {
      postDepartureHealthy += 1;
    }

    const hasCritical = reasons.some(
      (r) =>
        r.code === "role_unassigned" ||
        r.code === "missing_mandatory_requirement" ||
        r.code === "sole_owner_untransferred"
    );

    affectedProcesses.push({
      process_id: proc.process_id,
      process_name: proc.name,
      department_id: proc.department_id,
      department_name: deptName,
      responsible_member_id: proc.responsible_member_id,
      responsible_member_name: owner?.name ?? proc.responsible_member_id,
      assigned_successor_id: proc.assigned_successor_id,
      assigned_successor_name: successor?.name ?? null,
      at_risk: atRisk,
      severity: !atRisk ? "safe" : hasCritical ? "critical" : "high",
      reasons,
      recommended_tasks: tasks,
    });
  }

  const total = scopedProcesses.length;
  const currentOperationalReadiness =
    total === 0 ? 100 : Math.round((currentlyHealthy / total) * 10000) / 100;
  const projectedOperationalReadiness =
    total === 0 ? 100 : Math.round((postDepartureHealthy / total) * 10000) / 100;

  return {
    scope_department_id: input.departmentId ?? null,
    departing_member_ids: Array.from(new Set(input.departingMemberIds)).sort(),
    current_operational_readiness: currentOperationalReadiness,
    projected_operational_readiness: projectedOperationalReadiness,
    current_knowledge_readiness: readinessReport.overall_readiness,
    projected_knowledge_readiness: readinessReport.overall_readiness,
    survived_acknowledged_count: survivedAcknowledgedCount,
    affected_processes: affectedProcesses,
    missing_knowledge_dependencies: Array.from(missingDependencyMap.values()),
    unassigned_responsibilities: unassignedResponsibilities,
    unacknowledged_transfers: Array.from(unacknowledgedTransferMap.values()),
    recommended_corrective_actions: Array.from(correctiveActionMap.values()),
  };
}

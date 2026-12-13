import { buildLocalFixtureReadiness } from "../knowledge-debt/mockData";
import type {
  HandoverSummaryInput,
  KnowledgeRequirementView,
  RecommendedAction,
} from "../knowledge-debt/types";
import type {
  AffectedProcessResult,
  OperationalProcess,
  SimulationReason,
  SimulationRequest,
  SimulationResult,
  SimulatorContextResponse,
  SimulatorDepartment,
  SimulatorMember,
} from "./types";

const FICTIONAL_DEPARTMENTS: SimulatorDepartment[] = [
  {
    department_id: "sponsorship",
    name: "Sponsorship",
    description:
      "Corporate outreach, partnership tiers, negotiation rules, and commitment verification.",
  },
  {
    department_id: "technical-operations",
    name: "Technical Operations",
    description:
      "Exhibition scoring display, demo kit hardware, deployment, and recovery runbooks.",
  },
  {
    department_id: "event-management",
    name: "Event Management",
    description:
      "Campus room approvals, safety procedures, and annual exhibition execution.",
  },
];

const FICTIONAL_MEMBERS: SimulatorMember[] = [
  {
    member_id: "aster-lina",
    organisation_id: "aster-robotics-society",
    name: "Lina Sen",
    email: "lina.sen@asterrobotics.example",
    role_title: "Outgoing Leader & Sponsorship Lead",
    designation: "outgoing",
    department_id: "sponsorship",
    cognito_sub: null,
  },
  {
    member_id: "aster-kai",
    organisation_id: "aster-robotics-society",
    name: "Kai Rao",
    email: "kai.rao@asterrobotics.example",
    role_title: "Incoming Successor",
    designation: "incoming",
    department_id: "sponsorship",
    cognito_sub: null,
  },
  {
    member_id: "aster-noor",
    organisation_id: "aster-robotics-society",
    name: "Noor Vale",
    email: "noor.vale@asterrobotics.example",
    role_title: "Technical Coordinator",
    designation: "coordinator",
    department_id: "technical-operations",
    cognito_sub: null,
  },
];

const FICTIONAL_PROCESSES: OperationalProcess[] = [
  {
    process_id: "proc-secure-sponsorship",
    name: "Secure event sponsorship",
    description:
      "Pitch, negotiate, and verify corporate partnerships for the showcase.",
    department_id: "sponsorship",
    responsible_member_id: "aster-lina",
    assigned_successor_id: "aster-kai",
    required_requirement_ids: [
      "req-spon-outreach",
      "req-spon-negotiation",
      "req-spon-verification",
    ],
  },
  {
    process_id: "proc-scoring-display",
    name: "Operate exhibition scoring display",
    description:
      "Deploy, rehearse, and recover live scoring hardware during exhibitions.",
    department_id: "technical-operations",
    responsible_member_id: "aster-noor",
    assigned_successor_id: "aster-lina",
    required_requirement_ids: [
      "req-tech-scoring-display",
      "req-tech-recovery",
    ],
  },
  {
    process_id: "proc-annual-exhibition",
    name: "Organise annual robotics exhibition",
    description:
      "Obtain campus room approvals, run volunteer stations, and enforce safety.",
    department_id: "event-management",
    responsible_member_id: "aster-lina",
    assigned_successor_id: null,
    required_requirement_ids: [
      "req-evt-approvals",
      "req-evt-exhibition",
      "req-evt-safety",
    ],
  },
];

export function getLocalSimulatorContext(): SimulatorContextResponse {
  return {
    organisation_id: "aster-robotics-society",
    organisation_name: "Aster Robotics Society",
    departments: FICTIONAL_DEPARTMENTS,
    members: FICTIONAL_MEMBERS,
    processes: FICTIONAL_PROCESSES,
  };
}

export function runLocalSimulation(
  request: SimulationRequest,
  handovers?: HandoverSummaryInput[]
): SimulationResult {
  const ctx = getLocalSimulatorContext();
  const { report, requirements } = buildLocalFixtureReadiness(handovers);
  const departingSet = new Set(request.departing_member_ids);
  const memberMap = new Map(ctx.members.map((m) => [m.member_id, m]));
  const deptMap = new Map(
    ctx.departments.map((d) => [d.department_id, d.name])
  );
  const reqMap = new Map(requirements.map((r) => [r.requirement_id, r]));

  const scopedProcs = request.department_id
    ? ctx.processes.filter((p) => p.department_id === request.department_id)
    : ctx.processes;

  const scopedReqs = request.department_id
    ? requirements.filter((r) => r.department_id === request.department_id)
    : requirements;

  const scopedKnowledgeReadiness = request.department_id
    ? report.departments.find(
        (d) => d.department_id === request.department_id
      )?.readiness_score ?? null
    : report.overall_readiness;

  const affectedProcesses: AffectedProcessResult[] = [];
  const missingDeps = new Map<string, KnowledgeRequirementView>();
  const unassigned: SimulationResult["unassigned_responsibilities"] = [];
  const unackedMap = new Map<
    string,
    { requirement_id: string; title: string; handover_id: string | null }
  >();
  const correctiveMap = new Map<string, RecommendedAction>();

  let currentHealthy = 0;
  let postHealthy = 0;

  for (const proc of scopedProcs) {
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
    let hasPreMissing = false;

    if (ownerDeparting && (!proc.assigned_successor_id || successorDeparting)) {
      reasons.push({
        code: "role_unassigned",
        explanation: successorDeparting
          ? `Both ${owner?.name ?? proc.responsible_member_id} and assigned successor ${successor?.name ?? proc.assigned_successor_id} are departing, leaving "${proc.name}" unassigned.`
          : `${owner?.name ?? proc.responsible_member_id} is departing and no successor is assigned to "${proc.name}".`,
      });
      unassigned.push({
        process_id: proc.process_id,
        process_name: proc.name,
        departing_member_name: owner?.name ?? proc.responsible_member_id,
      });
      tasks.push({ title: `Assign an active successor for "${proc.name}"` });
    }

    for (const reqId of proc.required_requirement_ids) {
      const req = reqMap.get(reqId);
      if (!req || req.acknowledged) continue;

      missingDeps.set(req.requirement_id, req);

      if (req.status === "Missing") {
        hasPreMissing = true;
        reasons.push({
          code: "missing_mandatory_requirement",
          explanation: `Mandatory knowledge "${req.title}" (${req.weight} pts) is missing.`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
        if (ownerDeparting) {
          reasons.push({
            code: "sole_owner_untransferred",
            explanation: `${owner?.name ?? proc.responsible_member_id} is leaving before "${req.title}" was documented or transferred.`,
            requirement_id: req.requirement_id,
            handover_id: req.resolved_handover_id,
          });
        }
        tasks.push({
          title: `Document & transfer "${req.title}"`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
        correctiveMap.set(`fix-${req.requirement_id}`, {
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
            ? `"${req.title}" is only "${req.status}" and untransferred before ${owner?.name ?? proc.responsible_member_id} leaves.`
            : `"${req.title}" is currently "${req.status}" and untransferred.`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
        tasks.push({
          title: `Share "${req.title}" handover with successor`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
      } else if (req.status === "Shared") {
        unackedMap.set(req.requirement_id, {
          requirement_id: req.requirement_id,
          title: req.title,
          handover_id: req.resolved_handover_id,
        });
        reasons.push({
          code: "unacknowledged_transfer",
          explanation: `"${req.title}" is shared but not yet acknowledged by the successor.`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
        tasks.push({
          title: `Acknowledge "${req.title}" receipt`,
          requirement_id: req.requirement_id,
          handover_id: req.resolved_handover_id,
        });
      }
    }

    if (!hasPreMissing && (!ownerDeparting || proc.assigned_successor_id)) {
      currentHealthy += 1;
    }

    const atRisk = reasons.length > 0;
    if (!atRisk) postHealthy += 1;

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

  const total = scopedProcs.length;
  return {
    scope_department_id: request.department_id ?? null,
    departing_member_ids: Array.from(new Set(request.departing_member_ids)).sort(),
    current_operational_readiness:
      total === 0 ? 100 : Math.round((currentHealthy / total) * 10000) / 100,
    projected_operational_readiness:
      total === 0 ? 100 : Math.round((postHealthy / total) * 10000) / 100,
    current_knowledge_readiness: scopedKnowledgeReadiness,
    projected_knowledge_readiness: scopedKnowledgeReadiness,
    survived_acknowledged_count: scopedReqs.filter((r) => r.acknowledged).length,
    affected_processes: affectedProcesses,
    missing_knowledge_dependencies: Array.from(missingDeps.values()),
    unassigned_responsibilities: unassigned,
    unacknowledged_transfers: Array.from(unackedMap.values()),
    recommended_corrective_actions: Array.from(correctiveMap.values()),
  };
}

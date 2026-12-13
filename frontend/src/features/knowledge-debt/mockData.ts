import type {
  DepartmentReadiness,
  HandoverSummaryInput,
  KnowledgeRequirementView,
  ReadinessReport,
  RecommendedAction,
  RequirementLifecycleStatus,
  RiskLevel,
} from "./types";

const DEPARTMENTS = [
  { id: "sponsorship", name: "Sponsorship" },
  { id: "technical-operations", name: "Technical Operations" },
  { id: "event-management", name: "Event Management" },
];

const FICTIONAL_REQUIREMENTS = [
  {
    requirement_id: "req-spon-outreach",
    department_id: "sponsorship",
    title: "Sponsor outreach and pitching process",
    description:
      "How partnership tiers are pitched and reviewed with the society treasurer.",
    weight: 30,
    critical: false,
    handover_id: "aster-sponsors",
  },
  {
    requirement_id: "req-spon-negotiation",
    department_id: "sponsorship",
    title: "Sponsorship negotiation strategy and concession boundaries",
    description:
      "Minimum tier commitments, naming rights sign-off rules, and fallback packages.",
    weight: 25,
    critical: true,
    handover_id: null,
  },
  {
    requirement_id: "req-spon-verification",
    department_id: "sponsorship",
    title: "Sponsorship commitment and payment verification",
    description:
      "Verifying signed partner letters and invoice receipt before publishing logos.",
    weight: 25,
    critical: true,
    handover_id: null,
  },
  {
    requirement_id: "req-spon-lessons",
    department_id: "sponsorship",
    title: "Lessons from winter showcase",
    description:
      "Partner feedback favouring guided tours over stage announcements.",
    weight: 20,
    critical: false,
    handover_id: "aster-lessons",
  },
  {
    requirement_id: "req-tech-scoring-display",
    department_id: "technical-operations",
    title: "Scoring display deployment and rehearsal procedure",
    description:
      "Pre-exhibition sample score rehearsal and spare display failover setup.",
    weight: 30,
    critical: true,
    handover_id: "aster-deployment",
  },
  {
    requirement_id: "req-tech-vendors",
    department_id: "technical-operations",
    title: "Vendor coordination for demo kits",
    description:
      "Checking motor and sensor inventory before requesting vendor quotes.",
    weight: 20,
    critical: false,
    handover_id: "aster-vendors",
  },
  {
    requirement_id: "req-tech-architecture",
    department_id: "technical-operations",
    title: "Exhibition hardware and software architecture",
    description:
      "Network layout, power distribution, and controller firmware versions.",
    weight: 25,
    critical: true,
    handover_id: null,
  },
  {
    requirement_id: "req-tech-recovery",
    department_id: "technical-operations",
    title: "Live troubleshooting and recovery playbook",
    description:
      "Emergency steps when telemetry or scoreboard links drop mid-demo.",
    weight: 25,
    critical: true,
    handover_id: null,
  },
  {
    requirement_id: "req-evt-approvals",
    department_id: "event-management",
    title: "Event approval procedures",
    description:
      "Submitting room plan templates with event briefs three weeks ahead.",
    weight: 40,
    critical: true,
    handover_id: "aster-approvals",
  },
  {
    requirement_id: "req-evt-exhibition",
    department_id: "event-management",
    title: "Annual robotics exhibition planning",
    description:
      "Separating the line-following track from visitor queues and volunteer staffing.",
    weight: 35,
    critical: true,
    handover_id: "aster-exhibition",
  },
  {
    requirement_id: "req-evt-safety",
    department_id: "event-management",
    title: "Campus battery and track safety clearance",
    description:
      "LiPo charging station containment and marshal briefing checklist.",
    weight: 25,
    critical: false,
    handover_id: null,
  },
];

const DEFAULT_FIXTURE_HANDOVERS: HandoverSummaryInput[] = [
  { handover_id: "aster-sponsors", status: "Draft", acknowledged_at: null },
  { handover_id: "aster-deployment", status: "Shared", acknowledged_at: null },
  { handover_id: "aster-exhibition", status: "Shared", acknowledged_at: null },
  { handover_id: "aster-vendors", status: "Draft", acknowledged_at: null },
  {
    handover_id: "aster-approvals",
    status: "Acknowledged",
    acknowledged_at: "2026-11-18T10:00:00.000Z",
  },
  {
    handover_id: "aster-lessons",
    status: "Archived",
    acknowledged_at: "2026-11-17T10:00:00.000Z",
  },
];

function classifyRisk(score: number | null): RiskLevel {
  if (score === null) return "not_configured";
  if (score < 40) return "critical";
  if (score < 60) return "high";
  if (score < 80) return "moderate";
  return "ready";
}

function roundTwo(n: number): number {
  return Math.round(n * 100) / 100;
}

const RANK: Record<RequirementLifecycleStatus, number> = {
  Missing: 0,
  Draft: 1,
  Shared: 2,
  Archived: 3,
  Acknowledged: 4,
};

export function buildLocalFixtureReadiness(
  handovers: HandoverSummaryInput[] = DEFAULT_FIXTURE_HANDOVERS
): { report: ReadinessReport; requirements: KnowledgeRequirementView[] } {
  const deptMap = new Map(DEPARTMENTS.map((d) => [d.id, d.name]));
  const byId = new Map(handovers.map((h) => [h.handover_id, h]));

  const reqViews: KnowledgeRequirementView[] = FICTIONAL_REQUIREMENTS.map(
    (req) => {
      const candidates: HandoverSummaryInput[] = [];
      if (req.handover_id && byId.has(req.handover_id)) {
        const linked = byId.get(req.handover_id)!;
        if (!linked.requirement_ids || linked.requirement_ids.includes(req.requirement_id)) candidates.push(linked);
      }
      for (const h of handovers) {
        if (
          h.requirement_ids?.includes(req.requirement_id) &&
          !candidates.some((c) => c.handover_id === h.handover_id)
        ) {
          candidates.push(h);
        }
      }

      let status: RequirementLifecycleStatus = "Missing";
      let acknowledged = false;
      let resolvedId: string | null = null;

      for (const c of candidates) {
        const ack =
          c.status === "Acknowledged" ||
          (c.status === "Archived" && Boolean(c.acknowledged_at));
        const eff: RequirementLifecycleStatus = ack
          ? "Acknowledged"
          : (c.status as RequirementLifecycleStatus);
        if (ack) acknowledged = true;
        if (RANK[eff] >= RANK[status]) {
          status = eff;
          resolvedId = c.handover_id;
        }
      }

      return {
        ...req,
        department_name: deptMap.get(req.department_id) ?? req.department_id,
        status,
        acknowledged,
        resolved_handover_id: resolvedId,
      };
    }
  );

  const departments: DepartmentReadiness[] = DEPARTMENTS.map((d) => {
    const list = reqViews.filter((r) => r.department_id === d.id);
    const total = list.reduce((s, r) => s + r.weight, 0);
    const ackWeight = list
      .filter((r) => r.acknowledged)
      .reduce((s, r) => s + r.weight, 0);
    const readiness = total > 0 ? roundTwo((ackWeight / total) * 100) : null;
    return {
      department_id: d.id,
      department_name: d.name,
      configured: total > 0,
      total_weight: total,
      acknowledged_weight: ackWeight,
      readiness_score: readiness,
      knowledge_debt: readiness !== null ? roundTwo(100 - readiness) : null,
      risk_level: classifyRisk(readiness),
      requirement_count: list.length,
      acknowledged_count: list.filter((r) => r.acknowledged).length,
      missing_critical_count: list.filter(
        (r) => r.critical && !r.acknowledged
      ).length,
    };
  });

  const totalWeight = departments.reduce((s, d) => s + d.total_weight, 0);
  const ackWeight = departments.reduce((s, d) => s + d.acknowledged_weight, 0);
  const overall =
    totalWeight > 0 ? roundTwo((ackWeight / totalWeight) * 100) : null;

  const missingCritical = reqViews
    .filter((r) => r.critical && !r.acknowledged)
    .sort((a, b) => b.weight - a.weight);

  const actions: RecommendedAction[] = missingCritical.map((r) => ({
    action_id: `action-${r.requirement_id}`,
    priority: r.status === "Missing" ? "critical" : "high",
    title:
      r.status === "Missing"
        ? `Document missing critical requirement: ${r.title}`
        : r.status === "Shared"
          ? `Acknowledge transferred requirement: ${r.title}`
          : `Share draft for critical requirement: ${r.title}`,
    description: `${r.department_name} (${r.weight} weight pts) — ${r.status}`,
    department_id: r.department_id,
    requirement_id: r.requirement_id,
    handover_id: r.resolved_handover_id,
  }));

  return {
    report: {
      organisation_id: "aster-robotics-society",
      organisation_name: "Aster Robotics Society",
      configured: totalWeight > 0,
      overall_readiness: overall,
      knowledge_debt: overall !== null ? roundTwo(100 - overall) : null,
      risk_level: classifyRisk(overall),
      total_weight: totalWeight,
      acknowledged_weight: ackWeight,
      formula:
        "Readiness = Sum(acknowledged requirement weights) / Sum(all required weights) × 100; Knowledge Debt = 100 − Readiness",
      departments,
      missing_critical_requirements: missingCritical,
      recommended_next_actions: actions,
      calculated_at: new Date().toISOString(),
    },
    requirements: reqViews,
  };
}

import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateReadinessReport,
  classifyRiskLevel,
} from "../../src/domain/knowledgeDebt";
import {
  ORGANISATION_ID,
  ORGANISATION_NAME,
  SEED_DEPARTMENTS,
  SEED_HANDOVERS,
  SEED_REQUIREMENTS,
} from "../../src/succession/fixtures";

test("Knowledge Debt: classifies all threshold boundaries deterministically", () => {
  assert.equal(classifyRiskLevel(null), "not_configured");
  assert.equal(classifyRiskLevel(0), "critical");
  assert.equal(classifyRiskLevel(39.99), "critical");
  assert.equal(classifyRiskLevel(40), "high");
  assert.equal(classifyRiskLevel(59.99), "high");
  assert.equal(classifyRiskLevel(60), "moderate");
  assert.equal(classifyRiskLevel(79.99), "moderate");
  assert.equal(classifyRiskLevel(80), "ready");
  assert.equal(classifyRiskLevel(100), "ready");
});

test("Knowledge Debt: zero completion produces 0% readiness and 100% Knowledge Debt", () => {
  const report = calculateReadinessReport({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: SEED_DEPARTMENTS,
    requirements: SEED_REQUIREMENTS.map((r) => ({ ...r, handover_id: null })),
    handovers: [],
  });

  assert.equal(report.configured, true);
  assert.equal(report.overall_readiness, 0);
  assert.equal(report.knowledge_debt, 100);
  assert.equal(report.risk_level, "critical");
});

test("Knowledge Debt: full completion produces 100% readiness and 0% Knowledge Debt", () => {
  const ackedHandovers = SEED_REQUIREMENTS.map((r) => ({
    ...SEED_HANDOVERS[0],
    handover_id: `ack-${r.requirement_id}`,
    status: "Acknowledged" as const,
    acknowledged_at: "2026-12-01T10:00:00.000Z",
    requirement_ids: [r.requirement_id],
  }));

  const report = calculateReadinessReport({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: SEED_DEPARTMENTS,
    requirements: SEED_REQUIREMENTS,
    handovers: ackedHandovers,
  });

  assert.equal(report.overall_readiness, 100);
  assert.equal(report.knowledge_debt, 0);
  assert.equal(report.risk_level, "ready");
  assert.equal(report.missing_critical_requirements.length, 0);
});

test("Knowledge Debt: Draft and Shared (unacknowledged) handovers do not count toward readiness", () => {
  const report = calculateReadinessReport({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: SEED_DEPARTMENTS,
    requirements: SEED_REQUIREMENTS,
    handovers: SEED_HANDOVERS,
  });

  const sponsorship = report.departments.find(
    (d) => d.department_id === "sponsorship"
  );
  // Only aster-lessons (Archived AFTER acknowledgement, weight 20) counts; aster-sponsors (Draft, 30) does NOT.
  assert.equal(sponsorship?.readiness_score, 20);
  assert.equal(sponsorship?.knowledge_debt, 80);
  assert.equal(sponsorship?.risk_level, "critical");

  const tech = report.departments.find(
    (d) => d.department_id === "technical-operations"
  );
  // aster-deployment is Shared (unacknowledged) and aster-vendors is Draft -> 0%
  assert.equal(tech?.readiness_score, 0);

  const events = report.departments.find(
    (d) => d.department_id === "event-management"
  );
  // aster-approvals is Acknowledged (weight 40 / 100) -> 40%
  assert.equal(events?.readiness_score, 40);
  assert.equal(events?.risk_level, "high");
});

test("Knowledge Debt: critical missing items surface even when department readiness >= 80%", () => {
  const reqs = [
    {
      requirement_id: "r1",
      department_id: "sponsorship",
      title: "Standard outreach",
      description: "Done",
      weight: 85,
      critical: false,
      handover_id: "h1",
    },
    {
      requirement_id: "r2",
      department_id: "sponsorship",
      title: "Critical negotiation",
      description: "Missing",
      weight: 15,
      critical: true,
      handover_id: null,
    },
  ];

  const report = calculateReadinessReport({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: [SEED_DEPARTMENTS[0]],
    requirements: reqs,
    handovers: [
      {
        ...SEED_HANDOVERS[4],
        handover_id: "h1",
        status: "Acknowledged",
      },
    ],
  });

  assert.equal(report.overall_readiness, 85);
  assert.equal(report.risk_level, "ready");
  assert.equal(report.missing_critical_requirements.length, 1);
  assert.equal(report.missing_critical_requirements[0].requirement_id, "r2");
});

test("Knowledge Debt: duplicate requirements and multiple acknowledgements never inflate score", () => {
  const req = SEED_REQUIREMENTS[0];
  const duplicatedReqs = [req, { ...req }];
  const handovers = [
    {
      ...SEED_HANDOVERS[4],
      handover_id: req.handover_id!,
      status: "Acknowledged" as const,
      requirement_ids: [req.requirement_id],
    },
    {
      ...SEED_HANDOVERS[4],
      handover_id: "extra-handover",
      status: "Acknowledged" as const,
      requirement_ids: [req.requirement_id],
    },
  ];

  const report = calculateReadinessReport({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: [SEED_DEPARTMENTS[0]],
    requirements: duplicatedReqs,
    handovers,
  });

  assert.equal(report.total_weight, req.weight);
  assert.equal(report.acknowledged_weight, req.weight);
  assert.equal(report.overall_readiness, 100);
});

test("Knowledge Debt: zero/invalid weights and empty departments return not_configured", () => {
  const report = calculateReadinessReport({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: [
      {
        department_id: "empty-dept",
        name: "Marketing",
        description: "No requirements yet",
      },
    ],
    requirements: [
      {
        requirement_id: "invalid-zero",
        department_id: "empty-dept",
        title: "Zero weight item",
        description: "Invalid",
        weight: 0,
        critical: false,
        handover_id: null,
      },
      {
        requirement_id: "invalid-neg",
        department_id: "empty-dept",
        title: "Negative weight item",
        description: "Invalid",
        weight: -10,
        critical: false,
        handover_id: null,
      },
    ],
    handovers: [],
  });

  assert.equal(report.configured, false);
  assert.equal(report.overall_readiness, null);
  assert.equal(report.knowledge_debt, null);
  assert.equal(report.risk_level, "not_configured");
  assert.equal(report.departments[0].risk_level, "not_configured");
});

test("Knowledge Debt: acknowledging a linked handover updates readiness recalculation", () => {
  const before = calculateReadinessReport({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: [SEED_DEPARTMENTS[0]],
    requirements: SEED_REQUIREMENTS.filter(
      (r) => r.department_id === "sponsorship"
    ),
    handovers: SEED_HANDOVERS,
  });
  assert.equal(before.overall_readiness, 20);

  const updatedHandovers = SEED_HANDOVERS.map((h) =>
    h.handover_id === "aster-sponsors"
      ? {
          ...h,
          status: "Acknowledged" as const,
          acknowledged_at: "2026-12-13T10:00:00.000Z",
        }
      : h
  );

  const after = calculateReadinessReport({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: [SEED_DEPARTMENTS[0]],
    requirements: SEED_REQUIREMENTS.filter(
      (r) => r.department_id === "sponsorship"
    ),
    handovers: updatedHandovers,
  });
  assert.equal(after.overall_readiness, 50);
  assert.equal(after.knowledge_debt, 50);
});

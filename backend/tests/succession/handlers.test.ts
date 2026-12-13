import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateReadinessReport,
  resolveRequirementViews,
} from "../../src/domain/knowledgeDebt";
import { runGraduationSimulation } from "../../src/domain/graduationSimulator";
import {
  ORGANISATION_ID,
  SEED_HANDOVERS,
  SEED_MEMBERS,
  SEED_REQUIREMENTS,
} from "../../src/succession/fixtures";
import {
  buildSeedDynamoItems,
  InMemorySuccessionDataSource,
  matchAuthorisedMember,
} from "../../src/succession/repository";

test("Succession authz: maps Cognito sub UUIDs and rejects unmapped users with 403", async () => {
  const mappedMembers = SEED_MEMBERS.map((m) =>
    m.member_id === "aster-lina"
      ? { ...m, cognito_sub: "cognito-sub-lina-001" }
      : m
  );

  // Mapped Cognito sub succeeds
  const lina = matchAuthorisedMember(mappedMembers, {
    userId: "cognito-sub-lina-001",
    email: "wrong@example.com",
  });
  assert.equal(lina.member_id, "aster-lina");

  // Unmapped random Cognito sub is rejected (403 FORBIDDEN)
  assert.throws(
    () =>
      matchAuthorisedMember(mappedMembers, {
        userId: "cognito-sub-stranger-999",
        email: "stranger@example.com",
      }),
    (err: { statusCode?: number; code?: string }) =>
      err.statusCode === 403 && err.code === "FORBIDDEN"
  );

  // Once cognito_sub is bound, another user claiming that email with a different sub is rejected
  assert.throws(
    () =>
      matchAuthorisedMember(mappedMembers, {
        userId: "cognito-sub-imposter-777",
        email: "lina.sen@asterrobotics.example",
      }),
    (err: { statusCode?: number }) => err.statusCode === 403
  );

  // Unbound member with verified matching email is accepted
  const kai = matchAuthorisedMember(mappedMembers, {
    userId: "cognito-sub-kai-002",
    email: "kai.rao@asterrobotics.example",
  });
  assert.equal(kai.member_id, "aster-kai");
});

test("Succession repository: InMemorySuccessionDataSource filters, authorizes, and stays immutable", async () => {
  const ds = new InMemorySuccessionDataSource();
  const authed = await ds.authorizeMember({ userId: "aster-lina" });
  assert.equal(authed.member_id, "aster-lina");

  const full = await ds.loadSnapshot();
  assert.equal(full.departments.length, 3);
  assert.equal(full.requirements.length, 11);
  assert.equal(full.processes.length, 3);

  const sponOnly = await ds.loadSnapshot("sponsorship");
  assert.equal(sponOnly.requirements.length, 4);
  assert.equal(sponOnly.processes.length, 1);

  sponOnly.requirements[0].weight = 999;
  const reloaded = await ds.loadSnapshot("sponsorship");
  assert.notEqual(reloaded.requirements[0].weight, 999);
});

test("Succession repository: empty production table returns not_configured without silent fictional fallback", async () => {
  const emptyDs = new InMemorySuccessionDataSource({
    departments: [],
    members: [],
    requirements: [],
    processes: [],
    handovers: [],
  });

  const snap = await emptyDs.loadSnapshot();
  const report = calculateReadinessReport({
    organisationId: snap.organisationId,
    organisationName: snap.organisationName,
    departments: snap.departments,
    requirements: snap.requirements,
    handovers: snap.handovers,
  });

  assert.equal(report.configured, false);
  assert.equal(report.overall_readiness, null);
  assert.equal(report.knowledge_debt, null);
  assert.equal(report.risk_level, "not_configured");
});

test("Succession repository: buildSeedDynamoItems creates idempotent single-table PK/SK items with Cognito sub bindings", () => {
  const items = buildSeedDynamoItems(ORGANISATION_ID, {
    "aster-lina": "sub-lina-prod",
    "aster-kai": "sub-kai-prod",
  });
  const keys = new Set(items.map((i) => `${i.PK}|${i.SK}`));
  assert.equal(keys.size, items.length);

  const linaRow = items.find((i) => i.SK === "MEMBER#aster-lina") as {
    cognito_sub?: string | null;
  };
  assert.equal(linaRow?.cognito_sub, "sub-lina-prod");
});

test("Succession contract parity: full lifecycle via requirement_ids updates Knowledge Debt and Simulator", async () => {
  const ds = new InMemorySuccessionDataSource();
  const snap = await ds.loadSnapshot();

  // Verify ReadinessReport shape keys
  const baseReport = calculateReadinessReport({
    organisationId: snap.organisationId,
    organisationName: snap.organisationName,
    departments: snap.departments,
    requirements: snap.requirements,
    handovers: snap.handovers,
  });
  for (const key of [
    "organisation_id",
    "organisation_name",
    "configured",
    "overall_readiness",
    "knowledge_debt",
    "risk_level",
    "total_weight",
    "acknowledged_weight",
    "formula",
    "departments",
    "missing_critical_requirements",
    "recommended_next_actions",
    "calculated_at",
  ]) {
    assert.ok(key in baseReport, `Missing ReadinessReport key: ${key}`);
  }

  // Simulate creating -> sharing -> acknowledging a new handover for req-spon-negotiation (25 pts)
  const newDraft = {
    ...SEED_HANDOVERS[0],
    handover_id: "new-negotiation-ho",
    status: "Draft" as const,
    shared_at: null,
    acknowledged_at: null,
    requirement_ids: ["req-spon-negotiation"],
  };

  const draftViews = resolveRequirementViews({
    departments: snap.departments,
    requirements: snap.requirements,
    handovers: [...snap.handovers, newDraft],
  });
  const draftNegotiation = draftViews.find(
    (r) => r.requirement_id === "req-spon-negotiation"
  );
  assert.equal(draftNegotiation?.status, "Draft");
  assert.equal(draftNegotiation?.acknowledged, false);

  const sharedViews = resolveRequirementViews({
    departments: snap.departments,
    requirements: snap.requirements,
    handovers: [
      ...snap.handovers,
      { ...newDraft, status: "Shared", shared_at: "2026-12-13T10:30:00.000Z" },
    ],
  });
  assert.equal(
    sharedViews.find((r) => r.requirement_id === "req-spon-negotiation")?.status,
    "Shared"
  );

  const ackedHandover = {
    ...newDraft,
    status: "Acknowledged" as const,
    shared_at: "2026-12-13T10:30:00.000Z",
    acknowledged_at: "2026-12-13T11:00:00.000Z",
    acknowledged_by: "aster-kai",
  };
  const updatedSpon = calculateReadinessReport({
    organisationId: snap.organisationId,
    organisationName: snap.organisationName,
    departments: snap.departments.filter(
      (d) => d.department_id === "sponsorship"
    ),
    requirements: snap.requirements.filter(
      (r) => r.department_id === "sponsorship"
    ),
    handovers: [...snap.handovers, ackedHandover],
  });
  // Previously 20% + req-spon-negotiation (25%) = 45% (Knowledge Debt drops 80% -> 55%)
  assert.equal(updatedSpon.overall_readiness, 45);
  assert.equal(updatedSpon.knowledge_debt, 55);

  const sim = runGraduationSimulation({
    organisationId: snap.organisationId,
    organisationName: snap.organisationName,
    departments: snap.departments,
    members: snap.members,
    requirements: snap.requirements,
    processes: snap.processes,
    handovers: [...snap.handovers, ackedHandover],
    departingMemberIds: ["aster-lina"],
    departmentId: "sponsorship",
  });
  for (const key of [
    "scope_department_id",
    "departing_member_ids",
    "current_operational_readiness",
    "projected_operational_readiness",
    "current_knowledge_readiness",
    "projected_knowledge_readiness",
    "survived_acknowledged_count",
    "affected_processes",
    "missing_knowledge_dependencies",
    "unassigned_responsibilities",
    "unacknowledged_transfers",
    "recommended_corrective_actions",
  ]) {
    assert.ok(key in sim, `Missing SimulationResult key: ${key}`);
  }
  assert.equal(sim.projected_knowledge_readiness, 45);
  assert.ok(
    !sim.missing_knowledge_dependencies.some(
      (d) => d.requirement_id === "req-spon-negotiation"
    )
  );
});

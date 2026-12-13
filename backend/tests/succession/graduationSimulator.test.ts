import assert from "node:assert/strict";
import test from "node:test";
import { runGraduationSimulation } from "../../src/domain/graduationSimulator";
import {
  ORGANISATION_ID,
  ORGANISATION_NAME,
  SEED_DEPARTMENTS,
  SEED_HANDOVERS,
  SEED_MEMBERS,
  SEED_PROCESSES,
  SEED_REQUIREMENTS,
} from "../../src/succession/fixtures";

test("Graduation Simulator: no departing members produces zero role_unassigned risks", () => {
  const result = runGraduationSimulation({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: SEED_DEPARTMENTS,
    members: SEED_MEMBERS,
    requirements: SEED_REQUIREMENTS,
    processes: SEED_PROCESSES,
    handovers: SEED_HANDOVERS,
    departingMemberIds: [],
  });

  assert.equal(result.departing_member_ids.length, 0);
  assert.equal(result.unassigned_responsibilities.length, 0);
});

test("Graduation Simulator: single departing leader flags missing dependencies and unassigned roles", () => {
  const result = runGraduationSimulation({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: SEED_DEPARTMENTS,
    members: SEED_MEMBERS,
    requirements: SEED_REQUIREMENTS,
    processes: SEED_PROCESSES,
    handovers: SEED_HANDOVERS,
    departingMemberIds: ["aster-lina"],
  });

  // proc-annual-exhibition has no assigned successor -> role_unassigned
  const expo = result.affected_processes.find(
    (p) => p.process_id === "proc-annual-exhibition"
  );
  assert.equal(expo?.at_risk, true);
  assert.ok(expo?.reasons.some((r) => r.code === "role_unassigned"));
  assert.ok(expo?.reasons.some((r) => r.code === "unacknowledged_transfer"));

  // Acknowledged items (aster-approvals & aster-lessons) survive departure
  assert.equal(result.survived_acknowledged_count, 2);
  assert.equal(
    result.current_knowledge_readiness,
    result.projected_knowledge_readiness
  );
});

test("Graduation Simulator: multiple departing members catches successor also departing", () => {
  const result = runGraduationSimulation({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: SEED_DEPARTMENTS,
    members: SEED_MEMBERS,
    requirements: SEED_REQUIREMENTS,
    processes: SEED_PROCESSES,
    handovers: SEED_HANDOVERS,
    departingMemberIds: ["aster-noor", "aster-lina"],
  });

  // In proc-scoring-display, Noor is owner and Lina is successor; both departing -> role_unassigned!
  const scoring = result.affected_processes.find(
    (p) => p.process_id === "proc-scoring-display"
  );
  assert.ok(scoring?.reasons.some((r) => r.code === "role_unassigned"));
  assert.equal(result.projected_operational_readiness, 0);
});

test("Graduation Simulator: completed handovers & successor assignment resolve process risk", () => {
  const completedHandovers = SEED_REQUIREMENTS.filter(
    (r) => r.department_id === "sponsorship"
  ).map((r) => ({
    ...SEED_HANDOVERS[4],
    handover_id: `done-${r.requirement_id}`,
    status: "Acknowledged" as const,
    acknowledged_at: "2026-12-12T12:00:00.000Z",
    requirement_ids: [r.requirement_id],
  }));

  const result = runGraduationSimulation({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    departments: SEED_DEPARTMENTS,
    members: SEED_MEMBERS,
    requirements: SEED_REQUIREMENTS,
    processes: SEED_PROCESSES,
    handovers: completedHandovers,
    departingMemberIds: ["aster-lina"],
    departmentId: "sponsorship",
  });

  assert.equal(result.projected_knowledge_readiness, 100);
  assert.equal(result.projected_operational_readiness, 100);
  assert.equal(result.affected_processes[0].at_risk, false);
  assert.equal(result.affected_processes[0].severity, "safe");
});

test("Graduation Simulator: identical inputs yield identical outputs and do not mutate records", () => {
  const snapshot = {
    departments: structuredClone(SEED_DEPARTMENTS),
    members: structuredClone(SEED_MEMBERS),
    requirements: structuredClone(SEED_REQUIREMENTS),
    processes: structuredClone(SEED_PROCESSES),
    handovers: structuredClone(SEED_HANDOVERS),
  };
  const beforeJson = JSON.stringify(snapshot);

  const run1 = runGraduationSimulation({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    ...snapshot,
    departingMemberIds: ["aster-noor", "aster-lina"],
  });
  const run2 = runGraduationSimulation({
    organisationId: ORGANISATION_ID,
    organisationName: ORGANISATION_NAME,
    ...snapshot,
    departingMemberIds: ["aster-lina", "aster-noor"],
  });

  assert.deepEqual(run1, run2);
  assert.equal(JSON.stringify(snapshot), beforeJson);
});

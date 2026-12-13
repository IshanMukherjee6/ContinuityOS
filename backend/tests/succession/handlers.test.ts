import assert from "node:assert/strict";
import test from "node:test";
import { calculateReadinessReport, resolveRequirementViews } from "../../src/domain/knowledgeDebt";
import { runGraduationSimulation } from "../../src/domain/graduationSimulator";
import { SEED_HANDOVERS, SEED_REQUIREMENTS } from "../../src/succession/fixtures";
import {
  buildSeedDynamoItems,
  InMemorySuccessionDataSource,
} from "../../src/succession/repository";

test("Succession repository: InMemorySuccessionDataSource filters by department and preserves immutability", async () => {
  const ds = new InMemorySuccessionDataSource();
  const full = await ds.loadSnapshot();
  assert.equal(full.departments.length, 3);
  assert.equal(full.requirements.length, 11);
  assert.equal(full.processes.length, 3);

  const sponOnly = await ds.loadSnapshot("sponsorship");
  assert.equal(sponOnly.requirements.length, 4);
  assert.equal(sponOnly.processes.length, 1);

  // Mutating returned snapshot must not mutate store
  sponOnly.requirements[0].weight = 999;
  const reloaded = await ds.loadSnapshot("sponsorship");
  assert.notEqual(reloaded.requirements[0].weight, 999);
});

test("Succession repository: buildSeedDynamoItems creates valid single-table PK/SK items", () => {
  const items = buildSeedDynamoItems();
  const keys = new Set(items.map((i) => `${i.PK}|${i.SK}`));
  assert.equal(keys.size, items.length);
  assert.ok(items.some((i) => i.SK.startsWith("DEPT#")));
  assert.ok(items.some((i) => i.SK.startsWith("MEMBER#")));
  assert.ok(items.some((i) => i.SK.startsWith("REQ#")));
  assert.ok(items.some((i) => i.SK.startsWith("PROC#")));
});

test("Succession pipeline: end-to-end readiness, requirements, and simulator via InMemorySuccessionDataSource", async () => {
  const ds = new InMemorySuccessionDataSource();
  const snap = await ds.loadSnapshot();

  const reqViews = resolveRequirementViews({
    departments: snap.departments,
    requirements: snap.requirements,
    handovers: snap.handovers,
  });
  assert.equal(reqViews.length, SEED_REQUIREMENTS.length);

  const report = calculateReadinessReport({
    organisationId: snap.organisationId,
    organisationName: snap.organisationName,
    departments: snap.departments,
    requirements: snap.requirements,
    handovers: snap.handovers,
  });
  assert.equal(report.departments.length, 3);
  assert.ok(report.missing_critical_requirements.length > 0);

  const sim = runGraduationSimulation({
    organisationId: snap.organisationId,
    organisationName: snap.organisationName,
    departments: snap.departments,
    members: snap.members,
    requirements: snap.requirements,
    processes: snap.processes,
    handovers: snap.handovers,
    departingMemberIds: ["aster-lina"],
  });
  assert.equal(sim.affected_processes.length, 3);

  // Verify requirement_ids linkage works even when req.handover_id was originally null
  const customDs = new InMemorySuccessionDataSource({
    handovers: [
      ...SEED_HANDOVERS,
      {
        ...SEED_HANDOVERS[4],
        handover_id: "new-negotiation-ho",
        status: "Acknowledged",
        acknowledged_at: "2026-12-13T11:00:00.000Z",
        requirement_ids: ["req-spon-negotiation"],
      },
    ],
  });
  const updatedSnap = await customDs.loadSnapshot("sponsorship");
  const updatedSpon = calculateReadinessReport({
    organisationId: updatedSnap.organisationId,
    organisationName: updatedSnap.organisationName,
    departments: updatedSnap.departments.filter(
      (d) => d.department_id === "sponsorship"
    ),
    requirements: updatedSnap.requirements,
    handovers: updatedSnap.handovers,
  });
  // Previously 20% + req-spon-negotiation (25%) = 45%
  assert.equal(updatedSpon.overall_readiness, 45);
});

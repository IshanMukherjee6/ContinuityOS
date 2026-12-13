import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalFixtureReadiness } from "../../../frontend/src/features/knowledge-debt/mockData";
import {
  getLocalSimulatorContext,
  runLocalSimulation,
} from "../../../frontend/src/features/graduation-simulator/mockEngine";

test("Frontend Knowledge Debt mockData matches backend deterministic formula", () => {
  const baseline = buildLocalFixtureReadiness();
  assert.equal(baseline.report.overall_readiness, 20);
  assert.equal(baseline.report.knowledge_debt, 80);

  // Simulating acknowledgement of aster-sponsors (30 pts) -> 90 / 300 = 30%
  const afterAck = buildLocalFixtureReadiness([
    {
      handover_id: "aster-sponsors",
      status: "Acknowledged",
      acknowledged_at: "2026-12-13T12:00:00.000Z",
    },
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
  ]);
  assert.equal(afterAck.report.overall_readiness, 30);
  assert.equal(afterAck.report.knowledge_debt, 70);
});

test("Frontend Graduation Simulator mockEngine detects risks and stays deterministic", () => {
  const ctx = getLocalSimulatorContext();
  assert.equal(ctx.members.length, 3);
  assert.equal(ctx.processes.length, 3);

  const sim1 = runLocalSimulation({ departing_member_ids: ["aster-lina"] });
  const sim2 = runLocalSimulation({ departing_member_ids: ["aster-lina"] });
  assert.deepEqual(sim1, sim2);
  assert.equal(sim1.survived_acknowledged_count, 2);
  assert.equal(sim1.unassigned_responsibilities.length, 1);
});

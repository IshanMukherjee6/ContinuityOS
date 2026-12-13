import { test } from "node:test";
import assert from "node:assert/strict";
import { createDemo } from "../src/mocks/adapter.ts";
import { featureApi, ApiRequestError } from "../src/api/client.ts";
import { editableDraft, mergeApproved, requirementPatch, submitDraft, intelligenceMode, successorIds } from "../src/api/workflow.ts";
import { approvedContent } from "../src/features/exit-interview/approval.ts";
import { uploadAttachment, committed, fileInput, downloadUrl } from "../src/api/attachments.ts";

const req = "req-spon-negotiation";
function workspace() {
  const data = new Map();
  const demo = createDemo({
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  });
  demo.select("aster-lina");
  return demo;
}

test("linked draft survives edits and sharing, acknowledgement refreshes weighted readiness and the same scenario", async () => {
  const { intelligence, api, select } = workspace();
  const scenario = { departing_member_ids: ["aster-lina"] };
  const before = await intelligence.fetchReadiness();
  const initial = await intelligence.runSimulation(scenario);
  assert.deepEqual([before.acknowledged_weight, before.total_weight, before.knowledge_debt], [60, 300, 80]);
  const list = await intelligence.fetchRequirements("sponsorship");
  const gap = list.find(r => r.requirement_id === req);
  assert.equal(gap.status, "Missing");
  const patch = requirementPatch([req, req], list.map(r => r.requirement_id));
  const draft = await submitDraft(api, null, { title: gap.title, ...patch }, false, () => {});
  const { members } = await intelligence.fetchContext();
  const recipient_user_ids = successorIds(members.find(m => m.name === "Kai Rao").member_id, "aster-lina", members);
  const shared = await submitDraft(api, draft, { context: "Record negotiated terms", recipient_user_ids }, true, () => {});
  assert.deepEqual(shared.requirement_ids, [req]);
  assert.equal((await intelligence.fetchReadiness()).knowledge_debt, 80);
  select("aster-kai");
  const inbox = await api.fetchHandovers("incoming");
  assert.ok(inbox.some(h => h.handover_id === draft.handover_id));
  await api.acknowledgeHandover(draft.handover_id);
  const { handover } = await api.fetchHandoverDetail(draft.handover_id);
  assert.deepEqual(handover.requirement_ids, [req]);
  const after = await intelligence.fetchReadiness();
  assert.deepEqual([after.acknowledged_weight, after.overall_readiness, after.knowledge_debt], [85, 28.33, 71.67]);
  const rerun = await intelligence.runSimulation(scenario);
  assert.equal(initial.missing_knowledge_dependencies.length, 7);
  assert.equal(rerun.missing_knowledge_dependencies.length, 6);
  assert.ok(!rerun.missing_knowledge_dependencies.some(r => r.requirement_id === req));
  assert.equal(initial.unassigned_responsibilities.length, 1);
  assert.deepEqual(rerun.unassigned_responsibilities, initial.unassigned_responsibilities);
  for (const result of [initial, rerun]) {
    assert.equal(result.current_operational_readiness, 0);
    assert.equal(result.projected_operational_readiness, 0);
    assert.equal(result.affected_processes.filter(p => p.at_risk).length, 3);
  }
});

test("PATCH omission, replacement and clear preserve the explicit selection, including reverse-linked fixtures", async () => {
  const { api, intelligence } = workspace();
  const id = "aster-sponsors";
  const valid = (await intelligence.fetchRequirements()).map(r => r.requirement_id);
  assert.deepEqual(requirementPatch(undefined, valid), {});
  assert.throws(() => requirementPatch(["foreign"], valid));
  await api.saveHandoverDraft(id, requirementPatch([req], valid));
  assert.deepEqual((await api.saveHandoverDraft(id, { title: "Edited" })).requirement_ids, [req]);
  await api.saveHandoverDraft(id, requirementPatch([], valid));
  const list = await intelligence.fetchRequirements();
  for (const key of [req, "req-spon-outreach"]) {
    const item = list.find(r => r.requirement_id === key);
    assert.equal(item.status, "Missing");
    assert.equal(item.resolved_handover_id, null);
  }
});

test("successor payload uses public member ID, preserves existing binding and rejects unknown or self", () => {
  const members = [{ member_id: "m1" }, { member_id: "m2" }];
  assert.deepEqual(successorIds("m2", "m1", members), ["m2"]);
  assert.deepEqual(successorIds("previous", "actor", members, "previous"), ["previous"]);
  assert.throws(() => successorIds("m1", "m1", members));
  assert.throws(() => successorIds("external", "actor", members));
});

test("live requests unwrap department results, send exact simulation body and never substitute fixtures on error", async () => {
  assert.equal(intelligenceMode(false).liveMode, true);
  assert.equal(intelligenceMode(true).liveMode, false);
  const calls = [];
  const client = featureApi(async (path, options) => {
    calls.push([path, options]);
    if (path.startsWith("/requirements")) return { requirements: [{ requirement_id: req }] };
    if (path === "/simulator/run") return {};
    throw new ApiRequestError(403, "FORBIDDEN", "No access");
  });
  assert.deepEqual(await client.fetchRequirements("a & b"), [{ requirement_id: req }]);
  assert.equal(calls[0][0], "/requirements?departmentId=a%20%26%20b");
  const scenario = { departing_member_ids: ["m1"] };
  await client.runSimulation(scenario);
  assert.deepEqual(calls[1], ["/simulator/run", { method: "POST", body: JSON.stringify(scenario) }]);
  await assert.rejects(client.fetchReadiness(), { status: 403 });
  await assert.rejects(client.fetchContext(), { status: 403 });
});

test("interview requires a saved owner draft and explicit acceptance for each item and summary", () => {
  assert.equal(editableDraft(null, "actor"), false);
  const draft = { sender_user_id: "actor", status: "Draft" };
  assert.ok(editableDraft(draft, "actor"));
  assert.equal(editableDraft(draft, "reader"), false);
  for (const status of ["Shared", "Acknowledged", "Archived"])
    assert.equal(editableDraft({ ...draft, status }, "actor"), false);
  const suggestions = ["pending", "accepted", "rejected"].map(reviewStatus =>
    ({ id: reviewStatus, title: reviewStatus, content: "note", reviewStatus, requirement_id: req }));
  const approved = approvedContent(suggestions, "summary", false);
  assert.deepEqual(mergeApproved("Manual notes", ["existing"], approved.items, approved.summary), {
    context: "Manual notes\n\naccepted\nnote", links: ["existing", req],
  });
  assert.equal(approvedContent([], "summary", true).summary, "summary");
});

test("interview errors propagate without saving or inventing suggestions", async () => {
  const calls = [];
  const client = featureApi(async (path, options) => {
    calls.push([path, options.method]);
    throw new ApiRequestError(503, "AI_UNAVAILABLE", "Continue manually");
  });
  await assert.rejects(client.submitAiExitInterviewTurn("draft", {}), { code: "AI_UNAVAILABLE" });
  assert.deepEqual(calls, [["/handovers/draft/ai-interview", "POST"]]);
  await assert.rejects(featureApi(async () => ({})).submitAiExitInterviewTurn("draft", {}), /Invalid interview/);
});

const file = new File(["notes"], "notes.txt", { type: "text/plain" });
const pending = { ...fileInput(file), handover_id: "draft", attachment_id: "file", status: "PendingUpload" };
const verified = { ...pending, status: "Committed", s3_version_id: "pinned" };
const signal = new AbortController().signal;
test("upload performs a credential-free raw PUT before authenticated verification and enforces pinned downloads", async () => {
  const steps = [];
  const api = featureApi(async (path, init) => {
    steps.push(init.method + " " + path);
    if (path.endsWith("/verify")) return { attachment: verified };
    assert.deepEqual(JSON.parse(init.body), fileInput(file));
    return { attachment: pending, upload_url: "https://example.invalid/upload" };
  });
  const result = await uploadAttachment(api, "draft", file, signal, () => steps.push("pending"), undefined,
    async (url, init) => {
      steps.push(init.method);
      assert.equal(init.credentials, "omit");
      assert.equal(init.body, file);
      assert.equal(init.redirect, "error");
      assert.deepEqual([...new Headers(init.headers)], [["content-type", "text/plain"]]);
      return { ok: true };
    });
  assert.deepEqual(steps, ["POST /handovers/draft/attachments", "PUT", "pending", "POST /handovers/draft/attachments/file/verify"]);
  assert.equal(committed(pending), false);
  assert.ok(committed(result));
  assert.throws(() => downloadUrl(verified, "https://example.invalid/?versionId=wrong"));
  assert.match(downloadUrl(verified, "https://example.invalid/?versionId=pinned"), /pinned/);
});

test("failed PUT cannot verify, pending verification can retry without another PUT", async () => {
  let attempts = 0;
  const api = {
    createAttachmentUpload: async () => ({ attachment: pending, upload_url: "https://example.invalid/upload" }),
    verifyAttachmentUpload: async () => ({ attachment: ++attempts === 1 ? pending : verified }),
  };
  await assert.rejects(uploadAttachment(api, "draft", file, signal, assert.fail, undefined, async () => ({ ok: false })), /Upload failed/);
  assert.equal(attempts, 0);
  await assert.rejects(uploadAttachment(api, "draft", file, signal, assert.fail, pending, assert.fail), /awaiting verification/);
  assert.ok(committed(await uploadAttachment(api, "draft", file, signal, assert.fail, pending, assert.fail)));
  assert.throws(() => fileInput(new File(["x"], "bad.exe", { type: "text/plain" })));
  assert.throws(() => fileInput({ name: "notes.txt", type: "text/plain", size: 10485761 }));
});

test("rendered workspace protects interview controls, keeps manual entry and hides pending attachments", async () => {
  const { createServer } = await import("vite");
  const { createElement: h } = await import("react");
  const { renderToStaticMarkup: render } = await import("react-dom/server");
  const { MemoryRouter } = await import("react-router-dom");
  const server = await createServer({ configFile: false, envDir: false, envPrefix: "F06C_TEST_ONLY_",
    server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  try {
    const { default: App } = await server.ssrLoadModule("/src/App.tsx");
    const { IdentityContext, DemoContext } = await server.ssrLoadModule("/src/api/workspace.ts");
    const { HandoverFormPage } = await server.ssrLoadModule("/src/pages/HandoverFormPage.tsx");
    const { Attachments } = await server.ssrLoadModule("/src/components/Attachments.tsx");
    const { ExitInterviewPanel } = await server.ssrLoadModule("/src/features/exit-interview/ExitInterviewPanel.tsx");
    const demo = workspace();
    const route = path => render(h(DemoContext.Provider, { value: demo },
      h(MemoryRouter, { initialEntries: [path] }, h(App))));
    assert.match(route("/knowledge-debt"), /Calculating Knowledge Debt/);
    assert.match(route("/simulator"), /Loading Graduation Impact Simulator/);
    const draft = (await demo.api.fetchHandoverDetail("aster-sponsors")).handover;
    const editor = (initialHandover, local = false) => render(h(IdentityContext.Provider, { value: demo.current() },
      h(DemoContext.Provider, { value: local ? demo : undefined }, h(HandoverFormPage, { initialHandover }))));
    assert.match(editor(draft), /Start interview/);
    assert.match(editor(draft, true), /unavailable in the local demo/);
    assert.match(editor(draft, true), /Current situation/);
    assert.doesNotMatch(editor(null), /Start interview/);
    assert.doesNotMatch(editor({ ...draft, status: "Shared" }), /Start interview/);
    assert.doesNotMatch(editor({ ...draft, sender_user_id: "aster-noor" }), /Start interview/);
    const panel = render(h(ExitInterviewPanel, { category: draft.category, requirements: [] }));
    assert.match(panel, /draft suggestions only/);
    assert.match(panel, /Submit Answer/);
    const files = editable => render(h(Attachments, { files: [pending, verified], editable }));
    assert.match(files(true), /Upload and verify/);
    assert.doesNotMatch(files(false), /Upload and verify/);
    assert.equal(files(false).match(/Download /g)?.length, 1);
  } finally {
    await server.close();
  }
});

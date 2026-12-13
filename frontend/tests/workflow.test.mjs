import { test } from "node:test";
import assert from "node:assert/strict";
import { createDemo, sessionKey, recordsKey } from "../src/mocks/adapter.ts";
import { submitDraft } from "../src/api/workflow.ts";

const leader = "aster-lina", successor = "aster-kai", other = "aster-noor";
const valid = { title: "Track setup", context: "Use the hall layout.", recipient_user_ids: [successor] };

function setup() {
  const data = new Map();
  const store = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  const demo = createDemo(store);
  demo.select(leader);
  return { ...demo, data, reload: () => createDemo(store) };
}

test("empty draft creation, partial edit, stale version rejection and reload", async () => {
  const { api, reload } = setup();
  const draft = await api.saveHandoverDraft(null, {});
  assert.equal(draft.status, "Draft");
  assert.equal(draft.sender_user_id, leader);
  const edited = await api.saveHandoverDraft(draft.handover_id, { ...valid, expectedUpdatedAt: draft.updated_at });
  assert.notEqual(edited.updated_at, draft.updated_at);
  await assert.rejects(api.saveHandoverDraft(draft.handover_id, { expectedUpdatedAt: draft.updated_at }), /changed/);
  const next = reload();
  assert.equal(next.current().id, leader);
  const detail = await next.api.fetchHandoverDetail(draft.handover_id);
  assert.deepEqual(detail.handover, edited);
  assert.deepEqual(detail.activity.map(e => e.event_type), ["created", "updated"]);
});

test("invalid recipient, sole sender, empty title and missing context are rejected", async () => {
  const { api } = setup();
  const { handover_id: id } = await api.saveHandoverDraft(null, valid);
  for (const ids of [[], [leader], ["unknown"]]) await assert.rejects(api.shareHandover(id, ids));
  await api.saveHandoverDraft(id, { title: "  " });
  await assert.rejects(api.shareHandover(id, [successor]), /title/);
  await api.saveHandoverDraft(id, { title: valid.title, context: " " });
  await assert.rejects(api.shareHandover(id, [successor]), /context/);
  await api.saveHandoverDraft(id, { pending_tasks: [{ id: "one", title: "Check track", description: "", status: "Pending", due_date: null }] });
  assert.equal((await api.shareHandover(id, [successor])).status, "Shared");
});

test("form submission retains ID, latest version and content across failed share retries", async () => {
  const { api } = setup();
  const count = (await api.fetchHandovers("outgoing")).length;
  let saved = null;
  const remember = h => { saved = h; };
  const attempt = input => submitDraft(api, saved, input, true, remember);
  await assert.rejects(attempt({ ...valid, title: "" }), /Draft saved/);
  const first = saved;
  assert.equal(first.context, valid.context);
  await assert.rejects(attempt({ ...valid, recipient_user_ids: [] }), /recipient/);
  assert.equal(first.handover_id, saved.handover_id);
  assert.notEqual(first.updated_at, saved.updated_at);
  const shared = await attempt(valid);
  assert.equal(shared.handover_id, first.handover_id);
  assert.equal(shared.status, "Shared");
  assert.equal((await api.fetchHandovers("outgoing")).length, count + 1);
});

test("session isolation, private drafts, unrelated identities and signed-out access", async () => {
  const { api, select, data, reload } = setup();
  data.set("handover_vault_access_token", "fictional-sentinel");
  const { handover_id: id } = await api.saveHandoverDraft(null, valid);
  select(successor);
  assert.ok(!(await api.fetchHandovers("incoming")).some(h => h.handover_id === id));
  await assert.rejects(api.fetchHandoverDetail(id));
  await assert.rejects(api.acknowledgeHandover(id));
  select(leader);
  await api.shareHandover(id, [successor]);
  await assert.rejects(api.acknowledgeHandover(id));
  select(other);
  await assert.rejects(api.fetchHandoverDetail(id));
  await assert.rejects(api.acknowledgeHandover(id));
  await assert.rejects(api.saveHandoverDraft(id, {title: "No"}));
  select(null);
  assert.equal(reload().current(), undefined);
  assert.equal(data.get("handover_vault_access_token"), "fictional-sentinel");
  await assert.rejects(api.fetchHandovers("outgoing"));
  await assert.rejects(api.fetchHandoverDetail(id));
  await assert.rejects(api.saveHandoverDraft(null, {}));
  assert.throws(() => select("unknown"));
});

test("recipient inbox, idempotent sharing and acknowledgement, sender view and activity", async () => {
  const { api, select, reload } = setup();
  const { handover_id: id } = await api.saveHandoverDraft(null, valid);
  const shared = await api.shareHandover(id, [successor]);
  assert.deepEqual(await api.shareHandover(id, [successor]), shared);
  select(successor);
  assert.deepEqual((await api.fetchHandovers("incoming")).find(h => h.handover_id === id), shared);
  await assert.rejects(api.shareHandover(id, [other]));
  await assert.rejects(api.saveHandoverDraft(id, {}));
  const ack = await api.acknowledgeHandover(id);
  assert.equal(ack.status, "Acknowledged");
  assert.equal(ack.acknowledged_by, successor);
  assert.ok(ack.acknowledged_at);
  assert.deepEqual(await reload().api.acknowledgeHandover(id), ack);
  select(leader);
  const detail = await reload().api.fetchHandoverDetail(id);
  assert.deepEqual(detail.handover, ack);
  assert.deepEqual(detail.activity.map(e => [e.event_type, e.actor_user_id]),
    [["created", leader], ["shared", leader], ["acknowledged", successor]]);
  assert.deepEqual((await api.fetchHandovers("outgoing")).find(h => h.handover_id === id), ack);
});

test("invalid storage fails closed, explicit reset restores exactly six stable records", async () => {
  const { api, select, reset, data, reload } = setup();
  data.set(sessionKey, "invalid");
  await assert.rejects(api.fetchHandovers("incoming"));
  select(leader);
  const seeds = await api.fetchHandovers("outgoing");
  for (const invalid of ["{", "{}", "[null]", "[{}]", "[]"]) {
    data.set(recordsKey, invalid);
    await assert.rejects(api.fetchHandovers("incoming"), /Reset demo data/);
    assert.equal(data.get(recordsKey), invalid);
  }
  reset();
  assert.deepEqual(await reload().api.fetchHandovers("outgoing"), seeds);
  assert.equal(JSON.parse(data.get(recordsKey)).length, 6);
});

test("production build excludes demo adapter and identities even with explicit opt-in", async () => {
  process.env.VITE_USE_MOCKS = "true";
  try {
    const { build } = await import("vite");
    const result = await build({ logLevel: "error", build: { write: false } });
    const chunks = [result].flat().flatMap(r => r.output).filter(o => o.type === "chunk");
    assert.ok(chunks.length);
    for (const chunk of chunks) {
      assert.ok(!Object.keys(chunk.modules).some(path => path.replaceAll("\\", "/").includes("/src/mocks/")));
      assert.doesNotMatch(chunk.code, /aster-lina|Aster Robotics Society|continuityos\.demo\.v1|Public Demonstration/);
    }
  } finally {
    delete process.env.VITE_USE_MOCKS;
  }
});

test("public-demo bundles the local workspace and disclosure without live settings", async () => {
  const { build } = await import("vite");
  const settings = {
    VITE_USE_MOCKS: "false",
    VITE_API_BASE_URL: "https://live-config-test.invalid",
    VITE_COGNITO_USER_POOL_ID: "us-east-1_liveConfigTest",
    VITE_COGNITO_CLIENT_ID: "liveConfigTestClient",
  };
  const previous = { ...process.env };
  try {
    Object.assign(process.env, settings);
    const result = await build({ mode: "public-demo", logLevel: "error", build: { write: false } });
    const output = [result].flat().flatMap(r => r.output);
    const code = output.filter(o => o.type === "chunk").map(o => o.code).join("\n");
    for (const marker of ["aster-lina", "aster-kai", "aster-noor", recordsKey, "Public Demonstration"]) {
      assert.ok(code.includes(marker), marker);
    }
    assert.doesNotMatch(code, /live-config-test|liveConfigTest/);
    assert.ok(!output.some(o => o.type === "chunk" &&
      Object.keys(o.modules).some(path => path.replaceAll("\\", "/").endsWith("/src/auth/amplify.ts"))));
    assert.match(output.find(o => o.fileName === "index.html").source, /src="\.\/assets\//);
  } finally {
    for (const key of Object.keys(settings)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

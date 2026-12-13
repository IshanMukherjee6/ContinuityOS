import { randomUUID } from "node:crypto";
import test, { beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { S3Client } from "@aws-sdk/client-s3";
import { buildSeedDynamoItems } from "../src/succession/repository";
import { ORGANISATION_ID as org, SEED_PROCESSES } from "../src/succession/fixtures";
import { seedSuccessionData } from "../src/succession/dynamoRepository";
import { getAuthenticatedUser } from "../src/lib/auth";
import { runGraduationSimulation } from "../src/domain/graduationSimulator";
import { parseAndValidateInterviewOutput, invokeSummaryModel, validateInterviewRequest } from "../src/lib/ai";

Object.assign(process.env, {
  // Process-local random signing material. No provider lookup or outbound request.
  AWS_ACCESS_KEY_ID: randomUUID(), AWS_SECRET_ACCESS_KEY: randomUUID(),
  AWS_SESSION_TOKEN: randomUUID(), AWS_REGION: "xx-test-1", ATTACHMENTS_BUCKET: "offline-test-bucket",
  SUCCESSION_TABLE: "succession", HANDOVERS_TABLE: "handovers",
  ACTIVITY_TABLE: "activity", ATTACHMENTS_TABLE: "attachments",
});
const { createHandoverHandler: create } = require("../src/handlers/createHandover");
const { updateHandoverHandler: patch } = require("../src/handlers/updateHandover");
const { getHandoverHandler: detail } = require("../src/handlers/getHandover");
const { shareHandoverHandler: share } = require("../src/handlers/shareHandover");
const { acknowledgeHandoverHandler: ack } = require("../src/handlers/acknowledgeHandover");
const { archiveHandoverHandler: archive } = require("../src/handlers/archiveHandover");
const { getReadinessHandler: readiness } = require("../src/handlers/getReadiness");
const { getRequirementsHandler: requirements } = require("../src/handlers/getRequirements");
const { getSimulatorContextHandler: context } = require("../src/handlers/getSimulatorContext");
const { runGraduationSimulationHandler: simulate } = require("../src/handlers/runGraduationSimulation");
const { createAttachmentUploadHandler: upload, verifyAttachmentUploadHandler: verify, getAttachmentDownloadHandler: download } = require("../src/handlers/attachments");
const { aiExitInterviewHandler: interview } = require("../src/handlers/aiExitInterview");
const { generateAiSummaryHandler: summary } = require("../src/handlers/generateAiSummary");

const subjects = { "aster-lina": "owner", "aster-kai": "recipient", "aster-noor": "other" };
const records = buildSeedDynamoItems(org, subjects);
const req = "req-spon-negotiation";
const draft = { title: "Sponsorship", context: "Record terms", requirement_ids: [req, req] };
let row: any, attachment: any, head: any, actions: string[], orgQueries: number, modelCalls: number;
const original = [DynamoDBDocumentClient.prototype.send, S3Client.prototype.send, BedrockRuntimeClient.prototype.send];
after(() => {
  [DynamoDBDocumentClient.prototype.send, S3Client.prototype.send, BedrockRuntimeClient.prototype.send] = original as any;
});

beforeEach(() => {
  row = undefined;
  attachment = undefined;
  actions = [];
  orgQueries = modelCalls = 0;
  delete process.env.BEDROCK_MODEL_ID;
  BedrockRuntimeClient.prototype.send = (async () => { modelCalls++; throw Error("Unexpected model call"); }) as any;
  S3Client.prototype.send = (async () => head) as any;
  DynamoDBDocumentClient.prototype.send = (async (cmd: any) => {
    const input = cmd.input;
    const values = input.ExpressionAttributeValues;
    switch (cmd.constructor.name) {
      case "QueryCommand": {
        const page2 = Boolean(input.ExclusiveStartKey);
        if (input.TableName === "succession") {
          assert.equal(values[":pk"], "ORG#" + org);
          const items = records.filter(i => i.SK.startsWith(values[":prefix"] ?? ""));
          return page2 ? { Items: items.slice(1) } : { Items: items.slice(0, 1), LastEvaluatedKey: { SK: "next" } };
        }
        if (input.IndexName === "OrganisationIndex") {
          orgQueries++;
          assert.equal(values[":org"], org);
          const foreign = { organisation_id: "other", status: "Acknowledged", requirement_ids: [req] };
          return page2 ? { Items: row ? [row] : [] } : { Items: [foreign], LastEvaluatedKey: { handover_id: "next" } };
        }
        return { Items: [] };
      }
      case "GetCommand":
        if (input.TableName === "handovers") return { Item: structuredClone(row) };
        if (input.Key.handover_id !== attachment?.handover_id ||
            input.Key.attachment_id !== attachment?.attachment_id) return {};
        return { Item: structuredClone(attachment) };
      case "PutCommand":
        if (input.TableName === "handovers") row = structuredClone(input.Item);
        else if (input.TableName === "attachments") attachment = structuredClone(input.Item);
        else actions.push(input.Item.event_type);
        return {};
      case "UpdateCommand":
        assert.equal(values[":status"], row.status);
        assert.equal(values[":expected_updated_at"], row.updated_at);
        for (const part of input.UpdateExpression.slice(4).split(", ")) {
          const [key, value] = part.split(" = ");
          row[input.ExpressionAttributeNames[key]] = values[value];
        }
        return { Attributes: structuredClone(row) };
      case "TransactWriteCommand": {
        const [{ ConditionCheck }, { Update }, { Put }] = input.TransactItems;
        assert.equal(ConditionCheck.ExpressionAttributeValues[":owner"], row.sender_user_id);
        assert.match(Update.ConditionExpression, /:pending/);
        if (attachment.status !== "PendingUpload") throw Object.assign(Error(), { name: "TransactionCanceledException" });
        attachment.status = "Committed";
        attachment.s3_version_id = Update.ExpressionAttributeValues[":version"];
        actions.push(Put.Item.event_type);
        return {};
      }
      default: throw Error("Unexpected AWS call");
    }
  }) as any;
});

function event(sub: string, body?: object) {
  return {
    requestContext: { authorizer: { jwt: { claims: { sub, token_use: "access" } } } },
    pathParameters: { handoverId: row?.handover_id, attachmentId: attachment?.attachment_id ?? "file" },
    body: JSON.stringify(body),
  };
}

async function call(handler: Function, code = 200, body?: object, sub = "owner") {
  const res = await handler(event(sub, body));
  assert.equal(res.statusCode, code, handler.name);
  return JSON.parse(res.body);
}

test("access claims reject empty or missing sub, ID tokens and missing token_use", () => {
  for (const claims of [{}, { sub: " " , token_use: "access" }, { sub: "owner" }, { sub: "owner", token_use: "id" }]) {
    assert.throws(() => getAuthenticatedUser({ requestContext: { authorizer: { jwt: { claims } } } } as any), { statusCode: 401 });
  }
});

test("organisation membership, context redaction and isolation with paginated reads", async () => {
  for (const sub of ["aster-lina", "unmapped"]) {
    await call(create, 403, draft, sub);
    await call(readiness, 403, {}, sub);
  }
  const result = await call(context);
  assert.equal(result.members.length, 3);
  assert.doesNotMatch(JSON.stringify(result), /cognito_sub|email|"PK"|"SK"|entity_type/);
  assert.equal(orgQueries, 0);
  await call(create, 201, { ...draft, organisation_id: "other", sender_user_id: "other" });
  assert.equal(row.organisation_id, org);
  assert.equal(row.sender_user_id, "owner");
  row.organisation_id = "other";
  await call(detail, 404);
  assert.equal((await call(readiness)).acknowledged_weight, 0);
  assert.equal(orgQueries, 2);
});

test("create, retrieve, omit, clear, replace and reject invalid links through DynamoDB commands", async () => {
  for (const invalid of ["id", ["bad id"], ["unknown"], [1], ["a".repeat(129)], Array(51).fill(req)]) {
    await call(create, 400, { requirement_ids: invalid });
  }
  await call(create, 201, draft);
  assert.deepEqual((await call(detail)).handover.requirement_ids, [req]);
  await call(patch, 200, { title: "Changed", status: "Acknowledged", acknowledged_at: "fake" });
  assert.equal(row.status, "Draft");
  assert.equal(row.acknowledged_at, null);
  assert.deepEqual(row.requirement_ids, [req]);
  await call(patch, 200, { requirement_ids: [] });
  assert.deepEqual(row.requirement_ids, []);
  await call(patch, 200, { requirement_ids: ["req-tech-recovery"] });
  await call(patch, 400, { requirement_ids: ["unrelated"] });
  assert.deepEqual(row.requirement_ids, ["req-tech-recovery"]);
});

test("linked knowledge counts only after acknowledgement, survives archive and preserves independent risks", async () => {
  const scenario = { departing_member_ids: ["aster-lina"] };
  const before = await call(readiness);
  const missing = (await call(requirements)).requirements.find((r: any) => r.requirement_id === req);
  assert.equal(missing.status, "Missing");
  const initial = await call(simulate, 200, scenario);
  await call(create, 201, draft);
  await call(patch, 200, { context: "Document negotiation process" });
  const recipient = { recipient_user_ids: ["aster-kai"] };
  for (const id of ["owner", "unknown", "", 5]) await call(share, 400, { recipient_user_ids: [id] });
  await call(share, 403, recipient, "other");
  await call(share, 200, recipient);
  await call(share, 200, recipient);
  await call(share, 409, { recipient_user_ids: ["other"] });
  await call(patch, 409, { requirement_ids: [] });
  assert.equal((await call(readiness)).knowledge_debt, before.knowledge_debt);
  await call(ack, 403, {}, "other");
  await call(ack, 200, {}, "recipient");
  await call(ack, 200, {}, "recipient");
  assert.deepEqual(actions, ["created", "updated", "shared", "acknowledged"]);
  const after = await call(readiness);
  assert.equal(after.acknowledged_weight, missing.weight);
  assert.ok(after.knowledge_debt < before.knowledge_debt);
  const projected = await call(simulate, 200, scenario);
  assert.equal(projected.missing_knowledge_dependencies.length, initial.missing_knowledge_dependencies.length - 1);
  assert.deepEqual(projected.unassigned_responsibilities, initial.unassigned_responsibilities);
  await call(archive);
  assert.deepEqual(row.requirement_ids, [req]);
  assert.equal((await call(readiness)).knowledge_debt, after.knowledge_debt);
});

test("baseline invariant and unresolved mandatory references surface", () => {
  const input = { organisationId: org, organisationName: "Demo", departments: [], members: [], handovers: [], requirements: [],
    processes: [{ ...SEED_PROCESSES[2], required_requirement_ids: [] }], departingMemberIds: [] as string[] };
  const before = runGraduationSimulation(input);
  const after = runGraduationSimulation({ ...input, departingMemberIds: ["aster-lina"] });
  assert.equal(before.current_operational_readiness, after.current_operational_readiness);
  assert.ok(after.projected_operational_readiness < before.projected_operational_readiness);
  const broken = runGraduationSimulation({ ...input, processes: [SEED_PROCESSES[2]] });
  assert.equal(broken.affected_processes[0].reasons[0].code, "missing_mandatory_requirement");
});

test("verification rejects missing metadata, mismatches, pending downloads and non-owners", async () => {
  await call(create, 201, draft);
  attachment = { handover_id: row.handover_id, attachment_id: "file", status: "PendingUpload",
    size_bytes: 5, content_type: "text/plain", s3_object_key: "file" };
  await call(verify, 403, {}, "other");
  await call(download, 409);
  for (head of [{}, { ContentLength: 5, ContentType: "text/plain" }, { VersionId: "1", ContentLength: 5 },
    { VersionId: "1", ContentType: "text/plain" }, { VersionId: "1", ContentLength: 4, ContentType: "text/plain" },
    { VersionId: "1", ContentLength: 5, ContentType: "image/png" }]) await call(verify, 409);
  assert.equal(attachment.status, "PendingUpload");
});

test("concurrent verification pins one version and creates one activity", async () => {
  await call(create, 201, draft);
  attachment = { handover_id: row.handover_id, attachment_id: "file", status: "PendingUpload", size_bytes: 5, content_type: "text/plain", s3_object_key: "file" };
  head = { VersionId: "first", ContentType: "text/plain", ContentLength: 5 };
  await Promise.all([call(verify), call(verify)]);
  head.VersionId = "second";
  assert.equal((await call(verify)).attachment.s3_version_id, "first");
  assert.deepEqual(actions, ["created", "attachment_added"]);
});

test("disabled AI makes no model calls and enforces draft ownership", async () => {
  await call(create, 201, draft);
  for (const value of [undefined, " ", "disabled"]) {
    if (value !== undefined) process.env.BEDROCK_MODEL_ID = value;
    await call(interview, 503);
    await call(summary, 503);
  }
  await call(interview, 403, {}, "other");
  process.env.BEDROCK_MODEL_ID = "mock";
  await call(interview, 400, { history: [], currentAnswer: "Answer", category: "Demo", requirements: [{ requirement_id: "foreign", label: "X" }] });
  await call(share, 200, { recipient_user_ids: ["recipient"] });
  await call(interview, 403, {}, "recipient");
  await call(interview, 409);
  assert.equal(modelCalls, 0);
});

test("AI limits and source references reject invalid suggestions", async () => {
  process.env.BEDROCK_MODEL_ID = "mock";
  await assert.rejects(invokeSummaryModel("x".repeat(48001)), { statusCode: 400 });
  assert.equal(modelCalls, 0);
  const input = { history: [], category: "Demo", requirements: [], currentAnswer: "a".repeat(4001) };
  assert.throws(() => validateInterviewRequest(input), { statusCode: 400 });
  const item = { title: "Item", content: "Notes", requirement_id: req, source_turn_index: 0 };
  const output = { status: "ready_for_review", nextQuestion: null, summary: "Summary", knowledgeItems: [item], warnings: [], missingRequirements: [] };
  const parse = () => parseAndValidateInterviewOutput(output, new Set([req]), 0);
  assert.deepEqual(parse(), output);
  item.source_turn_index = 1;
  assert.throws(parse, { statusCode: 502 });
  item.source_turn_index = 0;
  item.requirement_id = "foreign";
  assert.throws(parse, { statusCode: 502 });
});

const config = {
  region: "xx-test-1", successionTable: "succession", handoversTable: "handovers",
  cognitoSubs: Object.fromEntries(Object.keys(subjects).map((key, i) =>
    [key, "00000000-0000-4000-8000-00000000000" + i])),
};

test("seed rejects missing deployment settings, missing bindings and duplicate subjects", async () => {
  for (const options of [{ region: "" }, { successionTable: "" }, { handoversTable: "succession" },
    { cognitoSubs: {} }, { cognitoSubs: { ...config.cognitoSubs, "aster-kai": config.cognitoSubs["aster-lina"] } }]) {
    await assert.rejects(seedSuccessionData({ ...config, ...options }), /required|distinct/);
  }
});

test("seed retries preserve records, require explicit samples and reject rebinding", async () => {
  const stored = new Map();
  const bindings = new Map();
  DynamoDBDocumentClient.prototype.send = (async ({ input }: any) => {
    if (input.TransactItems) {
      for (const { Update } of input.TransactItems) {
        assert.match(Update.ConditionExpression, /cognito_sub = :sub/);
        const sub = Update.ExpressionAttributeValues[":sub"];
        const key = Update.Key.SK;
        if (bindings.has(key) && bindings.get(key) !== sub) throw Error("conflict");
        bindings.set(key, sub);
      }
      return {};
    }
    assert.match(input.ConditionExpression, /attribute_not_exists/);
    const key = input.Item.SK ?? input.Item.handover_id;
    if (stored.has(key)) throw Object.assign(Error(), { name: "ConditionalCheckFailedException" });
    stored.set(key, input.Item);
    return {};
  }) as any;
  const initial = await seedSuccessionData(config);
  assert.equal(initial.handoversCreated, 0);
  assert.equal(bindings.size, 3);
  const samples = { ...config, includeSampleHandovers: true };
  assert.equal((await seedSuccessionData(samples)).handoversCreated, 6);
  const retry = await seedSuccessionData(samples);
  assert.equal(retry.handoversSkipped, 6);
  assert.equal(retry.successionCreated, 0);
  for (const item of stored.values()) {
    if (item.SK) continue;
    assert.equal(item.organisation_id, org);
    assert.ok(Object.values(config.cognitoSubs).includes(item.sender_user_id));
    assert.ok(item.recipient_user_ids.every((id: string) => Object.values(config.cognitoSubs).includes(id)));
    assert.ok(item.requirement_ids.every((id: string) => stored.has("REQ#" + id)));
  }
  await assert.rejects(seedSuccessionData({ ...config, cognitoSubs: {
    ...config.cognitoSubs, "aster-lina": "00000000-0000-4000-8000-000000000009",
  } }), /conflict/);
});

test("explicit clears supersede reverse seed links, legacy absent arrays retain them", async () => {
  await call(create, 201, draft);
  row.handover_id = "aster-sponsors";
  const status = async () => (await call(requirements)).requirements.find(
    (r: any) => r.requirement_id === "req-spon-outreach").status;
  delete row.requirement_ids;
  assert.equal(await status(), "Draft");
  await call(patch, 200, { requirement_ids: [] });
  assert.equal(await status(), "Missing");
});

test("offline S3 signing binds PUT metadata and download to the verified version", async () => {
  await call(create, 201, draft);
  const file = { file_name: "plan.txt", content_type: "text/plain", size_bytes: 5 };
  const created = await upload(event("owner", file));
  assert.equal(created.statusCode, 201);
  const signed = new URL(JSON.parse(created.body).upload_url).searchParams;
  assert.equal(signed.get("X-Amz-SignedHeaders"), "content-length;content-type;host");
  assert.equal(attachment.status, "PendingUpload");
  head = { ContentType: "text/plain", ContentLength: 5, VersionId: "verified" };
  await call(verify);
  head.VersionId = "replacement";
  const response = await download(event("owner"));
  assert.equal(response.statusCode, 200);
  const params = new URL(JSON.parse(response.body).download_url).searchParams;
  assert.equal(params.get("versionId"), "verified");
});

test("archiving a never-shared draft does not grant reader access", async () => {
  await call(create, 201, { ...draft, recipient_user_ids: ["recipient"] });
  await call(archive);
  await call(detail, 403, {}, "recipient");
  await call(ack, 409, {}, "recipient");
});

// Adapted from Ishan Mukherjee's 2ba1c7e using the integrated membership and versioned storage fixtures.
test("invalid identities and wrong roles cannot mutate a handover", async () => {
  await call(create, 201, draft);
  const before = structuredClone(row);
  for (const handler of [create, detail, patch, share, ack, archive, upload, verify, download, interview]) {
    await call(handler, 401, {}, "");
  }
  await call(detail, 403, {}, "other");
  await call(patch, 403, { title: "Edit" }, "recipient");
  await call(share, 403, { recipient_user_ids: ["other"] }, "recipient");
  await call(archive, 403, {}, "recipient");
  assert.deepEqual(row, before);
  assert.deepEqual(actions, ["created"]);
  assert.equal(modelCalls, 0);
  await call(share, 200, { recipient_user_ids: ["recipient"] });
  await call(ack, 403);
  await call(patch, 409, { title: "Late edit" });
  assert.equal(row.status, "Shared");
  assert.deepEqual(actions, ["created", "shared"]);
});

test("invalid uploads create no record and a foreign attachment cannot be downloaded", async () => {
  await call(create, 201, draft);
  const file = { file_name: "budget.pdf", content_type: "application/pdf", size_bytes: 512 };
  await call(upload, 400, {});
  await call(upload, 400, { ...file, content_type: "application/octet-stream" });
  await call(upload, 403, file, "other");
  assert.equal(attachment, undefined);
  attachment = { ...file, handover_id: "another", attachment_id: "file", status: "Committed", s3_version_id: "v1" };
  await call(download, 404);
  assert.deepEqual(actions, ["created"]);
});

test("mocked interview returns structured suggestions and handles malformed output and outages without saving", async () => {
  await call(create, 201, draft);
  const before = structuredClone(row);
  process.env.BEDROCK_MODEL_ID = "mock";
  const input = {
    category: "Sponsorship", requirements: [{ requirement_id: req, label: "Terms" }],
    history: [], currentAnswer: "Confirm terms in writing.", finishRequested: false,
  };
  const suggestion = {
    status: "continue", nextQuestion: "Who signs off?", summary: input.currentAnswer,
    knowledgeItems: [{ title: "Terms", requirement_id: req, content: input.currentAnswer, source_turn_index: 0 }],
    missingRequirements: [], warnings: [],
  };
  let text = JSON.stringify(suggestion);
  BedrockRuntimeClient.prototype.send = (async () => {
    modelCalls++;
    if (!text) throw Error("Offline");
    return { body: new TextEncoder().encode(JSON.stringify({ content: [{ text }] })) };
  }) as any;
  await call(interview, 400, { ...input, currentAnswer: " " });
  assert.equal(modelCalls, 0);
  assert.deepEqual(await call(interview, 200, input), suggestion);
  text = "invalid JSON";
  assert.equal((await call(interview, 502, input)).error, "AI_INVALID_OUTPUT");
  text = "";
  assert.equal((await call(interview, 503, input)).error, "AI_UNAVAILABLE");
  assert.equal(modelCalls, 3);
  assert.deepEqual(row, before);
  assert.deepEqual(actions, ["created"]);
});

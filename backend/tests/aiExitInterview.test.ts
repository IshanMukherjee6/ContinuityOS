import test from "node:test";
import assert from "node:assert/strict";
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { aiExitInterviewHandler } from "../src/handlers/aiExitInterview";
import type { Handover } from "../src/types/handover";

function makeEvent(
  sub: string | undefined,
  handoverId: string | undefined,
  body?: unknown
): APIGatewayProxyEventV2 {
  return {
    version: "2.0",
    routeKey: "POST /handovers/{handoverId}/ai-interview",
    rawPath: `/handovers/${handoverId ?? ""}/ai-interview`,
    rawQueryString: "",
    headers: {},
    pathParameters: handoverId ? { handoverId } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
    requestContext: {
      accountId: "123456789012",
      apiId: "api",
      domainName: "example.com",
      domainPrefix: "example",
      http: {
        method: "POST",
        path: `/handovers/${handoverId ?? ""}/ai-interview`,
        protocol: "HTTP/1.1",
        sourceIp: "127.0.0.1",
        userAgent: "test",
      },
      requestId: "req-ai-1",
      routeKey: "POST /handovers/{handoverId}/ai-interview",
      stage: "$default",
      time: "2026-12-13T00:00:00Z",
      timeEpoch: 0,
      ...(sub
        ? {
            authorizer: {
              jwt: {
                claims: { sub, email: `${sub}@example.com` },
                scopes: [],
              },
            },
          }
        : {}),
    } as unknown as APIGatewayProxyEventV2["requestContext"],
    isBase64Encoded: false,
  };
}

function makeHandover(overrides: Partial<Handover> = {}): Handover {
  return {
    handover_id: "h-1",
    workspace_id: "ws-1",
    sender_user_id: "sender-1",
    recipient_user_ids: ["recipient-1"],
    title: "Treasurer Handover",
    role_name: "Treasurer",
    status: "Draft",
    summary_text: "Summary",
    completed_work_notes: "",
    pending_tasks: [],
    blockers: [],
    key_decisions: [],
    important_links: [],
    created_at: "2026-12-13T00:00:00Z",
    updated_at: "2026-12-13T00:00:00Z",
    ...overrides,
  };
}

const validPayload = {
  category: "Finance",
  requirements: [{ requirement_id: "req-1", label: "Budget approval process" }],
  history: [],
  currentAnswer: "We submit the annual budget to the student union portal by March 15.",
  finishRequested: false,
};

test("aiExitInterviewHandler returns structured output on valid Bedrock response", async (t) => {
  const handover = makeHandover({ status: "Draft" });

  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof GetCommand) return { Item: handover };
    return {};
  });

  const bedrockJson = JSON.stringify({
    status: "continue",
    nextQuestion: "Who has final sign-off authority if the treasurer is unavailable?",
    summary: "Annual budget is submitted to the student union portal by March 15.",
    knowledgeItems: [
      {
        title: "Annual Budget Submission",
        requirement_id: "req-1",
        content: "Submit annual budget to student union portal by March 15.",
        source_turn_index: 0,
      },
    ],
    missingRequirements: [],
    warnings: [],
  });

  const encoded = new TextEncoder().encode(JSON.stringify({ content: [{ text: bedrockJson }] }));
  t.mock.method(BedrockRuntimeClient.prototype, "send", async () => ({
    body: Object.assign(encoded, {
      transformToString: () => JSON.stringify({ content: [{ text: bedrockJson }] }),
    }),
  }));

  const res = (await aiExitInterviewHandler(
    makeEvent("sender-1", "h-1", validPayload)
  )) as APIGatewayProxyStructuredResultV2;

  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body ?? "{}");
  assert.equal(body.status, "continue");
  assert.equal(body.knowledgeItems.length, 1);
  assert.equal(body.knowledgeItems[0].requirement_id, "req-1");
});

test("aiExitInterviewHandler rejects empty/missing currentAnswer and missing handoverId", async (t) => {
  const handover = makeHandover({ status: "Draft" });
  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof GetCommand) return { Item: handover };
    return {};
  });

  const missingId = (await aiExitInterviewHandler(
    makeEvent("sender-1", undefined, validPayload)
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(missingId.statusCode, 400);

  const emptyAnswer = (await aiExitInterviewHandler(
    makeEvent("sender-1", "h-1", { ...validPayload, currentAnswer: "   " })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(emptyAnswer.statusCode, 400);
});

test("aiExitInterviewHandler returns 404 for nonexistent handover", async (t) => {
  t.mock.method(DynamoDBDocumentClient.prototype, "send", async () => ({ Item: undefined }));

  const res = (await aiExitInterviewHandler(
    makeEvent("sender-1", "missing-h", validPayload)
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(res.statusCode, 404);
});

test("aiExitInterviewHandler rejects recipient, unrelated user, and non-Draft handover before Bedrock", async (t) => {
  let bedrockCalled = false;
  t.mock.method(BedrockRuntimeClient.prototype, "send", async () => {
    bedrockCalled = true;
    return {};
  });

  const draft = makeHandover({ status: "Draft" });
  t.mock.method(DynamoDBDocumentClient.prototype, "send", async () => ({ Item: draft }));

  const recipientRes = (await aiExitInterviewHandler(
    makeEvent("recipient-1", "h-1", validPayload)
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(recipientRes.statusCode, 403);

  const strangerRes = (await aiExitInterviewHandler(
    makeEvent("stranger-1", "h-1", validPayload)
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(strangerRes.statusCode, 403);

  const shared = makeHandover({ status: "Shared" });
  t.mock.method(DynamoDBDocumentClient.prototype, "send", async () => ({ Item: shared }));

  const sharedRes = (await aiExitInterviewHandler(
    makeEvent("sender-1", "h-1", validPayload)
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(sharedRes.statusCode, 409);
  assert.equal(bedrockCalled, false);
});

test("aiExitInterviewHandler rejects malformed Bedrock output and handles Bedrock outage with 503", async (t) => {
  const handover = makeHandover({ status: "Draft" });
  t.mock.method(DynamoDBDocumentClient.prototype, "send", async () => ({ Item: handover }));

  // Malformed JSON from Bedrock
  const badEncoded = new TextEncoder().encode(JSON.stringify({ content: [{ text: "not valid json" }] }));
  t.mock.method(BedrockRuntimeClient.prototype, "send", async () => ({
    body: Object.assign(badEncoded, {
      transformToString: () => JSON.stringify({ content: [{ text: "not valid json" }] }),
    }),
  }));

  const malformedRes = (await aiExitInterviewHandler(
    makeEvent("sender-1", "h-1", validPayload)
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(malformedRes.statusCode, 502);

  // Bedrock unavailable
  t.mock.method(BedrockRuntimeClient.prototype, "send", async () => {
    throw new Error("ServiceUnavailableException");
  });

  const outageRes = (await aiExitInterviewHandler(
    makeEvent("sender-1", "h-1", validPayload)
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(outageRes.statusCode, 503);
  const body = JSON.parse(outageRes.body ?? "{}");
  assert.equal(body.error, "AI_UNAVAILABLE");
});

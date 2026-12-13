import test from "node:test";
import assert from "node:assert/strict";
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";
import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { createHandoverHandler } from "../src/handlers/createHandover";
import { getHandoverHandler } from "../src/handlers/getHandover";
import { updateHandoverHandler } from "../src/handlers/updateHandover";
import { shareHandoverHandler } from "../src/handlers/shareHandover";
import { acknowledgeHandoverHandler } from "../src/handlers/acknowledgeHandover";
import { archiveHandoverHandler } from "../src/handlers/archiveHandover";
import { getAttachmentDownloadHandler } from "../src/handlers/attachments";
import type { Attachment, Handover } from "../src/types/handover";

function makeEvent(
  sub: string | undefined,
  pathParameters: Record<string, string> = {},
  body?: unknown
): APIGatewayProxyEventV2 {
  return {
    version: "2.0",
    routeKey: "ANY /handovers",
    rawPath: "/handovers",
    rawQueryString: "",
    headers: {},
    pathParameters,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    requestContext: {
      accountId: "123456789012",
      apiId: "api",
      domainName: "example.com",
      domainPrefix: "example",
      http: {
        method: "POST",
        path: "/handovers",
        protocol: "HTTP/1.1",
        sourceIp: "127.0.0.1",
        userAgent: "test",
      },
      requestId: "req-auth-1",
      routeKey: "ANY /handovers",
      stage: "$default",
      time: "2026-12-13T00:00:00Z",
      timeEpoch: 0,
      ...(sub !== undefined
        ? {
            authorizer: {
              jwt: {
                claims: sub ? { sub, email: `${sub}@example.com` } : {},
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

test("unauthenticated calls (missing sub or authorizer) are rejected with 401 without mutating DynamoDB", async (t) => {
  let mutated = false;
  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof PutCommand || cmd instanceof UpdateCommand) {
      mutated = true;
    }
    return {};
  });

  const handlers = [
    () => createHandoverHandler(makeEvent(undefined, {}, { title: "Test" })),
    () => getHandoverHandler(makeEvent("", { handoverId: "h-1" })),
    () => updateHandoverHandler(makeEvent(undefined, { handoverId: "h-1" }, { title: "Updated" })),
    () => shareHandoverHandler(makeEvent(undefined, { handoverId: "h-1" })),
    () => acknowledgeHandoverHandler(makeEvent("", { handoverId: "h-1" })),
    () => archiveHandoverHandler(makeEvent(undefined, { handoverId: "h-1" })),
  ];

  for (const invoke of handlers) {
    const res = (await invoke()) as APIGatewayProxyStructuredResultV2;
    assert.equal(res.statusCode, 401);
  }
  assert.equal(mutated, false);
});

test("cross-user access, recipient doing sender ops, and sender doing recipient ops are rejected without side effects", async (t) => {
  const draft = makeHandover({ status: "Draft" });
  const shared = makeHandover({ status: "Shared" });
  let current = draft;
  let mutated = false;
  let s3OrBedrockCalled = false;

  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof GetCommand) return { Item: current };
    if (cmd instanceof PutCommand || cmd instanceof UpdateCommand) mutated = true;
    return {};
  });
  t.mock.method(S3Client.prototype, "send", async () => {
    s3OrBedrockCalled = true;
    return {};
  });
  t.mock.method(BedrockRuntimeClient.prototype, "send", async () => {
    s3OrBedrockCalled = true;
    return {};
  });

  // Unrelated user cannot read
  const strangerGet = (await getHandoverHandler(
    makeEvent("stranger-1", { handoverId: "h-1" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(strangerGet.statusCode, 403);

  // Recipient cannot update, share, or archive
  const recipientUpdate = (await updateHandoverHandler(
    makeEvent("recipient-1", { handoverId: "h-1" }, { title: "Hack" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(recipientUpdate.statusCode, 403);

  const recipientShare = (await shareHandoverHandler(
    makeEvent("recipient-1", { handoverId: "h-1" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(recipientShare.statusCode, 403);

  const recipientArchive = (await archiveHandoverHandler(
    makeEvent("recipient-1", { handoverId: "h-1" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(recipientArchive.statusCode, 403);

  // Sender cannot acknowledge their own Shared handover
  current = shared;
  const senderAck = (await acknowledgeHandoverHandler(
    makeEvent("sender-1", { handoverId: "h-1" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(senderAck.statusCode, 403);

  // Sender cannot edit non-Draft handover
  const senderEditShared = (await updateHandoverHandler(
    makeEvent("sender-1", { handoverId: "h-1" }, { title: "Edit after share" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(senderEditShared.statusCode, 409);

  assert.equal(mutated, false);
  assert.equal(s3OrBedrockCalled, false);
});

test("accessing attachment belonging to another handover is rejected", async (t) => {
  const handover = makeHandover({ handover_id: "h-1", status: "Shared" });
  const otherAttachment: Attachment = {
    attachment_id: "att-other",
    handover_id: "h-2",
    s3_object_key: "handovers/h-2/att-other/secret.pdf",
    file_name: "secret.pdf",
    content_type: "application/pdf",
    size_bytes: 512,
    uploaded_by: "sender-2",
    uploaded_at: "2026-12-13T00:00:00Z",
    status: "Committed",
  };

  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof GetCommand) {
      if (cmd.input.Key?.attachment_id) return { Item: otherAttachment };
      return { Item: handover };
    }
    return {};
  });

  const res = (await getAttachmentDownloadHandler(
    makeEvent("sender-1", { handoverId: "h-1", attachmentId: "att-other" })
  )) as APIGatewayProxyStructuredResultV2;

  assert.ok(res.statusCode && res.statusCode >= 400);
});

import test from "node:test";
import assert from "node:assert/strict";
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import {
  createAttachmentUploadHandler,
  getAttachmentDownloadHandler,
  verifyAttachmentUploadHandler,
} from "../src/handlers/attachments";
import type { Attachment, Handover } from "../src/types/handover";

process.env.AWS_REGION = process.env.AWS_REGION || "us-east-1";
process.env.AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID || "test-access-key";
process.env.AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY || "test-secret-key";

function makeEvent(
  sub: string | undefined,
  pathParameters: Record<string, string> = {},
  body?: unknown
): APIGatewayProxyEventV2 {
  return {
    version: "2.0",
    routeKey: "POST /handovers/{handoverId}/attachments",
    rawPath: "/handovers/h-1/attachments",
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
        path: "/handovers/h-1/attachments",
        protocol: "HTTP/1.1",
        sourceIp: "127.0.0.1",
        userAgent: "test",
      },
      requestId: "req-att-1",
      routeKey: "POST /handovers/{handoverId}/attachments",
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

function makeAttachment(overrides: Partial<Attachment> = {}): Attachment {
  return {
    attachment_id: "att-1",
    handover_id: "h-1",
    s3_object_key: "handovers/h-1/att-1/budget.pdf",
    file_name: "budget.pdf",
    content_type: "application/pdf",
    size_bytes: 1024,
    uploaded_by: "sender-1",
    uploaded_at: "2026-12-13T00:00:00Z",
    status: "PendingUpload",
    ...overrides,
  };
}

test("createAttachmentUploadHandler creates PendingUpload record and returns presigned URL", async (t) => {
  const handover = makeHandover({ status: "Draft" });
  const putItems: unknown[] = [];

  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof GetCommand) {
      return { Item: handover };
    }
    if (cmd instanceof PutCommand) {
      putItems.push(cmd.input.Item);
      return {};
    }
    return {};
  });

  const res = (await createAttachmentUploadHandler(
    makeEvent("sender-1", { handoverId: "h-1" }, {
      file_name: "budget.pdf",
      content_type: "application/pdf",
      size_bytes: 1024,
    })
  )) as APIGatewayProxyStructuredResultV2;

  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body ?? "{}");
  assert.ok(body.upload_url.startsWith("https://"));
  assert.equal(body.attachment.status, "PendingUpload");
  assert.equal(body.attachment.file_name, "budget.pdf");
  assert.ok(putItems.length >= 1);
});

test("createAttachmentUploadHandler rejects unsupported file type and missing metadata", async (t) => {
  const handover = makeHandover({ status: "Draft" });
  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof GetCommand) return { Item: handover };
    return {};
  });

  const badType = (await createAttachmentUploadHandler(
    makeEvent("sender-1", { handoverId: "h-1" }, {
      file_name: "malware.exe",
      content_type: "application/x-msdownload",
      size_bytes: 512,
    })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(badType.statusCode, 400);

  const missingMeta = (await createAttachmentUploadHandler(
    makeEvent("sender-1", { handoverId: "h-1" }, { file_name: "" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(missingMeta.statusCode, 400);
});

test("createAttachmentUploadHandler rejects unauthorized user", async (t) => {
  const handover = makeHandover({ status: "Draft" });
  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof GetCommand) return { Item: handover };
    return {};
  });

  const res = (await createAttachmentUploadHandler(
    makeEvent("recipient-1", { handoverId: "h-1" }, {
      file_name: "budget.pdf",
      content_type: "application/pdf",
      size_bytes: 1024,
    })
  )) as APIGatewayProxyStructuredResultV2;

  assert.equal(res.statusCode, 403);
});

test("verifyAttachmentUploadHandler marks Committed when S3 HeadObject matches", async (t) => {
  const handover = makeHandover({ status: "Draft" });
  const attachment = makeAttachment({ status: "PendingUpload" });
  let updated = false;

  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof GetCommand) {
      if (cmd.input.Key?.attachment_id) return { Item: attachment };
      return { Item: handover };
    }
    if (cmd instanceof PutCommand || cmd instanceof UpdateCommand) {
      updated = true;
      return { Attributes: { ...attachment, status: "Committed" } };
    }
    return {};
  });

  t.mock.method(S3Client.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof HeadObjectCommand) {
      return { ContentLength: 1024, ContentType: "application/pdf" };
    }
    return {};
  });

  const res = (await verifyAttachmentUploadHandler(
    makeEvent("sender-1", { handoverId: "h-1", attachmentId: "att-1" })
  )) as APIGatewayProxyStructuredResultV2;

  assert.equal(res.statusCode, 200);
  assert.equal(updated, true);
  const body = JSON.parse(res.body ?? "{}");
  assert.equal(body.attachment.status, "Committed");
});

test("verifyAttachmentUploadHandler fails and does not commit when S3 object is missing or metadata mismatches", async (t) => {
  const handover = makeHandover({ status: "Draft" });
  const attachment = makeAttachment({ status: "PendingUpload" });
  let updated = false;

  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof GetCommand) {
      if (cmd.input.Key?.attachment_id) return { Item: attachment };
      return { Item: handover };
    }
    if (cmd instanceof UpdateCommand) {
      updated = true;
      return {};
    }
    return {};
  });

  // Missing object in S3
  t.mock.method(S3Client.prototype, "send", async () => {
    const err = new Error("NotFound");
    err.name = "NotFound";
    throw err;
  });

  const missingRes = (await verifyAttachmentUploadHandler(
    makeEvent("sender-1", { handoverId: "h-1", attachmentId: "att-1" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(missingRes.statusCode, 409);
  assert.equal(updated, false);

  // Mismatched size
  t.mock.method(S3Client.prototype, "send", async () => {
    return { ContentLength: 999999, ContentType: "application/pdf" };
  });

  const mismatchRes = (await verifyAttachmentUploadHandler(
    makeEvent("sender-1", { handoverId: "h-1", attachmentId: "att-1" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(mismatchRes.statusCode, 409);
  assert.equal(updated, false);
});

test("getAttachmentDownloadHandler rejects uncommitted attachment and allows authorized Committed download", async (t) => {
  const handover = makeHandover({ status: "Shared" });
  const pendingAtt = makeAttachment({ status: "PendingUpload" });
  const committedAtt = makeAttachment({ status: "Committed" });
  let currentAtt = pendingAtt;

  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd: unknown) => {
    if (cmd instanceof GetCommand) {
      if (cmd.input.Key?.attachment_id) return { Item: currentAtt };
      return { Item: handover };
    }
    return {};
  });

  const pendingRes = (await getAttachmentDownloadHandler(
    makeEvent("recipient-1", { handoverId: "h-1", attachmentId: "att-1" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(pendingRes.statusCode, 409);

  currentAtt = committedAtt;
  const okRes = (await getAttachmentDownloadHandler(
    makeEvent("recipient-1", { handoverId: "h-1", attachmentId: "att-1" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(okRes.statusCode, 200);
  const body = JSON.parse(okRes.body ?? "{}");
  assert.ok(body.download_url.startsWith("https://"));

  const unauthRes = (await getAttachmentDownloadHandler(
    makeEvent("stranger-1", { handoverId: "h-1", attachmentId: "att-1" })
  )) as APIGatewayProxyStructuredResultV2;
  assert.equal(unauthRes.statusCode, 403);
});

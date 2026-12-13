import test from "node:test";
import assert from "node:assert/strict";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import {
  assertCanAcknowledgeHandover,
  assertCanEditHandover,
  assertCanReadHandover,
  getAuthenticatedUser,
  HttpError,
} from "../src/lib/auth";
import type { Handover } from "../src/types/handover";

function makeEvent(sub?: string): APIGatewayProxyEventV2 {
  return {
    version: "2.0",
    routeKey: "GET /handovers",
    rawPath: "/handovers",
    rawQueryString: "",
    headers: {},
    requestContext: {
      accountId: "123456789012",
      apiId: "api",
      domainName: "example.com",
      domainPrefix: "example",
      http: {
        method: "GET",
        path: "/handovers",
        protocol: "HTTP/1.1",
        sourceIp: "127.0.0.1",
        userAgent: "test",
      },
      requestId: "req-1",
      routeKey: "GET /handovers",
      stage: "$default",
      time: "2026-12-13T00:00:00Z",
      timeEpoch: 0,
      ...(sub
        ? {
            authorizer: {
              jwt: {
                claims: { sub, email: "user@example.com" },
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

test("getAuthenticatedUser rejects missing JWT claims", () => {
  assert.throws(() => getAuthenticatedUser(makeEvent()), (err: unknown) => {
    return err instanceof HttpError && err.statusCode === 401;
  });
});

test("getAuthenticatedUser extracts sub from JWT claims", () => {
  const user = getAuthenticatedUser(makeEvent("user-123"));
  assert.equal(user.userId, "user-123");
});

test("assertCanReadHandover blocks recipient on Draft but allows on Shared", () => {
  const draft = makeHandover({ status: "Draft" });
  assert.throws(() => assertCanReadHandover("recipient-1", draft), (err: unknown) => {
    return err instanceof HttpError && err.statusCode === 403;
  });

  const shared = makeHandover({ status: "Shared" });
  assert.doesNotThrow(() => assertCanReadHandover("recipient-1", shared));
});

test("assertCanEditHandover restricts editing to sender and Draft state", () => {
  const draft = makeHandover({ status: "Draft" });
  assert.doesNotThrow(() => assertCanEditHandover("sender-1", draft));
  assert.throws(() => assertCanEditHandover("recipient-1", draft), (err: unknown) => {
    return err instanceof HttpError && err.statusCode === 403;
  });

  const shared = makeHandover({ status: "Shared" });
  assert.throws(() => assertCanEditHandover("sender-1", shared), (err: unknown) => {
    return err instanceof HttpError && err.statusCode === 409;
  });
});

test("assertCanAcknowledgeHandover allows only designated recipient in Shared/Acknowledged state", () => {
  const shared = makeHandover({ status: "Shared" });
  assert.doesNotThrow(() => assertCanAcknowledgeHandover("recipient-1", shared));
  assert.throws(() => assertCanAcknowledgeHandover("sender-1", shared), (err: unknown) => {
    return err instanceof HttpError && err.statusCode === 403;
  });
});

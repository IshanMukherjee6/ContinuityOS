import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { getAuthenticatedUser, HttpError } from "../lib/auth";
import { listHandoversByRecipient, listHandoversBySender } from "../lib/dynamo";
import type { HandoverStatus } from "../types/handover";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function listHandoversHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = getAuthenticatedUser(event);
    const role = event.queryStringParameters?.role === "incoming" ? "incoming" : "outgoing";
    const status = event.queryStringParameters?.status as HandoverStatus | undefined;

    if (role === "incoming") {
      if (status === "Draft") {
        return jsonResponse(200, []);
      }
      const items = status
        ? await listHandoversByRecipient(user.userId, status)
        : [
            ...(await listHandoversByRecipient(user.userId, "Shared")),
            ...(await listHandoversByRecipient(user.userId, "Acknowledged")),
          ];
      return jsonResponse(200, items);
    }

    const items = await listHandoversBySender(user.userId, status);
    return jsonResponse(200, items);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to list handovers." });
  }
}

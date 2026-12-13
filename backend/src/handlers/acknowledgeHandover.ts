import { organisationUser } from "../lib/organisation";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { assertCanAcknowledgeHandover, HttpError } from "../lib/auth";
import { getHandoverById, updateHandoverRecord } from "../lib/dynamo";
import { recordActivityEvent } from "../lib/activity";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function acknowledgeHandoverHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = await organisationUser(event);
    const handoverId = event.pathParameters?.handoverId;
    if (!handoverId) {
      throw new HttpError(400, "MISSING_ID", "handoverId path parameter is required.");
    }

    const existing = await getHandoverById(handoverId, user.organisationId);
    if (!existing) {
      throw new HttpError(404, "NOT_FOUND", "Handover not found.");
    }

    assertCanAcknowledgeHandover(user.userId, existing);

    // Idempotent retry: already acknowledged
    if (existing.status === "Acknowledged" && existing.acknowledged_at) {
      return jsonResponse(200, existing);
    }

    const now = new Date().toISOString();
    const updated = await updateHandoverRecord(
      handoverId,
      {
        status: "Acknowledged",
        acknowledged_at: now,
        acknowledged_by: user.userId,
        updated_at: now,
      },
      existing.status,
      existing.updated_at
    );

    await recordActivityEvent({
      handover_id: handoverId,
      actor_user_id: user.userId,
      event_type: "acknowledged",
    });

    return jsonResponse(200, updated);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to acknowledge handover." });
  }
}

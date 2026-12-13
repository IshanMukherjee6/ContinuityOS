import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { assertCanShareHandover, getAuthenticatedUser, HttpError } from "../lib/auth";
import { assertValidStatusTransition, validateReadyToShare } from "../lib/validation";
import { getHandoverById, updateHandoverRecord } from "../lib/dynamo";
import { recordActivityEvent } from "../lib/activity";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function shareHandoverHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = getAuthenticatedUser(event);
    const handoverId = event.pathParameters?.handoverId;
    if (!handoverId) {
      throw new HttpError(400, "MISSING_ID", "handoverId path parameter is required.");
    }

    const existing = await getHandoverById(handoverId);
    if (!existing) {
      throw new HttpError(404, "NOT_FOUND", "Handover not found.");
    }

    assertCanShareHandover(user.userId, existing);

    const body = event.body ? (JSON.parse(event.body) as { recipient_user_ids?: string[] }) : {};
    const nextRecipients = Array.isArray(body.recipient_user_ids)
      ? body.recipient_user_ids
      : existing.recipient_user_ids;

    // Idempotent retry: already Shared with identical recipients
    if (
      existing.status === "Shared" &&
      JSON.stringify(existing.recipient_user_ids) === JSON.stringify(nextRecipients)
    ) {
      return jsonResponse(200, existing);
    }

    assertValidStatusTransition(existing.status, "Shared");

    const candidate = { ...existing, recipient_user_ids: nextRecipients };
    const validationErrors = validateReadyToShare(candidate);
    if (validationErrors.length > 0) {
      throw new HttpError(
        400,
        "VALIDATION_ERROR",
        "Handover is missing required fields before sharing.",
        validationErrors
      );
    }

    const now = new Date().toISOString();
    const updated = await updateHandoverRecord(
      handoverId,
      {
        recipient_user_ids: nextRecipients,
        status: "Shared",
        shared_at: existing.shared_at ?? now,
        updated_at: now,
      },
      existing.updated_at
    );

    await recordActivityEvent({
      handover_id: handoverId,
      actor_user_id: user.userId,
      event_type: "shared",
      minimal_event_metadata: { recipient_count: nextRecipients.length },
    });

    return jsonResponse(200, updated);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, {
        error: err.code,
        message: err.message,
        details: err.details,
      });
    }
    if (err instanceof SyntaxError) {
      return jsonResponse(400, { error: "INVALID_JSON", message: "Malformed JSON body." });
    }
    return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to share handover." });
  }
}

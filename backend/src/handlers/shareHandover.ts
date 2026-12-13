import { organisationUser } from "../lib/organisation";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { assertCanShareHandover, HttpError } from "../lib/auth";
import { validateDraftInput, assertValidStatusTransition, validateReadyToShare } from "../lib/validation";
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
    const user = await organisationUser(event);
    const handoverId = event.pathParameters?.handoverId;
    if (!handoverId) {
      throw new HttpError(400, "MISSING_ID", "handoverId path parameter is required.");
    }

    const existing = await getHandoverById(handoverId, user.organisationId);
    if (!existing) {
      throw new HttpError(404, "NOT_FOUND", "Handover not found.");
    }

    assertCanShareHandover(user.userId, existing);

    const body = validateDraftInput(event.body ? JSON.parse(event.body) : {});
    const nextRecipients = user.recipients(body.recipient_user_ids ?? existing.recipient_user_ids);

    // Idempotent retry: already Shared with identical recipients
    if (
      existing.status === "Shared" &&
      JSON.stringify(existing.recipient_user_ids) === JSON.stringify(nextRecipients)
    ) {
      return jsonResponse(200, existing);
    }

    if (existing.status !== "Draft") {
      throw new HttpError(409, "INVALID_STATE", "Recipients cannot change after sharing.");
    }
    await user.validateRequirements(existing.requirement_ids);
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
      existing.status,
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

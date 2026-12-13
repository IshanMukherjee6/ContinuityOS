import { organisationUser } from "../lib/organisation";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { assertCanEditHandover, HttpError } from "../lib/auth";
import { validateDraftInput } from "../lib/validation";
import { getHandoverById, updateHandoverRecord } from "../lib/dynamo";
import { recordActivityEvent } from "../lib/activity";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function updateHandoverHandler(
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

    assertCanEditHandover(user.userId, existing);

    const parsedBody = event.body ? JSON.parse(event.body) : {};
    const input = validateDraftInput(parsedBody);
    await user.validateRequirements(input.requirement_ids);
    if (input.recipient_user_ids) input.recipient_user_ids = user.recipients(input.recipient_user_ids);
    const expectedUpdatedAt = input.expectedUpdatedAt ?? existing.updated_at;

    const { expectedUpdatedAt: _ignored, ...fields } = input;
    const updated = await updateHandoverRecord(
      handoverId,
      {
        ...fields,
        updated_at: new Date().toISOString(),
      },
      existing.status,
      expectedUpdatedAt
    );

    await recordActivityEvent({
      handover_id: handoverId,
      actor_user_id: user.userId,
      event_type: "updated",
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
    return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to update handover." });
  }
}

import { organisationUser } from "../lib/organisation";
import { randomUUID } from "crypto";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { HttpError } from "../lib/auth";
import { validateDraftInput } from "../lib/validation";
import { putHandover } from "../lib/dynamo";
import { recordActivityEvent } from "../lib/activity";
import type { Handover } from "../types/handover";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function createHandoverHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = await organisationUser(event);
    const parsedBody = event.body ? JSON.parse(event.body) : {};
    const input = validateDraftInput(parsedBody);
    await user.validateRequirements(input.requirement_ids);
    if (input.recipient_user_ids) input.recipient_user_ids = user.recipients(input.recipient_user_ids);

    const now = new Date().toISOString();
    const handover: Handover = {
      handover_id: randomUUID(),
      organisation_id: user.organisationId,
      requirement_ids: input.requirement_ids ?? [],
      title: input.title ?? "",
      description: input.description ?? "",
      category: input.category,
      priority: input.priority ?? "Medium",
      sender_user_id: user.userId,
      recipient_user_ids: input.recipient_user_ids ?? [],
      status: "Draft",
      context: input.context ?? "",
      completed_work: input.completed_work ?? [],
      pending_tasks: input.pending_tasks ?? [],
      blockers: input.blockers ?? [],
      decisions: input.decisions ?? [],
      references: input.references ?? [],
      created_at: now,
      updated_at: now,
      shared_at: null,
      acknowledged_at: null,
    };

    await putHandover(handover);
    await recordActivityEvent({
      handover_id: handover.handover_id,
      actor_user_id: user.userId,
      event_type: "created",
    });

    return jsonResponse(201, handover);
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
    return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to create handover." });
  }
}

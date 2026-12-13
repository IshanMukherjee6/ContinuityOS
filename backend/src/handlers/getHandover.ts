import { organisationUser } from "../lib/organisation";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { assertCanReadHandover, HttpError } from "../lib/auth";
import {
  getHandoverById,
  listActivityByHandover,
  listAttachmentsByHandover,
} from "../lib/dynamo";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function getHandoverHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = await organisationUser(event);
    const handoverId = event.pathParameters?.handoverId;
    if (!handoverId) {
      throw new HttpError(400, "MISSING_ID", "handoverId path parameter is required.");
    }

    const handover = await getHandoverById(handoverId, user.organisationId);
    if (!handover) {
      throw new HttpError(404, "NOT_FOUND", "Handover not found.");
    }

    assertCanReadHandover(user.userId, handover);

    const [allAttachments, activity] = await Promise.all([
      listAttachmentsByHandover(handoverId),
      listActivityByHandover(handoverId),
    ]);

    const attachments = allAttachments.filter((a) => a.status === "Committed" && a.s3_version_id && a.s3_version_id !== "null");

    return jsonResponse(200, { handover, attachments, activity });
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to retrieve handover." });
  }
}

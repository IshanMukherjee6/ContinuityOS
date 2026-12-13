import { randomUUID } from "crypto";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  assertCanEditHandover,
  assertCanReadHandover,
  getAuthenticatedUser,
  HttpError,
} from "../lib/auth";
import { validateAttachmentRequest } from "../lib/validation";
import { getAttachmentById, getHandoverById, putAttachmentRecord } from "../lib/dynamo";
import { createPresignedDownloadUrl, createPresignedUploadUrl } from "../lib/s3";
import { recordActivityEvent } from "../lib/activity";
import type { Attachment, CreateAttachmentInput } from "../types/handover";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function createAttachmentUploadHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = getAuthenticatedUser(event);
    const handoverId = event.pathParameters?.handoverId;
    if (!handoverId) {
      throw new HttpError(400, "MISSING_ID", "handoverId path parameter is required.");
    }

    const handover = await getHandoverById(handoverId);
    if (!handover) {
      throw new HttpError(404, "NOT_FOUND", "Handover not found.");
    }
    assertCanEditHandover(user.userId, handover);

    const input = (event.body ? JSON.parse(event.body) : {}) as CreateAttachmentInput;
    validateAttachmentRequest(input);

    const attachmentId = randomUUID();
    const s3Key = `handovers/${handoverId}/${attachmentId}/${input.file_name}`;
    const uploadUrl = await createPresignedUploadUrl(
      s3Key,
      input.content_type,
      input.size_bytes
    );

    const attachment: Attachment = {
      attachment_id: attachmentId,
      handover_id: handoverId,
      s3_object_key: s3Key,
      file_name: input.file_name,
      content_type: input.content_type,
      size_bytes: input.size_bytes,
      uploaded_by: user.userId,
      uploaded_at: new Date().toISOString(),
      status: "Committed",
    };

    await putAttachmentRecord(attachment);
    await recordActivityEvent({
      handover_id: handoverId,
      actor_user_id: user.userId,
      event_type: "attachment_added",
      minimal_event_metadata: { file_name: input.file_name },
    });

    return jsonResponse(201, { attachment, upload_url: uploadUrl });
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to create upload URL." });
  }
}

export async function getAttachmentDownloadHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = getAuthenticatedUser(event);
    const handoverId = event.pathParameters?.handoverId;
    const attachmentId = event.pathParameters?.attachmentId;

    if (!handoverId || !attachmentId) {
      throw new HttpError(400, "MISSING_ID", "handoverId and attachmentId are required.");
    }

    const handover = await getHandoverById(handoverId);
    if (!handover) {
      throw new HttpError(404, "NOT_FOUND", "Handover not found.");
    }
    assertCanReadHandover(user.userId, handover);

    const attachment = await getAttachmentById(handoverId, attachmentId);
    if (!attachment) {
      throw new HttpError(404, "NOT_FOUND", "Attachment not found.");
    }

    const downloadUrl = await createPresignedDownloadUrl(
      attachment.s3_object_key,
      attachment.file_name
    );

    return jsonResponse(200, { download_url: downloadUrl, attachment });
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to generate download URL." });
  }
}

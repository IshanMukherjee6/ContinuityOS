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
import { createPresignedDownloadUrl, createPresignedUploadUrl, headAttachmentObject } from "../lib/s3";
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
      status: "PendingUpload",
    };

    await putAttachmentRecord(attachment);

    return jsonResponse(201, { attachment, upload_url: uploadUrl });
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    if (err instanceof SyntaxError) {
      return jsonResponse(400, { error: "INVALID_JSON", message: "Malformed JSON body." });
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
    if (attachment.status !== "Committed") {
      throw new HttpError(
        409,
        "ATTACHMENT_NOT_COMMITTED",
        "Attachment upload has not been verified and committed yet."
      );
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

export async function verifyAttachmentUploadHandler(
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
    assertCanEditHandover(user.userId, handover);

    const attachment = await getAttachmentById(handoverId, attachmentId);
    if (!attachment) {
      throw new HttpError(404, "NOT_FOUND", "Attachment not found.");
    }

    if (attachment.status === "Committed") {
      return jsonResponse(200, { attachment });
    }

    const head = await headAttachmentObject(attachment.s3_object_key);
    if (!head) {
      throw new HttpError(
        409,
        "UPLOAD_NOT_FOUND",
        "Uploaded object not found in S3. Please upload the file before verifying."
      );
    }

    if (head.contentLength !== undefined && head.contentLength !== attachment.size_bytes) {
      throw new HttpError(
        409,
        "UPLOAD_MISMATCH",
        "Uploaded object size does not match declared attachment size."
      );
    }

    if (head.contentType && head.contentType !== attachment.content_type) {
      throw new HttpError(
        409,
        "UPLOAD_MISMATCH",
        "Uploaded object content type does not match declared content type."
      );
    }

    const committed: Attachment = {
      ...attachment,
      status: "Committed",
    };
    await putAttachmentRecord(committed);
    await recordActivityEvent({
      handover_id: handoverId,
      actor_user_id: user.userId,
      event_type: "attachment_added",
      minimal_event_metadata: { file_name: attachment.file_name },
    });

    return jsonResponse(200, { attachment: committed });
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to verify attachment upload." });
  }
}

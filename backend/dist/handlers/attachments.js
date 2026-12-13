"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAttachmentUploadHandler = createAttachmentUploadHandler;
exports.getAttachmentDownloadHandler = getAttachmentDownloadHandler;
exports.verifyAttachmentUploadHandler = verifyAttachmentUploadHandler;
const crypto_1 = require("crypto");
const auth_1 = require("../lib/auth");
const validation_1 = require("../lib/validation");
const dynamo_1 = require("../lib/dynamo");
const s3_1 = require("../lib/s3");
const activity_1 = require("../lib/activity");
function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    };
}
async function createAttachmentUploadHandler(event) {
    try {
        const user = (0, auth_1.getAuthenticatedUser)(event);
        const handoverId = event.pathParameters?.handoverId;
        if (!handoverId) {
            throw new auth_1.HttpError(400, "MISSING_ID", "handoverId path parameter is required.");
        }
        const handover = await (0, dynamo_1.getHandoverById)(handoverId);
        if (!handover) {
            throw new auth_1.HttpError(404, "NOT_FOUND", "Handover not found.");
        }
        (0, auth_1.assertCanEditHandover)(user.userId, handover);
        const input = (event.body ? JSON.parse(event.body) : {});
        (0, validation_1.validateAttachmentRequest)(input);
        const attachmentId = (0, crypto_1.randomUUID)();
        const s3Key = `handovers/${handoverId}/${attachmentId}/${input.file_name}`;
        const uploadUrl = await (0, s3_1.createPresignedUploadUrl)(s3Key, input.content_type, input.size_bytes);
        const attachment = {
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
        await (0, dynamo_1.putAttachmentRecord)(attachment);
        return jsonResponse(201, { attachment, upload_url: uploadUrl });
    }
    catch (err) {
        if (err instanceof auth_1.HttpError) {
            return jsonResponse(err.statusCode, { error: err.code, message: err.message });
        }
        if (err instanceof SyntaxError) {
            return jsonResponse(400, { error: "INVALID_JSON", message: "Malformed JSON body." });
        }
        return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to create upload URL." });
    }
}
async function getAttachmentDownloadHandler(event) {
    try {
        const user = (0, auth_1.getAuthenticatedUser)(event);
        const handoverId = event.pathParameters?.handoverId;
        const attachmentId = event.pathParameters?.attachmentId;
        if (!handoverId || !attachmentId) {
            throw new auth_1.HttpError(400, "MISSING_ID", "handoverId and attachmentId are required.");
        }
        const handover = await (0, dynamo_1.getHandoverById)(handoverId);
        if (!handover) {
            throw new auth_1.HttpError(404, "NOT_FOUND", "Handover not found.");
        }
        (0, auth_1.assertCanReadHandover)(user.userId, handover);
        const attachment = await (0, dynamo_1.getAttachmentById)(handoverId, attachmentId);
        if (!attachment) {
            throw new auth_1.HttpError(404, "NOT_FOUND", "Attachment not found.");
        }
        if (attachment.status !== "Committed") {
            throw new auth_1.HttpError(409, "ATTACHMENT_NOT_COMMITTED", "Attachment upload has not been verified and committed yet.");
        }
        const downloadUrl = await (0, s3_1.createPresignedDownloadUrl)(attachment.s3_object_key, attachment.file_name);
        return jsonResponse(200, { download_url: downloadUrl, attachment });
    }
    catch (err) {
        if (err instanceof auth_1.HttpError) {
            return jsonResponse(err.statusCode, { error: err.code, message: err.message });
        }
        return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to generate download URL." });
    }
}
async function verifyAttachmentUploadHandler(event) {
    try {
        const user = (0, auth_1.getAuthenticatedUser)(event);
        const handoverId = event.pathParameters?.handoverId;
        const attachmentId = event.pathParameters?.attachmentId;
        if (!handoverId || !attachmentId) {
            throw new auth_1.HttpError(400, "MISSING_ID", "handoverId and attachmentId are required.");
        }
        const handover = await (0, dynamo_1.getHandoverById)(handoverId);
        if (!handover) {
            throw new auth_1.HttpError(404, "NOT_FOUND", "Handover not found.");
        }
        (0, auth_1.assertCanEditHandover)(user.userId, handover);
        const attachment = await (0, dynamo_1.getAttachmentById)(handoverId, attachmentId);
        if (!attachment) {
            throw new auth_1.HttpError(404, "NOT_FOUND", "Attachment not found.");
        }
        if (attachment.status === "Committed") {
            return jsonResponse(200, { attachment });
        }
        const head = await (0, s3_1.headAttachmentObject)(attachment.s3_object_key);
        if (!head) {
            throw new auth_1.HttpError(409, "UPLOAD_NOT_FOUND", "Uploaded object not found in S3. Please upload the file before verifying.");
        }
        if (head.contentLength !== undefined && head.contentLength !== attachment.size_bytes) {
            throw new auth_1.HttpError(409, "UPLOAD_MISMATCH", "Uploaded object size does not match declared attachment size.");
        }
        if (head.contentType && head.contentType !== attachment.content_type) {
            throw new auth_1.HttpError(409, "UPLOAD_MISMATCH", "Uploaded object content type does not match declared content type.");
        }
        const committed = {
            ...attachment,
            status: "Committed",
        };
        await (0, dynamo_1.putAttachmentRecord)(committed);
        await (0, activity_1.recordActivityEvent)({
            handover_id: handoverId,
            actor_user_id: user.userId,
            event_type: "attachment_added",
            minimal_event_metadata: { file_name: attachment.file_name },
        });
        return jsonResponse(200, { attachment: committed });
    }
    catch (err) {
        if (err instanceof auth_1.HttpError) {
            return jsonResponse(err.statusCode, { error: err.code, message: err.message });
        }
        return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to verify attachment upload." });
    }
}
//# sourceMappingURL=attachments.js.map
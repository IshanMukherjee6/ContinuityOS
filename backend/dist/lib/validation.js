"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateDraftInput = validateDraftInput;
exports.validateReadyToShare = validateReadyToShare;
exports.validateAttachmentRequest = validateAttachmentRequest;
exports.assertValidStatusTransition = assertValidStatusTransition;
const auth_1 = require("./auth");
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_CONTENT_TYPES = new Set([
    "application/pdf",
    "text/plain",
    "text/markdown",
    "text/csv",
    "application/json",
    "image/png",
    "image/jpeg",
    "image/webp",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);
const DISALLOWED_EXTENSIONS = [
    ".exe",
    ".bat",
    ".cmd",
    ".sh",
    ".ps1",
    ".js",
    ".msi",
    ".dll",
    ".scr",
];
function validateDraftInput(payload) {
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
        throw new auth_1.HttpError(400, "INVALID_PAYLOAD", "Request body must be a JSON object.");
    }
    const raw = payload;
    const errors = [];
    if (raw.title !== undefined && typeof raw.title !== "string") {
        errors.push({ field: "title", message: "title must be a string." });
    }
    if (raw.description !== undefined && typeof raw.description !== "string") {
        errors.push({ field: "description", message: "description must be a string." });
    }
    if (raw.context !== undefined && typeof raw.context !== "string") {
        errors.push({ field: "context", message: "context must be a string." });
    }
    if (raw.recipient_user_ids !== undefined) {
        if (!Array.isArray(raw.recipient_user_ids) ||
            !raw.recipient_user_ids.every((id) => typeof id === "string" && id.trim().length > 0)) {
            errors.push({
                field: "recipient_user_ids",
                message: "recipient_user_ids must be an array of non-empty strings.",
            });
        }
        else if (raw.recipient_user_ids.length > 1) {
            errors.push({
                field: "recipient_user_ids",
                message: "At most one designated successor is supported for the MVP.",
            });
        }
    }
    if (raw.expectedUpdatedAt !== undefined && typeof raw.expectedUpdatedAt !== "string") {
        errors.push({ field: "expectedUpdatedAt", message: "expectedUpdatedAt must be an ISO string." });
    }
    if (errors.length > 0) {
        throw new auth_1.HttpError(400, "VALIDATION_ERROR", "Invalid handover input.", errors);
    }
    return {
        title: raw.title,
        description: raw.description,
        category: typeof raw.category === "string" ? raw.category : undefined,
        priority: raw.priority,
        recipient_user_ids: raw.recipient_user_ids,
        context: raw.context,
        completed_work: Array.isArray(raw.completed_work) ? raw.completed_work : undefined,
        pending_tasks: Array.isArray(raw.pending_tasks) ? raw.pending_tasks : undefined,
        blockers: Array.isArray(raw.blockers) ? raw.blockers : undefined,
        decisions: Array.isArray(raw.decisions) ? raw.decisions : undefined,
        references: Array.isArray(raw.references) ? raw.references : undefined,
        expectedUpdatedAt: raw.expectedUpdatedAt,
    };
}
function validateReadyToShare(handover) {
    const errors = [];
    if (!handover.title || handover.title.trim().length === 0) {
        errors.push({ field: "title", message: "Title is required before sharing." });
    }
    if (!handover.recipient_user_ids || handover.recipient_user_ids.length === 0) {
        errors.push({
            field: "recipient_user_ids",
            message: "One designated successor is required before sharing.",
        });
    }
    else if (handover.recipient_user_ids.length > 1) {
        errors.push({
            field: "recipient_user_ids",
            message: "At most one designated successor is supported for the MVP.",
        });
    }
    else if (handover.recipient_user_ids.includes(handover.sender_user_id)) {
        errors.push({
            field: "recipient_user_ids",
            message: "Sender cannot share a handover with themselves.",
        });
    }
    if ((!handover.context || handover.context.trim().length === 0) &&
        handover.pending_tasks.length === 0) {
        errors.push({
            field: "context",
            message: "Provide either context or at least one pending task before sharing.",
        });
    }
    return errors;
}
function validateAttachmentRequest(input) {
    if (!input.file_name || input.file_name.trim().length === 0) {
        throw new auth_1.HttpError(400, "INVALID_ATTACHMENT", "file_name is required.");
    }
    const lowerName = input.file_name.toLowerCase();
    if (DISALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
        throw new auth_1.HttpError(400, "DISALLOWED_FILE_TYPE", "Executable file types are not permitted.");
    }
    if (!ALLOWED_CONTENT_TYPES.has(input.content_type)) {
        throw new auth_1.HttpError(400, "DISALLOWED_MIME_TYPE", `Unsupported content_type: ${input.content_type}`);
    }
    if (!Number.isFinite(input.size_bytes) || input.size_bytes <= 0 || input.size_bytes > MAX_ATTACHMENT_BYTES) {
        throw new auth_1.HttpError(400, "INVALID_FILE_SIZE", `File size must be between 1 byte and ${MAX_ATTACHMENT_BYTES} bytes.`);
    }
}
const VALID_TRANSITIONS = {
    Draft: ["Shared", "Archived"],
    Shared: ["Acknowledged", "Archived"],
    Acknowledged: ["Archived"],
    Archived: [],
};
function assertValidStatusTransition(current, next) {
    if (current === next) {
        return;
    }
    if (!VALID_TRANSITIONS[current].includes(next)) {
        throw new auth_1.HttpError(409, "INVALID_STATE_TRANSITION", `Cannot transition handover from ${current} to ${next}.`);
    }
}
//# sourceMappingURL=validation.js.map
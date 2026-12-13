"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shareHandoverHandler = shareHandoverHandler;
const auth_1 = require("../lib/auth");
const validation_1 = require("../lib/validation");
const dynamo_1 = require("../lib/dynamo");
const activity_1 = require("../lib/activity");
function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    };
}
async function shareHandoverHandler(event) {
    try {
        const user = (0, auth_1.getAuthenticatedUser)(event);
        const handoverId = event.pathParameters?.handoverId;
        if (!handoverId) {
            throw new auth_1.HttpError(400, "MISSING_ID", "handoverId path parameter is required.");
        }
        const existing = await (0, dynamo_1.getHandoverById)(handoverId);
        if (!existing) {
            throw new auth_1.HttpError(404, "NOT_FOUND", "Handover not found.");
        }
        (0, auth_1.assertCanShareHandover)(user.userId, existing);
        const body = event.body ? JSON.parse(event.body) : {};
        const nextRecipients = Array.isArray(body.recipient_user_ids)
            ? body.recipient_user_ids
            : existing.recipient_user_ids;
        // Idempotent retry: already Shared with identical recipients
        if (existing.status === "Shared" &&
            JSON.stringify(existing.recipient_user_ids) === JSON.stringify(nextRecipients)) {
            return jsonResponse(200, existing);
        }
        (0, validation_1.assertValidStatusTransition)(existing.status, "Shared");
        const candidate = { ...existing, recipient_user_ids: nextRecipients };
        const validationErrors = (0, validation_1.validateReadyToShare)(candidate);
        if (validationErrors.length > 0) {
            throw new auth_1.HttpError(400, "VALIDATION_ERROR", "Handover is missing required fields before sharing.", validationErrors);
        }
        const now = new Date().toISOString();
        const updated = await (0, dynamo_1.updateHandoverRecord)(handoverId, {
            recipient_user_ids: nextRecipients,
            status: "Shared",
            shared_at: existing.shared_at ?? now,
            updated_at: now,
        }, existing.updated_at);
        await (0, activity_1.recordActivityEvent)({
            handover_id: handoverId,
            actor_user_id: user.userId,
            event_type: "shared",
            minimal_event_metadata: { recipient_count: nextRecipients.length },
        });
        return jsonResponse(200, updated);
    }
    catch (err) {
        if (err instanceof auth_1.HttpError) {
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
//# sourceMappingURL=shareHandover.js.map
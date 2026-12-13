"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateHandoverHandler = updateHandoverHandler;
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
async function updateHandoverHandler(event) {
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
        (0, auth_1.assertCanEditHandover)(user.userId, existing);
        const parsedBody = event.body ? JSON.parse(event.body) : {};
        const input = (0, validation_1.validateDraftInput)(parsedBody);
        const expectedUpdatedAt = input.expectedUpdatedAt ?? existing.updated_at;
        const { expectedUpdatedAt: _ignored, ...fields } = input;
        const updated = await (0, dynamo_1.updateHandoverRecord)(handoverId, {
            ...fields,
            updated_at: new Date().toISOString(),
        }, expectedUpdatedAt);
        await (0, activity_1.recordActivityEvent)({
            handover_id: handoverId,
            actor_user_id: user.userId,
            event_type: "updated",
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
        return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to update handover." });
    }
}
//# sourceMappingURL=updateHandover.js.map
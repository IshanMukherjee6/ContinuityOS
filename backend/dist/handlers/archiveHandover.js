"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.archiveHandoverHandler = archiveHandoverHandler;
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
async function archiveHandoverHandler(event) {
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
        (0, auth_1.assertCanArchiveHandover)(user.userId, existing);
        if (existing.status === "Archived") {
            return jsonResponse(200, existing);
        }
        (0, validation_1.assertValidStatusTransition)(existing.status, "Archived");
        const updated = await (0, dynamo_1.updateHandoverRecord)(handoverId, {
            status: "Archived",
            updated_at: new Date().toISOString(),
        }, existing.updated_at);
        await (0, activity_1.recordActivityEvent)({
            handover_id: handoverId,
            actor_user_id: user.userId,
            event_type: "archived",
        });
        return jsonResponse(200, updated);
    }
    catch (err) {
        if (err instanceof auth_1.HttpError) {
            return jsonResponse(err.statusCode, { error: err.code, message: err.message });
        }
        return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to archive handover." });
    }
}
//# sourceMappingURL=archiveHandover.js.map
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.acknowledgeHandoverHandler = acknowledgeHandoverHandler;
const auth_1 = require("../lib/auth");
const dynamo_1 = require("../lib/dynamo");
const activity_1 = require("../lib/activity");
function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    };
}
async function acknowledgeHandoverHandler(event) {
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
        (0, auth_1.assertCanAcknowledgeHandover)(user.userId, existing);
        // Idempotent retry: already acknowledged
        if (existing.status === "Acknowledged" && existing.acknowledged_at) {
            return jsonResponse(200, existing);
        }
        const now = new Date().toISOString();
        const updated = await (0, dynamo_1.updateHandoverRecord)(handoverId, {
            status: "Acknowledged",
            acknowledged_at: now,
            acknowledged_by: user.userId,
            updated_at: now,
        }, existing.updated_at);
        await (0, activity_1.recordActivityEvent)({
            handover_id: handoverId,
            actor_user_id: user.userId,
            event_type: "acknowledged",
        });
        return jsonResponse(200, updated);
    }
    catch (err) {
        if (err instanceof auth_1.HttpError) {
            return jsonResponse(err.statusCode, { error: err.code, message: err.message });
        }
        return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to acknowledge handover." });
    }
}
//# sourceMappingURL=acknowledgeHandover.js.map
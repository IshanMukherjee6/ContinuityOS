"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getHandoverHandler = getHandoverHandler;
const auth_1 = require("../lib/auth");
const dynamo_1 = require("../lib/dynamo");
function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    };
}
async function getHandoverHandler(event) {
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
        (0, auth_1.assertCanReadHandover)(user.userId, handover);
        const [allAttachments, activity] = await Promise.all([
            (0, dynamo_1.listAttachmentsByHandover)(handoverId),
            (0, dynamo_1.listActivityByHandover)(handoverId),
        ]);
        const attachments = allAttachments.filter((a) => a.status !== "PendingUpload");
        return jsonResponse(200, { handover, attachments, activity });
    }
    catch (err) {
        if (err instanceof auth_1.HttpError) {
            return jsonResponse(err.statusCode, { error: err.code, message: err.message });
        }
        return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to retrieve handover." });
    }
}
//# sourceMappingURL=getHandover.js.map
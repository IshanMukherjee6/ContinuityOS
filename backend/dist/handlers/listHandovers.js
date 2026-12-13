"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listHandoversHandler = listHandoversHandler;
const auth_1 = require("../lib/auth");
const dynamo_1 = require("../lib/dynamo");
function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    };
}
async function listHandoversHandler(event) {
    try {
        const user = (0, auth_1.getAuthenticatedUser)(event);
        const role = event.queryStringParameters?.role === "incoming" ? "incoming" : "outgoing";
        const status = event.queryStringParameters?.status;
        if (role === "incoming") {
            if (status === "Draft") {
                return jsonResponse(200, []);
            }
            const items = status
                ? await (0, dynamo_1.listHandoversByRecipient)(user.userId, status)
                : [
                    ...(await (0, dynamo_1.listHandoversByRecipient)(user.userId, "Shared")),
                    ...(await (0, dynamo_1.listHandoversByRecipient)(user.userId, "Acknowledged")),
                ];
            return jsonResponse(200, items);
        }
        const items = await (0, dynamo_1.listHandoversBySender)(user.userId, status);
        return jsonResponse(200, items);
    }
    catch (err) {
        if (err instanceof auth_1.HttpError) {
            return jsonResponse(err.statusCode, { error: err.code, message: err.message });
        }
        return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to list handovers." });
    }
}
//# sourceMappingURL=listHandovers.js.map
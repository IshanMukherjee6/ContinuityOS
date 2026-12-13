"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateAiSummaryHandler = generateAiSummaryHandler;
const auth_1 = require("../lib/auth");
const dynamo_1 = require("../lib/dynamo");
const ai_1 = require("../lib/ai");
function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    };
}
async function generateAiSummaryHandler(event) {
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
        const prompt = (0, ai_1.buildSanitizedAiPrompt)(handover);
        const rawOutput = await (0, ai_1.invokeSummaryModel)(prompt);
        const validated = (0, ai_1.parseAndValidateAiOutput)(rawOutput);
        return jsonResponse(200, validated);
    }
    catch (err) {
        if (err instanceof auth_1.HttpError) {
            return jsonResponse(err.statusCode, { error: err.code, message: err.message });
        }
        return jsonResponse(503, {
            error: "AI_UNAVAILABLE",
            message: "AI summary is currently unavailable. Please continue manually.",
        });
    }
}
//# sourceMappingURL=generateAiSummary.js.map
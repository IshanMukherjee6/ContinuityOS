"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.aiExitInterviewHandler = aiExitInterviewHandler;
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
async function aiExitInterviewHandler(event) {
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
        const parsedBody = event.body ? JSON.parse(event.body) : {};
        const input = (0, ai_1.validateInterviewRequest)(parsedBody);
        const prompt = (0, ai_1.buildInterviewPrompt)(handover, input);
        const rawOutput = await (0, ai_1.invokeSummaryModel)(prompt);
        const allowedReqIds = new Set(input.requirements.map((r) => r.requirement_id));
        const validated = (0, ai_1.parseAndValidateInterviewOutput)(rawOutput, allowedReqIds);
        return jsonResponse(200, validated);
    }
    catch (err) {
        if (err instanceof auth_1.HttpError) {
            return jsonResponse(err.statusCode, { error: err.code, message: err.message });
        }
        if (err instanceof SyntaxError) {
            return jsonResponse(400, { error: "INVALID_JSON", message: "Malformed JSON body." });
        }
        return jsonResponse(503, {
            error: "AI_UNAVAILABLE",
            message: "AI Exit Interview is currently unavailable. Please continue manually.",
        });
    }
}
//# sourceMappingURL=aiExitInterview.js.map
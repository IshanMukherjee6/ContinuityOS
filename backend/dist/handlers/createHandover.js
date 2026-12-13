"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createHandoverHandler = createHandoverHandler;
const crypto_1 = require("crypto");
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
async function createHandoverHandler(event) {
    try {
        const user = (0, auth_1.getAuthenticatedUser)(event);
        const parsedBody = event.body ? JSON.parse(event.body) : {};
        const input = (0, validation_1.validateDraftInput)(parsedBody);
        const now = new Date().toISOString();
        const handover = {
            handover_id: (0, crypto_1.randomUUID)(),
            title: input.title ?? "",
            description: input.description ?? "",
            category: input.category,
            priority: input.priority ?? "Medium",
            sender_user_id: user.userId,
            recipient_user_ids: input.recipient_user_ids ?? [],
            status: "Draft",
            context: input.context ?? "",
            completed_work: input.completed_work ?? [],
            pending_tasks: input.pending_tasks ?? [],
            blockers: input.blockers ?? [],
            decisions: input.decisions ?? [],
            references: input.references ?? [],
            created_at: now,
            updated_at: now,
            shared_at: null,
            acknowledged_at: null,
        };
        await (0, dynamo_1.putHandover)(handover);
        await (0, activity_1.recordActivityEvent)({
            handover_id: handover.handover_id,
            actor_user_id: user.userId,
            event_type: "created",
        });
        return jsonResponse(201, handover);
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
        return jsonResponse(500, { error: "INTERNAL_ERROR", message: "Failed to create handover." });
    }
}
//# sourceMappingURL=createHandover.js.map
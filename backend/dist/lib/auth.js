"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HttpError = void 0;
exports.getAuthenticatedUser = getAuthenticatedUser;
exports.assertCanReadHandover = assertCanReadHandover;
exports.assertCanEditHandover = assertCanEditHandover;
exports.assertCanShareHandover = assertCanShareHandover;
exports.assertCanAcknowledgeHandover = assertCanAcknowledgeHandover;
exports.assertCanArchiveHandover = assertCanArchiveHandover;
class HttpError extends Error {
    statusCode;
    code;
    details;
    constructor(statusCode, code, message, details) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
    }
}
exports.HttpError = HttpError;
/**
 * Extracts the authenticated user from API Gateway JWT authorizer claims.
 * Never trusts client-supplied user IDs in request bodies or query params.
 */
function getAuthenticatedUser(event) {
    const authorizer = event.requestContext?.authorizer;
    const claims = authorizer?.jwt?.claims;
    const sub = claims?.sub;
    if (typeof sub !== "string" || sub.trim().length === 0) {
        throw new HttpError(401, "UNAUTHORIZED", "Missing or invalid authentication token.");
    }
    return {
        userId: sub,
        email: typeof claims?.email === "string" ? claims.email : undefined,
        displayName: typeof claims?.name === "string" ? claims.name : undefined,
    };
}
function assertCanReadHandover(userId, handover) {
    const isSender = handover.sender_user_id === userId;
    const isRecipient = handover.status !== "Draft" && handover.recipient_user_ids.includes(userId);
    if (!isSender && !isRecipient) {
        throw new HttpError(403, "FORBIDDEN", "You do not have permission to access this handover.");
    }
}
function assertCanEditHandover(userId, handover) {
    if (handover.sender_user_id !== userId) {
        throw new HttpError(403, "FORBIDDEN", "Only the sender can edit this handover.");
    }
    if (handover.status !== "Draft") {
        throw new HttpError(409, "INVALID_STATE", `Handovers in ${handover.status} state cannot be edited.`);
    }
}
function assertCanShareHandover(userId, handover) {
    if (handover.sender_user_id !== userId) {
        throw new HttpError(403, "FORBIDDEN", "Only the sender can share this handover.");
    }
}
function assertCanAcknowledgeHandover(userId, handover) {
    if (!handover.recipient_user_ids.includes(userId)) {
        throw new HttpError(403, "FORBIDDEN", "Only an authorized recipient can acknowledge this handover.");
    }
    if (handover.status !== "Shared" && handover.status !== "Acknowledged") {
        throw new HttpError(409, "INVALID_STATE", `Cannot acknowledge a handover in ${handover.status} state.`);
    }
}
function assertCanArchiveHandover(userId, handover) {
    if (handover.sender_user_id !== userId) {
        throw new HttpError(403, "FORBIDDEN", "Only the owner can archive this handover.");
    }
}
//# sourceMappingURL=auth.js.map
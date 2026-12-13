import type { APIGatewayProxyEventV2 } from "aws-lambda";
import type { Handover } from "../types/handover";

export interface AuthenticatedUser {
  userId: string;
  email?: string;
  displayName?: string;
}

export class HttpError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/**
 * Extracts the authenticated user from API Gateway JWT authorizer claims.
 * Never trusts client-supplied user IDs in request bodies or query params.
 */
export function getAuthenticatedUser(event: APIGatewayProxyEventV2): AuthenticatedUser {
  const authorizer = (event.requestContext as unknown as {
    authorizer?: { jwt?: { claims?: Record<string, unknown> } };
  })?.authorizer;

  const claims = authorizer?.jwt?.claims;
  const sub = claims?.sub;

  if (claims?.token_use !== "access" || typeof sub !== "string" || sub.trim().length === 0) {
    throw new HttpError(401, "UNAUTHORIZED", "Missing or invalid authentication token.");
  }

  return {
    userId: sub,
    email: typeof claims?.email === "string" ? claims.email : undefined,
    displayName: typeof claims?.name === "string" ? claims.name : undefined,
  };
}

export function isVisibleToRecipient(userId: string, handover: Handover): boolean {
  const published = handover.status === "Shared" || handover.status === "Acknowledged" ||
    (handover.status === "Archived" && Boolean(handover.shared_at));
  return published && handover.recipient_user_ids.includes(userId);
}

export function assertCanReadHandover(userId: string, handover: Handover): void {
  const isSender = handover.sender_user_id === userId;
  if (!isSender && !isVisibleToRecipient(userId, handover)) {
    throw new HttpError(403, "FORBIDDEN", "You do not have permission to access this handover.");
  }
}

export function assertCanEditHandover(userId: string, handover: Handover): void {
  if (handover.sender_user_id !== userId) {
    throw new HttpError(403, "FORBIDDEN", "Only the sender can edit this handover.");
  }
  if (handover.status !== "Draft") {
    throw new HttpError(409, "INVALID_STATE", `Handovers in ${handover.status} state cannot be edited.`);
  }
}

export function assertCanShareHandover(userId: string, handover: Handover): void {
  if (handover.sender_user_id !== userId) {
    throw new HttpError(403, "FORBIDDEN", "Only the sender can share this handover.");
  }
}

export function assertCanAcknowledgeHandover(userId: string, handover: Handover): void {
  if (handover.sender_user_id === userId || handover.recipient_user_ids.length !== 1 || !handover.recipient_user_ids.includes(userId)) {
    throw new HttpError(403, "FORBIDDEN", "Only an authorized recipient can acknowledge this handover.");
  }
  if (handover.status !== "Shared" && handover.status !== "Acknowledged") {
    throw new HttpError(
      409,
      "INVALID_STATE",
      `Cannot acknowledge a handover in ${handover.status} state.`
    );
  }
}

export function assertCanArchiveHandover(userId: string, handover: Handover): void {
  if (handover.sender_user_id !== userId) {
    throw new HttpError(403, "FORBIDDEN", "Only the owner can archive this handover.");
  }
}

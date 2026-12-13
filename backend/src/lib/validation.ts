import type {
  CreateAttachmentInput,
  CreateOrUpdateHandoverInput,
  Handover,
  HandoverStatus,
  ValidationError,
} from "../types/handover";
import { HttpError } from "./auth";

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_CONTENT_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const DISALLOWED_EXTENSIONS = [
  ".exe",
  ".bat",
  ".cmd",
  ".sh",
  ".ps1",
  ".js",
  ".msi",
  ".dll",
  ".scr",
];

export function validateDraftInput(payload: unknown): CreateOrUpdateHandoverInput {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new HttpError(400, "INVALID_PAYLOAD", "Request body must be a JSON object.");
  }

  const raw = payload as Record<string, unknown>;
  const errors: ValidationError[] = [];

  if (raw.requirement_ids !== undefined && (
    !Array.isArray(raw.requirement_ids) || raw.requirement_ids.length > 50 ||
    !raw.requirement_ids.every(id => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(id))
  )) {
    errors.push({ field: "requirement_ids", message: "Expected up to 50 valid requirement IDs of at most 128 characters." });
  }
  if (raw.title !== undefined && typeof raw.title !== "string") {
    errors.push({ field: "title", message: "title must be a string." });
  }
  if (raw.description !== undefined && typeof raw.description !== "string") {
    errors.push({ field: "description", message: "description must be a string." });
  }
  if (raw.context !== undefined && typeof raw.context !== "string") {
    errors.push({ field: "context", message: "context must be a string." });
  }
  if (raw.recipient_user_ids !== undefined) {
    if (
      !Array.isArray(raw.recipient_user_ids) ||
      !raw.recipient_user_ids.every((id) => typeof id === "string" && id.trim() === id && id.length > 0 && id.length <= 128)
    ) {
      errors.push({
        field: "recipient_user_ids",
        message: "recipient_user_ids must be an array of non-empty strings.",
      });
    } else if (raw.recipient_user_ids.length > 1) {
      errors.push({
        field: "recipient_user_ids",
        message: "At most one designated successor is supported for the MVP.",
      });
    }
  }
  if (raw.expectedUpdatedAt !== undefined && typeof raw.expectedUpdatedAt !== "string") {
    errors.push({ field: "expectedUpdatedAt", message: "expectedUpdatedAt must be an ISO string." });
  }

  if (errors.length > 0) {
    throw new HttpError(400, "VALIDATION_ERROR", "Invalid handover input.", errors);
  }

  return {
    requirement_ids: Array.isArray(raw.requirement_ids) ? [...new Set<string>(raw.requirement_ids)] : undefined,
    title: raw.title as string | undefined,
    description: raw.description as string | undefined,
    category: typeof raw.category === "string" ? raw.category : undefined,
    priority: raw.priority as CreateOrUpdateHandoverInput["priority"],
    recipient_user_ids: raw.recipient_user_ids as string[] | undefined,
    context: raw.context as string | undefined,
    completed_work: Array.isArray(raw.completed_work) ? (raw.completed_work as string[]) : undefined,
    pending_tasks: Array.isArray(raw.pending_tasks) ? (raw.pending_tasks as CreateOrUpdateHandoverInput["pending_tasks"]) : undefined,
    blockers: Array.isArray(raw.blockers) ? (raw.blockers as string[]) : undefined,
    decisions: Array.isArray(raw.decisions) ? (raw.decisions as string[]) : undefined,
    references: Array.isArray(raw.references) ? (raw.references as CreateOrUpdateHandoverInput["references"]) : undefined,
    expectedUpdatedAt: raw.expectedUpdatedAt as string | undefined,
  };
}

export function validateReadyToShare(handover: Handover): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!handover.title || handover.title.trim().length === 0) {
    errors.push({ field: "title", message: "Title is required before sharing." });
  }
  if (!handover.recipient_user_ids || handover.recipient_user_ids.length === 0) {
    errors.push({
      field: "recipient_user_ids",
      message: "One designated successor is required before sharing.",
    });
  } else if (handover.recipient_user_ids.length > 1) {
    errors.push({
      field: "recipient_user_ids",
      message: "At most one designated successor is supported for the MVP.",
    });
  } else if (handover.recipient_user_ids.includes(handover.sender_user_id)) {
    errors.push({
      field: "recipient_user_ids",
      message: "Sender cannot share a handover with themselves.",
    });
  }
  if (
    (!handover.context || handover.context.trim().length === 0) &&
    !handover.pending_tasks.some(task => typeof task?.title === "string" && task.title.trim().length > 0)
  ) {
    errors.push({
      field: "context",
      message: "Provide either context or at least one pending task before sharing.",
    });
  }

  return errors;
}

export function validateAttachmentRequest(input: CreateAttachmentInput): void {
  if (typeof input?.file_name !== "string" || input.file_name.length > 200 || /[\\/\r\n]/.test(input.file_name) || input.file_name.trim().length === 0) {
    throw new HttpError(400, "INVALID_ATTACHMENT", "file_name is required.");
  }

  const lowerName = input.file_name.toLowerCase();
  if (DISALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
    throw new HttpError(400, "DISALLOWED_FILE_TYPE", "Executable file types are not permitted.");
  }

  if (!ALLOWED_CONTENT_TYPES.has(input.content_type)) {
    throw new HttpError(
      400,
      "DISALLOWED_MIME_TYPE",
      `Unsupported content_type: ${input.content_type}`
    );
  }

  if (!Number.isSafeInteger(input.size_bytes) || input.size_bytes <= 0 || input.size_bytes > MAX_ATTACHMENT_BYTES) {
    throw new HttpError(
      400,
      "INVALID_FILE_SIZE",
      `File size must be between 1 byte and ${MAX_ATTACHMENT_BYTES} bytes.`
    );
  }
}

const VALID_TRANSITIONS: Record<HandoverStatus, HandoverStatus[]> = {
  Draft: ["Shared", "Archived"],
  Shared: ["Acknowledged", "Archived"],
  Acknowledged: ["Archived"],
  Archived: [],
};

export function assertValidStatusTransition(
  current: HandoverStatus,
  next: HandoverStatus
): void {
  if (current === next) {
    return;
  }
  if (!VALID_TRANSITIONS[current].includes(next)) {
    throw new HttpError(
      409,
      "INVALID_STATE_TRANSITION",
      `Cannot transition handover from ${current} to ${next}.`
    );
  }
}

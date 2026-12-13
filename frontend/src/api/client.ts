import type {
  AiSummaryOutput, AiExitInterviewRequest, AiExitInterviewResponse, Attachment, CreateAttachmentInput,
  ValidationError,
  CreateOrUpdateHandoverInput,
  Handover,
  HandoverDetailResponse,
} from "../../../backend/src/types/handover";
import type { KnowledgeRequirementView, ReadinessReport } from "../features/knowledge-debt/types";
import type { SimulationRequest, SimulationResult, SimulatorContextResponse } from "../features/graduation-simulator/types";
import { cognito } from "../auth/cognito.ts";
import { liveConfig, type LiveConfig } from "../auth/config.ts";

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ValidationError[];

  constructor(status: number, code: string, message: string, details?: ValidationError[]) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const messages: Record<number, string> = {
  400: "Check the submitted fields and try again.",
  401: "Your session was rejected. Please sign in again.",
  403: "You do not have permission for this action.",
  404: "This record is unavailable.",
  409: "This handover changed. Reopen the latest version before retrying.",
};

export function createApiRequest(config: LiveConfig, auth: typeof cognito, send: typeof fetch = fetch) {
  return async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
    if (config.error) throw new ApiRequestError(0, "CONFIGURATION", config.error);
    if (!path.startsWith("/") || path.startsWith("//")) {
      throw new ApiRequestError(0, "INVALID_PATH", "Expected a relative API path.");
    }
    const session = auth.getSignal();
    let token;
    try {
      token = await auth.getAccessToken();
    } catch {
      throw new ApiRequestError(401, "UNAUTHENTICATED", "Sign in to continue.");
    }
    const signal = options.signal ? AbortSignal.any([session, options.signal]) : session;
    signal.throwIfAborted();
    const headers = new Headers(options.headers);
    headers.set("Content-Type", "application/json");
    headers.set("Authorization", "Bearer " + token);
    let response: Response;
    try {
      response = await send(config.baseUrl + path, {
        ...options, headers, signal, redirect: "error", cache: "no-store",
      });
    } catch {
      signal.throwIfAborted();
      throw new ApiRequestError(0, "NETWORK", "Cannot reach the API. Check your connection and try again.");
    }

    const status = response.status;
    const body = await response.json().catch(() => undefined);
    signal.throwIfAborted();
    if (!response.ok) {
      // Never replay a mutation after an authentication failure.
      if (status === 401) void auth.signOut(messages[401]);
      const details = Array.isArray(body?.details)
        ? body.details.filter((item: unknown): item is ValidationError =>
            !!item && typeof item === "object" && "field" in item && typeof item.field === "string" &&
            "message" in item && typeof item.message === "string")
        : undefined;
      const code = typeof body?.error === "string" ? body.error : "HTTP_" + status;
      const fallback = messages[status] ?? (status >= 500
        ? "The service is unavailable. Please try again later." : "The request failed.");
      const message = status < 500 && status !== 401 && typeof body?.message === "string"
        ? body.message : fallback;
      const hint = status === 400 && details?.length ? " " + details[0].message : "";
      throw new ApiRequestError(status, code, message + hint, details);
    }
    if (body === undefined) throw new ApiRequestError(status, "INVALID_RESPONSE", "The API returned an invalid response.");
    return body as T;
  };
}

export const apiRequest = createApiRequest(liveConfig, cognito);

export async function fetchHandovers(
  role: "incoming" | "outgoing"
): Promise<Handover[]> {
  return apiRequest<Handover[]>(`/handovers?role=${role}`);
}

export async function fetchHandoverDetail(
  handoverId: string
): Promise<HandoverDetailResponse> {
  return apiRequest<HandoverDetailResponse>(`/handovers/${handoverId}`);
}

export async function saveHandoverDraft(
  handoverId: string | null,
  input: CreateOrUpdateHandoverInput
): Promise<Handover> {
  if (handoverId) {
    return apiRequest<Handover>(`/handovers/${handoverId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }
  return apiRequest<Handover>("/handovers", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function shareHandover(
  handoverId: string,
  recipientUserIds: string[]
): Promise<Handover> {
  return apiRequest<Handover>(`/handovers/${handoverId}/share`, {
    method: "POST",
    body: JSON.stringify({ recipient_user_ids: recipientUserIds }),
  });
}

export async function acknowledgeHandover(
  handoverId: string
): Promise<Handover> {
  return apiRequest<Handover>(`/handovers/${handoverId}/acknowledge`, {
    method: "POST",
  });
}

export async function requestAiSummary(
  handoverId: string
): Promise<AiSummaryOutput> {
  return apiRequest<AiSummaryOutput>(`/handovers/${handoverId}/ai-summary`, {
    method: "POST",
  });
}

export function featureApi(request: typeof apiRequest) {
  const filter = (id?: string) => id ? "?departmentId=" + encodeURIComponent(id) : "";
  const path = (id: string) => "/handovers/" + encodeURIComponent(id);
  const attachment = (id: string, file: string) => path(id) + "/attachments/" + encodeURIComponent(file);
  const post = (body?: unknown) => ({ method: "POST", body: JSON.stringify(body) });
  return {
    fetchReadiness: (departmentId?: string) => request<ReadinessReport>("/readiness" + filter(departmentId)),
    async fetchRequirements(departmentId?: string) {
      const result = await request<{ requirements: KnowledgeRequirementView[] }>("/requirements" + filter(departmentId));
      if (!Array.isArray(result?.requirements)) throw new Error("Invalid knowledge requirements response.");
      return result.requirements;
    },
    fetchContext: () => request<SimulatorContextResponse>("/simulator/context"),
    runSimulation: (input: SimulationRequest) => request<SimulationResult>("/simulator/run", post(input)),
    async submitAiExitInterviewTurn(id: string, input: AiExitInterviewRequest) {
      const result = await request<AiExitInterviewResponse>(path(id) + "/ai-interview", post(input));
      if (!result || !["continue", "ready_for_review"].includes(result.status) ||
          typeof result.summary !== "string" || !(result.nextQuestion === null || typeof result.nextQuestion === "string") ||
          !Array.isArray(result.knowledgeItems) || !result.knowledgeItems.every(item =>
            typeof item?.title === "string" && typeof item.content === "string" &&
            (item.requirement_id === null || input.requirements.some(r => r.requirement_id === item.requirement_id))) ||
          !Array.isArray(result.missingRequirements) || !result.missingRequirements.every(item =>
            typeof item?.reason === "string" && typeof item.requirement_id === "string")) {
        throw new Error("Invalid interview response. Continue editing manually.");
      }
      return result;
    },
    createAttachmentUpload: (id: string, input: CreateAttachmentInput) =>
      request<{ attachment: Attachment; upload_url: string }>(path(id) + "/attachments", post(input)),
    verifyAttachmentUpload: (id: string, file: string) =>
      request<{ attachment: Attachment }>(attachment(id, file) + "/verify", post()),
    getAttachmentDownload: (id: string, file: string) =>
      request<{ attachment: Attachment; download_url: string }>(attachment(id, file)),
  };
}

export const {
  fetchReadiness, fetchRequirements, fetchContext, runSimulation, submitAiExitInterviewTurn,
  createAttachmentUpload, verifyAttachmentUpload, getAttachmentDownload,
} = featureApi(apiRequest);

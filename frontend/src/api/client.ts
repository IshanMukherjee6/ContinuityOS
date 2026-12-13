import type {
  AiExitInterviewRequest,
  AiExitInterviewResponse,
  AiSummaryOutput,
  CreateOrUpdateHandoverInput,
  Handover,
  HandoverDetailResponse,
} from "../../../backend/src/types/handover";
import { getAccessToken } from "../auth/cognito";

const API_BASE_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ||
  "";

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
    };
    throw new Error(errBody.message || errBody.error || `Request failed (${response.status})`);
  }

  return (await response.json()) as T;
}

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

export async function submitAiExitInterviewTurn(
  handoverId: string,
  payload: AiExitInterviewRequest
): Promise<AiExitInterviewResponse> {
  return apiRequest<AiExitInterviewResponse>(
    `/handovers/${handoverId}/ai-interview`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

import type { Handover, CreateOrUpdateHandoverInput } from "../../../backend/src/types/handover";

export type HandoverApi = Pick<typeof import("./client"),
  "fetchHandovers" | "fetchHandoverDetail" | "saveHandoverDraft" | "shareHandover" | "acknowledgeHandover">;

export async function submitDraft(
  api: HandoverApi, previous: Handover | null, input: CreateOrUpdateHandoverInput,
  share: boolean, remember: (saved: Handover) => void,
) {
  const saved = await api.saveHandoverDraft(previous?.handover_id ?? null, {
    ...input, expectedUpdatedAt: previous?.updated_at,
  });
  remember(saved);
  if (!share) return saved;
  try {
    return await api.shareHandover(saved.handover_id, saved.recipient_user_ids);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Check your connection and retry.";
    throw new Error("Draft saved. Sharing failed. " + reason);
  }
}

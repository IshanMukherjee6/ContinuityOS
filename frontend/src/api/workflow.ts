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

export function editableDraft(h: Handover | null, userId?: string) {
  return !!h && h.status === "Draft" && h.sender_user_id === userId;
}

export function requirementPatch(ids: string[] | undefined, valid: string[]) {
  if (ids === undefined) return {};
  if (ids.length > 50 || ids.some(id => !valid.includes(id) || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(id))) {
    throw new Error("Remove unavailable requirements or retry loading your organisation.");
  }
  return { requirement_ids: [...new Set(ids)] };
}

export function mergeApproved(context: string, links: string[], items: { title: string; content: string; requirement_id: string | null }[], summary: string) {
  return {
    context: [context, summary, ...items.map(item => item.title + "\n" + item.content)].filter(Boolean).join("\n\n"),
    links: [...new Set([...links, ...items.flatMap(item => item.requirement_id ? [item.requirement_id] : [])])],
  };
}

export function intelligenceMode(demo: boolean) {
  return demo ? { liveMode: false, modeLabel: "Fictional demo" }
    : { liveMode: true, modeLabel: "Live organisation" };
}

export function successorIds(selection: string, currentId: string | undefined, members: { member_id: string }[],
  savedId?: string) {
  if (!selection) return [];
  if (selection === currentId || (selection !== savedId && !members.some(m => m.member_id === selection))) {
    throw new Error("Choose another member from your organisation.");
  }
  return [selection];
}

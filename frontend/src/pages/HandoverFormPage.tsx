import React, { useState } from "react";
import type { Handover } from "../../../backend/src/types/handover";
import { saveHandoverDraft, shareHandover } from "../api/client";

interface HandoverFormPageProps {
  unavailableReason?: string;
  initialHandover?: Handover | null;
  onSaved: (handover: Handover) => void;
  onCancel: () => void;
}

export const HandoverFormPage: React.FC<HandoverFormPageProps> = ({
  initialHandover,
  unavailableReason,
  onSaved,
  onCancel,
}) => {
  const [title, setTitle] = useState(initialHandover?.title ?? "");
  const [description, setDescription] = useState(initialHandover?.description ?? "");
  const [recipientsRaw, setRecipientsRaw] = useState(
    initialHandover?.recipient_user_ids.join(", ") ?? ""
  );
  const [context, setContext] = useState(initialHandover?.context ?? "");
  const [completedRaw, setCompletedRaw] = useState(
    initialHandover?.completed_work.join("\n") ?? ""
  );
  const [blockersRaw, setBlockersRaw] = useState(
    initialHandover?.blockers.join("\n") ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildPayload = () => ({
    title: title.trim(),
    description: description.trim(),
    recipient_user_ids: recipientsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    context: context.trim(),
    completed_work: completedRaw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    blockers: blockersRaw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    expectedUpdatedAt: initialHandover?.updated_at,
  });

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unavailableReason) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveHandoverDraft(
        initialHandover?.handover_id ?? null,
        buildPayload()
      );
      onSaved(saved);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save draft.");
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    if (unavailableReason) return;
    setSaving(true);
    setError(null);
    try {
      const payload = buildPayload();
      const saved = await saveHandoverDraft(
        initialHandover?.handover_id ?? null,
        payload
      );
      const shared = await shareHandover(
        saved.handover_id,
        payload.recipient_user_ids
      );
      onSaved(shared);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to share handover.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="handover-form-page">
      <h1>{initialHandover ? "Edit Handover" : "Create Handover"}</h1>
      {unavailableReason && <p className="notice" role="status">Preview only. Changes cannot be saved or shared. {unavailableReason}</p>}
      <p>Do not store passwords, API keys, or access tokens in handover content.</p>

      <form onSubmit={handleSaveDraft}>
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Short Description
          <input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label>
          Recipient User IDs (comma-separated)
          <input
            value={recipientsRaw}
            onChange={(e) => setRecipientsRaw(e.target.value)}
          />
        </label>
        <label>
          Current Situation / Context
          <textarea value={context} onChange={(e) => setContext(e.target.value)} />
        </label>
        <label>
          Completed Work (one per line)
          <textarea
            value={completedRaw}
            onChange={(e) => setCompletedRaw(e.target.value)}
          />
        </label>
        <label>
          Blockers & Risks (one per line)
          <textarea
            value={blockersRaw}
            onChange={(e) => setBlockersRaw(e.target.value)}
          />
        </label>

        {error && <p role="alert">{error}</p>}

        <div>
          <button type="submit" disabled={saving || !!unavailableReason}>
            Save Draft
          </button>
          <button type="button" disabled={saving || !!unavailableReason} onClick={handleShare}>
            Share Handover
          </button>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </main>
  );
};

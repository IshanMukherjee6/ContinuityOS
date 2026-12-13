import React, { useState } from "react";
import type { Handover } from "../../../backend/src/types/handover";
import { useWorkspace } from "../api/workspace";
import { submitDraft } from "../api/workflow";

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
  const { demo, api } = useWorkspace();
  const [saved, setSaved] = useState(initialHandover ?? null);
  const [tasks, setTasks] = useState(initialHandover?.pending_tasks ?? []);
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
    pending_tasks: tasks.filter(task => task.title.trim()),
  });

  const submit = async (share: boolean) => {
    if (saving || unavailableReason) return;
    setSaving(true);
    setError(null);
    try {
      onSaved(await submitDraft(api, saved, buildPayload(), share, setSaved));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unable to save handover.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="handover-form-page">
      <h1>{saved ? "Edit Handover" : "Create Handover"}</h1>
      {unavailableReason && <p className="notice" role="status">Preview only. Changes cannot be saved or shared. {unavailableReason}</p>}
      <p>Do not store passwords, API keys, or access tokens in handover content.</p>

      <form onSubmit={event => { event.preventDefault(); void submit(false); }}>
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Short Description
          <input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        {demo ? (
          <label>
            Recipient
            <select value={recipientsRaw} onChange={e => setRecipientsRaw(e.target.value)}>
              <option value="">Choose later</option>
              {demo.members.filter(m => m.id !== demo.current()?.id).map(m =>
                <option key={m.id} value={m.id}>{m.name} · {m.role}</option>
              )}
            </select>
          </label>
        ) : <label>
          Recipient User IDs (comma-separated)
          <input
            value={recipientsRaw}
            onChange={(e) => setRecipientsRaw(e.target.value)}
          />
        </label>}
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
        <section className="tasks">
          <h2>Pending tasks</h2>
          {tasks.map((task, index) => (
            <div key={task.id}>
              <input aria-label={"Task " + (index + 1)} value={task.title} placeholder="Task title"
                onChange={e => setTasks(tasks.map(t => t.id === task.id ? { ...t, title: e.target.value } : t))} />
              <button type="button" className="quiet" onClick={() => setTasks(tasks.filter(t => t.id !== task.id))}>Remove</button>
            </div>
          ))}
          <button type="button" className="quiet" onClick={() => setTasks([...tasks, {
            id: crypto.randomUUID(), title: "", description: "", status: "Pending", due_date: null,
          }])}>+ Add task</button>
        </section>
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
            {saving ? "Saving…" : "Save Draft"}
          </button>
          <button type="button" disabled={saving || !!unavailableReason} onClick={() => submit(true)}>
            Share Handover
          </button>
          <button type="button" className="quiet" disabled={saving} onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </main>
  );
};

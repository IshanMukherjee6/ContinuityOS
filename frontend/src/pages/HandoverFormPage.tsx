import React, { useState } from "react";
import type { Handover } from "../../../backend/src/types/handover";
import { useWorkspace } from "../api/workspace";
import { Icon } from "../components/Elements";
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
    <main className="editor">
      <header className="page-heading">
        <div>
          <h1>{saved ? "Edit draft" : "New handover"}</h1>
          <p>Save a draft at any point. Share when your successor has what they need.</p>
        </div>
      </header>
      {unavailableReason && <p className="notice" role="status">Preview only. {unavailableReason}</p>}
      <form onSubmit={event => { event.preventDefault(); void submit(false); }}>
        <section className="panel fields">
          <h2><Icon name="file" />Handover details</h2>
          <div className="pair">
            <label>Title
              <input value={title} onChange={e => setTitle(e.target.value)} placeholder="What are you handing over?" />
            </label>
            {demo ? (
              <label>Recipient
                <select value={recipientsRaw} onChange={e => setRecipientsRaw(e.target.value)}>
                  <option value="">Choose later</option>
                  {demo.members.filter(m => m.id !== demo.current()?.id).map(m =>
                    <option key={m.id} value={m.id}>{m.name} · {m.role}</option>
                  )}
                </select>
              </label>
            ) : <label>Recipient user IDs (comma-separated)
              <input value={recipientsRaw} onChange={e => setRecipientsRaw(e.target.value)} />
            </label>}
          </div>
          <label>Short description
            <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Summarise the responsibility" />
          </label>
        </section>
        <section className="panel fields">
          <h2><Icon name="layers" />Work and context</h2>
          <label>Current situation
            <textarea value={context} onChange={e => setContext(e.target.value)} placeholder="What should the next person know before they start?" />
          </label>
          <div className="pair">
            <label>Completed work
              <textarea value={completedRaw} onChange={e => setCompletedRaw(e.target.value)} placeholder="One item per line" />
            </label>
            <label>Blockers and risks
              <textarea value={blockersRaw} onChange={e => setBlockersRaw(e.target.value)} placeholder="One item per line" />
            </label>
          </div>
          <div className="tasks">
            <h3>Pending tasks</h3>
            {tasks.map((task, index) => (
              <div key={task.id}>
                <input aria-label={"Task " + (index + 1)} value={task.title} placeholder="Task title"
                  onChange={e => setTasks(tasks.map(t => t.id === task.id ? { ...t, title: e.target.value } : t))} />
                <button type="button" className="quiet" aria-label={"Remove task " + (index + 1)}
                  onClick={() => setTasks(tasks.filter(t => t.id !== task.id))}><Icon name="close" />Remove</button>
              </div>
            ))}
            <button type="button" className="quiet" onClick={() => setTasks([...tasks, {
              id: crypto.randomUUID(), title: "", description: "", status: "Pending", due_date: null,
            }])}><Icon name="plus" />Add task</button>
          </div>
        </section>
        <small className="guidance"><Icon name="lock" size={16} />Keep passwords, API keys and access tokens out of handovers.</small>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="quiet" disabled={saving} onClick={onCancel}>Cancel</button>
          <button type="submit" className="secondary" disabled={saving || !!unavailableReason}>
            {saving ? "Saving…" : "Save draft"}
          </button>
          <button type="button" disabled={saving || !!unavailableReason} onClick={() => submit(true)}>
            <Icon name="send" size={17} />Share handover
          </button>
        </div>
      </form>
    </main>
  );
};

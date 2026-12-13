import React, { useEffect, useState } from "react";
import type { Handover } from "../../../backend/src/types/handover";
import { useWorkspace } from "../api/workspace";
import { Icon } from "../components/Elements";
import { ExitInterviewPanel } from "../features/exit-interview";
import type { KnowledgeRequirementView } from "../features/knowledge-debt/types";
import type { SimulatorMember } from "../features/graduation-simulator/types";
import { submitAiExitInterviewTurn } from "../api/client";
import { editableDraft, mergeApproved, requirementPatch, submitDraft, successorIds } from "../api/workflow";

interface HandoverFormPageProps {
  unavailableReason?: string;
  requirementId?: string;
  departmentId?: string;
  initialHandover?: Handover | null;
  onSaved: (handover: Handover) => void;
  onCancel: () => void;
}

export const HandoverFormPage: React.FC<HandoverFormPageProps> = ({
  initialHandover, requirementId, departmentId,
  unavailableReason,
  onSaved,
  onCancel,
}) => {
  const { demo, api, intelligence, identity } = useWorkspace();
  const [requirements, setRequirements] = useState<KnowledgeRequirementView[]>([]);
  const [members, setMembers] = useState<SimulatorMember[]>([]);
  const [links, setLinks] = useState<string[] | undefined>(requirementId ? [requirementId] : initialHandover?.requirement_ids);
  const [category, setCategory] = useState(initialHandover?.category ?? "");
  const [interview, setInterview] = useState(false);
  const [approved, setApproved] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    Promise.all([intelligence.fetchContext(), intelligence.fetchRequirements()]).then(([directory, list]) => {
      if (!active) return;
      setMembers(directory.members);
      setRequirements(list);
      const selected = list.find(r => r.requirement_id === requirementId && r.department_id === departmentId);
      if (selected) {
        setTitle(t => t || selected.title);
        setCategory(c => c || selected.department_name);
      } else if (requirementId) throw new Error("The selected requirement is no longer available.");
      if (initialHandover && initialHandover.requirement_ids === undefined) {
        const legacy = list.filter(r => r.handover_id === initialHandover.handover_id);
        if (legacy.length) setLinks(legacy.map(r => r.requirement_id));
      }
    }).catch(err => {
      if (active) setLoadError(err instanceof Error ? err.message : "Could not load organisation details.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [intelligence, initialHandover, requirementId, departmentId, attempt]);
  const linked = requirements.filter(r => links?.includes(r.requirement_id));
  const [saved, setSaved] = useState(initialHandover ?? null);
  const [tasks, setTasks] = useState(initialHandover?.pending_tasks ?? []);
  const [title, setTitle] = useState(initialHandover?.title ?? "");
  const [description, setDescription] = useState(initialHandover?.description ?? "");
  const [successor, setRecipientsRaw] = useState(
    initialHandover?.recipient_user_ids[0] ?? ""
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
    category: category.trim(),
    ...requirementPatch(links, requirements.map(r => r.requirement_id)),
    recipient_user_ids: successorIds(successor, identity?.id, members, saved?.recipient_user_ids[0]),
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
      if (share && !successor) throw new Error("Choose a successor before sharing.");
      if (loadError && requirementId && links?.includes(requirementId)) throw new Error(loadError);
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
              <input maxLength={256} value={title} onChange={e => setTitle(e.target.value)} placeholder="What are you handing over?" />
            </label>
            <label>Successor
              <select value={successor} disabled={loading || !!loadError} onChange={e => setRecipientsRaw(e.target.value)}>
                <option value="">Choose later</option>
                {successor && !members.some(m => m.member_id === successor) &&
                  <option value={successor}>Keep saved successor</option>}
                {members.filter(m => !demo || m.member_id !== identity?.id).map(m =>
                  <option key={m.member_id} value={m.member_id}>{m.name} &middot; {m.role_title}</option>)}
              </select>
            </label>
          </div>
          {loading && <div className="loading-panel" role="status" aria-busy="true"><div className="loading-bar" aria-hidden="true" /><p>Loading members and requirements...</p></div>}
          {loadError && <div role="alert" className="after-transfer"><span>{loadError}</span> <button type="button" className="secondary kd-btn-sm" onClick={() => retry(n => n + 1)}>Retry</button></div>}
          <label>Category<input maxLength={128} value={category} onChange={e => setCategory(e.target.value)} placeholder="Department or role" /></label>
          <label>Linked knowledge requirements
            <select value="" disabled={loading || !requirements.length} onChange={e => setLinks([...(links ?? []), e.target.value])}>
              <option value="" disabled>Choose a requirement to link</option>
              {requirements.filter(r => !links?.includes(r.requirement_id)).map(r =>
                <option key={r.requirement_id} value={r.requirement_id}>{r.department_name} &middot; {r.title}</option>)}
            </select>
          </label>
          {!!links?.length && <ul className="linked-list">{links.map(id => {
            const r = linked.find(item => item.requirement_id === id);
            return <li key={id}>
              <span>{r ? r.department_name + " \u00b7 " + r.title : id}<small>Linked requirement &middot; {id}</small></span>
              <button type="button" className="quiet" aria-label={"Unlink " + id} onClick={() => setLinks(links.filter(x => x !== id))}>Unlink</button>
            </li>;
          })}</ul>}
          <label>Short description
            <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Summarise the responsibility" />
          </label>
        </section>
        {editableDraft(saved, identity?.id) && saved && <section className="panel fields">
          <h2><Icon name="mic" />AI Exit Interview</h2>
          {demo ? <p>AI interviews are unavailable in the local demo. Add knowledge manually below.</p> : <>
            <p>Review suggestions before adding them to this draft. Save your changes when ready.</p>
            {!interview && <button type="button" className="secondary" disabled={loading || !!loadError || !category.trim()}
              onClick={() => setInterview(true)}>Start interview</button>}
            {!category.trim() && <small>Enter a category to start.</small>}
            {interview && <ExitInterviewPanel handoverId={saved.handover_id} category={category.trim()}
              requirements={(linked.length ? linked : requirements.filter(r => r.department_name === category.trim())).slice(0, 50)
                .map(r => ({ requirement_id: r.requirement_id, label: r.title }))}
              onSubmitTurn={submitAiExitInterviewTurn} onCancel={() => setInterview(false)}
              onApproveKnowledge={(items, summary) => {
                const next = mergeApproved(context, links ?? [], items, summary);
                setContext(next.context);
                if (next.links.length) setLinks(next.links);
                setApproved(true);
                setInterview(false);
              }} />}
          </>}
          {approved && <p role="status">Approved notes added to context. Review and save your draft.</p>}
        </section>}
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
          <button type="submit" className="secondary" disabled={saving || loading || !!unavailableReason}>
            {saving ? "Saving…" : "Save draft"}
          </button>
          <button type="button" disabled={saving || loading || !!unavailableReason} onClick={() => submit(true)}>
            <Icon name="send" size={17} />Share handover
          </button>
        </div>
      </form>
    </main>
  );
};

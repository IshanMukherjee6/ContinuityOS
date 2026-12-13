import { Link } from "react-router-dom";
import React, { useEffect, useState } from "react";
import type {
  AiSummaryOutput,
  HandoverDetailResponse,
} from "../../../backend/src/types/handover";
import { Attachments } from "../components/Attachments";
import { editableDraft } from "../api/workflow";
import { useWorkspace } from "../api/workspace";
import { HandoverFormPage } from "./HandoverFormPage";
import { Icon, StatusBadge } from "../components/Elements";
import { AiSuggestionsPanel } from "../components/AiSuggestionsPanel";

interface HandoverDetailPageProps {
  unavailableReason?: string;
  handoverId: string;
  currentUserId: string;
  onBack: () => void;
}

export const HandoverDetailPage: React.FC<HandoverDetailPageProps> = ({
  handoverId,
  unavailableReason,
  currentUserId,
  onBack,
}) => {
  const { demo, api, displayName } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [revision, setRevision] = useState(0);
  const [detail, setDetail] = useState<HandoverDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [acknowledging, setAcknowledging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptedAi, setAcceptedAi] = useState<AiSummaryOutput | null>(null);

  useEffect(() => {
    if (unavailableReason) return;
    let active = true;
    setLoading(true);
    setError(null);
    api.fetchHandoverDetail(handoverId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load handover.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, handoverId, unavailableReason, revision]);

  const handleAcknowledge = async () => {
    setAcknowledging(true);
    setError(null);
    try {
      await api.acknowledgeHandover(handoverId);
      setFeedback("Receipt acknowledged. Reopen Knowledge Debt to see updated coverage.");
      setRevision(n => n + 1);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to acknowledge.");
    } finally {
      setAcknowledging(false);
    }
  };

  if (unavailableReason) {
    return (
      <main className="panel empty">
        <h1>Handover unavailable</h1>
        <p>{unavailableReason}</p>
        <button type="button" onClick={onBack}>Back to list</button>
      </main>
    );
  }
  if (loading) {
    return (
      <main className="panel loading-panel" role="status" aria-busy="true">
        <div className="loading-bar" aria-hidden="true" />
        <p>Loading handover...</p>
      </main>
    );
  }
  if (error || !detail) return (
    <main className="panel empty">
      <p role="alert">{error || "Handover not found."}</p>
      <button onClick={() => setRevision(n => n + 1)}>Reload handover</button>
      <button className="quiet" onClick={onBack}>Back to list</button>
    </main>
  );

  const { handover, attachments, activity } = detail;
  const isRecipient = handover.recipient_user_ids.includes(currentUserId);
  const editable = editableDraft(handover, currentUserId);

  if (editing && editable) return (
    <HandoverFormPage initialHandover={handover}
      onCancel={() => { setEditing(false); setRevision(n => n + 1); }}
      onSaved={saved => {
        setFeedback(saved.status === "Shared" ? "Handover shared." : "Draft saved.");
        setEditing(false);
        setRevision(n => n + 1);
      }}
    />
  );

  const stamp = (date: string) => new Date(date).toLocaleString(undefined, {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  });

  return (
    <main className="detail">
      <button className="quiet back" type="button" onClick={onBack}><Icon name="back" />Back to list</button>
      {feedback && <div className="success" role="status">{feedback}</div>}
      <header className="page-heading">
        <div>
          <div className="metadata">
            <StatusBadge status={handover.status} />
            {handover.category && <span className="meta-chip">{handover.category}</span>}
            {handover.priority && <span className="meta-chip">{handover.priority} priority</span>}
          </div>
          <h1>{handover.title || "Untitled draft"}</h1>
          {handover.description && <p>{handover.description}</p>}
        </div>
        {editable && (
          <button onClick={() => { setFeedback(""); setEditing(true); }}><Icon name="edit" />Edit draft</button>
        )}
        {isRecipient && handover.status === "Shared" && (
          <button disabled={acknowledging} onClick={handleAcknowledge}>
            <Icon name="check" />{acknowledging ? "Acknowledging…" : "Acknowledge receipt"}
          </button>
        )}
      </header>

      {handover.status === "Acknowledged" && (
        <div className="after-transfer" role="region" aria-label="Updated continuity links">
          <span><strong>Transfer acknowledged.</strong> Readiness and simulation outcomes now reflect this handover.</span>
          <div className="after-transfer-links">
            <Link to="/knowledge-debt">View updated Knowledge Debt</Link>
            <Link to="/simulator">Rerun simulator</Link>
          </div>
        </div>
      )}

      <div className="detail-layout">
        <div>
          <div className="panel sections">
            <section>
              <h2><Icon name="file" />Context</h2>
              <p>{handover.context || "No context provided."}</p>
            </section>
            <section>
              <h2><Icon name="folder" />Pending tasks</h2>
              {handover.pending_tasks.length ? (
                <ul className="task-bullet-list">
                  {handover.pending_tasks.map(t => (
                    <li key={t.id} className="task-bullet">
                      <strong>{t.title}</strong> &middot; {t.status}
                      {t.owner && " · " + displayName(t.owner)}
                      {t.due_date && " · Due " + t.due_date}
                      {t.description && <p>{t.description}</p>}
                    </li>
                  ))}
                </ul>
              ) : <p>No pending tasks recorded.</p>}
            </section>
            <section>
              <h2><Icon name="check" />Completed work</h2>
              {handover.completed_work.length ? <ul>
                {handover.completed_work.map((item, i) => <li key={i}>{item}</li>)}
              </ul> : <p>No completed work recorded.</p>}
            </section>
            <section>
              <h2><Icon name="lock" />Blockers and risks</h2>
              {handover.blockers.length ? <ul>
                {handover.blockers.map((item, i) => <li key={i}>{item}</li>)}
              </ul> : <p>No blockers recorded.</p>}
            </section>
            {handover.decisions.length > 0 && <section>
              <h2>Decisions</h2>
              <ul>{handover.decisions.map((item, i) => <li key={i}>{item}</li>)}</ul>
            </section>}
            {handover.references.length > 0 && <section>
              <h2>References</h2>
              <ul>{handover.references.map((r, i) => <li key={i}>{r.label} · {r.url}</li>)}</ul>
            </section>}
            {!!handover.requirement_ids?.length && <section>
              <h2>Linked requirements</h2>
              <ul className="req-chips">{handover.requirement_ids.map(id => <li key={id}>{id}</li>)}</ul>
            </section>}
            {demo ? <section><h2>Attachments</h2>
              <p>File transfers are unavailable in the local demo.</p>
              {editable && <p>AI Exit Interview is also unavailable here. Edit the draft to add notes manually.</p>}
            </section> : <Attachments files={attachments} id={handoverId} editable={editable}
              onVerified={() => { setFeedback("Attachment verified."); setRevision(n => n + 1); }} />}
          </div>
          {!demo && editable && <p className="notice">Choose <strong>Edit draft</strong> to start an AI Exit Interview.</p>}
          {!demo && <AiSuggestionsPanel handoverId={handover.handover_id} onAccept={setAcceptedAi} />}
          {acceptedAi && <section className="panel fields">
            <h2>Confirmed AI summary</h2><p>{acceptedAi.summary}</p>
          </section>}
        </div>
        <aside>
          <section className="panel summary">
            <h2><Icon name="team" />Transfer details</h2>
            <dl>
              <dt>Sender</dt><dd>{displayName(handover.sender_user_id)}</dd>
              <dt>Recipient</dt><dd>{handover.recipient_user_ids.map(displayName).join(", ") || "Not selected"}</dd>
              <dt>Updated</dt><dd>{stamp(handover.updated_at)}</dd>
              {handover.shared_at && <><dt>Shared</dt><dd>{stamp(handover.shared_at)}</dd></>}
              {handover.acknowledged_at && <><dt>Acknowledged</dt><dd>{stamp(handover.acknowledged_at)}</dd></>}
            </dl>
          </section>
          <section className="panel summary">
            <h2><Icon name="history" />Activity history</h2>
            <ol className="history">
              {[...activity].reverse().map(ev => (
                <li key={ev.event_id}>
                  <strong>{ev.event_type.replaceAll("_", " ")}</strong> by {displayName(ev.actor_user_id)}
                  <time dateTime={ev.event_timestamp}>{stamp(ev.event_timestamp)}</time>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </main>
  );
};

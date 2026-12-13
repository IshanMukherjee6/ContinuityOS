import React, { useEffect, useState } from "react";
import type {
  AiSummaryOutput,
  HandoverDetailResponse,
} from "../../../backend/src/types/handover";
import { useWorkspace } from "../api/workspace";
import { HandoverFormPage } from "./HandoverFormPage";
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
      setFeedback("Receipt acknowledged.");
      setRevision(n => n + 1);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to acknowledge.");
    } finally {
      setAcknowledging(false);
    }
  };

  if (unavailableReason) {
    return (
      <main className="handover-detail-page">
        <h1>Handover unavailable</h1>
        <p>{unavailableReason}</p>
        <button type="button" onClick={onBack}>Back to Dashboard</button>
      </main>
    );
  }
  if (loading) return <p>Loading handover...</p>;
  if (error || !detail) return (
    <main className="handover-detail-page">
      <p role="alert">{error || "Handover not found."}</p>
      <button onClick={() => setRevision(n => n + 1)}>Reload handover</button>
      <button className="quiet" onClick={onBack}>Back to Dashboard</button>
    </main>
  );

  const { handover, attachments, activity } = detail;
  const isRecipient = handover.recipient_user_ids.includes(currentUserId);
  const editable = handover.status === "Draft" && handover.sender_user_id === currentUserId;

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

  return (
    <main className="handover-detail-page">
      <button className="quiet" type="button" onClick={onBack}>
        Back to Dashboard
      </button>

      {feedback && <div className="success" role="status">{feedback}</div>}
      <header>
        <h1>{handover.title || "(Untitled)"}</h1>
        <p>
          <strong className="badge" data-status={handover.status}>{handover.status}</strong>{" "}
          {handover.category} · {handover.priority}
        </p>
        <p>From {displayName(handover.sender_user_id)} · To {handover.recipient_user_ids.map(displayName).join(", ") || "be selected"}</p>
        {handover.description && <p>{handover.description}</p>}
        {handover.shared_at && (
          <p>Shared: {new Date(handover.shared_at).toLocaleString()}</p>
        )}
        {handover.acknowledged_at && (
          <p>
            Acknowledged: {new Date(handover.acknowledged_at).toLocaleString()}
          </p>
        )}
      </header>
      {editable && <button onClick={() => { setFeedback(""); setEditing(true); }}>Edit draft</button>}

      <section>
        <h2>Context</h2>
        <p>{handover.context || "No context provided."}</p>
      </section>

      <section>
        <h2>Completed Work</h2>
        <ul>
          {handover.completed_work.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Pending Tasks</h2>
        <ul>
          {handover.pending_tasks.map((t) => (
            <li key={t.id}>
              <strong>{t.title}</strong> ({t.status})
              {t.due_date ? ` — Due: ${t.due_date}` : ""}
              {t.description ? `: ${t.description}` : ""}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Blockers</h2>
        <ul>
          {handover.blockers.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      </section>

      {(!demo || attachments.length > 0) && <section>
        <h2>Attachments ({attachments.length})</h2>
        <ul>
          {attachments.map((att) => (
            <li key={att.attachment_id}>
              {att.file_name} ({att.size_bytes} bytes)
            </li>
          ))}
        </ul>
      </section>}

      {isRecipient && handover.status === "Shared" && (
        <button type="button" disabled={acknowledging} onClick={handleAcknowledge}>
          {acknowledging ? "Acknowledging..." : "Acknowledge Receipt"}
        </button>
      )}

      {!demo && <AiSuggestionsPanel
        handoverId={handover.handover_id}
        onAccept={(output) => setAcceptedAi(output)}
      />}

      {acceptedAi && (
        <section>
          <h3>Confirmed AI Summary</h3>
          <p>{acceptedAi.summary}</p>
        </section>
      )}

      <section>
        <h2>Activity History</h2>
        <ul>
          {activity.map((ev) => (
            <li key={ev.event_id}>
              {ev.event_type} by {displayName(ev.actor_user_id)} at{" "}
              {new Date(ev.event_timestamp).toLocaleString()}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
};

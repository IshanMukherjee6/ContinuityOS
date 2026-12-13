import React, { useEffect, useState } from "react";
import type {
  AiSummaryOutput,
  HandoverDetailResponse,
} from "../../../backend/src/types/handover";
import { acknowledgeHandover, fetchHandoverDetail } from "../api/client";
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
  const [detail, setDetail] = useState<HandoverDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [acknowledging, setAcknowledging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptedAi, setAcceptedAi] = useState<AiSummaryOutput | null>(null);

  useEffect(() => {
    if (unavailableReason) return;
    let active = true;
    setLoading(true);
    fetchHandoverDetail(handoverId)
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
  }, [handoverId, unavailableReason]);

  const handleAcknowledge = async () => {
    setAcknowledging(true);
    setError(null);
    try {
      const updated = await acknowledgeHandover(handoverId);
      setDetail((prev) => (prev ? { ...prev, handover: updated } : prev));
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
  if (error) return <p role="alert">{error}</p>;
  if (!detail) return <p>Handover not found.</p>;

  const { handover, attachments, activity } = detail;
  const isRecipient = handover.recipient_user_ids.includes(currentUserId);

  return (
    <main className="handover-detail-page">
      <button type="button" onClick={onBack}>
        Back to Dashboard
      </button>

      <header>
        <h1>{handover.title || "(Untitled)"}</h1>
        <p>
          Status: <strong>{handover.status}</strong> | Sender: {handover.sender_user_id}
        </p>
        {handover.shared_at && (
          <p>Shared: {new Date(handover.shared_at).toLocaleString()}</p>
        )}
        {handover.acknowledged_at && (
          <p>
            Acknowledged: {new Date(handover.acknowledged_at).toLocaleString()}
          </p>
        )}
      </header>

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

      <section>
        <h2>Attachments ({attachments.length})</h2>
        <ul>
          {attachments.map((att) => (
            <li key={att.attachment_id}>
              {att.file_name} ({att.size_bytes} bytes)
            </li>
          ))}
        </ul>
      </section>

      {isRecipient && handover.status === "Shared" && (
        <button type="button" disabled={acknowledging} onClick={handleAcknowledge}>
          {acknowledging ? "Acknowledging..." : "Acknowledge Receipt"}
        </button>
      )}

      <AiSuggestionsPanel
        handoverId={handover.handover_id}
        onAccept={(output) => setAcceptedAi(output)}
      />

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
              {ev.event_type} by {ev.actor_user_id} at{" "}
              {new Date(ev.event_timestamp).toLocaleString()}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
};

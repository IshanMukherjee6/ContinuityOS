import React, { useEffect, useState } from "react";
import type { Handover } from "../../../backend/src/types/handover";
import { useWorkspace } from "../api/workspace";

interface DashboardPageProps {
  unavailableReason?: string;
  onCreateNew: () => void;
  onSelectHandover: (handoverId: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  unavailableReason,
  onCreateNew,
  onSelectHandover,
}) => {
  const { demo, api, displayName } = useWorkspace();
  const [tab, setTab] = useState<"incoming" | "outgoing">("incoming");
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (unavailableReason) return;
    let active = true;
    setHandovers([]);
    setLoading(true);
    setError(null);
    api.fetchHandovers(tab)
      .then((items) => {
        if (active) setHandovers(items);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load handovers.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, tab, unavailableReason]);

  return (
    <main className="dashboard-page">
      <header>
        <div>
          {demo && <p className="eyebrow">{demo.organisation}</p>}
          <h1>Handover Vault</h1>
          <p>People graduate. Knowledge shouldn't.</p>
        </div>
        <button type="button" onClick={onCreateNew}>
          <span aria-hidden="true">＋ </span>
          New Handover
        </button>
      </header>

      <section className="handover-list" aria-label="Handovers">
      <nav aria-label="Handover lists">
        <button
          type="button"
          aria-pressed={tab === "incoming"}
          onClick={() => setTab("incoming")}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v11m-5-5 5 5 5-5M4 14v6h16v-6" /></svg>
          Incoming
        </button>
        <button
          type="button"
          aria-pressed={tab === "outgoing"}
          onClick={() => setTab("outgoing")}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 14V3m-5 5 5-5 5 5M4 14v6h16v-6" /></svg>
          Outgoing
        </button>
      </nav>

      {unavailableReason ? (
        <div className="offline" role="status">
          <svg width="140" height="100" viewBox="0 0 140 100" aria-hidden="true">
            <ellipse cx="70" cy="87" rx="55" ry="5" fill="#eff6ff" />
            <g strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
              <path d="M28 59 40 35h60l12 24v18H28Z" fill="#bfdbfe" stroke="#2563eb" />
              <g transform="rotate(-9 70 45)">
                <rect x="46" y="12" width="50" height="62" rx="5" fill="white" stroke="#2563eb" />
                <path d="M56 26h17m-17 9h29m-29 9h24" stroke="#93b4fa" strokeWidth="4" />
              </g>
              <path d="M28 59h26l6 9h20l6-9h26v19q0 5-5 5H33q-5 0-5-5Z" fill="#dbeafe" stroke="#2563eb" />
              <path d="M111 14v10m-5-5h10M19 38v8m-4-4h8m99 5h4" stroke="#93b4fa" />
            </g>
          </svg>
          <h2>{tab === "incoming" ? "Incoming" : "Outgoing"} handovers unavailable</h2>
          <p>{unavailableReason}</p>
        </div>
      ) : <>
      {loading && <p>Loading handovers...</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && handovers.length === 0 && (
        <p>No {tab} handovers found.</p>
      )}

      <ul>
        {handovers.map((h) => (
          <li key={h.handover_id}>
            <button type="button" onClick={() => onSelectHandover(h.handover_id)}>
              <span className="record-title">
                <strong>{h.title || "(Untitled draft)"}</strong>
                <small>{h.category && h.category + " · "}
                  {tab === "incoming" ? "From " + displayName(h.sender_user_id)
                    : h.recipient_user_ids.length ? "To " + h.recipient_user_ids.map(displayName).join(", ") : "No recipient yet"}
                </small>
              </span>
              <span className="badge" data-status={h.status}>{h.status}</span>
              <small>Updated {new Date(h.updated_at).toLocaleDateString()}</small>
            </button>
          </li>
        ))}
      </ul>
      </>}
      </section>
    </main>
  );
};

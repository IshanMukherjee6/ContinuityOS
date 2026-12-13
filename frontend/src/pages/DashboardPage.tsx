import React, { useEffect, useState } from "react";
import type { Handover } from "../../../backend/src/types/handover";
import { fetchHandovers } from "../api/client";

interface DashboardPageProps {
  onCreateNew: () => void;
  onSelectHandover: (handoverId: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onCreateNew,
  onSelectHandover,
}) => {
  const [tab, setTab] = useState<"incoming" | "outgoing">("incoming");
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchHandovers(tab)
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
  }, [tab]);

  return (
    <main className="dashboard-page">
      <header>
        <h1>Handover Vault</h1>
        <button type="button" onClick={onCreateNew}>
          New Handover
        </button>
      </header>

      <nav aria-label="Handover lists">
        <button
          type="button"
          aria-pressed={tab === "incoming"}
          onClick={() => setTab("incoming")}
        >
          Incoming
        </button>
        <button
          type="button"
          aria-pressed={tab === "outgoing"}
          onClick={() => setTab("outgoing")}
        >
          Outgoing
        </button>
      </nav>

      {loading && <p>Loading handovers...</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && handovers.length === 0 && (
        <p>No {tab} handovers found.</p>
      )}

      <ul>
        {handovers.map((h) => (
          <li key={h.handover_id}>
            <button type="button" onClick={() => onSelectHandover(h.handover_id)}>
              <strong>{h.title || "(Untitled draft)"}</strong>
              <span> [{h.status}]</span>
              <span> Updated: {new Date(h.updated_at).toLocaleString()}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
};

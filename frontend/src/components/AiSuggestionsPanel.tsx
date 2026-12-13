import React, { useState } from "react";
import type { AiSummaryOutput } from "../../../backend/src/types/handover";
import { requestAiSummary } from "../api/client";

interface AiSuggestionsPanelProps {
  handoverId: string;
  onAccept: (output: AiSummaryOutput) => void;
}

export const AiSuggestionsPanel: React.FC<AiSuggestionsPanelProps> = ({
  handoverId,
  onAccept,
}) => {
  const [suggestion, setSuggestion] = useState<AiSummaryOutput | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await requestAiSummary(handoverId);
      setSuggestion(result);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "AI suggestions unavailable. Continue manually."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside className="ai-suggestions-panel">
      <h2>AI Suggestions (Optional)</h2>
      <p>AI output is a reviewable suggestion and is not saved without your confirmation.</p>

      <button type="button" disabled={loading} onClick={handleGenerate}>
        {loading ? "Generating..." : "Generate AI Summary"}
      </button>

      {error && <p role="alert">{error}</p>}

      {suggestion && (
        <div className="ai-suggestion-box">
          <h3>Suggested Summary</h3>
          <p>{suggestion.summary}</p>

          {suggestion.missing_information.length > 0 && (
            <>
              <h4>Potentially Missing Information</h4>
              <ul>
                {suggestion.missing_information.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </>
          )}

          <div className="ai-suggestion-actions">
            <button type="button" className="kd-btn-sm" onClick={() => onAccept(suggestion)}>
              Confirm & Apply Suggestion
            </button>
            <button type="button" className="secondary kd-btn-sm" onClick={() => setSuggestion(null)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};

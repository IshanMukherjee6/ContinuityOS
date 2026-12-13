import { approvedContent } from "./approval";
import React, { useState } from "react";

export interface ExitInterviewRequirement {
  requirement_id: string;
  label: string;
  importance?: "Required" | "Recommended";
  criticality?: "Low" | "Medium" | "High" | "Critical";
}

export interface ExitInterviewTurn {
  question: string;
  answer: string;
}

export interface ExitInterviewKnowledgeItem {
  title: string;
  requirement_id: string | null;
  content: string;
  source_turn_index: number;
  confidence?: number;
}

export interface ExitInterviewMissingRequirement {
  requirement_id: string;
  reason: string;
  suggested_follow_up: string | null;
}

export interface ExitInterviewResponse {
  status: "continue" | "ready_for_review";
  nextQuestion: string | null;
  summary: string;
  knowledgeItems: ExitInterviewKnowledgeItem[];
  missingRequirements: ExitInterviewMissingRequirement[];
  warnings: string[];
}

export interface ExitInterviewRequest {
  category: string;
  requirements: ExitInterviewRequirement[];
  history: ExitInterviewTurn[];
  currentAnswer: string;
  finishRequested?: boolean;
}

export interface ExitInterviewPanelProps {
  handoverId: string;
  category: string;
  requirements: ExitInterviewRequirement[];
  onSubmitTurn: (
    handoverId: string,
    payload: ExitInterviewRequest
  ) => Promise<ExitInterviewResponse>;
  onApproveKnowledge: (approvedItems: ExitInterviewKnowledgeItem[], summary: string) => void;
  onCancel?: () => void;
}

type SuggestionStatus = "pending" | "accepted" | "rejected";

interface EditableSuggestion extends ExitInterviewKnowledgeItem {
  id: string;
  reviewStatus: SuggestionStatus;
}

const INITIAL_QUESTION =
  "What are the most critical operational responsibilities, recurring tasks, or failure recovery steps your successor needs to know?";

export const ExitInterviewPanel: React.FC<ExitInterviewPanelProps> = ({
  handoverId,
  category,
  requirements,
  onSubmitTurn,
  onApproveKnowledge,
  onCancel,
}) => {
  const [history, setHistory] = useState<ExitInterviewTurn[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<string>(INITIAL_QUESTION);
  const [answer, setAnswer] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [aiUnavailable, setAiUnavailable] = useState<boolean>(false);
  const [response, setResponse] = useState<ExitInterviewResponse | null>(null);
  const [approveSummary, setApproveSummary] = useState(false);
  const [suggestions, setSuggestions] = useState<EditableSuggestion[]>([]);

  const handleTurn = async (finishRequested: boolean) => {
    const trimmed = answer.trim();
    if (!trimmed && !finishRequested) {
      setError("Please enter an answer before submitting.");
      return;
    }

    setLoading(true);
    setError(null);
    setAiUnavailable(false);

    try {
      const result = await onSubmitTurn(handoverId, {
        category,
        requirements,
        history: history.slice(-10),
        currentAnswer: trimmed || "Finish interview.",
        finishRequested,
      });

      const nextHistory = trimmed
        ? [...history, { question: currentQuestion, answer: trimmed }]
        : history;

      setHistory(nextHistory);
      setAnswer("");
      setApproveSummary(false);
      setResponse(result);

      if (result.nextQuestion) {
        setCurrentQuestion(result.nextQuestion);
      }

      setSuggestions(
        result.knowledgeItems.map((item, idx) => ({
          ...item,
          id: `${idx}-${item.title}`,
          reviewStatus: "pending",
        }))
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "AI Exit Interview is currently unavailable. Your answer is preserved.";
      setError(message);
      setAiUnavailable(true);
    } finally {
      setLoading(false);
    }
  };

  const updateSuggestionStatus = (id: string, reviewStatus: SuggestionStatus) => {
    setSuggestions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, reviewStatus } : s))
    );
  };

  const updateSuggestionContent = (id: string, content: string) => {
    setSuggestions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, content, reviewStatus: "pending" } : s))
    );
  };

  const handleApproveAllAccepted = () => {
    const approved = approvedContent(suggestions, response?.summary ?? "", approveSummary);
    onApproveKnowledge(approved.items, approved.summary);
  };

  return (
    <section aria-label="AI Exit Interview" className="exit-interview-panel">
      <header>
        <p className="eyebrow">Guided Knowledge Capture</p>
        <h3>{category}</h3>
        <p>
          AI-generated items are <strong>draft suggestions only</strong> until you review and
          approve them.
        </p>
      </header>

      {error && (
        <div role="alert" className="exit-interview-error">
          <p>{error}</p>
          {aiUnavailable && (
            <p>
              Manual fallback: you can continue editing your handover draft directly without AI
              assistance.
            </p>
          )}
        </div>
      )}

      {response?.status !== "ready_for_review" && (
        <div className="exit-interview-question-box">
          <div>
            <span className="eyebrow">Question</span>
            <p className="exit-interview-prompt">
              <strong>Question:</strong> {currentQuestion}
            </p>
          </div>
          <textarea
            aria-label="Your answer"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={4000}
            rows={4}
            disabled={loading}
            placeholder="Describe processes, dependencies, contacts, or recovery steps..."
          />
          <div className="exit-interview-actions">
            <button type="button" onClick={() => handleTurn(false)} disabled={loading}>
              {loading ? "Submitting..." : "Submit Answer"}
            </button>
            <button type="button" className="secondary" onClick={() => handleTurn(true)} disabled={loading}>
              Finish Interview
            </button>
            {onCancel && (
              <button type="button" className="quiet" onClick={onCancel} disabled={loading}>
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {response?.status === "ready_for_review" && (
        <button type="button" className="quiet" onClick={onCancel}>Close interview</button>
      )}

      {response && (
        <div className="exit-interview-results">
          {response.summary && (
            <div className="exit-interview-summary-card">
              <h3>Suggested Summary (Draft)</h3>
              <p>{response.summary}</p>
              <label>
                <input
                  type="checkbox"
                  checked={approveSummary}
                  onChange={event => setApproveSummary(event.target.checked)}
                />
                Approve summary
              </label>
            </div>
          )}

          {response.missingRequirements.length > 0 && (
            <div className="exit-interview-missing-card">
              <h3>Missing Requirements</h3>
              <ul>
                {response.missingRequirements.map((req) => (
                  <li key={req.requirement_id}>
                    <strong>{req.requirement_id}:</strong> {req.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(suggestions.length > 0 || approveSummary) && (
            <div>
              <h3>Suggested Knowledge Items (Review Required)</h3>
              {suggestions.map((item) => (
                <div
                  key={item.id}
                  className="exit-interview-suggestion"
                  data-review={item.reviewStatus}
                >
                  <div className="exit-interview-suggestion-head">
                    <h4>{item.title}</h4>
                    <span
                      className="badge"
                      data-status={
                        item.reviewStatus === "accepted"
                          ? "Acknowledged"
                          : item.reviewStatus === "rejected"
                            ? "Missing"
                            : "Draft"
                      }
                    >
                      {item.reviewStatus === "accepted"
                        ? "Accepted"
                        : item.reviewStatus === "rejected"
                          ? "Rejected"
                          : "Pending review"}
                    </span>
                  </div>
                  <textarea
                    aria-label={`Edit ${item.title}`}
                    value={item.content}
                    onChange={(e) => updateSuggestionContent(item.id, e.target.value)}
                    rows={3}
                  />
                  <div className="exit-interview-suggestion-actions">
                    <button
                      type="button"
                      className={item.reviewStatus === "accepted" ? "kd-btn-sm" : "secondary kd-btn-sm"}
                      onClick={() => updateSuggestionStatus(item.id, "accepted")}
                    >
                      {item.reviewStatus === "accepted" ? "Accepted" : "Accept"}
                    </button>
                    <button
                      type="button"
                      className="quiet kd-btn-sm"
                      onClick={() => updateSuggestionStatus(item.id, "rejected")}
                    >
                      {item.reviewStatus === "rejected" ? "Rejected" : "Reject"}
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={handleApproveAllAccepted}
                disabled={loading || (!approveSummary && !suggestions.some(s => s.reviewStatus === "accepted"))}
              >
                Add approved suggestions to editor
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

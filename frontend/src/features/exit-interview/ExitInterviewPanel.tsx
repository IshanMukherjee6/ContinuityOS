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
  source_answer_index: number;
  confidence?: number;
}

export interface ExitInterviewMissingRequirement {
  requirement_id: string;
  reason: string;
  suggested_question: string | null;
}

export interface ExitInterviewResponse {
  status: "continue" | "ready_for_review";
  next_question: string | null;
  summary: string;
  knowledge_items: ExitInterviewKnowledgeItem[];
  missing_requirements: ExitInterviewMissingRequirement[];
  warnings: string[];
}

export interface ExitInterviewRequest {
  category: string;
  requirements: ExitInterviewRequirement[];
  history: ExitInterviewTurn[];
  current_answer: string;
  finish_requested?: boolean;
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
        history,
        current_answer: trimmed || "Finish interview.",
        finish_requested: finishRequested,
      });

      const nextHistory = trimmed
        ? [...history, { question: currentQuestion, answer: trimmed }]
        : history;

      setHistory(nextHistory);
      setAnswer("");
      setResponse(result);

      if (result.next_question) {
        setCurrentQuestion(result.next_question);
      }

      setSuggestions(
        result.knowledge_items.map((item, idx) => ({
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
      prev.map((s) => (s.id === id ? { ...s, content } : s))
    );
  };

  const handleApproveAllAccepted = () => {
    const approved = suggestions
      .filter((s) => s.reviewStatus === "accepted")
      .map(({ id: _id, reviewStatus: _status, ...item }) => item);
    onApproveKnowledge(approved, response?.summary ?? "");
  };

  return (
    <section aria-label="AI Exit Interview" className="exit-interview-panel">
      <header>
        <h2>AI Exit Interview — {category}</h2>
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
          <p>
            <strong>Question:</strong> {currentQuestion}
          </p>
          <textarea
            aria-label="Your answer"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={4}
            disabled={loading}
            placeholder="Describe processes, dependencies, contacts, or recovery steps..."
          />
          <div className="exit-interview-actions">
            <button type="button" onClick={() => handleTurn(false)} disabled={loading}>
              {loading ? "Submitting..." : "Submit Answer"}
            </button>
            <button type="button" onClick={() => handleTurn(true)} disabled={loading}>
              Finish Interview
            </button>
            {onCancel && (
              <button type="button" onClick={onCancel} disabled={loading}>
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {response && (
        <div className="exit-interview-results">
          {response.summary && (
            <div>
              <h3>Suggested Summary (Draft)</h3>
              <p>{response.summary}</p>
            </div>
          )}

          {response.missing_requirements.length > 0 && (
            <div>
              <h3>Missing Requirements</h3>
              <ul>
                {response.missing_requirements.map((req) => (
                  <li key={req.requirement_id}>
                    <strong>{req.requirement_id}:</strong> {req.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {suggestions.length > 0 && (
            <div>
              <h3>Suggested Knowledge Items (Review Required)</h3>
              {suggestions.map((item) => (
                <div key={item.id} className="exit-interview-suggestion">
                  <h4>{item.title}</h4>
                  <textarea
                    aria-label={`Edit ${item.title}`}
                    value={item.content}
                    onChange={(e) => updateSuggestionContent(item.id, e.target.value)}
                    rows={3}
                  />
                  <div>
                    <button
                      type="button"
                      onClick={() => updateSuggestionStatus(item.id, "accepted")}
                    >
                      {item.reviewStatus === "accepted" ? "Accepted" : "Accept"}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSuggestionStatus(item.id, "rejected")}
                    >
                      {item.reviewStatus === "rejected" ? "Rejected" : "Reject"}
                    </button>
                  </div>
                </div>
              ))}
              <button type="button" onClick={handleApproveAllAccepted}>
                Save Approved Suggestions to Draft
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

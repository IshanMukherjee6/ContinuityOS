import type { ExitInterviewKnowledgeItem } from "./ExitInterviewPanel";

export function approvedContent(
  suggestions: (ExitInterviewKnowledgeItem & { id: string; reviewStatus: "pending" | "accepted" | "rejected" })[],
  summary: string,
  includeSummary: boolean,
) {
  return {
    items: suggestions.filter(item => item.reviewStatus === "accepted")
      .map(({ id: _id, reviewStatus: _status, ...item }) => item),
    summary: includeSummary ? summary : "",
  };
}

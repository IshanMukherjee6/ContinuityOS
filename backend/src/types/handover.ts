export type HandoverStatus = "Draft" | "Shared" | "Acknowledged" | "Archived";

export type HandoverPriority = "Low" | "Medium" | "High" | "Critical";

export interface PendingTask {
  id: string;
  title: string;
  description: string;
  status: "Pending" | "In Progress" | "Blocked" | "Done";
  due_date: string | null;
  owner?: string | null;
}

export interface ReferenceLink {
  label: string;
  url: string;
}

export interface Handover {
  handover_id: string;
  title: string;
  description: string;
  category?: string;
  priority?: HandoverPriority;
  sender_user_id: string;
  recipient_user_ids: string[];
  status: HandoverStatus;
  context: string;
  completed_work: string[];
  pending_tasks: PendingTask[];
  blockers: string[];
  decisions: string[];
  references: ReferenceLink[];
  created_at: string;
  updated_at: string;
  shared_at: string | null;
  acknowledged_at: string | null;
  acknowledged_by?: string | null;
}

export interface Attachment {
  attachment_id: string;
  handover_id: string;
  s3_object_key: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
  uploaded_by: string;
  uploaded_at: string;
  status?: "PendingUpload" | "Committed";
}

export type ActivityEventType =
  | "created"
  | "updated"
  | "shared"
  | "acknowledged"
  | "archived"
  | "attachment_added";

export interface ActivityEvent {
  event_id: string;
  handover_id: string;
  actor_user_id: string;
  event_type: ActivityEventType;
  event_timestamp: string;
  minimal_event_metadata?: Record<string, string | number | boolean>;
}

export interface AiPendingTaskSuggestion {
  title: string;
  description: string;
  due_date: string | null;
  confidence?: number;
}

export interface AiSummaryOutput {
  summary: string;
  completed_work: string[];
  pending_tasks: AiPendingTaskSuggestion[];
  blockers: string[];
  decisions: string[];
  open_questions: string[];
  missing_information: string[];
}

export interface ApiError {
  error: string;
  message: string;
  details?: ValidationError[];
}

export interface ValidationError {
  field: string;
  message: string;
}

export interface CreateOrUpdateHandoverInput {
  title?: string;
  description?: string;
  category?: string;
  priority?: HandoverPriority;
  recipient_user_ids?: string[];
  context?: string;
  completed_work?: string[];
  pending_tasks?: PendingTask[];
  blockers?: string[];
  decisions?: string[];
  references?: ReferenceLink[];
  expectedUpdatedAt?: string;
}

export interface CreateAttachmentInput {
  file_name: string;
  content_type: string;
  size_bytes: number;
}

export interface HandoverDetailResponse {
  handover: Handover;
  attachments: Attachment[];
  activity: ActivityEvent[];
}

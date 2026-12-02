export type PortalView = "operator" | "admin";
export type LogbookSubTab = "daily" | "history";
export type AssistantLanguage = "en-IN" | "hi-IN";

export interface IrrigationLog {
  id: string;
  log_date: string;
  sector: string;
  valve_id: string;
  duration_mins: number;
  pressure_bar: number;
  operator_name: string;
  notes: string | null;
  status: string;
  revision: number;
  created_at: string;
  updated_at: string;
}

export interface AuditTrailEntry {
  id: string;
  log_id: string | null;
  action_type: string;
  actor_name: string;
  summary: string;
  before_data: Partial<IrrigationLog> | Record<string, unknown> | null;
  after_data: Partial<IrrigationLog> | Record<string, unknown> | null;
  created_at: string;
}

export type TeamRole = "Admin" | "Operator";

export interface TeamMember {
  id: string;
  name: string;
  phone: string;
  role: TeamRole | string;
  is_active: boolean;
  created_at: string;
}

export interface TaskReminder {
  id: string;
  title: string;
  sector: string;
  scheduled_time: string;
  assigned_to: string;
  phone: string;
  whatsapp_enabled: boolean;
  status: string;
  created_at: string;
}

export type AssistantIntent =
  | "ASK_CLARIFICATION"
  | "CONFIRM_CREATE"
  | "CONFIRM_UPDATE"
  | "ANSWER_QUERY"
  | "ANOMALY_WARNING";

export interface ProposedRecord {
  log_id?: string | null;
  log_date: string;
  sector: string | null;
  valve_id: string | null;
  duration_mins: number | null;
  pressure_bar: number | null;
  operator_name: string | null;
  notes: string;
}

export interface AssistantResponsePayload {
  reply: string;
  intent: AssistantIntent;
  highlighted_log_ids: string[];
  proposed_record: ProposedRecord | null;
  before_record: Partial<IrrigationLog> | null;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: "image" | "spreadsheet" | "document";
  previewUrl?: string;
  imageDataUrl?: string;
  extractedText?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  attachments?: ChatAttachment[];
  structured?: AssistantResponsePayload | null;
  isSaved?: boolean;
  isSaving?: boolean;
  isDismissed?: boolean;
  savedStatusText?: string;
}

export interface CloudStatus {
  connected: boolean;
  configured: boolean;
  statusLabel: string;
  totalRecords: number;
  checkedAt: string;
}

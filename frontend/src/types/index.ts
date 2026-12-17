export type SeverityLevel = 'Critical' | 'High' | 'Medium' | 'Low';
export type IncidentStatus = 'New' | 'Investigating' | 'Identified' | 'Resolved' | 'Closed';
export type FeedbackType = 'solution_worked' | 'solution_failed' | 'corrected_solution';

export interface RecalledMemory {
  id: string;
  text: string;
  type?: string | null;
  context?: string | null;
  document_id?: string | null;
  mentioned_at?: string | null;
  occurred_start?: string | null;
  tags?: string[];
  entities?: string[];
  metadata?: Record<string, string>;
  score?: number | null;
}

export interface Analysis {
  id: number;
  incident_id: string;
  category: string;
  error_signature: string;
  affected_component: string;
  possible_root_causes: string[];
  evidence: string[];
  investigation_steps: string[];
  recommendations: string[];
  possible_impact: string;
  confidence: number;
  used_memory: boolean;
  recalled_memories: RecalledMemory[];
  memory_comparison: string;
  llm_model: string;
  created_at: string;
}

export interface Resolution {
  id: number;
  incident_id: string;
  actual_root_cause: string;
  solution: string;
  outcome: string;
  verified: boolean;
  retained_in_hindsight: boolean;
  hindsight_document_id?: string | null;
  resolved_at: string;
}

export interface FeedbackItem {
  id: number;
  incident_id: string;
  feedback_type: FeedbackType;
  comments: string;
  submitted_root_cause: string;
  submitted_solution: string;
  created_at: string;
}

export interface ActivityLog {
  id: number;
  incident_id?: string | null;
  action: string;
  details: string;
  actor: string;
  timestamp: string;
}

export interface IncidentSummary {
  id: string;
  title: string;
  description: string;
  service: string;
  environment: string;
  severity: SeverityLevel;
  status: IncidentStatus;
  error_signature: string;
  is_synthetic: boolean;
  created_at: string;
  updated_at: string;
  latest_confidence?: number | null;
  has_verified_resolution: boolean;
  used_memory?: boolean | null;
}

export interface ParsedSummary {
  redactions_applied?: number;
  line_count?: number;
  timestamps?: string[];
  error_levels?: Record<string, number>;
  exceptions?: string[];
  detected_technologies?: string[];
  service_hints?: string[];
  stack_traces?: string[];
  repeated_errors?: Array<{ pattern: string; count: number }>;
  error_signature?: string;
  key_error_lines?: string[];
}

export interface IncidentDetail {
  id: string;
  tenant_id: string;
  title: string;
  description: string;
  service: string;
  environment: string;
  severity: SeverityLevel;
  status: IncidentStatus;
  error_signature: string;
  raw_log: string;
  sanitized_log: string;
  parsed_summary?: ParsedSummary | null;
  is_synthetic: boolean;
  created_at: string;
  updated_at: string;
  analyses: Analysis[];
  resolutions: Resolution[];
  feedbacks: FeedbackItem[];
  activity_logs: ActivityLog[];
}

export interface HealthStatus {
  status: 'healthy' | 'degraded';
  app: string;
  environment: string;
  database: {
    connected: boolean;
    dialect: string;
    error?: string | null;
  };
  hindsight: {
    connected: boolean;
    configured: boolean;
    bank_id: string;
    base_url: string;
    version?: string;
    message: string;
  };
  llm: {
    configured: boolean;
    model: string;
    provider: string;
    message: string;
  };
}

export interface AnalyticsOverview {
  kpis: {
    total_incidents: number;
    active_incidents: number;
    resolved_incidents: number;
    critical_incidents: number;
    avg_resolution_minutes: number;
    memory_records: number;
    retained_resolutions: number;
    resolution_success_rate: number;
    synthetic_incidents: number;
    real_incidents: number;
  };
  charts: {
    incident_trends: Array<{ date: string; total: number; resolved: number; active: number }>;
    severity_distribution: Array<{ name: string; value: number }>;
    service_breakdown: Array<{ service: string; count: number }>;
    resolved_vs_unresolved: Array<{ name: string; value: number }>;
    recurring_errors: Array<{ signature: string; count: number }>;
    category_distribution: Array<{ category: string; count: number }>;
    memory_comparison: {
      with_memory_avg_confidence: number;
      without_memory_avg_confidence: number;
      with_memory_count: number;
      without_memory_count: number;
    };
  };
  recent_incidents: Array<{
    id: string;
    title: string;
    service: string;
    environment: string;
    severity: SeverityLevel;
    status: IncidentStatus;
    error_signature: string;
    is_synthetic: boolean;
    created_at: string;
  }>;
  latest_recommendations: Array<{
    incident_id: string;
    category: string;
    confidence: number;
    used_memory: boolean;
    recalled_count: number;
    top_recommendation: string;
    created_at: string;
  }>;
  recently_recalled_memories: Array<{
    for_incident_id: string;
    memory_id: string;
    document_id?: string | null;
    text: string;
    score?: number | null;
    timestamp: string;
  }>;
  learning_activity: ActivityLog[];
  hindsight_connected: boolean;
}

export interface MemoryUnit {
  id: string;
  text: string;
  context?: string | null;
  fact_type?: string | null;
  document_id?: string | null;
  mentioned_at?: string | null;
  entities?: string[];
  tags?: string[];
  metadata?: Record<string, string>;
  state?: string | null;
}

export interface MemoryHistoryResponse {
  bank_status: HealthStatus['hindsight'];
  hindsight_memories: {
    success: boolean;
    configured: boolean;
    bank_id: string;
    items: MemoryUnit[];
    total: number;
    error?: string;
  };
  retained_resolutions_count: number;
  learning_timeline: Array<{
    incident_id: string;
    title: string;
    service: string;
    environment: string;
    severity: SeverityLevel;
    status: IncidentStatus;
    error_signature: string;
    is_synthetic: boolean;
    created_at: string;
    used_memory: boolean;
    recalled_count: number;
    recalled_memories: RecalledMemory[];
    memory_comparison: string;
    confidence?: number | null;
    verified_resolution?: {
      actual_root_cause: string;
      solution: string;
      outcome: string;
      verified: boolean;
      retained_in_hindsight: boolean;
      resolved_at: string;
    } | null;
  }>;
  activity_events: ActivityLog[];
}

export interface SafeSettings {
  app_name: string;
  app_env: string;
  database_dialect: string;
  groq_model: string;
  groq_configured: boolean;
  hindsight_base_url: string;
  hindsight_bank_id: string;
  hindsight_configured: boolean;
  max_upload_size_kb: number;
  allowed_log_extensions: string[];
}

import axios from 'axios';
import type {
  Analysis,
  AnalyticsOverview,
  FeedbackType,
  HealthStatus,
  IncidentDetail,
  IncidentStatus,
  IncidentSummary,
  MemoryHistoryResponse,
  RecalledMemory,
  SafeSettings,
  SeverityLevel,
} from '../types';

const baseURL = import.meta.env.VITE_API_BASE_URL || '';

export const apiClient = axios.create({
  baseURL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function extractErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
      return detail.map((d) => d?.msg || JSON.stringify(d)).join('; ');
    }
    return err.message || 'Network request failed';
  }
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred';
}

export const opsApi = {
  // Health & Settings
  getHealth: async (): Promise<HealthStatus> => {
    const { data } = await apiClient.get<HealthStatus>('/api/health');
    return data;
  },
  getSettings: async (): Promise<SafeSettings> => {
    const { data } = await apiClient.get<SafeSettings>('/api/settings');
    return data;
  },

  // Analytics
  getAnalyticsOverview: async (): Promise<AnalyticsOverview> => {
    const { data } = await apiClient.get<AnalyticsOverview>('/api/analytics/overview');
    return data;
  },

  // Incidents
  listIncidents: async (params?: {
    q?: string;
    status?: string;
    severity?: string;
    service?: string;
    environment?: string;
  }): Promise<{ items: IncidentSummary[]; total: number }> => {
    const { data } = await apiClient.get('/api/incidents', { params });
    return data;
  },

  getIncident: async (id: string): Promise<IncidentDetail> => {
    const { data } = await apiClient.get<IncidentDetail>(`/api/incidents/${encodeURIComponent(id)}`);
    return data;
  },

  createIncident: async (payload: {
    title: string;
    description: string;
    service: string;
    environment: string;
    severity: SeverityLevel;
    raw_log: string;
    is_synthetic?: boolean;
    auto_analyze?: boolean;
    use_memory?: boolean;
  }): Promise<{ incident: IncidentDetail; analysis: Analysis | null; analysis_error: string | null }> => {
    const { data } = await apiClient.post('/api/incidents', payload);
    return data;
  },

  uploadIncidentFile: async (formData: FormData): Promise<{
    incident: IncidentDetail;
    analysis: Analysis | null;
    analysis_error: string | null;
    uploaded_filename: string;
  }> => {
    const { data } = await apiClient.post('/api/incidents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  updateIncident: async (
    id: string,
    payload: Partial<{
      title: string;
      description: string;
      service: string;
      environment: string;
      severity: SeverityLevel;
      status: IncidentStatus;
    }>,
  ): Promise<IncidentDetail> => {
    const { data } = await apiClient.put<IncidentDetail>(`/api/incidents/${encodeURIComponent(id)}`, payload);
    return data;
  },

  analyzeIncident: async (
    id: string,
    useMemory = true,
  ): Promise<{ incident_id: string; used_memory: boolean; analysis: Analysis }> => {
    const { data } = await apiClient.post(`/api/incidents/${encodeURIComponent(id)}/analyze`, {
      use_memory: useMemory,
    });
    return data;
  },

  getSimilarIncidents: async (id: string): Promise<{
    incident_id: string;
    configured: boolean;
    success: boolean;
    bank_id: string;
    query?: string;
    matches: RecalledMemory[];
    error?: string | null;
  }> => {
    const { data } = await apiClient.get(`/api/incidents/${encodeURIComponent(id)}/similar`);
    return data;
  },

  submitFeedback: async (
    id: string,
    payload: {
      feedback_type: FeedbackType;
      comments?: string;
      actual_root_cause?: string;
      corrected_solution?: string;
    },
  ) => {
    const { data } = await apiClient.post(`/api/incidents/${encodeURIComponent(id)}/feedback`, payload);
    return data;
  },

  resolveIncident: async (
    id: string,
    payload: {
      actual_root_cause: string;
      solution: string;
      verified?: boolean;
      retain_in_memory?: boolean;
      comments?: string;
    },
  ) => {
    const { data } = await apiClient.post(`/api/incidents/${encodeURIComponent(id)}/resolve`, payload);
    return data;
  },

  // Hindsight Memory
  retainMemory: async (payload: {
    incident_id?: string;
    content: string;
    context?: string;
    tags?: string[];
    metadata?: Record<string, string>;
  }) => {
    const { data } = await apiClient.post('/api/memory/retain', payload);
    return data;
  },

  recallMemory: async (payload: {
    query: string;
    limit_tokens?: number;
    tags?: string[];
    budget?: 'low' | 'mid' | 'high';
  }) => {
    const { data } = await apiClient.post('/api/memory/recall', payload);
    return data;
  },

  reflectMemory: async (payload: {
    query: string;
    context?: string;
    budget?: 'low' | 'mid' | 'high';
  }) => {
    const { data } = await apiClient.post('/api/memory/reflect', payload);
    return data;
  },

  getMemoryHistory: async (params?: {
    q?: string;
    memory_type?: string;
    limit?: number;
    offset?: number;
  }): Promise<MemoryHistoryResponse> => {
    const { data } = await apiClient.get<MemoryHistoryResponse>('/api/memory/history', { params });
    return data;
  },
};

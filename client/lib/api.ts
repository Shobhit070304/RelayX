import axios, { AxiosError, AxiosInstance } from "axios";

export type JobStatus = "pending" | "processing" | "completed" | "dead_letter";

export interface Job {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  status: JobStatus;
  attempts: number;
  max_attempts: number;
  priority: number;
  available_at: string;
  last_error?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  dead_lettered_at?: string | null;
  idempotency_key?: string | null;
  cron_expression?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateJobInput {
  type: string;
  payload?: Record<string, unknown>;
  max_attempts?: number;
  priority?: number;
  delay_seconds?: number | null;
  run_at?: string | null;
  idempotency_key?: string | null;
  cron?: string | null;
}

export interface TimelineBucket {
  label: string;
  hour_iso: string;
  completed: number;
  failed: number;
  total: number;
}

export interface StatsData {
  counts: {
    total: number;
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    dead_letter: number;
  };
  throughput: {
    completed_last_hour: number;
    completed_last_24h: number;
    failed_last_hour: number;
    failed_last_24h: number;
  };
  performance: {
    avg_processing_time_seconds: number | null;
    success_rate_percent: number | null;
  };
  dead_letter: {
    count: number;
    oldest_dead_lettered_at: string | null;
  };
  timeline?: TimelineBucket[];
  workers?: {
    active_workers: number;
    concurrency: number;
  };
}

export interface PaginationMetadata {
  total: number;
  limit: number;
  offset: number;
  has_more: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMetadata;
}

export class ApiError extends Error {
  status: number;
  statusText: string;
  data: unknown;

  constructor(message: string, status: number, statusText: string, data: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.statusText = statusText;
    this.data = data;
  }
}

export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
}

function getApiKey(): string {
  return process.env.NEXT_PUBLIC_API_KEY || "";
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
    ...(getApiKey() ? { "x-api-key": getApiKey() } : {}),
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: string; message?: string }>) => {
    const status = error.response?.status || 500;
    const statusText = error.response?.statusText || "Network Error";
    const responseData = error.response?.data;

    let errorMessage = "An unexpected network or server error occurred.";
    if (responseData?.error) {
      errorMessage = responseData.error;
    } else if (responseData?.message) {
      errorMessage = responseData.message;
    } else if (error.message) {
      errorMessage = error.message;
    }

    return Promise.reject(
      new ApiError(errorMessage, status, statusText, responseData || { error: errorMessage })
    );
  }
);

export const relayApi = {
  async getStats(): Promise<StatsData> {
    const response = await apiClient.get<StatsData>("/api/stats");
    return response.data;
  },

  async getJobs(params?: {
    status?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ jobs: Job[]; total: number; has_more: boolean; limit: number; offset: number }> {
    const response = await apiClient.get<PaginatedResponse<Job>>("/api/jobs", { params });
    const { data, pagination } = response.data;
    return {
      jobs: data,
      total: pagination.total,
      has_more: pagination.has_more,
      limit: pagination.limit,
      offset: pagination.offset,
    };
  },

  async getJobById(id: string): Promise<Job> {
    const response = await apiClient.get<Job>(`/api/jobs/${id}`);
    return response.data;
  },

  async createJob(input: CreateJobInput): Promise<{ job: Job; isDuplicate: boolean }> {
    const response = await apiClient.post<Job>("/api/jobs", input);
    return {
      job: response.data,
      isDuplicate: response.headers["idempotent-replay"] === "true" || response.status === 200,
    };
  },

  async retryDeadLetterJob(id: string): Promise<Job> {
    const response = await apiClient.post<Job>(`/api/dead-letter/${id}/retry`);
    return response.data;
  },

  async discardDeadLetterJob(id: string): Promise<boolean> {
    const response = await apiClient.delete<{ success?: boolean }>(`/api/dead-letter/${id}`);
    return response.status === 200 || response.status === 204;
  },

  async getRecurringJobs(): Promise<RecurringJobInfo[]> {
    const response = await apiClient.get<{ data: RecurringJobInfo[] }>("/api/jobs/recurring");
    return response.data.data;
  },

  async removeRecurringJob(key: string): Promise<boolean> {
    const response = await apiClient.delete<{ success: boolean }>(
      `/api/jobs/recurring/${encodeURIComponent(key)}`
    );
    return response.data.success;
  },

  async getRateLimits(): Promise<Record<string, RateLimitConfig>> {
    const response = await apiClient.get<{ data: Record<string, RateLimitConfig> }>("/api/rate-limits");
    return response.data.data;
  },
};

export interface RateLimitConfig {
  max: number;
  windowSeconds: number;
  description: string;
}

export interface RecurringJobInfo {
  key: string;
  name: string;
  id: string;
  pattern: string;
  next: number | null;
}

export interface JobStreamEvent {
  type:
    | "connected"
    | "job:created"
    | "job:processing"
    | "job:completed"
    | "job:failed"
    | "job:dead_letter"
    | "job:retried"
    | "job:discarded";
  jobId?: string;
  data?: Record<string, unknown>;
  timestamp: string;
}

export function getEventsStreamUrl(): string {
  const base = `${getApiBaseUrl()}/api/jobs/stream`;
  const key = getApiKey();
  return key ? `${base}?api_key=${encodeURIComponent(key)}` : base;
}

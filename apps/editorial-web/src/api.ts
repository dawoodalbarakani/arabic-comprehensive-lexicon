export interface AuthAdapter {
  getAccessToken(): Promise<string>;
  getTenantId(): Promise<string>;
}

export interface SearchResult {
  id: string;
  public_id: string;
  matched_text: string;
  matched_field: string;
  score: number;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface ReviewQueueEntry {
  public_id: string;
  entry_type: string;
  editorial_status: "under_review" | "under_arbitration" | "approved" | "revised";
  version_no: number;
  updated_at: string;
  lemma: string | null;
}

export interface ReviewQueueResponse {
  status: string;
  entries: ReviewQueueEntry[];
}

export interface EntryDetail {
  public_id: string;
  entry_type: string;
  editorial_status: string;
  version_no: number;
  lemma: string | null;
  senses: Array<{
    id: string;
    status: string;
    partOfSpeech: string | null;
    definitions: Array<{ language: string; text: string; audience: string }>;
  }>;
}

export class AclApiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly auth: AuthAdapter,
  ) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const [token, tenantId] = await Promise.all([
      this.auth.getAccessToken(),
      this.auth.getTenantId(),
    ]);
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${token}`);
    headers.set("x-acl-tenant-id", tenantId);
    if (init.body) headers.set("content-type", "application/json");
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.message ?? payload.error ?? `HTTP ${response.status}`);
    }
    return payload as T;
  }

  search(query: string): Promise<SearchResponse> {
    return this.request(`/v1/search?q=${encodeURIComponent(query)}&page=1&pageSize=25`);
  }

  getEntry(publicId: string): Promise<EntryDetail> {
    return this.request(`/v1/entries/${encodeURIComponent(publicId)}`);
  }

  reviewQueue(status: "under_review" | "under_arbitration" = "under_review"): Promise<ReviewQueueResponse> {
    return this.request(`/v1/editorial/queue?status=${encodeURIComponent(status)}`);
  }

  recordReview(publicId: string, expectedVersion: number, decision: "approve" | "request_changes" | "arbitrate" | "reject", note?: string) {
    return this.request(`/v1/entries/${encodeURIComponent(publicId)}/reviews`, {
      method: "POST",
      body: JSON.stringify({ expectedVersion, decision, note }),
    });
  }

  transition(publicId: string, toStatus: string, expectedVersion: number, note?: string) {
    return this.request(`/v1/entries/${encodeURIComponent(publicId)}/transitions`, {
      method: "POST",
      body: JSON.stringify({ toStatus, expectedVersion, note }),
    });
  }
}

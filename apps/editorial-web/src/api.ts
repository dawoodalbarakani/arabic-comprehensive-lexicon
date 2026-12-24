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

  getReviewQueue(status = "under_review"): Promise<{ status: string; entries: ReviewQueueItem[] }> {
    return this.request(`/v1/editorial/queue?status=${encodeURIComponent(status)}`);
  }

  createSource(input: {
    publicId: string; sourceType: string; title: string;
    rightsStatus: string; licenseName?: string;
  }): Promise<CreatedRecord> {
    return this.request("/v1/sources", { method: "POST", body: JSON.stringify(input) });
  }

  createAttestation(input: {
    publicId: string; sourceId: string; originalText: string; locator: string;
  }): Promise<CreatedRecord> {
    return this.request("/v1/attestations", { method: "POST", body: JSON.stringify(input) });
  }


  getReviewQueue(status = "under_review"): Promise<{ status: string; entries: ReviewQueueItem[] }> {
    return this.request("/v1/editorial/queue?status=" + encodeURIComponent(status));
  }

  createSource(input: { publicId: string; sourceType: string; title: string; rightsStatus: string; licenseName?: string }): Promise<CreatedRecord> {
    return this.request("/v1/sources", { method: "POST", body: JSON.stringify(input) });
  }

  createAttestation(input: { publicId: string; sourceId: string; originalText: string; locator: string }): Promise<CreatedRecord> {
    return this.request("/v1/attestations", { method: "POST", body: JSON.stringify(input) });
  }

  transition(publicId: string, toStatus: string, expectedVersion: number, note?: string) {
    return this.request(`/v1/entries/${encodeURIComponent(publicId)}/transitions`, {
      method: "POST",
      body: JSON.stringify({ toStatus, expectedVersion, note }),
    });
  }
}

export interface ReviewQueueItem {
  public_id: string;
  entry_type: string;
  editorial_status: string;
  version_no: number;
  updated_at: string;
  lemma: string | null;
}

export interface CreatedRecord {
  id: string;
  public_id: string;
  title?: string;
  rights_status?: string;
  review_status?: string;
}


export interface ReviewQueueItem {
  public_id: string;
  entry_type: string;
  editorial_status: string;
  version_no: number;
  updated_at: string;
  lemma: string | null;
}

export interface CreatedRecord {
  id: string;
  public_id: string;
  title?: string;
  rights_status?: string;
  review_status?: string;
}

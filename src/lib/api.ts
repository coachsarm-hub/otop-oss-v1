import type {
  AuditLogEntry,
  District,
  Enterprise,
  KnowledgeAccessLevel,
  KnowledgeDocument,
  RequestStatus,
  ServiceRequest,
  ServiceType,
  StagingDryRunReport,
  UserAccount,
  UserRole,
} from '../types/otop';

export interface MetaResponse {
  province: string;
  districts: District[];
  services: Record<
    ServiceType,
    {
      titleTh: string;
      shortTitleTh: string;
      summaryTh: string;
      disclaimerTh?: string;
    }
  >;
  roles: Record<UserRole, string>;
  officialContactNotice: {
    officeName: string;
    addressStatus: string;
    phoneStatus: string;
    emailStatus: string;
    officeHoursStatus: string;
  };
  ohkShopBoundaryNotice: {
    separated: boolean;
    status: string;
    description: string;
  };
  environmentBanner: string;
}

export interface PublicTrackResponse {
  trackingCode: string;
  serviceType: ServiceType;
  serviceTitleTh: string;
  districtNameTh: string;
  status: RequestStatus;
  slaLabel: string;
  updatedAt: string;
  isSampleData: boolean;
  maskedTimeline: Array<{
    id: string;
    toStatus: RequestStatus;
    timestamp: string;
  }>;
  privacyNotice: string;
}

export interface RagQueryResponse {
  grounded: boolean;
  answerTh: string;
  citations: Array<{
    docId: string;
    title: string;
    sourceName: string;
    effectiveDate: string;
  }>;
  missingEvidenceNotice: string;
  filteredDocCount: number;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `เกิดข้อผิดพลาด (${res.status})`);
  }
  return data as T;
}

export const api = {
  getMeta: () => apiFetch<MetaResponse>('/api/meta'),
  getSandboxAccounts: () =>
    apiFetch<{ accounts: UserAccount[] }>('/api/auth/sandbox-accounts'),
  createChallenge: (accountId: string) =>
    apiFetch<{
      challengeId: string;
      accountId: string;
      displayName: string;
      roleLabelTh: string;
      mfaRequired: boolean;
      expiresInSeconds: number;
      sandboxCode?: string;
    }>('/api/auth/challenge', {
      method: 'POST',
      body: JSON.stringify({ accountId }),
    }),
  verifyChallenge: (challengeId: string, otpCode: string) =>
    apiFetch<{ token: string; expiresAt: number; user: UserAccount }>('/api/auth/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeId, otpCode }),
    }),
  logout: (token: string | null) =>
    apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token),

  publicTrack: (code: string) =>
    apiFetch<PublicTrackResponse>(`/api/public/track?code=${encodeURIComponent(code)}`),

  getMyEnterprises: (token: string) =>
    apiFetch<{ enterprises: Enterprise[] }>('/api/enterprises/mine', {}, token),

  getRequests: (
    token: string,
    filters?: { districtCode?: string; status?: string; serviceType?: string }
  ) => {
    const params = new URLSearchParams();
    if (filters?.districtCode) params.set('districtCode', filters.districtCode);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.serviceType) params.set('serviceType', filters.serviceType);
    const qs = params.toString();
    return apiFetch<{ requests: ServiceRequest[] }>(
      `/api/requests${qs ? `?${qs}` : ''}`,
      {},
      token
    );
  },

  createRequest: (
    token: string,
    payload: {
      serviceType: ServiceType;
      enterpriseId: string;
      districtCode: string;
      title: string;
      description: string;
      asDraft: boolean;
      formPayload: Record<string, string>;
      attachments: Array<{ fileName: string; mimeType: string; sizeBytes: number }>;
    }
  ) =>
    apiFetch<{ request: ServiceRequest }>(
      '/api/requests',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  transitionRequest: (
    token: string,
    id: string,
    payload: { toStatus: RequestStatus; reason: string; assignOfficerId?: string }
  ) =>
    apiFetch<{ request: ServiceRequest }>(
      `/api/requests/${encodeURIComponent(id)}/transition`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  addComment: (token: string, id: string, message: string, internalOnly = false) =>
    apiFetch<{ request: ServiceRequest }>(
      `/api/requests/${encodeURIComponent(id)}/comments`,
      { method: 'POST', body: JSON.stringify({ message, internalOnly }) },
      token
    ),

  evaluateRequest: (token: string, id: string, rating: number, comment: string) =>
    apiFetch<{ request: ServiceRequest }>(
      `/api/requests/${encodeURIComponent(id)}/evaluate`,
      { method: 'POST', body: JSON.stringify({ rating, comment }) },
      token
    ),

  getKnowledge: (
    token: string | null,
    params?: { serviceType?: string; q?: string; includeDrafts?: boolean }
  ) => {
    const qs = new URLSearchParams();
    if (params?.serviceType) qs.set('serviceType', params.serviceType);
    if (params?.q) qs.set('q', params.q);
    if (params?.includeDrafts) qs.set('includeDrafts', 'true');
    return apiFetch<{ documents: KnowledgeDocument[] }>(
      `/api/knowledge${qs.toString() ? `?${qs.toString()}` : ''}`,
      {},
      token
    );
  },

  createKnowledgeDraft: (
    token: string,
    payload: {
      title: string;
      serviceType: ServiceType;
      districtScope: string;
      sourceName: string;
      effectiveDate: string;
      accessLevel: KnowledgeAccessLevel;
      summary: string;
      content: string;
      submitForApproval: boolean;
    }
  ) =>
    apiFetch<{ document: KnowledgeDocument }>(
      '/api/knowledge',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  approveKnowledgeDoc: (token: string, id: string) =>
    apiFetch<{ document: KnowledgeDocument }>(
      `/api/knowledge/${encodeURIComponent(id)}/approve`,
      { method: 'POST' },
      token
    ),

  queryRag: (token: string | null, question: string, serviceType: ServiceType | 'all') =>
    apiFetch<RagQueryResponse>(
      '/api/rag/query',
      { method: 'POST', body: JSON.stringify({ question, serviceType }) },
      token
    ),

  getAdminUsers: (token: string) =>
    apiFetch<{ users: UserAccount[] }>('/api/admin/users', {}, token),

  updateUserScope: (
    token: string,
    id: string,
    payload: { active?: boolean; assignedDistrictCode?: string }
  ) =>
    apiFetch<{ user: UserAccount }>(
      `/api/admin/users/${encodeURIComponent(id)}/scope`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  getAuditLogs: (token: string) =>
    apiFetch<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs', {}, token),

  runStagingDryRun: (token: string) =>
    apiFetch<{ report: StagingDryRunReport }>('/api/admin/staging-dry-run', { method: 'POST' }, token),
};

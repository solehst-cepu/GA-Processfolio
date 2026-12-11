import type {
  AuditLogRecord,
  BusinessProcessRecord,
  DashboardPayload,
  EmployeeAssignmentRecord,
  JobDescriptionRecord,
  PositionRecord,
  ProcessFlowchartRecord,
  ProcessStakeholderRecord,
  ProcessStepRecord,
  RoleRecord,
  SessionInfo,
  UnitRecord,
  UserRecord,
} from '../../shared/schema';
import { getAccessToken } from './auth';

let activeSpreadsheetIdMemory: string | null = null;
let tokenExpiredHandler: (() => Promise<string | null>) | null = null;

export function setClientSpreadsheetId(id: string | null) {
  activeSpreadsheetIdMemory = id;
}

export function getClientSpreadsheetId(): string | null {
  return activeSpreadsheetIdMemory;
}

export function setTokenExpiredHandler(handler: (() => Promise<string | null>) | null) {
  tokenExpiredHandler = handler;
}

async function apiRequest<T>(path: string, init?: RequestInit, allowAuthRetry = true): Promise<T> {
  const token = getAccessToken();
  if (!token) {
    if (allowAuthRetry && tokenExpiredHandler) {
      const renewed = await tokenExpiredHandler();
      if (renewed) {
        return apiRequest<T>(path, init, false);
      }
    }
    throw new Error('Sesi Google Workspace tidak aktif. Silakan masuk kembali.');
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> | undefined),
  };

  if (activeSpreadsheetIdMemory) {
    headers['x-spreadsheet-id'] = activeSpreadsheetIdMemory;
  }

  const res = await fetch(path, { ...init, headers });
  const rawText = await res.text();
  let parsed: (T & { error?: string; code?: string }) | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as T & { error?: string; code?: string };
    } catch {
      parsed = null;
    }
  }

  const isAuthExpired =
    res.status === 401 ||
    parsed?.code === 'GOOGLE_TOKEN_EXPIRED' ||
    Boolean(parsed?.error && parsed.error.includes('Invalid Credentials'));

  if (isAuthExpired && allowAuthRetry && tokenExpiredHandler) {
    const freshToken = await tokenExpiredHandler();
    if (freshToken) {
      return apiRequest<T>(path, init, false);
    }
  }

  if (!res.ok) {
    throw new Error(
      parsed?.error || `Permintaan gagal (${res.status}). Pastikan backend /api aktif.`
    );
  }
  if (!parsed) {
    throw new Error(
      `Respons server untuk ${path} tidak berbentuk JSON yang valid. Periksa konfigurasi route /api.`
    );
  }
  return parsed;
}

export const api = {
  getSession: () => apiRequest<SessionInfo>('/api/auth/session'),

  initializeDatabase: (spreadsheetId?: string) =>
    apiRequest<{
      spreadsheetId: string;
      spreadsheetUrl: string;
      driveRootFolderId: string;
      createdSheets: string[];
      seededSheets: string[];
    }>('/api/setup/initialize', {
      method: 'POST',
      body: JSON.stringify({ spreadsheetId: spreadsheetId || undefined }),
    }),

  connectSpreadsheet: (spreadsheetId: string) =>
    apiRequest<{
      spreadsheetId: string;
      title: string;
      spreadsheetUrl: string;
      sheetCount: number;
    }>('/api/setup/connect', {
      method: 'POST',
      body: JSON.stringify({ spreadsheetId }),
    }),

  migratePhase2: () =>
    apiRequest<{ ok: boolean; message: string }>('/api/setup/migrate-phase2', {
      method: 'POST',
    }),

  updateDomainPolicy: (allowedDomain: string, allowlistEmails: string[]) =>
    apiRequest<{ allowedDomain: string; allowlistEmails: string[] }>('/api/setup/domain-policy', {
      method: 'PUT',
      body: JSON.stringify({ allowedDomain, allowlistEmails }),
    }),

  getDashboard: (unitId?: string) =>
    apiRequest<DashboardPayload>(
      `/api/dashboard${unitId ? `?unit_id=${encodeURIComponent(unitId)}` : ''}`
    ),

  getRoles: () => apiRequest<{ roles: RoleRecord[] }>('/api/roles'),

  getUsers: () => apiRequest<{ users: UserRecord[] }>('/api/users'),

  createUser: (payload: {
    email: string;
    full_name: string;
    role_code: string;
    unit_id: string;
    position_id: string;
    phone: string;
  }) =>
    apiRequest<{ user: UserRecord }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUser: (
    userId: string,
    payload: Partial<{
      full_name: string;
      role_code: string;
      unit_id: string;
      position_id: string;
      phone: string;
      status: string;
    }>
  ) =>
    apiRequest<{ user: UserRecord }>(`/api/users/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getUnits: () => apiRequest<{ units: UnitRecord[] }>('/api/units'),

  createUnit: (payload: {
    unit_code: string;
    unit_name: string;
    head_user_id: string;
    description: string;
  }) =>
    apiRequest<{ unit: UnitRecord }>('/api/units', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUnit: (
    unitId: string,
    payload: Partial<{
      unit_name: string;
      head_user_id: string;
      description: string;
      status: string;
    }>
  ) =>
    apiRequest<{ unit: UnitRecord }>(`/api/units/${encodeURIComponent(unitId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getPositions: () => apiRequest<{ positions: PositionRecord[] }>('/api/positions'),

  createPosition: (payload: {
    unit_id: string;
    position_code: string;
    position_name: string;
    level: string;
    reports_to_position_id: string;
    purpose?: string;
  }) =>
    apiRequest<{ position: PositionRecord }>('/api/positions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePosition: (
    positionId: string,
    payload: Partial<{
      unit_id: string;
      position_code: string;
      position_name: string;
      level: string;
      reports_to_position_id: string;
      purpose: string;
      status: string;
    }>
  ) =>
    apiRequest<{ position: PositionRecord }>(`/api/positions/${encodeURIComponent(positionId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getOrganizationStructure: () =>
    apiRequest<{
      units: UnitRecord[];
      positions: PositionRecord[];
      users: UserRecord[];
      assignments: EmployeeAssignmentRecord[];
      jobDescriptions: JobDescriptionRecord[];
      businessProcesses: BusinessProcessRecord[];
    }>('/api/organization/structure'),

  getAssignments: () => apiRequest<{ assignments: EmployeeAssignmentRecord[] }>('/api/assignments'),

  createAssignment: (payload: {
    user_id: string;
    position_id: string;
    assignment_type: 'Utama' | 'Tambahan';
    is_primary?: boolean;
    start_date: string;
    notes: string;
  }) =>
    apiRequest<{ assignment: EmployeeAssignmentRecord }>('/api/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAssignment: (
    assignmentId: string,
    payload: { status?: string; end_date?: string; notes?: string }
  ) =>
    apiRequest<{ assignment: EmployeeAssignmentRecord }>(
      `/api/assignments/${encodeURIComponent(assignmentId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  getJobDescriptions: () =>
    apiRequest<{ jobDescriptions: JobDescriptionRecord[] }>('/api/job-descriptions'),

  getJobDescriptionDetail: (jdId: string) =>
    apiRequest<{
      jobDescription: JobDescriptionRecord;
      position: PositionRecord | null;
      unit: UnitRecord | null;
      businessProcesses: BusinessProcessRecord[];
    }>(`/api/job-descriptions/${encodeURIComponent(jdId)}`),

  createJobDescription: (payload: Record<string, unknown>) =>
    apiRequest<{ jobDescription: JobDescriptionRecord }>('/api/job-descriptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateJobDescription: (jdId: string, payload: Record<string, unknown>) =>
    apiRequest<{ jobDescription: JobDescriptionRecord }>(
      `/api/job-descriptions/${encodeURIComponent(jdId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  submitJobDescription: (jdId: string) =>
    apiRequest<{ jobDescription: JobDescriptionRecord }>(
      `/api/job-descriptions/${encodeURIComponent(jdId)}/submit`,
      { method: 'POST' }
    ),

  approveJobDescription: (jdId: string, note?: string) =>
    apiRequest<{ jobDescription: JobDescriptionRecord }>(
      `/api/job-descriptions/${encodeURIComponent(jdId)}/approve`,
      { method: 'POST', body: JSON.stringify({ note }) }
    ),

  getBusinessProcesses: () =>
    apiRequest<{ businessProcesses: BusinessProcessRecord[] }>('/api/business-processes'),

  getBusinessProcessDetail: (processId: string) =>
    apiRequest<{
      process: BusinessProcessRecord;
      unit: UnitRecord | null;
      owner: UserRecord | null;
      position: PositionRecord | null;
      jobDescription: JobDescriptionRecord | null;
      steps: ProcessStepRecord[];
      flowchart: ProcessFlowchartRecord | null;
      stakeholdersList: ProcessStakeholderRecord[];
      kpis: Record<string, string>[];
    }>(`/api/business-processes/${encodeURIComponent(processId)}`),

  createBusinessProcess: (payload: Record<string, unknown>) =>
    apiRequest<{ businessProcess: BusinessProcessRecord }>('/api/business-processes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateBusinessProcess: (processId: string, payload: Record<string, unknown>) =>
    apiRequest<{ businessProcess: BusinessProcessRecord }>(
      `/api/business-processes/${encodeURIComponent(processId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  submitBusinessProcess: (processId: string) =>
    apiRequest<{ businessProcess: BusinessProcessRecord }>(
      `/api/business-processes/${encodeURIComponent(processId)}/submit`,
      { method: 'POST' }
    ),

  approveBusinessProcess: (processId: string, status: 'Active' | 'Approved' = 'Active', note?: string) =>
    apiRequest<{ businessProcess: BusinessProcessRecord }>(
      `/api/business-processes/${encodeURIComponent(processId)}/approve`,
      { method: 'POST', body: JSON.stringify({ status, note }) }
    ),

  archiveBusinessProcess: (processId: string, status: 'Archived' | 'Inactive' = 'Archived') =>
    apiRequest<{ businessProcess: BusinessProcessRecord }>(
      `/api/business-processes/${encodeURIComponent(processId)}/archive`,
      { method: 'POST', body: JSON.stringify({ status }) }
    ),

  getProcessSteps: (processId: string) =>
    apiRequest<{ steps: ProcessStepRecord[] }>(
      `/api/business-processes/${encodeURIComponent(processId)}/steps`
    ),

  saveProcessSteps: (processId: string, steps: Partial<ProcessStepRecord>[]) =>
    apiRequest<{ steps: ProcessStepRecord[] }>(
      `/api/business-processes/${encodeURIComponent(processId)}/steps`,
      {
        method: 'PUT',
        body: JSON.stringify({ steps }),
      }
    ),

  saveProcessStakeholders: (
    processId: string,
    stakeholders: Partial<ProcessStakeholderRecord>[]
  ) =>
    apiRequest<{ stakeholders: ProcessStakeholderRecord[] }>(
      `/api/business-processes/${encodeURIComponent(processId)}/stakeholders`,
      {
        method: 'PUT',
        body: JSON.stringify({ stakeholders }),
      }
    ),

  getProcessFlowchart: (processId: string) =>
    apiRequest<{
      flowchart: ProcessFlowchartRecord | null;
      process: BusinessProcessRecord;
      steps: ProcessStepRecord[];
    }>(`/api/flowcharts/${encodeURIComponent(processId)}`),

  saveProcessFlowchart: (
    processId: string,
    payload: { nodes: unknown[]; edges: unknown[]; viewport?: unknown }
  ) =>
    apiRequest<{ flowchart: ProcessFlowchartRecord }>(
      `/api/flowcharts/${encodeURIComponent(processId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  getAuditLogs: (page = 1, limit = 25) =>
    apiRequest<{
      logs: AuditLogRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/api/audit-logs?page=${page}&limit=${limit}`),
};

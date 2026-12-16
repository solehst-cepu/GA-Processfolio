import type {
  AuditLogRecord,
  BusinessProcessRecord,
  ChecklistItemRecord,
  ChecklistResponseRecord,
  ChecklistSubmissionRecord,
  ChecklistTemplateRecord,
  DashboardPayload,
  DocumentApprovalRecord,
  DocumentRecord,
  DocumentRevisionRecord,
  DocumentSettingRecord,
  EmployeeAssignmentRecord,
  EvidenceRecord,
  IndividualPerformanceDashboardPayload,
  JobDescriptionRecord,
  KpiAssignmentRecord,
  KpiIndicatorRecord,
  KpiPackageSummaryPayload,
  KpiRealizationRecord,
  KpiReviewRecord,
  KpiScoringConfigRecord,
  KpiTemplateRecord,
  PerformanceSummaryRecord,
  PositionRecord,
  ProcessFlowchartRecord,
  ProcessStakeholderRecord,
  ProcessStepRecord,
  PublicPortalSummary,
  RoleRecord,
  SessionInfo,
  SopDocumentRecord,
  SopStepRecord,
  UnitPerformanceDashboardPayload,
  UnitRecord,
  UserRecord,
  WorkAssignmentMemberRecord,
  WorkAssignmentRecord,
  WorkInstructionRecord,
  WorkInstructionStepRecord,
  WorkLogRecord,
  WorkMonitoringDashboardPayload,
  WorkNotificationItem,
  WorkOrderRecord,
  WorkStatusHistoryRecord,
  WorkVerificationRecord,
  AchievementRecord,
  PublicAchievementItem,
  StaffPortfolioRecord,
  PublicStaffPortfolioItem,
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

async function fetchAuthenticatedBlob(path: string, allowAuthRetry = true): Promise<{
  blob: Blob;
  contentType: string;
}> {
  const token = getAccessToken();
  if (!token) {
    if (allowAuthRetry && tokenExpiredHandler) {
      const renewed = await tokenExpiredHandler();
      if (renewed) return fetchAuthenticatedBlob(path, false);
    }
    throw new Error('Sesi Google Workspace tidak aktif. Silakan masuk kembali.');
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (activeSpreadsheetIdMemory) {
    headers['x-spreadsheet-id'] = activeSpreadsheetIdMemory;
  }

  const res = await fetch(path, { headers });
  if (res.status === 401 && allowAuthRetry && tokenExpiredHandler) {
    const freshToken = await tokenExpiredHandler();
    if (freshToken) return fetchAuthenticatedBlob(path, false);
  }

  if (!res.ok) {
    const errJson = await res.json().catch(() => null);
    throw new Error(errJson?.error || `Gagal mengambil berkas (${res.status}).`);
  }

  return {
    blob: await res.blob(),
    contentType: res.headers.get('content-type') || 'application/octet-stream',
  };
}

export const api = {
  getPublicDashboardSummary: async (): Promise<PublicPortalSummary | null> => {
    try {
      const res = await fetch('/api/public/dashboard-summary');
      if (!res.ok) return null;
      return (await res.json()) as PublicPortalSummary;
    } catch {
      return null;
    }
  },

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
      email: string;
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

  deleteUser: (userId: string) =>
    apiRequest<{ ok: boolean; user_id: string }>(`/api/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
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
      hierarchy_order: string;
      status: string;
    }>
  ) =>
    apiRequest<{ unit: UnitRecord }>(`/api/units/${encodeURIComponent(unitId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteUnit: (unitId: string) =>
    apiRequest<{ ok: boolean; unit_id: string }>(`/api/units/${encodeURIComponent(unitId)}`, {
      method: 'DELETE',
    }),

  getPositions: () => apiRequest<{ positions: PositionRecord[] }>('/api/positions'),

  createPosition: (payload: {
    unit_id: string;
    position_code: string;
    position_name: string;
    level: string;
    reports_to_position_id: string;
    hierarchy_order?: string;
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
      hierarchy_order: string;
      purpose: string;
      status: string;
    }>
  ) =>
    apiRequest<{ position: PositionRecord }>(`/api/positions/${encodeURIComponent(positionId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deletePosition: (positionId: string) =>
    apiRequest<{ ok: boolean; position_id: string; reparentedChildrenCount?: number }>(
      `/api/positions/${encodeURIComponent(positionId)}`,
      {
        method: 'DELETE',
      }
    ),

  getOrganizationStructure: () =>
    apiRequest<{
      units: UnitRecord[];
      positions: PositionRecord[];
      users: UserRecord[];
      assignments: EmployeeAssignmentRecord[];
      jobDescriptions: JobDescriptionRecord[];
      businessProcesses: BusinessProcessRecord[];
    }>('/api/organization/structure'),

  initExecutiveHierarchy: () =>
    apiRequest<{
      ok: boolean;
      createdCount: number;
      directorPositionId: string;
      deputyGmPositionId: string;
    }>('/api/organization/hierarchy/init-executives', {
      method: 'POST',
    }),

  updateOrganizationHierarchy: (payload: {
    units?: Array<{ unit_id: string; hierarchy_order: string }>;
    positions?: Array<{
      position_id: string;
      unit_id?: string;
      level?: string;
      reports_to_position_id?: string;
      hierarchy_order?: string;
    }>;
  }) =>
    apiRequest<{ ok: boolean; updatedUnits: number; updatedPositions: number }>(
      '/api/organization/hierarchy',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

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

  // Phase 3: SOP Management
  getSops: () =>
    apiRequest<{ sops: SopDocumentRecord[]; stepCounts: Record<string, number> }>('/api/sops'),

  getSopDetail: (sopId: string) =>
    apiRequest<{
      sop: SopDocumentRecord;
      steps: SopStepRecord[];
      workInstructions: WorkInstructionRecord[];
      unit: UnitRecord | null;
      process: BusinessProcessRecord | null;
      position: PositionRecord | null;
      jobDescription: JobDescriptionRecord | null;
      revisions: DocumentRevisionRecord[];
      approvals: DocumentApprovalRecord[];
      relatedDocuments: DocumentRecord[];
    }>(`/api/sops/${encodeURIComponent(sopId)}`),

  createSop: (payload: Record<string, unknown>) =>
    apiRequest<{ sop: SopDocumentRecord }>('/api/sops', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSop: (sopId: string, payload: Record<string, unknown>) =>
    apiRequest<{ sop: SopDocumentRecord }>(`/api/sops/${encodeURIComponent(sopId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  saveSopSteps: (sopId: string, steps: Partial<SopStepRecord>[]) =>
    apiRequest<{ steps: SopStepRecord[] }>(`/api/sops/${encodeURIComponent(sopId)}/steps`, {
      method: 'PUT',
      body: JSON.stringify({ steps }),
    }),

  submitSop: (sopId: string, notes?: string) =>
    apiRequest<{ sop: SopDocumentRecord }>(`/api/sops/${encodeURIComponent(sopId)}/submit`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    }),

  reviewSop: (
    sopId: string,
    decision: 'UNDER_REVIEW' | 'REVISION_REQUIRED',
    notes?: string
  ) =>
    apiRequest<{ sop: SopDocumentRecord }>(`/api/sops/${encodeURIComponent(sopId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, notes }),
    }),

  approveSop: (sopId: string, notes?: string) =>
    apiRequest<{ sop: SopDocumentRecord }>(`/api/sops/${encodeURIComponent(sopId)}/approve`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    }),

  publishSop: (
    sopId: string,
    payload?: { effective_date?: string; review_date?: string; notes?: string }
  ) =>
    apiRequest<{ sop: SopDocumentRecord }>(`/api/sops/${encodeURIComponent(sopId)}/publish`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  reviseSop: (
    sopId: string,
    payload: { bump_mode?: 'minor' | 'major'; change_summary?: string; reason?: string }
  ) =>
    apiRequest<{ sop: SopDocumentRecord; revision: DocumentRevisionRecord }>(
      `/api/sops/${encodeURIComponent(sopId)}/revise`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  archiveSop: (sopId: string, status: 'Archived' | 'Obsolete' = 'Archived', notes?: string) =>
    apiRequest<{ sop: SopDocumentRecord }>(`/api/sops/${encodeURIComponent(sopId)}/archive`, {
      method: 'POST',
      body: JSON.stringify({ status, notes }),
    }),

  // Phase 3: Work Instructions
  getWorkInstructions: () =>
    apiRequest<{
      workInstructions: WorkInstructionRecord[];
      stepCounts: Record<string, number>;
    }>('/api/work-instructions'),

  getWorkInstructionDetail: (wiId: string) =>
    apiRequest<{
      workInstruction: WorkInstructionRecord;
      steps: WorkInstructionStepRecord[];
      sop: SopDocumentRecord | null;
      process: BusinessProcessRecord | null;
      unit: UnitRecord | null;
      position: PositionRecord | null;
      revisions: DocumentRevisionRecord[];
      approvals: DocumentApprovalRecord[];
    }>(`/api/work-instructions/${encodeURIComponent(wiId)}`),

  createWorkInstruction: (payload: Record<string, unknown>) =>
    apiRequest<{ workInstruction: WorkInstructionRecord }>('/api/work-instructions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateWorkInstruction: (wiId: string, payload: Record<string, unknown>) =>
    apiRequest<{ workInstruction: WorkInstructionRecord }>(
      `/api/work-instructions/${encodeURIComponent(wiId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  saveWorkInstructionSteps: (
    wiId: string,
    steps: Array<
      Partial<WorkInstructionStepRecord> & {
        image_base64?: string;
        image_file_name?: string;
        image_mime_type?: string;
      }
    >
  ) =>
    apiRequest<{ steps: WorkInstructionStepRecord[] }>(
      `/api/work-instructions/${encodeURIComponent(wiId)}/steps`,
      {
        method: 'PUT',
        body: JSON.stringify({ steps }),
      }
    ),

  actWorkInstruction: (
    wiId: string,
    action: 'submit' | 'review' | 'approve' | 'publish' | 'revise' | 'archive',
    payload?: Record<string, unknown>
  ) =>
    apiRequest<{ workInstruction: WorkInstructionRecord }>(
      `/api/work-instructions/${encodeURIComponent(wiId)}/${action}`,
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }
    ),

  fetchWorkInstructionStepImageBlob: (stepId: string) =>
    fetchAuthenticatedBlob(`/api/work-instructions/steps/${encodeURIComponent(stepId)}/image`),

  // Phase 3: Document Center
  getDocumentCategories: () =>
    apiRequest<{ categories: string[]; settings: DocumentSettingRecord[] }>(
      '/api/documents/categories'
    ),

  getDocuments: () =>
    apiRequest<{ documents: DocumentRecord[]; settings: DocumentSettingRecord[] }>('/api/documents'),

  getDocumentDetail: (docId: string) =>
    apiRequest<{
      document: DocumentRecord;
      revisions: DocumentRevisionRecord[];
      approvals: DocumentApprovalRecord[];
    }>(`/api/documents/${encodeURIComponent(docId)}`),

  uploadDocument: (payload: {
    unit_id: string;
    category: string;
    title: string;
    document_number?: string;
    description?: string;
    tags?: string;
    process_id?: string;
    sop_id?: string;
    wi_id?: string;
    effective_date?: string;
    review_date?: string;
    file_name: string;
    mime_type: string;
    file_base64: string;
  }) =>
    apiRequest<{ document: DocumentRecord }>('/api/documents/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateDocumentMetadata: (docId: string, payload: Record<string, unknown>) =>
    apiRequest<{ document: DocumentRecord }>(`/api/documents/${encodeURIComponent(docId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  reviseDocument: (
    docId: string,
    payload: {
      file_name: string;
      mime_type: string;
      file_base64: string;
      bump_mode?: 'minor' | 'major';
      change_summary?: string;
      reason?: string;
    }
  ) =>
    apiRequest<{ document: DocumentRecord; revision: DocumentRevisionRecord }>(
      `/api/documents/${encodeURIComponent(docId)}/revise`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  archiveDocument: (docId: string) =>
    apiRequest<{ document: DocumentRecord }>(`/api/documents/${encodeURIComponent(docId)}/archive`, {
      method: 'POST',
    }),

  fetchDocumentBlob: (docId: string, mode: 'preview' | 'download' = 'download') =>
    fetchAuthenticatedBlob(
      `/api/documents/${encodeURIComponent(docId)}/download?mode=${mode}`
    ),

  // Phase 3: Document Control & Settings
  getDocumentControlOverview: () =>
    apiRequest<{
      pendingApprovals: Array<{
        document_type: 'SOP' | 'WORK_INSTRUCTION';
        document_id: string;
        document_number: string;
        title: string;
        unit_id: string;
        version: string;
        status: string;
        updated_at: string;
      }>;
      revisionRequired: Array<{
        document_type: 'SOP' | 'WORK_INSTRUCTION';
        document_id: string;
        document_number: string;
        title: string;
        unit_id: string;
        version: string;
        review_notes: string;
        updated_at: string;
      }>;
      dueForReview: Array<{
        document_type: string;
        document_id: string;
        document_number: string;
        title: string;
        unit_id: string;
        version: string;
        status: string;
        review_date: string;
        days_remaining: number;
      }>;
      overdueReview: Array<{
        document_type: string;
        document_id: string;
        document_number: string;
        title: string;
        unit_id: string;
        version: string;
        status: string;
        review_date: string;
        days_remaining: number;
      }>;
      revisions: DocumentRevisionRecord[];
      approvals: DocumentApprovalRecord[];
      settings: DocumentSettingRecord[];
    }>('/api/document-control/overview'),

  updateDocumentSettings: (
    settings: Array<{ setting_key: string; setting_value: string; description?: string }>
  ) =>
    apiRequest<{ settings: DocumentSettingRecord[] }>('/api/document-control/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    }),

  // Phase 4: Work Assignments
  getWorkAssignments: (params?: { unit_id?: string; status?: string; my_only?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.status) qs.set('status', params.status);
    if (params?.my_only) qs.set('my_only', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      assignments: WorkAssignmentRecord[];
      membersByWork: Record<string, WorkAssignmentMemberRecord[]>;
    }>(`/api/work-assignments${suffix}`);
  },

  getWorkAssignmentDetail: (workId: string) =>
    apiRequest<{
      assignment: WorkAssignmentRecord;
      members: WorkAssignmentMemberRecord[];
      workLogs: WorkLogRecord[];
      checklistSubmissions: ChecklistSubmissionRecord[];
      evidences: EvidenceRecord[];
      verifications: WorkVerificationRecord[];
      history: WorkStatusHistoryRecord[];
      unit: UnitRecord | null;
      process: BusinessProcessRecord | null;
      sop: SopDocumentRecord | null;
      workInstruction: WorkInstructionRecord | null;
    }>(`/api/work-assignments/${encodeURIComponent(workId)}`),

  createWorkAssignment: (payload: Record<string, unknown>) =>
    apiRequest<{ assignment: WorkAssignmentRecord; members: WorkAssignmentMemberRecord[] }>(
      '/api/work-assignments',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateWorkAssignment: (workId: string, payload: Record<string, unknown>) =>
    apiRequest<{ assignment: WorkAssignmentRecord }>(
      `/api/work-assignments/${encodeURIComponent(workId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  updateWorkAssignmentMembers: (
    workId: string,
    members: Array<{ user_id: string; member_role?: string }>
  ) =>
    apiRequest<{ members: WorkAssignmentMemberRecord[] }>(
      `/api/work-assignments/${encodeURIComponent(workId)}/members`,
      {
        method: 'PUT',
        body: JSON.stringify({ members }),
      }
    ),

  acceptWorkAssignment: (workId: string, notes?: string) =>
    apiRequest<{ assignment: WorkAssignmentRecord }>(
      `/api/work-assignments/${encodeURIComponent(workId)}/accept`,
      {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }
    ),

  updateWorkAssignmentStatus: (workId: string, status: string, notes?: string) =>
    apiRequest<{ assignment: WorkAssignmentRecord }>(
      `/api/work-assignments/${encodeURIComponent(workId)}/status`,
      {
        method: 'POST',
        body: JSON.stringify({ status, notes }),
      }
    ),

  submitWorkAssignment: (workId: string, notes?: string) =>
    apiRequest<{ assignment: WorkAssignmentRecord }>(
      `/api/work-assignments/${encodeURIComponent(workId)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }
    ),

  cancelWorkAssignment: (workId: string, notes?: string) =>
    apiRequest<{ assignment: WorkAssignmentRecord }>(
      `/api/work-assignments/${encodeURIComponent(workId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }
    ),

  // Phase 4: Work Orders
  getWorkOrders: (params?: { unit_id?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ workOrders: WorkOrderRecord[] }>(`/api/work-orders${suffix}`);
  },

  getWorkOrderDetail: (workOrderId: string) =>
    apiRequest<{
      workOrder: WorkOrderRecord;
      evidences: EvidenceRecord[];
      workLogs: WorkLogRecord[];
      history: WorkStatusHistoryRecord[];
    }>(`/api/work-orders/${encodeURIComponent(workOrderId)}`),

  createWorkOrder: (payload: Record<string, unknown>) =>
    apiRequest<{ workOrder: WorkOrderRecord }>('/api/work-orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateWorkOrder: (workOrderId: string, payload: Record<string, unknown>) =>
    apiRequest<{ workOrder: WorkOrderRecord }>(
      `/api/work-orders/${encodeURIComponent(workOrderId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  assignWorkOrder: (
    workOrderId: string,
    payload: {
      assigned_user_id: string;
      priority?: string;
      target_date?: string;
      follow_up_notes?: string;
    }
  ) =>
    apiRequest<{ workOrder: WorkOrderRecord }>(
      `/api/work-orders/${encodeURIComponent(workOrderId)}/assign`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  resolveWorkOrder: (
    workOrderId: string,
    payload: { resolution_notes: string; after_evidence_id?: string }
  ) =>
    apiRequest<{ workOrder: WorkOrderRecord }>(
      `/api/work-orders/${encodeURIComponent(workOrderId)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  closeWorkOrder: (
    workOrderId: string,
    payload?: { status?: 'Verified' | 'Closed'; follow_up_notes?: string }
  ) =>
    apiRequest<{ workOrder: WorkOrderRecord }>(
      `/api/work-orders/${encodeURIComponent(workOrderId)}/close`,
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }
    ),

  // Phase 4: Work Logs
  getWorkLogs: (params?: {
    unit_id?: string;
    user_id?: string;
    date_from?: string;
    date_to?: string;
    status?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.user_id) qs.set('user_id', params.user_id);
    if (params?.date_from) qs.set('date_from', params.date_from);
    if (params?.date_to) qs.set('date_to', params.date_to);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ workLogs: WorkLogRecord[] }>(`/api/work-logs${suffix}`);
  },

  createWorkLog: (payload: Record<string, unknown>) =>
    apiRequest<{ workLog: WorkLogRecord }>('/api/work-logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateWorkLog: (workLogId: string, payload: Record<string, unknown>) =>
    apiRequest<{ workLog: WorkLogRecord }>(`/api/work-logs/${encodeURIComponent(workLogId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  submitWorkLog: (workLogId: string) =>
    apiRequest<{ workLog: WorkLogRecord }>(
      `/api/work-logs/${encodeURIComponent(workLogId)}/submit`,
      { method: 'POST' }
    ),

  // Phase 4: Checklists
  getChecklistTemplates: () =>
    apiRequest<{
      templates: ChecklistTemplateRecord[];
      itemCounts: Record<string, number>;
    }>('/api/checklists/templates'),

  createChecklistTemplate: (payload: Record<string, unknown>) =>
    apiRequest<{ template: ChecklistTemplateRecord }>('/api/checklists/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateChecklistTemplate: (templateId: string, payload: Record<string, unknown>) =>
    apiRequest<{ template: ChecklistTemplateRecord }>(
      `/api/checklists/templates/${encodeURIComponent(templateId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  getChecklistItems: (templateId: string) =>
    apiRequest<{ template: ChecklistTemplateRecord; items: ChecklistItemRecord[] }>(
      `/api/checklists/templates/${encodeURIComponent(templateId)}/items`
    ),

  saveChecklistItems: (templateId: string, items: Partial<ChecklistItemRecord>[]) =>
    apiRequest<{ items: ChecklistItemRecord[] }>(
      `/api/checklists/templates/${encodeURIComponent(templateId)}/items`,
      {
        method: 'PUT',
        body: JSON.stringify({ items }),
      }
    ),

  getChecklistSubmissions: (unitId?: string) =>
    apiRequest<{ submissions: ChecklistSubmissionRecord[] }>(
      `/api/checklists/submissions${unitId ? `?unit_id=${encodeURIComponent(unitId)}` : ''}`
    ),

  getChecklistSubmissionDetail: (submissionId: string) =>
    apiRequest<{
      submission: ChecklistSubmissionRecord;
      template: ChecklistTemplateRecord | null;
      items: ChecklistItemRecord[];
      responses: ChecklistResponseRecord[];
      evidences: EvidenceRecord[];
    }>(`/api/checklists/submissions/${encodeURIComponent(submissionId)}`),

  submitChecklist: (payload: {
    template_id: string;
    work_id?: string;
    scheduled_date?: string;
    responses: Array<{
      item_id: string;
      answer_value: string;
      numeric_value?: string;
      text_value?: string;
      notes?: string;
      evidence_id?: string;
      follow_up_work_order_id?: string;
      create_follow_up_wo?: boolean;
      wo_location?: string;
    }>;
  }) =>
    apiRequest<{
      submission: ChecklistSubmissionRecord;
      responses: ChecklistResponseRecord[];
      createdWorkOrders: WorkOrderRecord[];
    }>('/api/checklists/submissions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyChecklistSubmission: (
    submissionId: string,
    decision: 'Approved' | 'Revision Required',
    notes?: string
  ) =>
    apiRequest<{ submission: ChecklistSubmissionRecord }>(
      `/api/checklists/submissions/${encodeURIComponent(submissionId)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, notes }),
      }
    ),

  // Phase 4: Evidence Management
  getEvidences: (params?: {
    unit_id?: string;
    work_id?: string;
    work_order_id?: string;
    work_log_id?: string;
    checklist_submission_id?: string;
    evidence_type?: string;
    status?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.work_id) qs.set('work_id', params.work_id);
    if (params?.work_order_id) qs.set('work_order_id', params.work_order_id);
    if (params?.work_log_id) qs.set('work_log_id', params.work_log_id);
    if (params?.checklist_submission_id) qs.set('checklist_submission_id', params.checklist_submission_id);
    if (params?.evidence_type) qs.set('evidence_type', params.evidence_type);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ evidences: EvidenceRecord[] }>(`/api/evidence${suffix}`);
  },

  uploadEvidence: (payload: {
    unit_id?: string;
    work_id?: string;
    work_order_id?: string;
    work_log_id?: string;
    checklist_submission_id?: string;
    evidence_type: string;
    description?: string;
    file_name: string;
    mime_type: string;
    file_base64: string;
  }) =>
    apiRequest<{ evidence: EvidenceRecord }>('/api/evidence/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  archiveEvidence: (evidenceId: string) =>
    apiRequest<{ evidence: EvidenceRecord }>(
      `/api/evidence/${encodeURIComponent(evidenceId)}/archive`,
      { method: 'POST' }
    ),

  deleteEvidence: (evidenceId: string) =>
    apiRequest<{ ok: boolean; evidence_id: string }>(
      `/api/evidence/${encodeURIComponent(evidenceId)}`,
      { method: 'DELETE' }
    ),

  fetchEvidenceFileBlob: (evidenceId: string, mode: 'preview' | 'download' = 'preview') =>
    fetchAuthenticatedBlob(
      `/api/evidence/${encodeURIComponent(evidenceId)}/file?mode=${mode}`
    ),

  // Phase 4: Work Verifications & History
  getPendingVerifications: () =>
    apiRequest<{
      pendingAssignments: WorkAssignmentRecord[];
      pendingChecklists: ChecklistSubmissionRecord[];
      pendingWorkOrders: WorkOrderRecord[];
      recentVerifications: WorkVerificationRecord[];
    }>('/api/work-verifications/pending'),

  verifyWorkAssignment: (workId: string, notes?: string) =>
    apiRequest<{ assignment: WorkAssignmentRecord; verification: WorkVerificationRecord }>(
      `/api/work-verifications/${encodeURIComponent(workId)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }
    ),

  rejectWorkAssignment: (workId: string, notes: string, required_correction?: string) =>
    apiRequest<{ assignment: WorkAssignmentRecord; verification: WorkVerificationRecord }>(
      `/api/work-verifications/${encodeURIComponent(workId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ notes, required_correction }),
      }
    ),

  requestWorkCorrection: (workId: string, required_correction: string, notes?: string) =>
    apiRequest<{ assignment: WorkAssignmentRecord; verification: WorkVerificationRecord }>(
      `/api/work-verifications/${encodeURIComponent(workId)}/correction`,
      {
        method: 'POST',
        body: JSON.stringify({ required_correction, notes }),
      }
    ),

  getWorkStatusHistory: (entityType?: string, entityId?: string) => {
    const qs = new URLSearchParams();
    if (entityType) qs.set('entity_type', entityType);
    if (entityId) qs.set('entity_id', entityId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ history: WorkStatusHistoryRecord[] }>(
      `/api/work-status-history${suffix}`
    );
  },

  // Phase 4: Work Monitoring & Notifications
  getWorkMonitoringDashboard: (params?: {
    period?: string;
    unit_id?: string;
    user_id?: string;
    work_category?: string;
    priority?: string;
    status?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.period) qs.set('period', params.period);
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.user_id) qs.set('user_id', params.user_id);
    if (params?.work_category) qs.set('work_category', params.work_category);
    if (params?.priority) qs.set('priority', params.priority);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<WorkMonitoringDashboardPayload>(`/api/work-monitoring/dashboard${suffix}`);
  },

  getWorkNotifications: () =>
    apiRequest<{ notifications: WorkNotificationItem[] }>('/api/work-monitoring/notifications'),

  // ==============================================================
  // Phase 5: KPI & Performance Management
  // ==============================================================
  getKpiMasterData: (params?: { unit_id?: string; category?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.category) qs.set('category', params.category);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      indicators: KpiIndicatorRecord[];
      templates: KpiTemplateRecord[];
      scoringConfigs: KpiScoringConfigRecord[];
    }>(`/api/kpi/indicators${suffix}`);
  },

  createKpiIndicator: (payload: Record<string, unknown>) =>
    apiRequest<{ indicator: KpiIndicatorRecord }>('/api/kpi/indicators', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateKpiIndicator: (kpiId: string, payload: Record<string, unknown>) =>
    apiRequest<{ indicator: KpiIndicatorRecord }>(`/api/kpi/indicators/${encodeURIComponent(kpiId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deactivateKpiIndicator: (kpiId: string, status: 'Aktif' | 'Nonaktif') =>
    apiRequest<{ indicator: KpiIndicatorRecord }>(
      `/api/kpi/indicators/${encodeURIComponent(kpiId)}/deactivate`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      }
    ),

  getKpiTemplates: (params?: { unit_id?: string; position_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.position_id) qs.set('position_id', params.position_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ templates: KpiTemplateRecord[] }>(`/api/kpi/templates${suffix}`);
  },

  createKpiTemplate: (payload: Record<string, unknown>) =>
    apiRequest<{ template: KpiTemplateRecord }>('/api/kpi/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getKpiScoringConfig: () =>
    apiRequest<{ configs: KpiScoringConfigRecord[] }>('/api/kpi/scoring-config'),

  updateKpiScoringConfig: (configs: Array<Partial<KpiScoringConfigRecord>>) =>
    apiRequest<{ configs: KpiScoringConfigRecord[] }>('/api/kpi/scoring-config', {
      method: 'PUT',
      body: JSON.stringify({ configs }),
    }),

  getKpiAssignments: (params?: {
    level?: 'UNIT' | 'INDIVIDUAL';
    unit_id?: string;
    user_id?: string;
    period?: string;
    include_test?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.level) qs.set('level', params.level);
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.user_id) qs.set('user_id', params.user_id);
    if (params?.period) qs.set('period', params.period);
    if (params?.include_test) qs.set('include_test', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      assignments: Array<KpiAssignmentRecord & { indicator: KpiIndicatorRecord | null }>;
      weightTotals: Record<string, { totalWeight: number; valid: boolean; count: number }>;
    }>(`/api/kpi/assignments${suffix}`);
  },

  createKpiAssignment: (payload: Record<string, unknown>) =>
    apiRequest<{ assignment: KpiAssignmentRecord }>('/api/kpi/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  copyKpiTemplatesToAssignment: (payload: {
    assignment_level: 'UNIT' | 'INDIVIDUAL';
    unit_id: string;
    user_id?: string;
    position_id?: string;
    measurement_period?: string;
    is_test_data?: boolean;
  }) =>
    apiRequest<{
      createdCount: number;
      assignments: KpiAssignmentRecord[];
      notice: string;
    }>('/api/kpi/assignments/copy-template', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateKpiAssignment: (id: string, payload: Record<string, unknown>) =>
    apiRequest<{ assignment: KpiAssignmentRecord }>(`/api/kpi/assignments/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  approveKpiAssignment: (id: string, notes?: string) =>
    apiRequest<{ assignment: KpiAssignmentRecord }>(
      `/api/kpi/assignments/${encodeURIComponent(id)}/approve`,
      {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }
    ),

  reviseKpiAssignment: (
    id: string,
    payload: { revision_notes: string; target?: number | string; weight?: number | string }
  ) =>
    apiRequest<{ assignment: KpiAssignmentRecord }>(
      `/api/kpi/assignments/${encodeURIComponent(id)}/revise`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getKpiRealizations: (params?: {
    period?: string;
    unit_id?: string;
    user_id?: string;
    position_id?: string;
    assignment_level?: 'UNIT' | 'INDIVIDUAL';
    include_test?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.period) qs.set('period', params.period);
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.user_id) qs.set('user_id', params.user_id);
    if (params?.position_id) qs.set('position_id', params.position_id);
    if (params?.assignment_level) qs.set('assignment_level', params.assignment_level);
    if (params?.include_test) qs.set('include_test', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      realizations: Array<
        KpiRealizationRecord & {
          assignment: KpiAssignmentRecord | null;
          indicator: KpiIndicatorRecord | null;
        }
      >;
    }>(`/api/kpi/realizations${suffix}`);
  },

  calculatePhase4KpiRealization: (kpi_assignment_id: string, period: string) =>
    apiRequest<{
      autoResult: {
        actual_value: string;
        data_source: string;
        evidence_reference: string;
        summary_note: string;
        matched_ids: string[];
      };
      calculation: {
        is_na: boolean;
        achievement_percentage: number | null;
        kpi_score: number | null;
        formula_note: string;
        weighted_score: number;
        target_snapshot: string;
        weight: number;
      };
    }>('/api/kpi/realizations/calculate-phase4', {
      method: 'POST',
      body: JSON.stringify({ kpi_assignment_id, period }),
    }),

  createKpiRealization: (payload: Record<string, unknown>) =>
    apiRequest<{ realization: KpiRealizationRecord }>('/api/kpi/realizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateKpiRealization: (id: string, payload: Record<string, unknown>) =>
    apiRequest<{ realization: KpiRealizationRecord }>(
      `/api/kpi/realizations/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  submitKpiRealization: (id: string) =>
    apiRequest<{ realization: KpiRealizationRecord }>(
      `/api/kpi/realizations/${encodeURIComponent(id)}/submit`,
      { method: 'POST' }
    ),

  verifyKpiRealization: (id: string, decision: 'Verified' | 'Revision Required', notes?: string) =>
    apiRequest<{ realization: KpiRealizationRecord }>(
      `/api/kpi/realizations/${encodeURIComponent(id)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, notes }),
      }
    ),

  uploadKpiRealizationEvidence: (
    id: string,
    payload: { file_name: string; mime_type: string; file_base64: string; description?: string }
  ) =>
    apiRequest<{ evidence: EvidenceRecord; realization: KpiRealizationRecord }>(
      `/api/kpi/realizations/${encodeURIComponent(id)}/upload-evidence`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  calculatePackagePerformance: (payload: {
    assignment_level: 'UNIT' | 'INDIVIDUAL';
    unit_id: string;
    user_id?: string;
    period: string;
    include_test?: boolean;
  }) =>
    apiRequest<{ packageSummary: KpiPackageSummaryPayload }>('/api/kpi/performance/calculate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getUnitPerformanceDashboard: (params?: {
    period?: string;
    period_mode?: 'month' | 'quarter' | 'semester' | 'year' | 'all';
    unit_id?: string;
    category?: string;
    include_test?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.period) qs.set('period', params.period);
    if (params?.period_mode) qs.set('period_mode', params.period_mode);
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.category) qs.set('category', params.category);
    if (params?.include_test) qs.set('include_test', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<UnitPerformanceDashboardPayload>(
      `/api/kpi/performance/unit-dashboard${suffix}`
    );
  },

  getIndividualPerformanceDashboard: (params?: {
    period?: string;
    unit_id?: string;
    user_id?: string;
    position_id?: string;
    include_test?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.period) qs.set('period', params.period);
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.user_id) qs.set('user_id', params.user_id);
    if (params?.position_id) qs.set('position_id', params.position_id);
    if (params?.include_test) qs.set('include_test', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<IndividualPerformanceDashboardPayload>(
      `/api/kpi/performance/individual-dashboard${suffix}`
    );
  },

  getPerformanceReviews: (params?: { period?: string; unit_id?: string; include_test?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.period) qs.set('period', params.period);
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.include_test) qs.set('include_test', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      period: string;
      packages: Array<
        KpiPackageSummaryPayload & {
          review_status: string;
          reviews: KpiReviewRecord[];
          items: Array<{
            assignment: KpiAssignmentRecord;
            indicator: KpiIndicatorRecord | null;
            realization: KpiRealizationRecord | null;
          }>;
        }
      >;
    }>(`/api/kpi/reviews${suffix}`);
  },

  submitPerformanceReview: (payload: {
    assignment_level: 'UNIT' | 'INDIVIDUAL';
    unit_id: string;
    user_id?: string;
    period: string;
    comments?: string;
    include_test?: boolean;
  }) =>
    apiRequest<{
      summary: PerformanceSummaryRecord;
      review: KpiReviewRecord;
      packageSummary: KpiPackageSummaryPayload;
    }>('/api/kpi/reviews/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitUnitHeadPerformanceReview: (payload: {
    assignment_level: 'UNIT' | 'INDIVIDUAL';
    unit_id: string;
    user_id?: string;
    period: string;
    decision: 'Under Review' | 'Revision Required';
    comments?: string;
    strengths?: string;
    improvement_areas?: string;
    recommendation?: string;
    include_test?: boolean;
  }) =>
    apiRequest<{
      summary: PerformanceSummaryRecord;
      review: KpiReviewRecord;
      packageSummary: KpiPackageSummaryPayload;
    }>('/api/kpi/reviews/unit-head', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  finalizePerformanceReview: (payload: {
    assignment_level: 'UNIT' | 'INDIVIDUAL';
    unit_id: string;
    user_id?: string;
    period: string;
    decision: 'Finalized' | 'Revision Required';
    comments?: string;
    strengths?: string;
    improvement_areas?: string;
    recommendation?: string;
    include_test?: boolean;
  }) =>
    apiRequest<{
      summary: PerformanceSummaryRecord;
      review: KpiReviewRecord;
      packageSummary: KpiPackageSummaryPayload;
    }>('/api/kpi/reviews/finalize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reopenFinalizedPerformance: (summary_id: string, correction_notes: string) =>
    apiRequest<{ summary: PerformanceSummaryRecord; review: KpiReviewRecord }>(
      '/api/kpi/reviews/reopen',
      {
        method: 'POST',
        body: JSON.stringify({ summary_id, correction_notes }),
      }
    ),

  getPerformanceReports: (params?: {
    report_type?: string;
    period?: string;
    compare_period?: string;
    unit_id?: string;
    position_id?: string;
    user_id?: string;
    include_test?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.report_type) qs.set('report_type', params.report_type);
    if (params?.period) qs.set('period', params.period);
    if (params?.compare_period) qs.set('compare_period', params.compare_period);
    if (params?.unit_id) qs.set('unit_id', params.unit_id);
    if (params?.position_id) qs.set('position_id', params.position_id);
    if (params?.user_id) qs.set('user_id', params.user_id);
    if (params?.include_test) qs.set('include_test', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      report_type: string;
      period: string;
      compare_period: string | null;
      generated_at: string;
      rows: Array<{
        row_id: string;
        level: string;
        unit_id: string;
        unit_name: string;
        user_id: string;
        person_name: string;
        position_name: string;
        kpi_code: string;
        kpi_name: string;
        period: string;
        target: string;
        actual: string;
        achievement_pct: string;
        kpi_score: string;
        weight: string;
        weighted_score: string;
        package_total_score: string;
        performance_category: string;
        verification_status: string;
        reviewer_notes: string;
        recommendation: string;
        compare_period?: string;
        compare_score?: string;
        delta_score?: string;
      }>;
      packageSummaries: Array<{
        level: string;
        unit_id: string;
        unit_name: string;
        user_id: string;
        person_name: string;
        period: string;
        total_score: number;
        performance_category: string;
        achieved_count: number;
        not_achieved_count: number;
        not_applicable_count: number;
        compare_score: number | null;
        delta_total: number | null;
        reviewer_notes: string;
        recommendation: string;
      }>;
    }>(`/api/kpi/reports${suffix}`);
  },

  getAchievements: () =>
    apiRequest<{ achievements: AchievementRecord[]; current_semester: string }>('/api/achievements'),

  uploadAchievement: (payload: {
    category: string;
    title: string;
    issuer: string;
    recipient_name: string;
    recipient_user_id?: string;
    unit_id?: string;
    unit_name?: string;
    semester: string;
    issued_date: string;
    expiry_date?: string;
    certificate_number?: string;
    description?: string;
    upload_method: 'UPLOAD_FILE_DRIVE' | 'EXTERNAL_URL';
    file_name?: string;
    mime_type?: string;
    file_base64?: string;
    drive_url?: string;
  }) =>
    apiRequest<{ achievement: AchievementRecord }>('/api/achievements/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  archiveAchievement: (achievementId: string) =>
    apiRequest<{ achievement: AchievementRecord }>(
      `/api/achievements/${encodeURIComponent(achievementId)}/archive`,
      { method: 'POST' }
    ),

  deleteAchievement: (achievementId: string) =>
    apiRequest<{ ok: boolean; achievement_id: string }>(
      `/api/achievements/${encodeURIComponent(achievementId)}`,
      { method: 'DELETE' }
    ),

  fetchAchievementFileBlob: (achievementId: string, mode: 'preview' | 'download' = 'preview') =>
    fetchAuthenticatedBlob(`/api/achievements/${encodeURIComponent(achievementId)}/file?mode=${mode}`),

  getPublicAchievements: async (): Promise<{
    current_semester: string;
    items: PublicAchievementItem[];
  }> => {
    const res = await fetch('/api/public/achievements');
    if (!res.ok) throw new Error('Gagal memuat data sertifikat publik.');
    return res.json() as Promise<{ current_semester: string; items: PublicAchievementItem[] }>;
  },

  getPublicStaffPortfolios: async (): Promise<{ items: PublicStaffPortfolioItem[] }> => {
    const res = await fetch('/api/public/staff-portfolios');
    if (!res.ok) throw new Error('Gagal memuat daftar portofolio staff.');
    return res.json() as Promise<{ items: PublicStaffPortfolioItem[] }>;
  },

  savePublicStaffPortfolioLink: async (payload: {
    staff_key?: string;
    staff_name: string;
    unit_name: string;
    position_title: string;
    portfolio_title: string;
    platform: string;
    portfolio_url: string;
    bio?: string;
  }): Promise<{ item: PublicStaffPortfolioItem }> => {
    const res = await fetch('/api/public/staff-portfolios', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      item?: PublicStaffPortfolioItem;
      error?: string;
    };
    if (!res.ok || !data.item) {
      throw new Error(data.error || 'Gagal menyimpan tautan portofolio staff.');
    }
    return { item: data.item };
  },

  deletePublicStaffPortfolioLink: async (portfolioId: string): Promise<{ ok: boolean }> => {
    const res = await fetch(`/api/public/staff-portfolios/${encodeURIComponent(portfolioId)}`, {
      method: 'DELETE',
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Gagal menghapus tautan portofolio staff.');
    }
    return { ok: true };
  },

  getStaffPortfolios: () =>
    apiRequest<{ portfolios: StaffPortfolioRecord[] }>('/api/staff-portfolios'),

  saveStaffPortfolio: (payload: {
    staff_key?: string;
    staff_name: string;
    unit_name: string;
    position_title: string;
    portfolio_title: string;
    platform: string;
    portfolio_url: string;
    bio?: string;
  }) =>
    apiRequest<{ portfolio: StaffPortfolioRecord }>('/api/staff-portfolios', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteStaffPortfolio: (portfolioId: string) =>
    apiRequest<{ ok: boolean; portfolio_id: string }>(
      `/api/staff-portfolios/${encodeURIComponent(portfolioId)}`,
      { method: 'DELETE' }
    ),
};


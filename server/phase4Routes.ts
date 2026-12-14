import type { Request, Response, Router } from 'express';
import {
  ALLOWED_EVIDENCE_EXTENSIONS,
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  WORKSHEET_SCHEMAS,
  type BusinessProcessRecord,
  type ChecklistItemRecord,
  type ChecklistResponseRecord,
  type ChecklistSubmissionRecord,
  type ChecklistTemplateRecord,
  type EvidenceRecord,
  type RoleCode,
  type SopDocumentRecord,
  type UnitRecord,
  type UserRecord,
  type WorkAssignmentMemberRecord,
  type WorkAssignmentRecord,
  type WorkInstructionRecord,
  type WorkLogRecord,
  type WorkMonitoringDashboardPayload,
  type WorkNotificationItem,
  type WorkOrderRecord,
  type WorkStatusHistoryRecord,
  type WorkVerificationRecord,
} from '../shared/schema.ts';
import type { VerifiedGoogleIdentity } from './security.ts';
import {
  appendSheetRows,
  batchGetSheets,
  downloadDriveFile,
  generateNextId,
  readSheetObjects,
  replaceRowsByField,
  resolveWorkEvidenceFolder,
  trashDriveFile,
  updateSheetRowById,
  uploadFileToDrive,
  writeAuditLog,
} from './sheetsClient.ts';

export interface Phase4AuthContext {
  accessToken: string;
  identity: VerifiedGoogleIdentity;
  spreadsheetId: string | null;
  userRecord: UserRecord | null;
  role: RoleCode | null;
  unitId: string | null;
}

interface RouteMiddlewares {
  requireGoogleAuth: (req: Request, res: Response, next: () => void) => unknown;
  requireRegisteredUser: (req: Request, res: Response, next: () => void) => unknown;
  sendRouteError: (res: Response, err: unknown, fallbackMessage: string, defaultStatus?: number) => void;
}

function getAuthCtx(req: Request): Phase4AuthContext {
  return (req as Request & { authCtx?: Phase4AuthContext }).authCtx!;
}

function isCrossUnitRole(role: RoleCode | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'GA_MANAGER';
}

function isSupervisorRole(role: RoleCode | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'GA_MANAGER' || role === 'UNIT_HEAD';
}

function canManageUnit(ctx: Phase4AuthContext, unitId: string): boolean {
  if (isCrossUnitRole(ctx.role)) return true;
  return ctx.role === 'UNIT_HEAD' && Boolean(ctx.unitId && ctx.unitId === unitId);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseTimeToMinutes(hhmm: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function calculateDurationMinutes(startTime: string, endTime: string): number {
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);
  if (start === null || end === null) {
    throw new Error('Format waktu mulai dan selesai harus HH:MM (contoh: 08:00).');
  }
  if (end < start) {
    throw new Error('Waktu selesai tidak boleh lebih awal dari waktu mulai.');
  }
  return end - start;
}

function computeCompliancePct(compliant: number, nonCompliant: number): string {
  const denom = compliant + nonCompliant;
  if (denom <= 0) return 'N/A';
  return String(Math.round((compliant / denom) * 1000) / 10);
}

function isAssignmentOverdue(w: WorkAssignmentRecord, today: string): boolean {
  if (!w.due_date) return false;
  if (['Completed', 'Cancelled'].includes(w.status)) return false;
  return w.due_date.slice(0, 10) < today;
}

function normalizeWorkLog(row: Record<string, string>): WorkLogRecord {
  return {
    work_log_id: row.work_log_id || '',
    work_id: row.work_id || '',
    work_order_id: row.work_order_id || '',
    user_id: row.user_id || row.staff_user_id || '',
    staff_user_id: row.staff_user_id || row.user_id || '',
    unit_id: row.unit_id || '',
    process_id: row.process_id || '',
    sop_id: row.sop_id || '',
    work_type: row.work_type || 'Daily Routine',
    work_date: row.work_date || '',
    start_time: row.start_time || '',
    end_time: row.end_time || '',
    duration_minutes: row.duration_minutes || '0',
    title: row.title || row.activity_description?.slice(0, 80) || '',
    activity_description: row.activity_description || row.title || '',
    result: row.result || row.result_summary || '',
    result_summary: row.result_summary || row.result || '',
    obstacles: row.obstacles || row.issues || '',
    issues: row.issues || row.obstacles || '',
    follow_up: row.follow_up || '',
    evidence_id: row.evidence_id || '',
    status: row.status || 'Draft',
    verified_by: row.verified_by || '',
    verified_at: row.verified_at || '',
    verifier_notes: row.verifier_notes || '',
    submitted_at: row.submitted_at || '',
    created_at: row.created_at || '',
    created_by: row.created_by || '',
    updated_at: row.updated_at || '',
    updated_by: row.updated_by || '',
  };
}

function normalizeEvidence(row: Record<string, string>): EvidenceRecord {
  return {
    evidence_id: row.evidence_id || '',
    work_id: row.work_id || '',
    work_order_id: row.work_order_id || '',
    work_log_id: row.work_log_id || '',
    checklist_submission_id: row.checklist_submission_id || '',
    file_name: row.file_name || '',
    evidence_type: row.evidence_type || 'Foto Setelah Pekerjaan',
    description: row.description || '',
    drive_file_id: row.drive_file_id || '',
    drive_file_url: row.drive_file_url || row.drive_url || '',
    drive_url: row.drive_url || row.drive_file_url || '',
    mime_type: row.mime_type || '',
    file_size: row.file_size || '0',
    uploaded_by: row.uploaded_by || row.created_by || '',
    uploaded_at: row.uploaded_at || row.created_at || '',
    unit_id: row.unit_id || '',
    status: row.status || 'Aktif',
    created_at: row.created_at || '',
    created_by: row.created_by || '',
    updated_at: row.updated_at || '',
    updated_by: row.updated_by || '',
  };
}

function generateWorkNumber(unitCode: string, existingNumbers: string[]): string {
  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  const safeUnit = (unitCode || 'GA').trim().toUpperCase();
  const prefix = `WRK-${safeUnit}-${ym}-`;
  let maxSeq = 0;
  for (const num of existingNumbers) {
    if (num.startsWith(prefix)) {
      const tail = parseInt(num.slice(prefix.length), 10);
      if (Number.isFinite(tail) && tail > maxSeq) maxSeq = tail;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

function generateTicketNumber(existingTickets: string[]): string {
  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  const prefix = `WO-${ym}-`;
  let maxSeq = 0;
  for (const t of existingTickets) {
    if (t.startsWith(prefix)) {
      const tail = parseInt(t.slice(prefix.length), 10);
      if (Number.isFinite(tail) && tail > maxSeq) maxSeq = tail;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

async function appendWorkStatusHistory(
  accessToken: string,
  spreadsheetId: string,
  params: {
    entityType: string;
    entityId: string;
    previousStatus: string;
    newStatus: string;
    changedBy: string;
    changeNotes?: string;
  }
): Promise<void> {
  const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'WORK_STATUS_HISTORY')!;
  const existing = await readSheetObjects<WorkStatusHistoryRecord>(
    accessToken,
    spreadsheetId,
    'WORK_STATUS_HISTORY',
    false
  );
  const history_id = generateNextId(
    'HIST',
    existing.map((h) => h.history_id)
  );
  const row: WorkStatusHistoryRecord = {
    history_id,
    entity_type: params.entityType,
    entity_id: params.entityId,
    previous_status: params.previousStatus || '-',
    new_status: params.newStatus,
    changed_by: params.changedBy,
    change_notes: params.changeNotes || '',
    changed_at: new Date().toISOString(),
  };
  await appendSheetRows(accessToken, spreadsheetId, 'WORK_STATUS_HISTORY', schema.headers, [
    row as unknown as Record<string, unknown>,
  ]);
}

function validateEvidenceUpload(
  fileName: string,
  mimeType: string,
  fileBase64: string
): { buffer: Buffer; cleanName: string; resolvedMime: string } {
  const cleanName = String(fileName || '').trim();
  if (!cleanName) {
    throw new Error('Nama file bukti pekerjaan wajib diisi.');
  }
  const ext = cleanName.split('.').pop()?.toLowerCase() || '';
  if (!(ALLOWED_EVIDENCE_EXTENSIONS as readonly string[]).includes(ext)) {
    throw new Error('Format bukti hanya mendukung JPG, JPEG, PNG, atau PDF.');
  }
  const normMime = String(mimeType || '').trim().toLowerCase();
  if (normMime && !ALLOWED_EVIDENCE_MIME_TYPES.has(normMime)) {
    throw new Error(`Tipe MIME ${normMime} tidak didukung. Gunakan JPG, PNG, atau PDF.`);
  }
  const stripped = String(fileBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!stripped) {
    throw new Error('Konten file kosong.');
  }
  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.byteLength === 0) {
    throw new Error('File bukti tidak dapat didekode.');
  }
  if (buffer.byteLength > MAX_UPLOAD_SIZE_BYTES) {
    throw new Error('Ukuran file bukti melebihi batas maksimal 4 MB.');
  }

  const resolvedMime =
    normMime || (ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : 'image/jpeg');

  return { buffer, cleanName, resolvedMime };
}

function isUserAssignedToWork(
  work: WorkAssignmentRecord,
  userId: string,
  members: WorkAssignmentMemberRecord[]
): boolean {
  if (work.responsible_user_id === userId) return true;
  return members.some(
    (m) => m.work_id === work.work_id && m.user_id === userId && m.status !== 'Nonaktif'
  );
}

function buildNotifications(params: {
  ctx: Phase4AuthContext;
  assignments: WorkAssignmentRecord[];
  members: WorkAssignmentMemberRecord[];
  workOrders: WorkOrderRecord[];
  submissions: ChecklistSubmissionRecord[];
  verifications: WorkVerificationRecord[];
}): WorkNotificationItem[] {
  const { ctx, assignments, members, workOrders, submissions, verifications } = params;
  const userId = ctx.userRecord!.user_id;
  const today = todayIsoDate();
  const soonDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const items: WorkNotificationItem[] = [];

  const latestVerByWork = new Map<string, WorkVerificationRecord>();
  for (const v of [...verifications].sort((a, b) =>
    (b.created_at || b.verification_date).localeCompare(a.created_at || a.verification_date)
  )) {
    if (!latestVerByWork.has(v.work_id)) {
      latestVerByWork.set(v.work_id, v);
    }
  }

  for (const w of assignments) {
    if (w.status === 'Cancelled') continue;
    const isMyTask = isUserAssignedToWork(w, userId, members);
    const inMyScope = isCrossUnitRole(ctx.role) || (ctx.role === 'UNIT_HEAD' && w.unit_id === ctx.unitId);

    if (isMyTask && w.status === 'Assigned') {
      items.push({
        id: `notif-new-${w.work_id}`,
        kind: 'new_assignment',
        title: `Tugas Baru: ${w.title}`,
        description: `${w.work_number} menunggu konfirmasi penerimaan Anda.`,
        entity_type: 'WORK_ASSIGNMENT',
        entity_id: w.work_id,
        unit_id: w.unit_id,
        date: w.created_at || w.start_date,
        severity: 'info',
      });
    }

    if ((isMyTask || inMyScope) && isAssignmentOverdue(w, today)) {
      items.push({
        id: `notif-overdue-${w.work_id}`,
        kind: 'overdue',
        title: `Melewati Tenggat: ${w.title}`,
        description: `${w.work_number} (Deadline ${w.due_date}) belum selesai.`,
        entity_type: 'WORK_ASSIGNMENT',
        entity_id: w.work_id,
        unit_id: w.unit_id,
        date: w.due_date,
        severity: 'danger',
      });
    } else if (
      isMyTask &&
      w.due_date &&
      w.due_date >= today &&
      w.due_date <= soonDate &&
      !['Completed', 'Submitted', 'Under Verification'].includes(w.status)
    ) {
      items.push({
        id: `notif-soon-${w.work_id}`,
        kind: 'due_soon',
        title: `Mendekati Deadline: ${w.title}`,
        description: `Batas waktu ${w.due_date} (${w.work_number}).`,
        entity_type: 'WORK_ASSIGNMENT',
        entity_id: w.work_id,
        unit_id: w.unit_id,
        date: w.due_date,
        severity: 'warning',
      });
    }

    const latestVer = latestVerByWork.get(w.work_id);
    if (isMyTask && (w.status === 'Rejected' || latestVer?.result === 'Revision Required')) {
      const isRevision = latestVer?.result === 'Revision Required' && w.status !== 'Completed' && w.status !== 'Submitted';
      if (w.status === 'Rejected' || isRevision) {
        items.push({
          id: `notif-rev-${w.work_id}`,
          kind: w.status === 'Rejected' ? 'rejected' : 'revision_required',
          title:
            w.status === 'Rejected'
              ? `Pekerjaan Ditolak: ${w.title}`
              : `Perlu Perbaikan: ${w.title}`,
          description: latestVer?.required_correction || latestVer?.notes || 'Periksa catatan verifikator.',
          entity_type: 'WORK_ASSIGNMENT',
          entity_id: w.work_id,
          unit_id: w.unit_id,
          date: latestVer?.verification_date || w.updated_at,
          severity: 'danger',
        });
      }
    }

    if (isMyTask && w.status === 'Completed' && latestVer?.result === 'Approved') {
      items.push({
        id: `notif-ok-${w.work_id}`,
        kind: 'verified_completed',
        title: `Selesai & Terverifikasi: ${w.title}`,
        description: `${w.work_number} disetujui pada ${latestVer.verification_date.slice(0, 10)}.`,
        entity_type: 'WORK_ASSIGNMENT',
        entity_id: w.work_id,
        unit_id: w.unit_id,
        date: latestVer.verification_date,
        severity: 'success',
      });
    }

    if (
      isSupervisorRole(ctx.role) &&
      canManageUnit(ctx, w.unit_id) &&
      w.responsible_user_id !== userId &&
      ['Submitted', 'Under Verification'].includes(w.status)
    ) {
      items.push({
        id: `notif-ver-wrk-${w.work_id}`,
        kind: 'pending_verification',
        title: `Menunggu Verifikasi: ${w.title}`,
        description: `${w.work_number} telah dikirim untuk verifikasi hasil.`,
        entity_type: 'WORK_ASSIGNMENT',
        entity_id: w.work_id,
        unit_id: w.unit_id,
        date: w.updated_at,
        severity: 'warning',
      });
    }
  }

  if (isSupervisorRole(ctx.role)) {
    for (const sub of submissions) {
      if (sub.status === 'Submitted' && canManageUnit(ctx, sub.unit_id) && sub.user_id !== userId) {
        items.push({
          id: `notif-ver-chk-${sub.submission_id}`,
          kind: 'pending_verification',
          title: `Checklist Menunggu Verifikasi (${sub.submission_id})`,
          description: `Kepatuhan ${sub.compliance_percentage}${sub.compliance_percentage !== 'N/A' ? '%' : ''} (${sub.scheduled_date}).`,
          entity_type: 'CHECKLIST',
          entity_id: sub.submission_id,
          unit_id: sub.unit_id,
          date: sub.submitted_at || sub.created_at,
          severity: sub.non_compliant_count !== '0' ? 'warning' : 'info',
        });
      }
    }

    for (const wo of workOrders) {
      if (wo.status === 'Submitted' && canManageUnit(ctx, wo.unit_id)) {
        items.push({
          id: `notif-ver-wo-${wo.work_order_id}`,
          kind: 'pending_verification',
          title: `Work Order Selesai Dikerjakan: ${wo.ticket_number}`,
          description: `${wo.issue_category} di ${wo.location} menunggu verifikasi.`,
          entity_type: 'WORK_ORDER',
          entity_id: wo.work_order_id,
          unit_id: wo.unit_id,
          date: wo.updated_at,
          severity: 'warning',
        });
      }
    }
  }

  return items
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(0, 25);
}

export function registerPhase4Routes(router: Router, mw: RouteMiddlewares): void {
  const { requireGoogleAuth, requireRegisteredUser, sendRouteError } = mw;

  // =========================================================
  // 1. WORK ASSIGNMENTS
  // =========================================================
  router.get('/work-assignments', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'WORK_ASSIGNMENTS',
        'WORK_ASSIGNMENT_MEMBERS',
      ]);
      const allWorks = (data['WORK_ASSIGNMENTS'] ?? []) as unknown as WorkAssignmentRecord[];
      const allMembers = (data['WORK_ASSIGNMENT_MEMBERS'] ?? []) as unknown as WorkAssignmentMemberRecord[];
      const myUserId = ctx.userRecord!.user_id;

      let works = allWorks;
      if (!isCrossUnitRole(ctx.role)) {
        if (ctx.role === 'UNIT_HEAD') {
          works = allWorks.filter(
            (w) => w.unit_id === ctx.unitId || isUserAssignedToWork(w, myUserId, allMembers)
          );
        } else {
          works = allWorks.filter(
            (w) => isUserAssignedToWork(w, myUserId, allMembers) || w.unit_id === ctx.unitId
          );
        }
      }

      const unitFilter = String(req.query.unit_id ?? '').trim();
      const statusFilter = String(req.query.status ?? '').trim();
      const myOnly = String(req.query.my_only ?? '') === 'true';

      if (unitFilter) works = works.filter((w) => w.unit_id === unitFilter);
      if (statusFilter) works = works.filter((w) => w.status === statusFilter);
      if (myOnly) works = works.filter((w) => isUserAssignedToWork(w, myUserId, allMembers));

      works = [...works].sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at));

      const membersByWork: Record<string, WorkAssignmentMemberRecord[]> = {};
      for (const m of allMembers) {
        if (m.status === 'Nonaktif') continue;
        membersByWork[m.work_id] = membersByWork[m.work_id] ?? [];
        membersByWork[m.work_id].push(m);
      }

      res.json({ assignments: works, membersByWork });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat daftar penugasan pekerjaan.');
    }
  });

  router.get('/work-assignments/:workId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const workId = req.params.workId;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'WORK_ASSIGNMENTS',
        'WORK_ASSIGNMENT_MEMBERS',
        'WORK_LOGS',
        'CHECKLIST_SUBMISSIONS',
        'EVIDENCE',
        'WORK_VERIFICATIONS',
        'WORK_STATUS_HISTORY',
        'UNITS',
        'BUSINESS_PROCESSES',
        'SOP_DOCUMENTS',
        'WORK_INSTRUCTIONS',
      ]);

      const assignment = ((data['WORK_ASSIGNMENTS'] ?? []) as unknown as WorkAssignmentRecord[]).find(
        (w) => w.work_id === workId
      );
      if (!assignment) {
        res.status(404).json({ error: 'Penugasan pekerjaan tidak ditemukan.' });
        return;
      }

      const allMembers = (data['WORK_ASSIGNMENT_MEMBERS'] ?? []) as unknown as WorkAssignmentMemberRecord[];
      const myUserId = ctx.userRecord!.user_id;
      if (
        !isCrossUnitRole(ctx.role) &&
        assignment.unit_id !== ctx.unitId &&
        !isUserAssignedToWork(assignment, myUserId, allMembers)
      ) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke penugasan unit lain.' });
        return;
      }

      const members = allMembers.filter((m) => m.work_id === workId && m.status !== 'Nonaktif');
      const workLogs = (data['WORK_LOGS'] ?? [])
        .map(normalizeWorkLog)
        .filter((l) => l.work_id === workId)
        .sort((a, b) => (b.work_date || b.created_at).localeCompare(a.work_date || a.created_at));
      const checklistSubmissions = (
        (data['CHECKLIST_SUBMISSIONS'] ?? []) as unknown as ChecklistSubmissionRecord[]
      ).filter((c) => c.work_id === workId);
      const evidences = (data['EVIDENCE'] ?? [])
        .map(normalizeEvidence)
        .filter((e) => e.status !== 'Deleted' && e.work_id === workId);
      const verifications = (
        (data['WORK_VERIFICATIONS'] ?? []) as unknown as WorkVerificationRecord[]
      )
        .filter((v) => v.work_id === workId)
        .sort((a, b) => (b.created_at || b.verification_date).localeCompare(a.created_at || a.verification_date));
      const history = (
        (data['WORK_STATUS_HISTORY'] ?? []) as unknown as WorkStatusHistoryRecord[]
      )
        .filter((h) => h.entity_type === 'WORK_ASSIGNMENT' && h.entity_id === workId)
        .sort((a, b) => b.changed_at.localeCompare(a.changed_at));

      const unit =
        ((data['UNITS'] ?? []) as unknown as UnitRecord[]).find(
          (u) => u.unit_id === assignment.unit_id
        ) ?? null;
      const process =
        ((data['BUSINESS_PROCESSES'] ?? []) as unknown as BusinessProcessRecord[]).find(
          (p) => p.process_id === assignment.business_process_id
        ) ?? null;
      const sop =
        ((data['SOP_DOCUMENTS'] ?? []) as unknown as SopDocumentRecord[]).find(
          (s) => s.sop_id === assignment.sop_id
        ) ?? null;
      const workInstruction =
        ((data['WORK_INSTRUCTIONS'] ?? []) as unknown as WorkInstructionRecord[]).find(
          (w) => w.wi_id === assignment.ik_id
        ) ?? null;

      res.json({
        assignment,
        members,
        workLogs,
        checklistSubmissions,
        evidences,
        verifications,
        history,
        unit,
        process,
        sop,
        workInstruction,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat detail penugasan pekerjaan.');
    }
  });

  router.post('/work-assignments', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!isSupervisorRole(ctx.role)) {
        res.status(403).json({
          error: 'Hanya Unit Head, GA Manager, atau Super Admin yang dapat membuat penugasan.',
        });
        return;
      }

      const title = String(req.body?.title ?? '').trim();
      const unit_id =
        ctx.role === 'UNIT_HEAD' ? ctx.unitId! : String(req.body?.unit_id ?? ctx.unitId ?? '').trim();
      const responsible_user_id = String(req.body?.responsible_user_id ?? '').trim();

      if (!title || !unit_id || !responsible_user_id) {
        res.status(400).json({ error: 'Judul pekerjaan, Unit kerja, dan Penanggung jawab wajib diisi.' });
        return;
      }
      if (!canManageUnit(ctx, unit_id)) {
        res.status(403).json({ error: 'Unit Head hanya dapat membuat penugasan untuk unitnya sendiri.' });
        return;
      }

      const [existingWorks, existingMembers, units] = await Promise.all([
        readSheetObjects<WorkAssignmentRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ASSIGNMENTS',
          false
        ),
        readSheetObjects<WorkAssignmentMemberRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ASSIGNMENT_MEMBERS',
          false
        ),
        readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', true),
      ]);

      const unit = units.find((u) => u.unit_id === unit_id);
      if (!unit) {
        res.status(404).json({ error: 'Unit kerja tidak ditemukan.' });
        return;
      }

      const work_id = generateNextId(
        'WRK',
        existingWorks.map((w) => w.work_id)
      );
      const requestedNumber = String(req.body?.work_number ?? '').trim();
      const work_number =
        requestedNumber ||
        generateWorkNumber(
          unit.unit_code,
          existingWorks.map((w) => w.work_number)
        );
      const now = new Date().toISOString();
      const initialStatus = req.body?.status === 'Draft' ? 'Draft' : 'Assigned';

      const newWork: WorkAssignmentRecord = {
        work_id,
        work_number,
        title,
        description: String(req.body?.description ?? '').trim(),
        unit_id,
        business_process_id: String(req.body?.business_process_id ?? '').trim(),
        sop_id: String(req.body?.sop_id ?? '').trim(),
        ik_id: String(req.body?.ik_id ?? '').trim(),
        work_category: String(req.body?.work_category ?? 'Daily Routine').trim(),
        priority: String(req.body?.priority ?? 'Normal').trim(),
        start_date: String(req.body?.start_date ?? todayIsoDate()).trim() || todayIsoDate(),
        due_date: String(req.body?.due_date ?? '').trim(),
        responsible_user_id,
        assigned_by: ctx.userRecord!.user_id,
        target_result: String(req.body?.target_result ?? '').trim(),
        notes: String(req.body?.notes ?? '').trim(),
        status: initialStatus,
        created_at: now,
        updated_at: now,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'WORK_ASSIGNMENTS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'WORK_ASSIGNMENTS', schema.headers, [
        newWork as unknown as Record<string, unknown>,
      ]);

      const memberInput = Array.isArray(req.body?.member_user_ids)
        ? req.body.member_user_ids.map((id: unknown) => String(id).trim()).filter(Boolean)
        : [];
      const memberSet = new Set<string>([responsible_user_id, ...memberInput]);
      const memIds = existingMembers.map((m) => m.assignment_member_id);
      const memSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'WORK_ASSIGNMENT_MEMBERS')!;
      const memberRows: WorkAssignmentMemberRecord[] = Array.from(memberSet).map((uid) => {
        const assignment_member_id = generateNextId('WAM', memIds);
        memIds.push(assignment_member_id);
        return {
          assignment_member_id,
          work_id,
          user_id: uid,
          member_role: uid === responsible_user_id ? 'Penanggung Jawab' : 'Anggota Tim',
          assigned_at: now,
          status: 'Aktif',
        };
      });
      await appendSheetRows(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_ASSIGNMENT_MEMBERS',
        memSchema.headers,
        memberRows as unknown as Record<string, unknown>[]
      );

      await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
        entityType: 'WORK_ASSIGNMENT',
        entityId: work_id,
        previousStatus: '-',
        newStatus: initialStatus,
        changedBy: ctx.userRecord!.user_id,
        changeNotes: `Penugasan dibuat oleh ${ctx.userRecord!.full_name}`,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'CREATE_WORK_ASSIGNMENT',
        entityType: 'WORK_ASSIGNMENT',
        entityId: work_id,
        unitId: unit_id,
        summary: `Membuat penugasan ${work_number}: ${title}`,
      });

      res.status(201).json({ assignment: newWork, members: memberRows });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuat penugasan pekerjaan.');
    }
  });

  router.put('/work-assignments/:workId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const workId = req.params.workId;
      const existing = (
        await readSheetObjects<WorkAssignmentRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ASSIGNMENTS',
          false
        )
      ).find((w) => w.work_id === workId);

      if (!existing) {
        res.status(404).json({ error: 'Penugasan tidak ditemukan.' });
        return;
      }
      if (!canManageUnit(ctx, existing.unit_id)) {
        res.status(403).json({ error: 'Hanya Unit Head unit terkait, GA Manager, atau Super Admin yang dapat mengedit penugasan.' });
        return;
      }
      if (['Completed', 'Cancelled'].includes(existing.status)) {
        res.status(400).json({ error: `Penugasan berstatus ${existing.status} tidak dapat diubah.` });
        return;
      }

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      const fields = [
        'title',
        'description',
        'business_process_id',
        'sop_id',
        'ik_id',
        'work_category',
        'priority',
        'start_date',
        'due_date',
        'responsible_user_id',
        'target_result',
        'notes',
      ] as const;
      for (const f of fields) {
        if (req.body?.[f] !== undefined) patch[f] = String(req.body[f] ?? '').trim();
      }
      if (isCrossUnitRole(ctx.role) && req.body?.unit_id) {
        patch.unit_id = String(req.body.unit_id).trim();
      }
      if (existing.status === 'Draft' && req.body?.status === 'Assigned') {
        patch.status = 'Assigned';
      }

      const updated = (await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_ASSIGNMENTS',
        'work_id',
        workId,
        patch
      )) as unknown as WorkAssignmentRecord;

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_WORK_ASSIGNMENT',
        entityType: 'WORK_ASSIGNMENT',
        entityId: workId,
        unitId: updated.unit_id,
        summary: `Memperbarui penugasan ${updated.work_number}: ${updated.title}`,
      });

      res.json({ assignment: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui penugasan pekerjaan.');
    }
  });

  router.put(
    '/work-assignments/:workId/members',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const workId = req.params.workId;
        const [works, allMembers] = await Promise.all([
          readSheetObjects<WorkAssignmentRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ASSIGNMENTS',
            false
          ),
          readSheetObjects<WorkAssignmentMemberRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ASSIGNMENT_MEMBERS',
            false
          ),
        ]);
        const work = works.find((w) => w.work_id === workId);
        if (!work) {
          res.status(404).json({ error: 'Penugasan tidak ditemukan.' });
          return;
        }
        if (!canManageUnit(ctx, work.unit_id)) {
          res.status(403).json({ error: 'Tidak memiliki izin mengatur anggota tim penugasan.' });
          return;
        }

        const incoming = Array.isArray(req.body?.members) ? req.body.members : [];
        const now = new Date().toISOString();
        const usedIds = allMembers.filter((m) => m.work_id !== workId).map((m) => m.assignment_member_id);

        const nextRows: WorkAssignmentMemberRecord[] = incoming
          .filter((m: Record<string, unknown>) => String(m.user_id ?? '').trim())
          .map((m: Record<string, unknown>) => {
            const existingId = String(m.assignment_member_id ?? '').trim();
            let assignment_member_id = existingId;
            if (!assignment_member_id || usedIds.includes(assignment_member_id)) {
              assignment_member_id = generateNextId('WAM', usedIds);
            }
            usedIds.push(assignment_member_id);
            const uid = String(m.user_id).trim();
            return {
              assignment_member_id,
              work_id: workId,
              user_id: uid,
              member_role:
                String(m.member_role ?? '').trim() ||
                (uid === work.responsible_user_id ? 'Penanggung Jawab' : 'Anggota Tim'),
              assigned_at: String(m.assigned_at ?? now),
              status: 'Aktif',
            };
          });

        await replaceRowsByField(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ASSIGNMENT_MEMBERS',
          'work_id',
          workId,
          nextRows as unknown as Record<string, unknown>[]
        );

        res.json({ members: nextRows });
      } catch (err) {
        sendRouteError(res, err, 'Gagal memperbarui anggota tim penugasan.');
      }
    }
  );

  router.post(
    '/work-assignments/:workId/accept',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const workId = req.params.workId;
        const [works, members] = await Promise.all([
          readSheetObjects<WorkAssignmentRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ASSIGNMENTS',
            false
          ),
          readSheetObjects<WorkAssignmentMemberRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ASSIGNMENT_MEMBERS',
            false
          ),
        ]);
        const work = works.find((w) => w.work_id === workId);
        if (!work) {
          res.status(404).json({ error: 'Penugasan tidak ditemukan.' });
          return;
        }
        const myId = ctx.userRecord!.user_id;
        if (!isUserAssignedToWork(work, myId, members) && !canManageUnit(ctx, work.unit_id)) {
          res.status(403).json({ error: 'Anda bukan pelaksana penugasan ini.' });
          return;
        }
        if (work.status !== 'Assigned') {
          res.status(400).json({ error: `Status saat ini (${work.status}) tidak dalam tahap Assigned.` });
          return;
        }

        const updated = (await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ASSIGNMENTS',
          'work_id',
          workId,
          { status: 'Accepted', updated_at: new Date().toISOString() }
        )) as unknown as WorkAssignmentRecord;

        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'WORK_ASSIGNMENT',
          entityId: workId,
          previousStatus: work.status,
          newStatus: 'Accepted',
          changedBy: myId,
          changeNotes: String(req.body?.notes ?? 'Tugas diterima pelaksana').trim(),
        });

        res.json({ assignment: updated });
      } catch (err) {
        sendRouteError(res, err, 'Gagal menerima penugasan.');
      }
    }
  );

  router.post(
    '/work-assignments/:workId/status',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const workId = req.params.workId;
        const nextStatus = String(req.body?.status ?? '').trim();
        const notes = String(req.body?.notes ?? '').trim();

        const [works, members] = await Promise.all([
          readSheetObjects<WorkAssignmentRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ASSIGNMENTS',
            false
          ),
          readSheetObjects<WorkAssignmentMemberRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ASSIGNMENT_MEMBERS',
            false
          ),
        ]);
        const work = works.find((w) => w.work_id === workId);
        if (!work) {
          res.status(404).json({ error: 'Penugasan tidak ditemukan.' });
          return;
        }
        const myId = ctx.userRecord!.user_id;
        if (!isUserAssignedToWork(work, myId, members) && !canManageUnit(ctx, work.unit_id)) {
          res.status(403).json({ error: 'Anda tidak memiliki izin mengubah status penugasan ini.' });
          return;
        }

        if (nextStatus === 'Completed' || nextStatus === 'Rejected') {
          res.status(403).json({
            error: 'Status Completed/Rejected hanya dapat ditetapkan melalui proses Verifikasi Atasan.',
          });
          return;
        }
        if (nextStatus === 'Under Verification' && !canManageUnit(ctx, work.unit_id)) {
          res.status(403).json({ error: 'Hanya verifikator yang dapat menandai Under Verification.' });
          return;
        }
        if (!['Accepted', 'In Progress', 'Pending', 'Under Verification', 'Assigned'].includes(nextStatus)) {
          res.status(400).json({ error: `Status ${nextStatus} tidak valid pada perubahan progres.` });
          return;
        }
        if (nextStatus === 'Pending' && !notes) {
          res.status(400).json({ error: 'Alasan penundaan (notes) wajib diisi untuk status Pending.' });
          return;
        }

        const updated = (await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ASSIGNMENTS',
          'work_id',
          workId,
          {
            status: nextStatus,
            notes: notes ? `${work.notes ? `${work.notes}\n` : ''}[${todayIsoDate()}] ${notes}` : work.notes,
            updated_at: new Date().toISOString(),
          }
        )) as unknown as WorkAssignmentRecord;

        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'WORK_ASSIGNMENT',
          entityId: workId,
          previousStatus: work.status,
          newStatus: nextStatus,
          changedBy: myId,
          changeNotes: notes || `Status diubah ke ${nextStatus}`,
        });

        res.json({ assignment: updated });
      } catch (err) {
        sendRouteError(res, err, 'Gagal memperbarui status penugasan.');
      }
    }
  );

  router.post(
    '/work-assignments/:workId/submit',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const workId = req.params.workId;
        const [works, members] = await Promise.all([
          readSheetObjects<WorkAssignmentRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ASSIGNMENTS',
            false
          ),
          readSheetObjects<WorkAssignmentMemberRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ASSIGNMENT_MEMBERS',
            false
          ),
        ]);
        const work = works.find((w) => w.work_id === workId);
        if (!work) {
          res.status(404).json({ error: 'Penugasan tidak ditemukan.' });
          return;
        }
        const myId = ctx.userRecord!.user_id;
        if (!isUserAssignedToWork(work, myId, members) && !canManageUnit(ctx, work.unit_id)) {
          res.status(403).json({ error: 'Anda bukan pelaksana penugasan ini.' });
          return;
        }
        if (['Completed', 'Cancelled'].includes(work.status)) {
          res.status(400).json({ error: `Penugasan berstatus ${work.status} tidak dapat diajukan lagi.` });
          return;
        }

        const notes = String(req.body?.notes ?? '').trim();
        const updated = (await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ASSIGNMENTS',
          'work_id',
          workId,
          {
            status: 'Submitted',
            notes: notes ? `${work.notes ? `${work.notes}\n` : ''}[Diajukan ${todayIsoDate()}] ${notes}` : work.notes,
            updated_at: new Date().toISOString(),
          }
        )) as unknown as WorkAssignmentRecord;

        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'WORK_ASSIGNMENT',
          entityId: workId,
          previousStatus: work.status,
          newStatus: 'Submitted',
          changedBy: myId,
          changeNotes: notes || 'Diajukan untuk verifikasi atasan',
        });

        await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
          actorUserId: myId,
          actorEmail: ctx.identity.email,
          actorRole: ctx.role!,
          action: 'SUBMIT_WORK_ASSIGNMENT',
          entityType: 'WORK_ASSIGNMENT',
          entityId: workId,
          unitId: work.unit_id,
          summary: `Mengajukan verifikasi pekerjaan ${work.work_number}: ${work.title}`,
        });

        res.json({ assignment: updated });
      } catch (err) {
        sendRouteError(res, err, 'Gagal mengajukan verifikasi penugasan.');
      }
    }
  );

  router.post(
    '/work-assignments/:workId/cancel',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const workId = req.params.workId;
        const works = await readSheetObjects<WorkAssignmentRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ASSIGNMENTS',
          false
        );
        const work = works.find((w) => w.work_id === workId);
        if (!work) {
          res.status(404).json({ error: 'Penugasan tidak ditemukan.' });
          return;
        }
        if (!canManageUnit(ctx, work.unit_id)) {
          res.status(403).json({ error: 'Hanya Unit Head terkait, GA Manager, atau Super Admin yang dapat membatalkan penugasan.' });
          return;
        }
        if (work.status === 'Completed') {
          res.status(400).json({ error: 'Penugasan yang sudah selesai tidak dapat dibatalkan.' });
          return;
        }

        const notes = String(req.body?.notes ?? '').trim() || 'Dibatalkan oleh atasan';
        const updated = (await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ASSIGNMENTS',
          'work_id',
          workId,
          { status: 'Cancelled', notes, updated_at: new Date().toISOString() }
        )) as unknown as WorkAssignmentRecord;

        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'WORK_ASSIGNMENT',
          entityId: workId,
          previousStatus: work.status,
          newStatus: 'Cancelled',
          changedBy: ctx.userRecord!.user_id,
          changeNotes: notes,
        });

        await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
          actorUserId: ctx.userRecord!.user_id,
          actorEmail: ctx.identity.email,
          actorRole: ctx.role!,
          action: 'CANCEL_WORK_ASSIGNMENT',
          entityType: 'WORK_ASSIGNMENT',
          entityId: workId,
          unitId: work.unit_id,
          summary: `Membatalkan penugasan ${work.work_number}`,
        });

        res.json({ assignment: updated });
      } catch (err) {
        sendRouteError(res, err, 'Gagal membatalkan penugasan.');
      }
    }
  );

  // =========================================================
  // 2. WORK ORDERS
  // =========================================================
  router.get('/work-orders', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const all = await readSheetObjects<WorkOrderRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_ORDERS',
        false
      );
      const myId = ctx.userRecord!.user_id;

      let orders = all;
      if (!isCrossUnitRole(ctx.role)) {
        if (ctx.role === 'UNIT_HEAD') {
          orders = all.filter((o) => o.unit_id === ctx.unitId || o.reporter_id === myId);
        } else {
          orders = all.filter(
            (o) =>
              o.assigned_user_id === myId ||
              o.reporter_id === myId ||
              o.unit_id === ctx.unitId
          );
        }
      }

      const unitFilter = String(req.query.unit_id ?? '').trim();
      const statusFilter = String(req.query.status ?? '').trim();
      if (unitFilter) orders = orders.filter((o) => o.unit_id === unitFilter);
      if (statusFilter) orders = orders.filter((o) => o.status === statusFilter);

      orders = [...orders].sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at));
      res.json({ workOrders: orders });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat daftar Work Order.');
    }
  });

  router.get('/work-orders/:workOrderId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const workOrderId = req.params.workOrderId;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'WORK_ORDERS',
        'EVIDENCE',
        'WORK_LOGS',
        'WORK_STATUS_HISTORY',
      ]);
      const order = ((data['WORK_ORDERS'] ?? []) as unknown as WorkOrderRecord[]).find(
        (o) => o.work_order_id === workOrderId
      );
      if (!order) {
        res.status(404).json({ error: 'Work Order tidak ditemukan.' });
        return;
      }

      const myId = ctx.userRecord!.user_id;
      if (
        !isCrossUnitRole(ctx.role) &&
        order.unit_id !== ctx.unitId &&
        order.reporter_id !== myId &&
        order.assigned_user_id !== myId
      ) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke Work Order ini.' });
        return;
      }

      const evidences = (data['EVIDENCE'] ?? [])
        .map(normalizeEvidence)
        .filter(
          (e) =>
            e.status !== 'Deleted' &&
            (e.work_order_id === workOrderId ||
              e.evidence_id === order.initial_evidence_id ||
              e.evidence_id === order.after_evidence_id)
        );
      const workLogs = (data['WORK_LOGS'] ?? [])
        .map(normalizeWorkLog)
        .filter((l) => l.work_order_id === workOrderId);
      const history = (
        (data['WORK_STATUS_HISTORY'] ?? []) as unknown as WorkStatusHistoryRecord[]
      )
        .filter((h) => h.entity_type === 'WORK_ORDER' && h.entity_id === workOrderId)
        .sort((a, b) => b.changed_at.localeCompare(a.changed_at));

      res.json({ workOrder: order, evidences, workLogs, history });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat detail Work Order.');
    }
  });

  router.post('/work-orders', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const unit_id = String(req.body?.unit_id ?? ctx.unitId ?? '').trim();
      const location = String(req.body?.location ?? '').trim();
      const issue_category = String(req.body?.issue_category ?? '').trim();
      const description = String(req.body?.description ?? '').trim();

      if (!unit_id || !location || !issue_category || !description) {
        res.status(400).json({
          error: 'Unit tujuan, lokasi, kategori masalah, dan deskripsi Work Order wajib diisi.',
        });
        return;
      }

      const existing = await readSheetObjects<WorkOrderRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_ORDERS',
        false
      );
      const work_order_id = generateNextId(
        'WO',
        existing.map((o) => o.work_order_id)
      );
      const ticket_number = generateTicketNumber(existing.map((o) => o.ticket_number));
      const now = new Date().toISOString();

      const newOrder: WorkOrderRecord = {
        work_order_id,
        ticket_number,
        report_date: String(req.body?.report_date ?? todayIsoDate()).trim() || todayIsoDate(),
        reporter_id: ctx.userRecord!.user_id,
        unit_id,
        location,
        issue_category,
        description,
        initial_evidence_id: String(req.body?.initial_evidence_id ?? '').trim(),
        priority: String(req.body?.priority ?? 'Normal').trim(),
        assigned_user_id: '',
        target_date: String(req.body?.target_date ?? '').trim(),
        status: 'Reported',
        resolution_notes: '',
        after_evidence_id: '',
        pending_reason: '',
        follow_up_notes: '',
        completion_date: '',
        created_at: now,
        updated_at: now,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'WORK_ORDERS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'WORK_ORDERS', schema.headers, [
        newOrder as unknown as Record<string, unknown>,
      ]);

      await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
        entityType: 'WORK_ORDER',
        entityId: work_order_id,
        previousStatus: '-',
        newStatus: 'Reported',
        changedBy: ctx.userRecord!.user_id,
        changeNotes: `Tiket ${ticket_number} dilaporkan oleh ${ctx.userRecord!.full_name}`,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'CREATE_WORK_ORDER',
        entityType: 'WORK_ORDER',
        entityId: work_order_id,
        unitId: unit_id,
        summary: `Membuat Work Order ${ticket_number} (${issue_category} - ${location})`,
      });

      res.status(201).json({ workOrder: newOrder });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuat Work Order.');
    }
  });

  router.put('/work-orders/:workOrderId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const workOrderId = req.params.workOrderId;
      const existing = (
        await readSheetObjects<WorkOrderRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ORDERS',
          false
        )
      ).find((o) => o.work_order_id === workOrderId);

      if (!existing) {
        res.status(404).json({ error: 'Work Order tidak ditemukan.' });
        return;
      }

      const myId = ctx.userRecord!.user_id;
      const isSupervisor = canManageUnit(ctx, existing.unit_id);
      const isAssignee = existing.assigned_user_id === myId;
      if (!isSupervisor && !isAssignee) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah Work Order ini.' });
        return;
      }

      const nextStatus = req.body?.status !== undefined ? String(req.body.status).trim() : existing.status;
      if (nextStatus === 'Verified' || nextStatus === 'Closed') {
        res.status(403).json({ error: 'Gunakan endpoint verifikasi/penutupan resmi untuk Verified/Closed.' });
        return;
      }
      const pending_reason =
        req.body?.pending_reason !== undefined
          ? String(req.body.pending_reason).trim()
          : existing.pending_reason;

      if (nextStatus === 'Pending' && !pending_reason) {
        res.status(400).json({ error: 'Alasan pending (pending_reason) wajib diisi ketika status Pending.' });
        return;
      }

      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        status: nextStatus,
        pending_reason,
      };
      if (req.body?.resolution_notes !== undefined) {
        patch.resolution_notes = String(req.body.resolution_notes).trim();
      }
      if (req.body?.after_evidence_id !== undefined) {
        patch.after_evidence_id = String(req.body.after_evidence_id).trim();
      }
      if (req.body?.initial_evidence_id !== undefined) {
        patch.initial_evidence_id = String(req.body.initial_evidence_id).trim();
      }
      if (isSupervisor) {
        if (req.body?.follow_up_notes !== undefined) {
          patch.follow_up_notes = String(req.body.follow_up_notes).trim();
        }
        if (req.body?.priority !== undefined) patch.priority = String(req.body.priority).trim();
        if (req.body?.target_date !== undefined) patch.target_date = String(req.body.target_date).trim();
        if (req.body?.location !== undefined) patch.location = String(req.body.location).trim();
        if (req.body?.description !== undefined) patch.description = String(req.body.description).trim();
      }

      const updated = (await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_ORDERS',
        'work_order_id',
        workOrderId,
        patch
      )) as unknown as WorkOrderRecord;

      if (nextStatus !== existing.status) {
        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'WORK_ORDER',
          entityId: workOrderId,
          previousStatus: existing.status,
          newStatus: nextStatus,
          changedBy: myId,
          changeNotes: nextStatus === 'Pending' ? pending_reason : String(req.body?.follow_up_notes ?? ''),
        });
      }

      res.json({ workOrder: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui Work Order.');
    }
  });

  router.post(
    '/work-orders/:workOrderId/assign',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const workOrderId = req.params.workOrderId;
        const existing = (
          await readSheetObjects<WorkOrderRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ORDERS',
            false
          )
        ).find((o) => o.work_order_id === workOrderId);

        if (!existing) {
          res.status(404).json({ error: 'Work Order tidak ditemukan.' });
          return;
        }
        if (!canManageUnit(ctx, existing.unit_id)) {
          res.status(403).json({
            error: 'Hanya Unit Head unit terkait, GA Manager, atau Super Admin yang dapat menugaskan Work Order.',
          });
          return;
        }
        const assigned_user_id = String(req.body?.assigned_user_id ?? '').trim();
        if (!assigned_user_id) {
          res.status(400).json({ error: 'Petugas pelaksana wajib dipilih.' });
          return;
        }

        const updated = (await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ORDERS',
          'work_order_id',
          workOrderId,
          {
            assigned_user_id,
            priority: String(req.body?.priority ?? existing.priority).trim(),
            target_date: String(req.body?.target_date ?? existing.target_date).trim(),
            follow_up_notes: String(req.body?.follow_up_notes ?? existing.follow_up_notes).trim(),
            status: 'Assigned',
            updated_at: new Date().toISOString(),
          }
        )) as unknown as WorkOrderRecord;

        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'WORK_ORDER',
          entityId: workOrderId,
          previousStatus: existing.status,
          newStatus: 'Assigned',
          changedBy: ctx.userRecord!.user_id,
          changeNotes: `Ditugaskan kepada ${assigned_user_id}`,
        });

        await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
          actorUserId: ctx.userRecord!.user_id,
          actorEmail: ctx.identity.email,
          actorRole: ctx.role!,
          action: 'ASSIGN_WORK_ORDER',
          entityType: 'WORK_ORDER',
          entityId: workOrderId,
          unitId: existing.unit_id,
          summary: `Menugaskan Work Order ${existing.ticket_number} ke ${assigned_user_id}`,
        });

        res.json({ workOrder: updated });
      } catch (err) {
        sendRouteError(res, err, 'Gagal menugaskan Work Order.');
      }
    }
  );

  router.post(
    '/work-orders/:workOrderId/resolve',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const workOrderId = req.params.workOrderId;
        const existing = (
          await readSheetObjects<WorkOrderRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ORDERS',
            false
          )
        ).find((o) => o.work_order_id === workOrderId);

        if (!existing) {
          res.status(404).json({ error: 'Work Order tidak ditemukan.' });
          return;
        }
        const myId = ctx.userRecord!.user_id;
        if (existing.assigned_user_id !== myId && !canManageUnit(ctx, existing.unit_id)) {
          res.status(403).json({ error: 'Hanya pelaksana yang ditugaskan atau atasan unit yang dapat menyelesaikan Work Order.' });
          return;
        }
        const resolution_notes = String(req.body?.resolution_notes ?? '').trim();
        if (!resolution_notes) {
          res.status(400).json({ error: 'Catatan penyelesaian wajib diisi sebelum submit.' });
          return;
        }

        const updated = (await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ORDERS',
          'work_order_id',
          workOrderId,
          {
            resolution_notes,
            after_evidence_id: String(req.body?.after_evidence_id ?? existing.after_evidence_id).trim(),
            status: 'Submitted',
            updated_at: new Date().toISOString(),
          }
        )) as unknown as WorkOrderRecord;

        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'WORK_ORDER',
          entityId: workOrderId,
          previousStatus: existing.status,
          newStatus: 'Submitted',
          changedBy: myId,
          changeNotes: resolution_notes,
        });

        res.json({ workOrder: updated });
      } catch (err) {
        sendRouteError(res, err, 'Gagal mengirim penyelesaian Work Order.');
      }
    }
  );

  router.post(
    '/work-orders/:workOrderId/close',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const workOrderId = req.params.workOrderId;
        const existing = (
          await readSheetObjects<WorkOrderRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ORDERS',
            false
          )
        ).find((o) => o.work_order_id === workOrderId);

        if (!existing) {
          res.status(404).json({ error: 'Work Order tidak ditemukan.' });
          return;
        }
        if (!canManageUnit(ctx, existing.unit_id)) {
          res.status(403).json({
            error: 'Hanya Unit Head terkait, GA Manager, atau Super Admin yang dapat memverifikasi dan menutup Work Order.',
          });
          return;
        }
        const myId = ctx.userRecord!.user_id;
        if (existing.assigned_user_id === myId && ctx.role !== 'SUPER_ADMIN') {
          res.status(403).json({ error: 'Pelaksana tidak dapat memverifikasi Work Order yang dikerjakannya sendiri.' });
          return;
        }

        const targetStatus = req.body?.status === 'Verified' ? 'Verified' : 'Closed';
        const now = new Date().toISOString();
        const follow_up_notes = String(req.body?.follow_up_notes ?? existing.follow_up_notes).trim();

        const updated = (await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ORDERS',
          'work_order_id',
          workOrderId,
          {
            status: targetStatus,
            follow_up_notes,
            completion_date: todayIsoDate(),
            updated_at: now,
          }
        )) as unknown as WorkOrderRecord;

        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'WORK_ORDER',
          entityId: workOrderId,
          previousStatus: existing.status,
          newStatus: targetStatus,
          changedBy: myId,
          changeNotes: follow_up_notes || `Work Order diverifikasi & ${targetStatus}`,
        });

        await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
          actorUserId: myId,
          actorEmail: ctx.identity.email,
          actorRole: ctx.role!,
          action: 'CLOSE_WORK_ORDER',
          entityType: 'WORK_ORDER',
          entityId: workOrderId,
          unitId: existing.unit_id,
          summary: `Work Order ${existing.ticket_number} -> ${targetStatus}`,
        });

        res.json({ workOrder: updated });
      } catch (err) {
        sendRouteError(res, err, 'Gagal menutup Work Order.');
      }
    }
  );

  // =========================================================
  // 3. WORK LOGS
  // =========================================================
  router.get('/work-logs', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'WORK_LOGS', false);
      let logs = raw.map(normalizeWorkLog);
      const myId = ctx.userRecord!.user_id;

      if (ctx.role === 'STAFF') {
        logs = logs.filter((l) => l.user_id === myId || l.staff_user_id === myId);
      } else if (ctx.role === 'UNIT_HEAD') {
        logs = logs.filter((l) => l.unit_id === ctx.unitId || l.user_id === myId);
      }

      const unitFilter = String(req.query.unit_id ?? '').trim();
      const userFilter = String(req.query.user_id ?? '').trim();
      const dateFrom = String(req.query.date_from ?? '').trim();
      const dateTo = String(req.query.date_to ?? '').trim();
      const statusFilter = String(req.query.status ?? '').trim();

      if (unitFilter) logs = logs.filter((l) => l.unit_id === unitFilter);
      if (userFilter) logs = logs.filter((l) => l.user_id === userFilter || l.staff_user_id === userFilter);
      if (dateFrom) logs = logs.filter((l) => (l.work_date || '') >= dateFrom);
      if (dateTo) logs = logs.filter((l) => (l.work_date || '') <= dateTo);
      if (statusFilter) logs = logs.filter((l) => l.status === statusFilter);

      logs = [...logs].sort((a, b) =>
        `${b.work_date}T${b.start_time}`.localeCompare(`${a.work_date}T${a.start_time}`)
      );

      res.json({ workLogs: logs });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat catatan Work Log.');
    }
  });

  router.get('/work-logs/:workLogId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'WORK_LOGS', false);
      const found = raw.map(normalizeWorkLog).find((l) => l.work_log_id === req.params.workLogId);
      if (!found) {
        res.status(404).json({ error: 'Work Log tidak ditemukan.' });
        return;
      }
      const myId = ctx.userRecord!.user_id;
      if (ctx.role === 'STAFF' && found.user_id !== myId && found.staff_user_id !== myId) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke Work Log staf lain.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && found.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke Work Log unit lain.' });
        return;
      }
      res.json({ workLog: found });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat detail Work Log.');
    }
  });

  router.post('/work-logs', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const work_date = String(req.body?.work_date ?? todayIsoDate()).trim() || todayIsoDate();
      const start_time = String(req.body?.start_time ?? '').trim();
      const end_time = String(req.body?.end_time ?? '').trim();
      const activity_description = String(
        req.body?.activity_description ?? req.body?.title ?? ''
      ).trim();

      if (!activity_description || !start_time || !end_time) {
        res.status(400).json({ error: 'Aktivitas, waktu mulai, dan waktu selesai wajib diisi.' });
        return;
      }

      const durationMinutes = calculateDurationMinutes(start_time, end_time);
      const unit_id =
        ctx.role === 'STAFF' || ctx.role === 'UNIT_HEAD'
          ? ctx.unitId!
          : String(req.body?.unit_id ?? ctx.unitId ?? '').trim();
      const userId = ctx.userRecord!.user_id;

      const existing = (
        await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'WORK_LOGS', false)
      ).map(normalizeWorkLog);

      const work_log_id = generateNextId(
        'WLG',
        existing.map((l) => l.work_log_id)
      );
      const now = new Date().toISOString();
      const resultText = String(req.body?.result ?? req.body?.result_summary ?? '').trim();
      const obstaclesText = String(req.body?.obstacles ?? req.body?.issues ?? '').trim();
      const initialStatus = req.body?.submit === true ? 'Submitted' : 'Draft';

      const newLog: Record<string, unknown> = {
        work_log_id,
        work_id: String(req.body?.work_id ?? '').trim(),
        work_order_id: String(req.body?.work_order_id ?? '').trim(),
        user_id: userId,
        staff_user_id: userId,
        unit_id,
        process_id: String(req.body?.process_id ?? '').trim(),
        sop_id: String(req.body?.sop_id ?? '').trim(),
        work_type: String(req.body?.work_type ?? 'Daily Routine').trim(),
        work_date,
        start_time,
        end_time,
        duration_minutes: String(durationMinutes),
        title: String(req.body?.title ?? activity_description.slice(0, 90)).trim(),
        activity_description,
        checklist_json: '[]',
        result: resultText,
        result_summary: resultText,
        obstacles: obstaclesText,
        issues: obstaclesText,
        follow_up: String(req.body?.follow_up ?? '').trim(),
        evidence_id: String(req.body?.evidence_id ?? '').trim(),
        status: initialStatus,
        verified_by: '',
        verified_at: '',
        verifier_notes: '',
        submitted_at: initialStatus === 'Submitted' ? now : '',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'WORK_LOGS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'WORK_LOGS', schema.headers, [
        newLog,
      ]);

      await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
        entityType: 'WORK_LOG',
        entityId: work_log_id,
        previousStatus: '-',
        newStatus: initialStatus,
        changedBy: userId,
        changeNotes: `Work Log dibuat (${start_time} - ${end_time}, ${durationMinutes} menit)`,
      });

      res.status(201).json({ workLog: normalizeWorkLog(newLog as Record<string, string>) });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan Work Log.', 400);
    }
  });

  router.put('/work-logs/:workLogId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const workLogId = req.params.workLogId;
      const all = (
        await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'WORK_LOGS', false)
      ).map(normalizeWorkLog);
      const existing = all.find((l) => l.work_log_id === workLogId);
      if (!existing) {
        res.status(404).json({ error: 'Work Log tidak ditemukan.' });
        return;
      }

      const myId = ctx.userRecord!.user_id;
      const isOwner = existing.user_id === myId || existing.staff_user_id === myId;
      if (!isOwner && !canManageUnit(ctx, existing.unit_id)) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah Work Log ini.' });
        return;
      }
      if (existing.status === 'Verified' || existing.status === 'Completed') {
        res.status(400).json({ error: 'Work Log yang sudah diverifikasi tidak dapat diedit.' });
        return;
      }

      const start_time =
        req.body?.start_time !== undefined ? String(req.body.start_time).trim() : existing.start_time;
      const end_time =
        req.body?.end_time !== undefined ? String(req.body.end_time).trim() : existing.end_time;
      const durationMinutes =
        start_time && end_time
          ? calculateDurationMinutes(start_time, end_time)
          : parseInt(existing.duration_minutes || '0', 10) || 0;

      const patch: Record<string, unknown> = {
        start_time,
        end_time,
        duration_minutes: String(durationMinutes),
        updated_at: new Date().toISOString(),
        updated_by: ctx.identity.email,
      };
      if (req.body?.work_date !== undefined) patch.work_date = String(req.body.work_date).trim();
      if (req.body?.work_id !== undefined) patch.work_id = String(req.body.work_id).trim();
      if (req.body?.work_order_id !== undefined) patch.work_order_id = String(req.body.work_order_id).trim();
      if (req.body?.process_id !== undefined) patch.process_id = String(req.body.process_id).trim();
      if (req.body?.sop_id !== undefined) patch.sop_id = String(req.body.sop_id).trim();
      if (req.body?.work_type !== undefined) patch.work_type = String(req.body.work_type).trim();
      if (req.body?.activity_description !== undefined) {
        const desc = String(req.body.activity_description).trim();
        patch.activity_description = desc;
        patch.title = String(req.body?.title ?? desc.slice(0, 90)).trim();
      }
      if (req.body?.result !== undefined || req.body?.result_summary !== undefined) {
        const r = String(req.body.result ?? req.body.result_summary ?? '').trim();
        patch.result = r;
        patch.result_summary = r;
      }
      if (req.body?.obstacles !== undefined || req.body?.issues !== undefined) {
        const obs = String(req.body.obstacles ?? req.body.issues ?? '').trim();
        patch.obstacles = obs;
        patch.issues = obs;
      }
      if (req.body?.follow_up !== undefined) patch.follow_up = String(req.body.follow_up).trim();
      if (req.body?.evidence_id !== undefined) patch.evidence_id = String(req.body.evidence_id).trim();

      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_LOGS',
        'work_log_id',
        workLogId,
        patch
      );

      res.json({ workLog: normalizeWorkLog(updatedRaw) });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui Work Log.', 400);
    }
  });

  router.post(
    '/work-logs/:workLogId/submit',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const workLogId = req.params.workLogId;
        const all = (
          await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'WORK_LOGS', false)
        ).map(normalizeWorkLog);
        const existing = all.find((l) => l.work_log_id === workLogId);
        if (!existing) {
          res.status(404).json({ error: 'Work Log tidak ditemukan.' });
          return;
        }
        const myId = ctx.userRecord!.user_id;
        if (existing.user_id !== myId && existing.staff_user_id !== myId && !canManageUnit(ctx, existing.unit_id)) {
          res.status(403).json({ error: 'Anda tidak memiliki izin mengajukan Work Log ini.' });
          return;
        }

        const now = new Date().toISOString();
        const updatedRaw = await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_LOGS',
          'work_log_id',
          workLogId,
          { status: 'Submitted', submitted_at: now, updated_at: now, updated_by: ctx.identity.email }
        );

        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'WORK_LOG',
          entityId: workLogId,
          previousStatus: existing.status,
          newStatus: 'Submitted',
          changedBy: myId,
          changeNotes: 'Work Log diajukan untuk pemeriksaan atasan',
        });

        res.json({ workLog: normalizeWorkLog(updatedRaw) });
      } catch (err) {
        sendRouteError(res, err, 'Gagal mengirim Work Log.');
      }
    }
  );

  // =========================================================
  // 4. CHECKLIST MANAGEMENT
  // =========================================================
  router.get('/checklists/templates', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'CHECKLIST_TEMPLATES',
        'CHECKLIST_ITEMS',
      ]);
      let templates = (data['CHECKLIST_TEMPLATES'] ?? []) as unknown as ChecklistTemplateRecord[];
      const items = (data['CHECKLIST_ITEMS'] ?? []) as unknown as ChecklistItemRecord[];

      if (!isCrossUnitRole(ctx.role)) {
        templates = templates.filter((t) => t.unit_id === ctx.unitId);
      }

      const itemCountMap: Record<string, number> = {};
      for (const it of items) {
        itemCountMap[it.template_id] = (itemCountMap[it.template_id] ?? 0) + 1;
      }

      res.json({ templates, itemCounts: itemCountMap });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat template checklist.');
    }
  });

  router.post('/checklists/templates', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!isSupervisorRole(ctx.role)) {
        res.status(403).json({
          error: 'Hanya Unit Head, GA Manager, atau Super Admin yang dapat membuat template checklist.',
        });
        return;
      }

      const title = String(req.body?.title ?? '').trim();
      const unit_id =
        ctx.role === 'UNIT_HEAD' ? ctx.unitId! : String(req.body?.unit_id ?? ctx.unitId ?? '').trim();
      if (!title || !unit_id) {
        res.status(400).json({ error: 'Judul template dan Unit kerja wajib diisi.' });
        return;
      }

      const existing = await readSheetObjects<ChecklistTemplateRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'CHECKLIST_TEMPLATES',
        false
      );
      const template_id = generateNextId(
        'CHK',
        existing.map((t) => t.template_id)
      );
      const now = new Date().toISOString();

      const newTpl: ChecklistTemplateRecord = {
        template_id,
        title,
        unit_id,
        sop_id: String(req.body?.sop_id ?? '').trim(),
        frequency: String(req.body?.frequency ?? 'Harian').trim(),
        assigned_user_id: String(req.body?.assigned_user_id ?? '').trim(),
        scheduled_info: String(req.body?.scheduled_info ?? '').trim(),
        description: String(req.body?.description ?? '').trim(),
        is_active: req.body?.is_active === false ? 'false' : 'true',
        created_by: ctx.userRecord!.user_id,
        created_at: now,
        updated_at: now,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'CHECKLIST_TEMPLATES')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'CHECKLIST_TEMPLATES', schema.headers, [
        newTpl as unknown as Record<string, unknown>,
      ]);

      res.status(201).json({ template: newTpl });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuat template checklist.');
    }
  });

  router.put(
    '/checklists/templates/:templateId',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const templateId = req.params.templateId;
        const existing = (
          await readSheetObjects<ChecklistTemplateRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'CHECKLIST_TEMPLATES',
            false
          )
        ).find((t) => t.template_id === templateId);

        if (!existing) {
          res.status(404).json({ error: 'Template checklist tidak ditemukan.' });
          return;
        }
        if (!canManageUnit(ctx, existing.unit_id)) {
          res.status(403).json({ error: 'Tidak memiliki izin mengubah template checklist unit lain.' });
          return;
        }

        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        const fields = [
          'title',
          'sop_id',
          'frequency',
          'assigned_user_id',
          'scheduled_info',
          'description',
        ] as const;
        for (const f of fields) {
          if (req.body?.[f] !== undefined) patch[f] = String(req.body[f] ?? '').trim();
        }
        if (req.body?.is_active !== undefined) {
          patch.is_active = req.body.is_active === true || req.body.is_active === 'true' ? 'true' : 'false';
        }
        if (isCrossUnitRole(ctx.role) && req.body?.unit_id) {
          patch.unit_id = String(req.body.unit_id).trim();
        }

        const updated = (await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'CHECKLIST_TEMPLATES',
          'template_id',
          templateId,
          patch
        )) as unknown as ChecklistTemplateRecord;

        res.json({ template: updated });
      } catch (err) {
        sendRouteError(res, err, 'Gagal memperbarui template checklist.');
      }
    }
  );

  router.get(
    '/checklists/templates/:templateId/items',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const templateId = req.params.templateId;
        const [templates, allItems] = await Promise.all([
          readSheetObjects<ChecklistTemplateRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'CHECKLIST_TEMPLATES',
            false
          ),
          readSheetObjects<ChecklistItemRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'CHECKLIST_ITEMS',
            false
          ),
        ]);
        const tpl = templates.find((t) => t.template_id === templateId);
        if (!tpl) {
          res.status(404).json({ error: 'Template checklist tidak ditemukan.' });
          return;
        }
        if (!isCrossUnitRole(ctx.role) && tpl.unit_id !== ctx.unitId) {
          res.status(403).json({ error: 'Anda tidak memiliki akses ke item checklist unit lain.' });
          return;
        }
        const items = allItems
          .filter((it) => it.template_id === templateId)
          .sort((a, b) => (parseInt(a.sequence_number, 10) || 0) - (parseInt(b.sequence_number, 10) || 0));

        res.json({ template: tpl, items });
      } catch (err) {
        sendRouteError(res, err, 'Gagal memuat item checklist.');
      }
    }
  );

  router.put(
    '/checklists/templates/:templateId/items',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const templateId = req.params.templateId;
        const [templates, allItems] = await Promise.all([
          readSheetObjects<ChecklistTemplateRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'CHECKLIST_TEMPLATES',
            false
          ),
          readSheetObjects<ChecklistItemRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'CHECKLIST_ITEMS',
            false
          ),
        ]);
        const tpl = templates.find((t) => t.template_id === templateId);
        if (!tpl) {
          res.status(404).json({ error: 'Template checklist tidak ditemukan.' });
          return;
        }
        if (!canManageUnit(ctx, tpl.unit_id)) {
          res.status(403).json({ error: 'Hanya Unit Head terkait, GA Manager, atau Super Admin yang dapat mengelola item checklist.' });
          return;
        }

        const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
        const now = new Date().toISOString();
        const usedIds = allItems.filter((it) => it.template_id !== templateId).map((it) => it.item_id);

        const nextRows: ChecklistItemRecord[] = incoming
          .filter((it: Record<string, unknown>) => String(it.item_name ?? '').trim())
          .map((it: Record<string, unknown>, idx: number) => {
            const candidate = String(it.item_id ?? '').trim();
            let item_id = candidate;
            if (!item_id || usedIds.includes(item_id)) {
              item_id = generateNextId('CHKI', usedIds);
            }
            usedIds.push(item_id);
            return {
              item_id,
              template_id: templateId,
              item_name: String(it.item_name).trim(),
              description: String(it.description ?? '').trim(),
              expected_standard: String(it.expected_standard ?? '').trim(),
              answer_type: String(it.answer_type ?? 'Sesuai').trim(),
              is_required: it.is_required === false || it.is_required === 'false' ? 'false' : 'true',
              sequence_number: String(idx + 1),
              created_at: String(it.created_at ?? now),
              updated_at: now,
            };
          });

        await replaceRowsByField(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'CHECKLIST_ITEMS',
          'template_id',
          templateId,
          nextRows as unknown as Record<string, unknown>[]
        );

        res.json({ items: nextRows });
      } catch (err) {
        sendRouteError(res, err, 'Gagal menyimpan daftar item checklist.');
      }
    }
  );

  router.post(
    '/checklists/templates/:templateId/items',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const templateId = req.params.templateId;
        const [templates, allItems] = await Promise.all([
          readSheetObjects<ChecklistTemplateRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'CHECKLIST_TEMPLATES',
            false
          ),
          readSheetObjects<ChecklistItemRecord>(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'CHECKLIST_ITEMS',
            false
          ),
        ]);
        const tpl = templates.find((t) => t.template_id === templateId);
        if (!tpl) {
          res.status(404).json({ error: 'Template checklist tidak ditemukan.' });
          return;
        }
        if (!canManageUnit(ctx, tpl.unit_id)) {
          res.status(403).json({ error: 'Tidak memiliki izin menambah item checklist.' });
          return;
        }

        const item_name = String(req.body?.item_name ?? '').trim();
        if (!item_name) {
          res.status(400).json({ error: 'Nama item checklist wajib diisi.' });
          return;
        }

        const existingTplItems = allItems.filter((it) => it.template_id === templateId);
        const item_id = generateNextId(
          'CHKI',
          allItems.map((it) => it.item_id)
        );
        const now = new Date().toISOString();
        const newItem: ChecklistItemRecord = {
          item_id,
          template_id: templateId,
          item_name,
          description: String(req.body?.description ?? '').trim(),
          expected_standard: String(req.body?.expected_standard ?? '').trim(),
          answer_type: String(req.body?.answer_type ?? 'Sesuai').trim(),
          is_required: req.body?.is_required === false ? 'false' : 'true',
          sequence_number: String(req.body?.sequence_number ?? existingTplItems.length + 1),
          created_at: now,
          updated_at: now,
        };

        const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'CHECKLIST_ITEMS')!;
        await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'CHECKLIST_ITEMS', schema.headers, [
          newItem as unknown as Record<string, unknown>,
        ]);

        res.status(201).json({ item: newItem });
      } catch (err) {
        sendRouteError(res, err, 'Gagal menambah item checklist.');
      }
    }
  );

  router.put('/checklists/items/:itemId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const itemId = req.params.itemId;
      const [allItems, templates] = await Promise.all([
        readSheetObjects<ChecklistItemRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'CHECKLIST_ITEMS',
          false
        ),
        readSheetObjects<ChecklistTemplateRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'CHECKLIST_TEMPLATES',
          false
        ),
      ]);
      const item = allItems.find((it) => it.item_id === itemId);
      if (!item) {
        res.status(404).json({ error: 'Item checklist tidak ditemukan.' });
        return;
      }
      const tpl = templates.find((t) => t.template_id === item.template_id);
      if (tpl && !canManageUnit(ctx, tpl.unit_id)) {
        res.status(403).json({ error: 'Tidak memiliki izin mengubah item checklist ini.' });
        return;
      }

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      for (const f of ['item_name', 'description', 'expected_standard', 'answer_type', 'sequence_number'] as const) {
        if (req.body?.[f] !== undefined) patch[f] = String(req.body[f] ?? '').trim();
      }
      if (req.body?.is_required !== undefined) {
        patch.is_required = req.body.is_required === true || req.body.is_required === 'true' ? 'true' : 'false';
      }

      const updated = (await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'CHECKLIST_ITEMS',
        'item_id',
        itemId,
        patch
      )) as unknown as ChecklistItemRecord;

      res.json({ item: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui item checklist.');
    }
  });

  router.get('/checklists/submissions', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const subs = await readSheetObjects<ChecklistSubmissionRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'CHECKLIST_SUBMISSIONS',
        false
      );
      const myId = ctx.userRecord!.user_id;
      let filtered = subs;
      if (ctx.role === 'STAFF') {
        filtered = subs.filter((s) => s.user_id === myId || s.unit_id === ctx.unitId);
      } else if (ctx.role === 'UNIT_HEAD') {
        filtered = subs.filter((s) => s.unit_id === ctx.unitId);
      }
      const unitFilter = String(req.query.unit_id ?? '').trim();
      if (unitFilter) filtered = filtered.filter((s) => s.unit_id === unitFilter);

      filtered = [...filtered].sort((a, b) =>
        (b.submitted_at || b.created_at).localeCompare(a.submitted_at || a.created_at)
      );
      res.json({ submissions: filtered });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat riwayat checklist.');
    }
  });

  router.get(
    '/checklists/submissions/:submissionId',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const submissionId = req.params.submissionId;
        const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
          'CHECKLIST_SUBMISSIONS',
          'CHECKLIST_TEMPLATES',
          'CHECKLIST_ITEMS',
          'CHECKLIST_RESPONSES',
          'EVIDENCE',
        ]);
        const sub = (
          (data['CHECKLIST_SUBMISSIONS'] ?? []) as unknown as ChecklistSubmissionRecord[]
        ).find((s) => s.submission_id === submissionId);
        if (!sub) {
          res.status(404).json({ error: 'Pengisian checklist tidak ditemukan.' });
          return;
        }
        if (!isCrossUnitRole(ctx.role) && sub.unit_id !== ctx.unitId) {
          res.status(403).json({ error: 'Anda tidak memiliki akses ke pengisian checklist unit lain.' });
          return;
        }
        const template =
          ((data['CHECKLIST_TEMPLATES'] ?? []) as unknown as ChecklistTemplateRecord[]).find(
            (t) => t.template_id === sub.template_id
          ) ?? null;
        const items = ((data['CHECKLIST_ITEMS'] ?? []) as unknown as ChecklistItemRecord[])
          .filter((it) => it.template_id === sub.template_id)
          .sort((a, b) => (parseInt(a.sequence_number, 10) || 0) - (parseInt(b.sequence_number, 10) || 0));
        const responses = (
          (data['CHECKLIST_RESPONSES'] ?? []) as unknown as ChecklistResponseRecord[]
        ).filter((r) => r.submission_id === submissionId);
        const evidences = (data['EVIDENCE'] ?? [])
          .map(normalizeEvidence)
          .filter((e) => e.status !== 'Deleted' && e.checklist_submission_id === submissionId);

        res.json({ submission: sub, template, items, responses, evidences });
      } catch (err) {
        sendRouteError(res, err, 'Gagal memuat detail pengisian checklist.');
      }
    }
  );

  router.post(
    '/checklists/submissions',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const template_id = String(req.body?.template_id ?? '').trim();
        const work_id = String(req.body?.work_id ?? '').trim();
        const scheduled_date = String(req.body?.scheduled_date ?? todayIsoDate()).trim() || todayIsoDate();
        const rawResponses = Array.isArray(req.body?.responses) ? req.body.responses : [];

        if (!template_id) {
          res.status(400).json({ error: 'Template checklist wajib dipilih.' });
          return;
        }

        const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
          'CHECKLIST_TEMPLATES',
          'CHECKLIST_ITEMS',
          'CHECKLIST_SUBMISSIONS',
          'CHECKLIST_RESPONSES',
          'WORK_ORDERS',
        ]);
        const template = (
          (data['CHECKLIST_TEMPLATES'] ?? []) as unknown as ChecklistTemplateRecord[]
        ).find((t) => t.template_id === template_id);
        if (!template) {
          res.status(404).json({ error: 'Template checklist tidak ditemukan.' });
          return;
        }
        if (!isCrossUnitRole(ctx.role) && template.unit_id !== ctx.unitId) {
          res.status(403).json({ error: 'Anda tidak dapat mengisi checklist unit lain.' });
          return;
        }

        const tplItems = ((data['CHECKLIST_ITEMS'] ?? []) as unknown as ChecklistItemRecord[]).filter(
          (it) => it.template_id === template_id
        );
        const itemMap = new Map(tplItems.map((it) => [it.item_id, it]));

        const existingSubs = (data['CHECKLIST_SUBMISSIONS'] ??
          []) as unknown as ChecklistSubmissionRecord[];
        const existingResps = (data['CHECKLIST_RESPONSES'] ??
          []) as unknown as ChecklistResponseRecord[];
        const existingWos = (data['WORK_ORDERS'] ?? []) as unknown as WorkOrderRecord[];

        const submission_id = generateNextId(
          'CHKS',
          existingSubs.map((s) => s.submission_id)
        );
        const now = new Date().toISOString();

        let compliantCount = 0;
        let nonCompliantCount = 0;
        let naCount = 0;

        const respIds = existingResps.map((r) => r.response_id);
        const woIds = existingWos.map((w) => w.work_order_id);
        const ticketList = existingWos.map((w) => w.ticket_number);
        const createdFollowUpWos: WorkOrderRecord[] = [];
        const responseRows: ChecklistResponseRecord[] = [];

        for (const r of rawResponses as Array<Record<string, unknown>>) {
          const item_id = String(r.item_id ?? '').trim();
          const itemDef = itemMap.get(item_id);
          if (!itemDef) continue;

          const answer_value = String(r.answer_value ?? '').trim();
          const numeric_value = String(r.numeric_value ?? '').trim();
          const text_value = String(r.text_value ?? '').trim();
          const notes = String(r.notes ?? '').trim();
          const evidence_id = String(r.evidence_id ?? '').trim();
          let follow_up_work_order_id = String(r.follow_up_work_order_id ?? '').trim();

          if (itemDef.is_required === 'true' && !answer_value && !numeric_value && !text_value) {
            res.status(400).json({
              error: `Item wajib "${itemDef.item_name}" belum diisi.`,
            });
            return;
          }

          if (answer_value === 'Tidak Sesuai' && !notes) {
            res.status(400).json({
              error: `Catatan temuan wajib diisi untuk item "${itemDef.item_name}" yang berstatus Tidak Sesuai.`,
            });
            return;
          }

          if (answer_value === 'Sesuai') compliantCount++;
          else if (answer_value === 'Tidak Sesuai') nonCompliantCount++;
          else if (answer_value === 'Tidak Berlaku') naCount++;

          const needs_action = answer_value === 'Tidak Sesuai' ? 'true' : 'false';

          if (answer_value === 'Tidak Sesuai' && r.create_follow_up_wo === true && !follow_up_work_order_id) {
            const newWoId = generateNextId('WO', woIds);
            woIds.push(newWoId);
            const ticket_number = generateTicketNumber(ticketList);
            ticketList.push(ticket_number);
            const wo: WorkOrderRecord = {
              work_order_id: newWoId,
              ticket_number,
              report_date: todayIsoDate(),
              reporter_id: ctx.userRecord!.user_id,
              unit_id: template.unit_id,
              location: String(r.wo_location ?? template.title).trim(),
              issue_category: 'Lainnya',
              description: `[Tindak Lanjut Checklist ${submission_id}] ${itemDef.item_name}: ${notes}`,
              initial_evidence_id: evidence_id,
              priority: 'High',
              assigned_user_id: '',
              target_date: '',
              status: 'Reported',
              resolution_notes: '',
              after_evidence_id: '',
              pending_reason: '',
              follow_up_notes: `Dibuat otomatis dari item checklist ${itemDef.item_name}`,
              completion_date: '',
              created_at: now,
              updated_at: now,
            };
            createdFollowUpWos.push(wo);
            follow_up_work_order_id = newWoId;
          }

          const response_id = generateNextId('CHKR', respIds);
          respIds.push(response_id);
          responseRows.push({
            response_id,
            submission_id,
            item_id,
            answer_value,
            numeric_value,
            text_value,
            notes,
            evidence_id,
            follow_up_work_order_id,
            needs_action,
            created_at: now,
            updated_at: now,
          });
        }

        const compliance_percentage = computeCompliancePct(compliantCount, nonCompliantCount);
        const submissionRow: ChecklistSubmissionRecord = {
          submission_id,
          template_id,
          work_id,
          user_id: ctx.userRecord!.user_id,
          unit_id: template.unit_id,
          scheduled_date,
          submitted_at: now,
          compliance_percentage,
          total_items: String(tplItems.length || responseRows.length),
          compliant_count: String(compliantCount),
          non_compliant_count: String(nonCompliantCount),
          na_count: String(naCount),
          needs_action: nonCompliantCount > 0 ? 'true' : 'false',
          status: 'Submitted',
          verified_by: '',
          verified_at: '',
          verifier_notes: '',
          created_at: now,
          updated_at: now,
        };

        const subSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'CHECKLIST_SUBMISSIONS')!;
        await appendSheetRows(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'CHECKLIST_SUBMISSIONS',
          subSchema.headers,
          [submissionRow as unknown as Record<string, unknown>]
        );

        if (responseRows.length > 0) {
          const respSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'CHECKLIST_RESPONSES')!;
          await appendSheetRows(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'CHECKLIST_RESPONSES',
            respSchema.headers,
            responseRows as unknown as Record<string, unknown>[]
          );
        }

        if (createdFollowUpWos.length > 0) {
          const woSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'WORK_ORDERS')!;
          await appendSheetRows(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'WORK_ORDERS',
            woSchema.headers,
            createdFollowUpWos as unknown as Record<string, unknown>[]
          );
        }

        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'CHECKLIST',
          entityId: submission_id,
          previousStatus: '-',
          newStatus: 'Submitted',
          changedBy: ctx.userRecord!.user_id,
          changeNotes: `Kepatuhan: ${compliance_percentage}${compliance_percentage !== 'N/A' ? '%' : ''} (${nonCompliantCount} temuan)`,
        });

        await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
          actorUserId: ctx.userRecord!.user_id,
          actorEmail: ctx.identity.email,
          actorRole: ctx.role!,
          action: 'SUBMIT_CHECKLIST',
          entityType: 'CHECKLIST',
          entityId: submission_id,
          unitId: template.unit_id,
          summary: `Mengisi checklist ${template.title} (kepatuhan: ${compliance_percentage})`,
        });

        res.status(201).json({
          submission: submissionRow,
          responses: responseRows,
          createdWorkOrders: createdFollowUpWos,
        });
      } catch (err) {
        sendRouteError(res, err, 'Gagal menyimpan hasil checklist.');
      }
    }
  );

  router.post(
    '/checklists/submissions/:submissionId/verify',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const submissionId = req.params.submissionId;
        const subs = await readSheetObjects<ChecklistSubmissionRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'CHECKLIST_SUBMISSIONS',
          false
        );
        const existing = subs.find((s) => s.submission_id === submissionId);
        if (!existing) {
          res.status(404).json({ error: 'Pengisian checklist tidak ditemukan.' });
          return;
        }
        if (!canManageUnit(ctx, existing.unit_id)) {
          res.status(403).json({
            error: 'Hanya Unit Head terkait, GA Manager, atau Super Admin yang dapat memverifikasi checklist.',
          });
          return;
        }
        const myId = ctx.userRecord!.user_id;
        if (existing.user_id === myId && ctx.role !== 'SUPER_ADMIN') {
          res.status(403).json({ error: 'Pengisi checklist tidak dapat memverifikasi hasilnya sendiri.' });
          return;
        }

        const decision = String(req.body?.decision ?? 'Approved').trim();
        const verifier_notes = String(req.body?.notes ?? '').trim();
        const targetStatus = decision === 'Revision Required' ? 'Revision Required' : 'Verified';
        if (targetStatus === 'Revision Required' && !verifier_notes) {
          res.status(400).json({ error: 'Catatan perbaikan wajib diisi.' });
          return;
        }

        const now = new Date().toISOString();
        const updated = (await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'CHECKLIST_SUBMISSIONS',
          'submission_id',
          submissionId,
          {
            status: targetStatus,
            verified_by: myId,
            verified_at: now,
            verifier_notes,
            updated_at: now,
          }
        )) as unknown as ChecklistSubmissionRecord;

        await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
          entityType: 'CHECKLIST',
          entityId: submissionId,
          previousStatus: existing.status,
          newStatus: targetStatus,
          changedBy: myId,
          changeNotes: verifier_notes || `Diverifikasi (${targetStatus})`,
        });

        res.json({ submission: updated });
      } catch (err) {
        sendRouteError(res, err, 'Gagal memverifikasi checklist.');
      }
    }
  );

  router.get('/checklists/summary', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const [subs, units] = await Promise.all([
        readSheetObjects<ChecklistSubmissionRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'CHECKLIST_SUBMISSIONS',
          false
        ),
        readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', true),
      ]);
      const scopedUnits = isCrossUnitRole(ctx.role)
        ? units.filter((u) => u.status !== 'Archived')
        : units.filter((u) => u.unit_id === ctx.unitId);

      const unitStats = scopedUnits.map((u) => {
        const uSubs = subs.filter((s) => s.unit_id === u.unit_id);
        let c = 0;
        let nc = 0;
        for (const s of uSubs) {
          c += parseInt(s.compliant_count || '0', 10) || 0;
          nc += parseInt(s.non_compliant_count || '0', 10) || 0;
        }
        const pct = c + nc > 0 ? Math.round((c / (c + nc)) * 1000) / 10 : null;
        return {
          unit_id: u.unit_id,
          unit_code: u.unit_code,
          unit_name: u.unit_name,
          submissions: uSubs.length,
          compliant_count: c,
          non_compliant_count: nc,
          compliance_pct: pct,
        };
      });

      res.json({ unitStats });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat ringkasan kepatuhan checklist.');
    }
  });

  // =========================================================
  // 5. EVIDENCE MANAGEMENT (PRIVATE DRIVE UNDER WORK_EVIDENCE/)
  // =========================================================
  router.get('/evidence', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'EVIDENCE', false);
      let list = raw.map(normalizeEvidence).filter((e) => e.status !== 'Deleted');
      const myId = ctx.userRecord!.user_id;

      if (ctx.role === 'STAFF') {
        list = list.filter((e) => e.unit_id === ctx.unitId || e.uploaded_by === myId);
      } else if (ctx.role === 'UNIT_HEAD') {
        list = list.filter((e) => e.unit_id === ctx.unitId);
      }

      const unitFilter = String(req.query.unit_id ?? '').trim();
      const workId = String(req.query.work_id ?? '').trim();
      const workOrderId = String(req.query.work_order_id ?? '').trim();
      const workLogId = String(req.query.work_log_id ?? '').trim();
      const submissionId = String(req.query.checklist_submission_id ?? '').trim();
      const typeFilter = String(req.query.evidence_type ?? '').trim();
      const statusFilter = String(req.query.status ?? '').trim();

      if (unitFilter) list = list.filter((e) => e.unit_id === unitFilter);
      if (workId) list = list.filter((e) => e.work_id === workId);
      if (workOrderId) list = list.filter((e) => e.work_order_id === workOrderId);
      if (workLogId) list = list.filter((e) => e.work_log_id === workLogId);
      if (submissionId) list = list.filter((e) => e.checklist_submission_id === submissionId);
      if (typeFilter) list = list.filter((e) => e.evidence_type === typeFilter);
      if (statusFilter) list = list.filter((e) => e.status === statusFilter);

      list = [...list].sort((a, b) => (b.uploaded_at || b.created_at).localeCompare(a.uploaded_at || a.created_at));
      res.json({ evidences: list });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat daftar bukti pekerjaan.');
    }
  });

  router.post('/evidence/upload', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const unit_id =
        ctx.role === 'STAFF' || ctx.role === 'UNIT_HEAD'
          ? ctx.unitId!
          : String(req.body?.unit_id ?? ctx.unitId ?? '').trim();
      if (!unit_id) {
        res.status(400).json({ error: 'Unit kerja bukti pekerjaan wajib ditentukan.' });
        return;
      }

      const { buffer, cleanName, resolvedMime } = validateEvidenceUpload(
        String(req.body?.file_name ?? ''),
        String(req.body?.mime_type ?? ''),
        String(req.body?.file_base64 ?? '')
      );

      const [units, existingEvidences] = await Promise.all([
        readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', true),
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'EVIDENCE', false),
      ]);
      const unit = units.find((u) => u.unit_id === unit_id);
      const targetFolderId = await resolveWorkEvidenceFolder(ctx.accessToken, unit?.unit_code || 'GEN');

      const uploaded = await uploadFileToDrive(ctx.accessToken, {
        fileName: cleanName,
        mimeType: resolvedMime,
        buffer,
        parentFolderId: targetFolderId,
        description: `Bukti Kerja Lazuardi GA Processfolio (${unit?.unit_name || unit_id})`,
      });

      const evidence_id = generateNextId(
        'EVD',
        existingEvidences.map((e) => e.evidence_id || '')
      );
      const now = new Date().toISOString();
      const work_id = String(req.body?.work_id ?? '').trim();
      const work_order_id = String(req.body?.work_order_id ?? '').trim();
      const work_log_id = String(req.body?.work_log_id ?? '').trim();
      const checklist_submission_id = String(req.body?.checklist_submission_id ?? '').trim();

      const newRecord: EvidenceRecord = {
        evidence_id,
        work_id,
        work_order_id,
        work_log_id,
        checklist_submission_id,
        file_name: uploaded.name,
        evidence_type: String(req.body?.evidence_type ?? 'Foto Setelah Pekerjaan').trim(),
        description: String(req.body?.description ?? '').trim(),
        drive_file_id: uploaded.id,
        drive_file_url: uploaded.webViewLink,
        drive_url: uploaded.webViewLink,
        mime_type: uploaded.mimeType,
        file_size: uploaded.size,
        uploaded_by: ctx.userRecord!.user_id,
        uploaded_at: now,
        unit_id,
        status: 'Aktif',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'EVIDENCE')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'EVIDENCE', schema.headers, [
        newRecord as unknown as Record<string, unknown>,
      ]);

      if (work_log_id) {
        await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_LOGS',
          'work_log_id',
          work_log_id,
          { evidence_id, updated_at: now }
        ).catch(() => undefined);
      }

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPLOAD_WORK_EVIDENCE',
        entityType: 'EVIDENCE',
        entityId: evidence_id,
        unitId: unit_id,
        summary: `Mengunggah bukti ${uploaded.name} (${newRecord.evidence_type})`,
      });

      res.status(201).json({ evidence: newRecord });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengunggah bukti pekerjaan.', 400);
    }
  });

  router.get('/evidence/:evidenceId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'EVIDENCE', false);
      const found = raw.map(normalizeEvidence).find((e) => e.evidence_id === req.params.evidenceId);
      if (!found || found.status === 'Deleted') {
        res.status(404).json({ error: 'Bukti pekerjaan tidak ditemukan.' });
        return;
      }
      if (!isCrossUnitRole(ctx.role) && found.unit_id !== ctx.unitId && found.uploaded_by !== ctx.userRecord!.user_id) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke bukti unit lain.' });
        return;
      }
      res.json({ evidence: found });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat detail bukti.');
    }
  });

  router.get('/evidence/:evidenceId/file', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'EVIDENCE', false);
      const found = raw.map(normalizeEvidence).find((e) => e.evidence_id === req.params.evidenceId);
      if (!found || found.status === 'Deleted' || !found.drive_file_id) {
        res.status(404).json({ error: 'Berkas bukti di Google Drive tidak ditemukan.' });
        return;
      }
      if (!isCrossUnitRole(ctx.role) && found.unit_id !== ctx.unitId && found.uploaded_by !== ctx.userRecord!.user_id) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengakses berkas bukti ini.' });
        return;
      }

      const file = await downloadDriveFile(ctx.accessToken, found.drive_file_id);
      const mode = req.query.mode === 'preview' ? 'inline' : 'attachment';
      res.setHeader('Content-Type', file.mimeType || found.mime_type || 'application/octet-stream');
      res.setHeader('Content-Disposition', `${mode}; filename="${file.fileName || found.file_name}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(file.buffer);
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengunduh berkas bukti dari Google Drive.');
    }
  });

  router.post(
    '/evidence/:evidenceId/archive',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const evidenceId = req.params.evidenceId;
        const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'EVIDENCE', false);
        const found = raw.map(normalizeEvidence).find((e) => e.evidence_id === evidenceId);
        if (!found || found.status === 'Deleted') {
          res.status(404).json({ error: 'Bukti pekerjaan tidak ditemukan.' });
          return;
        }
        const myId = ctx.userRecord!.user_id;
        if (found.uploaded_by !== myId && !canManageUnit(ctx, found.unit_id)) {
          res.status(403).json({ error: 'Anda tidak memiliki izin mengarsipkan bukti ini.' });
          return;
        }

        const updatedRaw = await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'EVIDENCE',
          'evidence_id',
          evidenceId,
          { status: 'Archived', updated_at: new Date().toISOString(), updated_by: ctx.identity.email }
        );
        res.json({ evidence: normalizeEvidence(updatedRaw) });
      } catch (err) {
        sendRouteError(res, err, 'Gagal mengarsipkan bukti.');
      }
    }
  );

  router.delete('/evidence/:evidenceId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const evidenceId = req.params.evidenceId;
      const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'EVIDENCE', false);
      const found = raw.map(normalizeEvidence).find((e) => e.evidence_id === evidenceId);
      if (!found || found.status === 'Deleted') {
        res.status(404).json({ error: 'Bukti pekerjaan tidak ditemukan.' });
        return;
      }

      const myId = ctx.userRecord!.user_id;
      if (found.uploaded_by !== myId && !canManageUnit(ctx, found.unit_id)) {
        res.status(403).json({ error: 'Anda tidak memiliki izin menghapus bukti ini.' });
        return;
      }

      if (found.drive_file_id) {
        await trashDriveFile(ctx.accessToken, found.drive_file_id).catch(() => undefined);
      }

      await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'EVIDENCE',
        'evidence_id',
        evidenceId,
        { status: 'Deleted', updated_at: new Date().toISOString(), updated_by: ctx.identity.email }
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: myId,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'DELETE_WORK_EVIDENCE',
        entityType: 'EVIDENCE',
        entityId: evidenceId,
        unitId: found.unit_id,
        summary: `Menghapus bukti pekerjaan ${found.file_name}`,
      });

      res.json({ ok: true, evidence_id: evidenceId });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menghapus bukti pekerjaan.');
    }
  });

  // =========================================================
  // 6. WORK VERIFICATION & STATUS HISTORY
  // =========================================================
  router.get(
    '/work-verifications/pending',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
          'WORK_ASSIGNMENTS',
          'CHECKLIST_SUBMISSIONS',
          'WORK_ORDERS',
          'WORK_VERIFICATIONS',
        ]);

        const assignments = (data['WORK_ASSIGNMENTS'] ?? []) as unknown as WorkAssignmentRecord[];
        const submissions = (
          data['CHECKLIST_SUBMISSIONS'] ?? []
        ) as unknown as ChecklistSubmissionRecord[];
        const workOrders = (data['WORK_ORDERS'] ?? []) as unknown as WorkOrderRecord[];
        const verifications = (
          data['WORK_VERIFICATIONS'] ?? []
        ) as unknown as WorkVerificationRecord[];

        if (!isSupervisorRole(ctx.role)) {
          res.json({
            pendingAssignments: [],
            pendingChecklists: [],
            pendingWorkOrders: [],
            recentVerifications: verifications.slice(-20).reverse(),
          });
          return;
        }

        const pendingAssignments = assignments.filter(
          (w) =>
            ['Submitted', 'Under Verification'].includes(w.status) && canManageUnit(ctx, w.unit_id)
        );
        const pendingChecklists = submissions.filter(
          (s) => s.status === 'Submitted' && canManageUnit(ctx, s.unit_id)
        );
        const pendingWorkOrders = workOrders.filter(
          (o) => o.status === 'Submitted' && canManageUnit(ctx, o.unit_id)
        );

        const recentVerifications = [...verifications]
          .sort((a, b) =>
            (b.created_at || b.verification_date).localeCompare(a.created_at || a.verification_date)
          )
          .slice(0, 30);

        res.json({
          pendingAssignments,
          pendingChecklists,
          pendingWorkOrders,
          recentVerifications,
        });
      } catch (err) {
        sendRouteError(res, err, 'Gagal memuat antrean verifikasi pekerjaan.');
      }
    }
  );

  async function handleVerificationAction(
    req: Request,
    res: Response,
    mode: 'Approved' | 'Rejected' | 'Revision Required'
  ) {
    try {
      const ctx = getAuthCtx(req);
      const workId = req.params.workId;
      const notes = String(req.body?.notes ?? '').trim();
      const required_correction = String(req.body?.required_correction ?? '').trim();

      if ((mode === 'Rejected' || mode === 'Revision Required') && !notes && !required_correction) {
        res.status(400).json({
          error: 'Catatan atau instruksi perbaikan wajib diisi saat menolak atau meminta revisi pekerjaan.',
        });
        return;
      }

      const [works, existingVers] = await Promise.all([
        readSheetObjects<WorkAssignmentRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_ASSIGNMENTS',
          false
        ),
        readSheetObjects<WorkVerificationRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_VERIFICATIONS',
          false
        ),
      ]);

      const work = works.find((w) => w.work_id === workId);
      if (!work) {
        res.status(404).json({ error: 'Penugasan pekerjaan tidak ditemukan.' });
        return;
      }
      if (!canManageUnit(ctx, work.unit_id)) {
        res.status(403).json({
          error: 'Hanya Unit Head terkait, GA Manager, atau Super Admin yang berwenang memverifikasi.',
        });
        return;
      }
      const myId = ctx.userRecord!.user_id;
      if (work.responsible_user_id === myId && ctx.role !== 'SUPER_ADMIN') {
        res.status(403).json({
          error: 'Penanggung jawab pekerjaan tidak dapat memverifikasi pekerjaannya sendiri.',
        });
        return;
      }
      if (!['Submitted', 'Under Verification', 'Pending', 'In Progress'].includes(work.status)) {
        res.status(400).json({
          error: `Pekerjaan berstatus ${work.status} belum diajukan atau sudah diproses.`,
        });
        return;
      }

      const nextStatus =
        mode === 'Approved' ? 'Completed' : mode === 'Rejected' ? 'Rejected' : 'In Progress';
      const now = new Date().toISOString();

      const verification_id = generateNextId(
        'VER',
        existingVers.map((v) => v.verification_id)
      );
      const verRow: WorkVerificationRecord = {
        verification_id,
        work_id: workId,
        verifier_id: myId,
        verification_date: now,
        result: mode,
        notes,
        required_correction,
        status: 'Aktif',
        created_at: now,
      };
      const verSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'WORK_VERIFICATIONS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'WORK_VERIFICATIONS', verSchema.headers, [
        verRow as unknown as Record<string, unknown>,
      ]);

      const updatedWork = (await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_ASSIGNMENTS',
        'work_id',
        workId,
        { status: nextStatus, updated_at: now }
      )) as unknown as WorkAssignmentRecord;

      await appendWorkStatusHistory(ctx.accessToken, ctx.spreadsheetId!, {
        entityType: 'WORK_ASSIGNMENT',
        entityId: workId,
        previousStatus: work.status,
        newStatus: nextStatus,
        changedBy: myId,
        changeNotes: `[${mode}] ${required_correction || notes || 'Diverifikasi'}`,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: myId,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action:
          mode === 'Approved'
            ? 'VERIFY_WORK_APPROVED'
            : mode === 'Rejected'
              ? 'VERIFY_WORK_REJECTED'
              : 'VERIFY_WORK_CORRECTION',
        entityType: 'WORK_ASSIGNMENT',
        entityId: workId,
        unitId: work.unit_id,
        summary: `Verifikasi ${work.work_number}: ${mode} -> ${nextStatus}`,
      });

      res.json({ assignment: updatedWork, verification: verRow });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memproses verifikasi pekerjaan.');
    }
  }

  router.post(
    '/work-verifications/:workId/verify',
    requireGoogleAuth,
    requireRegisteredUser,
    (req, res) => void handleVerificationAction(req, res, 'Approved')
  );
  router.post(
    '/work-verifications/:workId/reject',
    requireGoogleAuth,
    requireRegisteredUser,
    (req, res) => void handleVerificationAction(req, res, 'Rejected')
  );
  router.post(
    '/work-verifications/:workId/correction',
    requireGoogleAuth,
    requireRegisteredUser,
    (req, res) => void handleVerificationAction(req, res, 'Revision Required')
  );

  router.get('/work-status-history', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const entityType = String(req.query.entity_type ?? '').trim();
      const entityId = String(req.query.entity_id ?? '').trim();
      const all = await readSheetObjects<WorkStatusHistoryRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_STATUS_HISTORY',
        false
      );
      let list = all;
      if (entityType) list = list.filter((h) => h.entity_type === entityType);
      if (entityId) list = list.filter((h) => h.entity_id === entityId);
      list = [...list].sort((a, b) => b.changed_at.localeCompare(a.changed_at)).slice(0, 100);
      res.json({ history: list });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat riwayat status pekerjaan.');
    }
  });

  // =========================================================
  // 7. WORK MONITORING DASHBOARD & NOTIFICATIONS
  // =========================================================
  async function buildMonitoringPayload(req: Request): Promise<WorkMonitoringDashboardPayload> {
    const ctx = getAuthCtx(req);
    const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
      'UNITS',
      'WORK_ASSIGNMENTS',
      'WORK_ASSIGNMENT_MEMBERS',
      'WORK_ORDERS',
      'WORK_LOGS',
      'CHECKLIST_SUBMISSIONS',
      'WORK_VERIFICATIONS',
    ]);

    const allUnits = ((data['UNITS'] ?? []) as unknown as UnitRecord[]).filter(
      (u) => u.status !== 'Archived'
    );
    const allWorks = (data['WORK_ASSIGNMENTS'] ?? []) as unknown as WorkAssignmentRecord[];
    const allMembers = (data['WORK_ASSIGNMENT_MEMBERS'] ??
      []) as unknown as WorkAssignmentMemberRecord[];
    const allOrders = (data['WORK_ORDERS'] ?? []) as unknown as WorkOrderRecord[];
    const allLogs = (data['WORK_LOGS'] ?? []).map(normalizeWorkLog);
    const allSubs = (data['CHECKLIST_SUBMISSIONS'] ?? []) as unknown as ChecklistSubmissionRecord[];
    const allVers = (data['WORK_VERIFICATIONS'] ?? []) as unknown as WorkVerificationRecord[];

    const myId = ctx.userRecord!.user_id;
    const period = String(req.query.period ?? 'all').trim();
    const unitFilter = String(req.query.unit_id ?? '').trim();
    const userFilter = String(req.query.user_id ?? '').trim();
    const categoryFilter = String(req.query.work_category ?? '').trim();
    const priorityFilter = String(req.query.priority ?? '').trim();
    const statusFilter = String(req.query.status ?? '').trim();

    const scopedUnits = isCrossUnitRole(ctx.role)
      ? unitFilter
        ? allUnits.filter((u) => u.unit_id === unitFilter)
        : allUnits
      : allUnits.filter((u) => u.unit_id === ctx.unitId);
    const scopedUnitIds = new Set(scopedUnits.map((u) => u.unit_id));

    const today = todayIsoDate();
    const matchPeriod = (dateStr?: string) => {
      if (!period || period === 'all') return true;
      const d = (dateStr || '').slice(0, 10);
      if (!d) return false;
      if (period === 'today') return d === today;
      if (period === 'week') {
        const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
        return d >= weekAgo;
      }
      if (period === 'month') return d.slice(0, 7) === today.slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(period)) return d.slice(0, 7) === period;
      return true;
    };

    let works = allWorks.filter((w) => {
      if (ctx.role === 'STAFF' && !isUserAssignedToWork(w, myId, allMembers)) return false;
      if (!scopedUnitIds.has(w.unit_id)) return false;
      if (userFilter && !isUserAssignedToWork(w, userFilter, allMembers)) return false;
      if (categoryFilter && w.work_category !== categoryFilter) return false;
      if (priorityFilter && w.priority !== priorityFilter) return false;
      if (statusFilter && w.status !== statusFilter) return false;
      return matchPeriod(w.start_date || w.created_at);
    });

    let orders = allOrders.filter((o) => {
      if (ctx.role === 'STAFF' && o.assigned_user_id !== myId && o.reporter_id !== myId) return false;
      if (!scopedUnitIds.has(o.unit_id)) return false;
      if (userFilter && o.assigned_user_id !== userFilter && o.reporter_id !== userFilter) return false;
      if (priorityFilter && o.priority !== priorityFilter) return false;
      return matchPeriod(o.report_date || o.created_at);
    });

    let logs = allLogs.filter((l) => {
      if (ctx.role === 'STAFF' && l.user_id !== myId && l.staff_user_id !== myId) return false;
      if (!scopedUnitIds.has(l.unit_id)) return false;
      if (userFilter && l.user_id !== userFilter && l.staff_user_id !== userFilter) return false;
      return matchPeriod(l.work_date || l.created_at);
    });

    let subs = allSubs.filter((s) => {
      if (ctx.role === 'STAFF' && s.user_id !== myId) return false;
      if (!scopedUnitIds.has(s.unit_id)) return false;
      if (userFilter && s.user_id !== userFilter) return false;
      return matchPeriod(s.scheduled_date || s.submitted_at);
    });

    const activeWorks = works.filter((w) => w.status !== 'Cancelled');
    const not_started = activeWorks.filter((w) => ['Draft', 'Assigned', 'Accepted'].includes(w.status)).length;
    const in_progress = activeWorks.filter((w) => w.status === 'In Progress').length;
    const pending = activeWorks.filter((w) => ['Pending', 'Rejected'].includes(w.status)).length;
    const awaiting_verification = activeWorks.filter((w) =>
      ['Submitted', 'Under Verification'].includes(w.status)
    ).length;
    const completed = activeWorks.filter((w) => w.status === 'Completed').length;
    const overdueWorks = activeWorks.filter((w) => isAssignmentOverdue(w, today));
    const completion_pct =
      activeWorks.length > 0 ? Math.round((completed / activeWorks.length) * 1000) / 10 : 0;

    let compSum = 0;
    let nonCompSum = 0;
    for (const s of subs) {
      compSum += parseInt(s.compliant_count || '0', 10) || 0;
      nonCompSum += parseInt(s.non_compliant_count || '0', 10) || 0;
    }
    const avg_checklist_compliance_pct =
      compSum + nonCompSum > 0
        ? Math.round((compSum / (compSum + nonCompSum)) * 1000) / 10
        : null;

    // 6 Charts
    const statusMap = new Map<string, number>();
    for (const w of works) {
      statusMap.set(w.status, (statusMap.get(w.status) ?? 0) + 1);
    }
    const by_status = Array.from(statusMap.entries()).map(([status, count]) => ({ status, count }));

    const by_unit = scopedUnits.map((u) => {
      const uw = activeWorks.filter((w) => w.unit_id === u.unit_id);
      return {
        unit_id: u.unit_id,
        unit_code: u.unit_code,
        unit_name: u.unit_name,
        total: uw.length,
        completed: uw.filter((w) => w.status === 'Completed').length,
        overdue: uw.filter((w) => isAssignmentOverdue(w, today)).length,
      };
    });

    const periodMap = new Map<string, number>();
    for (const w of activeWorks.filter((x) => x.status === 'Completed')) {
      const m = (w.updated_at || w.due_date || w.start_date || today).slice(0, 7);
      periodMap.set(m, (periodMap.get(m) ?? 0) + 1);
    }
    const completed_by_period = Array.from(periodMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([p, count]) => ({ period: p, count }));

    const overdue_by_unit = scopedUnits.map((u) => ({
      unit_code: u.unit_code,
      unit_name: u.unit_name,
      count: overdueWorks.filter((w) => w.unit_id === u.unit_id).length,
    }));

    const checklist_compliance_by_unit = scopedUnits.map((u) => {
      const uSubs = subs.filter((s) => s.unit_id === u.unit_id);
      let c = 0;
      let nc = 0;
      for (const s of uSubs) {
        c += parseInt(s.compliant_count || '0', 10) || 0;
        nc += parseInt(s.non_compliant_count || '0', 10) || 0;
      }
      return {
        unit_code: u.unit_code,
        unit_name: u.unit_name,
        compliance_pct: c + nc > 0 ? Math.round((c / (c + nc)) * 1000) / 10 : null,
        submissions: uSubs.length,
      };
    });

    const woCatMap = new Map<string, number>();
    for (const o of orders) {
      const cat = o.issue_category || 'Lainnya';
      woCatMap.set(cat, (woCatMap.get(cat) ?? 0) + 1);
    }
    const work_orders_by_category = Array.from(woCatMap.entries()).map(([category, count]) => ({
      category,
      count,
    }));

    const notifications = buildNotifications({
      ctx,
      assignments: allWorks,
      members: allMembers,
      workOrders: allOrders,
      submissions: allSubs,
      verifications: allVers,
    });

    return {
      role: ctx.role!,
      generated_at: new Date().toISOString(),
      kpis: {
        total_assignments: activeWorks.length,
        not_started,
        in_progress,
        pending,
        awaiting_verification,
        completed,
        overdue: overdueWorks.length,
        completion_pct,
        total_work_orders: orders.length,
        open_work_orders: orders.filter((o) => !['Verified', 'Closed'].includes(o.status)).length,
        total_work_logs: logs.length,
        avg_checklist_compliance_pct,
      },
      charts: {
        by_status,
        by_unit,
        completed_by_period,
        overdue_by_unit,
        checklist_compliance_by_unit,
        work_orders_by_category,
      },
      overdue_works: overdueWorks.sort((a, b) => a.due_date.localeCompare(b.due_date)),
      notifications,
    };
  }

  router.get('/work-monitoring/dashboard', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      res.json(await buildMonitoringPayload(req));
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat dashboard monitoring pekerjaan.');
    }
  });

  router.get('/work-monitoring/summary', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const payload = await buildMonitoringPayload(req);
      res.json({ kpis: payload.kpis, charts: payload.charts });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat ringkasan monitoring.');
    }
  });

  router.get('/work-monitoring/overdue', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const payload = await buildMonitoringPayload(req);
      res.json({ overdue_works: payload.overdue_works });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat daftar pekerjaan melewati tenggat.');
    }
  });

  router.get('/work-monitoring/units', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const payload = await buildMonitoringPayload(req);
      res.json({ units: payload.charts.by_unit });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat ringkasan unit.');
    }
  });

  router.get('/work-monitoring/notifications', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'WORK_ASSIGNMENTS',
        'WORK_ASSIGNMENT_MEMBERS',
        'WORK_ORDERS',
        'CHECKLIST_SUBMISSIONS',
        'WORK_VERIFICATIONS',
      ]);
      const notifications = buildNotifications({
        ctx,
        assignments: (data['WORK_ASSIGNMENTS'] ?? []) as unknown as WorkAssignmentRecord[],
        members: (data['WORK_ASSIGNMENT_MEMBERS'] ??
          []) as unknown as WorkAssignmentMemberRecord[],
        workOrders: (data['WORK_ORDERS'] ?? []) as unknown as WorkOrderRecord[],
        submissions: (data['CHECKLIST_SUBMISSIONS'] ??
          []) as unknown as ChecklistSubmissionRecord[],
        verifications: (data['WORK_VERIFICATIONS'] ??
          []) as unknown as WorkVerificationRecord[],
      });
      res.json({ notifications });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat notifikasi operasional.');
    }
  });
}

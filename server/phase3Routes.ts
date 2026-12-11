import type { Request, Response, Router } from 'express';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  ALLOWED_UPLOAD_MIME_TYPES,
  DOCUMENT_CATEGORIES,
  MAX_UPLOAD_SIZE_BYTES,
  WORKSHEET_SCHEMAS,
  type BusinessProcessRecord,
  type DocumentApprovalRecord,
  type DocumentRecord,
  type DocumentRevisionRecord,
  type DocumentSettingRecord,
  type JobDescriptionRecord,
  type PositionRecord,
  type RoleCode,
  type SopDocumentRecord,
  type SopStepRecord,
  type UnitDriveSubfolder,
  type UnitRecord,
  type UserRecord,
  type WorkInstructionRecord,
  type WorkInstructionStepRecord,
} from '../shared/schema.ts';
import type { VerifiedGoogleIdentity } from './security.ts';
import {
  appendSheetRows,
  batchGetSheets,
  downloadDriveFile,
  ensureDriveStructure,
  ensureUnitSubfolder,
  generateNextId,
  moveDriveFileToFolder,
  readSheetObjects,
  replaceRowsByField,
  updateSheetRowById,
  uploadFileToDrive,
  writeAuditLog,
} from './sheetsClient.ts';

export interface Phase3AuthContext {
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

function getAuthCtx(req: Request): Phase3AuthContext {
  return (req as Request & { authCtx?: Phase3AuthContext }).authCtx!;
}

function isCrossUnitRole(role: RoleCode | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'GA_MANAGER';
}

function canEditUnitDraft(ctx: Phase3AuthContext, unitId: string): boolean {
  if (isCrossUnitRole(ctx.role)) return true;
  return Boolean(ctx.unitId && unitId === ctx.unitId);
}

function canUnitHeadOrManagerAct(ctx: Phase3AuthContext, unitId: string): boolean {
  if (isCrossUnitRole(ctx.role)) return true;
  return ctx.role === 'UNIT_HEAD' && Boolean(ctx.unitId && unitId === ctx.unitId);
}

function canApproveOrPublish(ctx: Phase3AuthContext): boolean {
  return ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
}

function bumpVersionString(currentVersion: string, mode: 'minor' | 'major' = 'minor'): string {
  const parts = String(currentVersion || '1.0')
    .trim()
    .split('.')
    .map((p) => parseInt(p, 10));
  const major = Number.isFinite(parts[0]) ? parts[0] : 1;
  const minor = Number.isFinite(parts[1]) ? parts[1] : 0;
  if (mode === 'major') {
    return `${major + 1}.0`;
  }
  return `${major}.${minor + 1}`;
}

function defaultReviewDate(baseDateIso?: string): string {
  const d = baseDateIso && /^\d{4}-\d{2}-\d{2}/.test(baseDateIso) ? new Date(baseDateIso) : new Date();
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    fallback.setFullYear(fallback.getFullYear() + 1);
    return fallback.toISOString().slice(0, 10);
  }
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

function categoryToDriveSubfolder(category: string): UnitDriveSubfolder {
  const norm = category.trim().toLowerCase();
  if (norm === 'sop') return 'SOP';
  if (norm === 'instruksi kerja' || norm === 'work instruction' || norm === 'ik') return 'WORK_INSTRUCTIONS';
  if (norm === 'formulir' || norm === 'form' || norm === 'forms' || norm === 'checklist') return 'FORMS';
  return 'SUPPORTING_DOCUMENTS';
}

function normalizeSop(row: Record<string, string>): SopDocumentRecord {
  const docNum = row.document_number || row.sop_code || row.sop_id || '';
  return {
    sop_id: row.sop_id || '',
    sop_code: row.sop_code || docNum,
    document_number: docNum,
    process_id: row.process_id || '',
    unit_id: row.unit_id || '',
    position_id: row.position_id || '',
    jd_id: row.jd_id || '',
    title: row.title || '',
    purpose: row.purpose || '',
    scope: row.scope || '',
    definitions: row.definitions || '',
    references: row.references || '',
    responsible_parties: row.responsible_parties || '',
    tools_documents: row.tools_documents || '',
    procedure_summary: row.procedure_summary || '',
    service_time_standard: row.service_time_standard || '',
    success_indicators: row.success_indicators || '',
    risk_control: row.risk_control || '',
    version: row.version || '1.0',
    created_date: row.created_date || (row.created_at ? row.created_at.slice(0, 10) : ''),
    effective_date: row.effective_date || '',
    review_date: row.review_date || '',
    drive_file_id: row.drive_file_id || '',
    drive_url: row.drive_url || '',
    status: row.status || 'Draft',
    reviewed_by: row.reviewed_by || '',
    reviewed_at: row.reviewed_at || '',
    approved_by: row.approved_by || '',
    approved_at: row.approved_at || '',
    published_by: row.published_by || '',
    published_at: row.published_at || '',
    review_notes: row.review_notes || '',
    created_at: row.created_at || '',
    created_by: row.created_by || '',
    updated_at: row.updated_at || '',
    updated_by: row.updated_by || '',
  };
}

function normalizeWorkInstruction(row: Record<string, string>): WorkInstructionRecord {
  return {
    wi_id: row.wi_id || '',
    ik_number: row.ik_number || row.wi_id || '',
    sop_id: row.sop_id || '',
    process_id: row.process_id || '',
    unit_id: row.unit_id || '',
    position_id: row.position_id || '',
    responsible_role: row.responsible_role || '',
    title: row.title || '',
    purpose: row.purpose || '',
    scope: row.scope || '',
    tools_materials: row.tools_materials || '',
    safety_warnings: row.safety_warnings || '',
    expected_result: row.expected_result || '',
    reference: row.reference || '',
    steps_summary: row.steps_summary || '',
    version: row.version || '1.0',
    effective_date: row.effective_date || '',
    review_date: row.review_date || '',
    drive_file_id: row.drive_file_id || '',
    drive_url: row.drive_url || '',
    status: row.status || 'Draft',
    reviewed_by: row.reviewed_by || '',
    reviewed_at: row.reviewed_at || '',
    approved_by: row.approved_by || '',
    approved_at: row.approved_at || '',
    published_by: row.published_by || '',
    published_at: row.published_at || '',
    review_notes: row.review_notes || '',
    created_at: row.created_at || '',
    created_by: row.created_by || '',
    updated_at: row.updated_at || '',
    updated_by: row.updated_by || '',
  };
}

function normalizeDocument(row: Record<string, string>): DocumentRecord {
  const category = row.category || row.doc_type || 'Dokumen Pendukung';
  return {
    doc_id: row.doc_id || '',
    document_number: row.document_number || row.doc_id || '',
    unit_id: row.unit_id || '',
    doc_type: row.doc_type || category,
    category,
    process_id: row.process_id || '',
    sop_id: row.sop_id || '',
    wi_id: row.wi_id || '',
    title: row.title || '',
    description: row.description || '',
    tags: row.tags || '',
    file_name: row.file_name || row.title || '',
    file_size: row.file_size || '0',
    drive_file_id: row.drive_file_id || '',
    drive_folder_id: row.drive_folder_id || '',
    drive_url: row.drive_url || '',
    mime_type: row.mime_type || '',
    version: row.version || '1.0',
    effective_date: row.effective_date || '',
    review_date: row.review_date || '',
    owner_user_id: row.owner_user_id || '',
    uploaded_by: row.uploaded_by || row.created_by || '',
    uploaded_at: row.uploaded_at || row.created_at || '',
    status: row.status || 'Aktif',
    created_at: row.created_at || '',
    created_by: row.created_by || '',
    updated_at: row.updated_at || '',
    updated_by: row.updated_by || '',
  };
}

function getSettingValue(
  settings: DocumentSettingRecord[],
  key: string,
  fallback: string
): string {
  return settings.find((s) => s.setting_key === key)?.setting_value || fallback;
}

function generateDocNumber(
  prefix: string,
  unitCode: string,
  existingNumbers: string[]
): string {
  const safePrefix = prefix.trim() || 'DOC-LAZ-GA';
  const safeUnit = (unitCode || 'GA').trim().toUpperCase();
  const base = `${safePrefix}-${safeUnit}-`;
  let maxSeq = 0;
  for (const num of existingNumbers) {
    if (num.startsWith(base)) {
      const tail = num.slice(base.length);
      const parsed = parseInt(tail, 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
    }
  }
  return `${base}${String(maxSeq + 1).padStart(3, '0')}`;
}

async function resolveUnitDriveFolder(
  accessToken: string,
  spreadsheetId: string,
  unitId: string,
  subfolderName: UnitDriveSubfolder
): Promise<string> {
  const units = await readSheetObjects<UnitRecord>(accessToken, spreadsheetId, 'UNITS', true);
  const unit = units.find((u) => u.unit_id === unitId);
  let unitFolderId = unit?.drive_folder_id?.trim() || '';

  if (!unitFolderId) {
    const struct = await ensureDriveStructure(accessToken);
    const matchedKey =
      unit?.unit_code === 'SEC'
        ? 'SECURITY'
        : unit?.unit_code === 'RES'
          ? 'RESOURCES'
          : unit?.unit_code === 'DRV'
            ? 'DRIVER_TRANSPORTATION'
            : unit?.unit_code === 'IT'
              ? 'IT'
              : unit?.unit_code === 'KLM'
                ? 'KANTIN_LAZMART'
                : unit?.unit_code === 'AJS'
                  ? 'ANTAR_JEMPUT'
                  : 'GENERAL_DOCUMENTS';
    unitFolderId = struct.folderMap[matchedKey] || struct.folderMap.GENERAL_DOCUMENTS || struct.rootFolderId;
    if (unit && unitFolderId && unit.drive_folder_id !== unitFolderId) {
      await updateSheetRowById(accessToken, spreadsheetId, 'UNITS', 'unit_id', unit.unit_id, {
        drive_folder_id: unitFolderId,
      }).catch(() => undefined);
    }
  }

  return ensureUnitSubfolder(accessToken, unitFolderId, subfolderName);
}

async function appendDocumentApproval(
  accessToken: string,
  spreadsheetId: string,
  params: {
    documentType: DocumentApprovalRecord['document_type'];
    documentId: string;
    documentNumber: string;
    unitId: string;
    version: string;
    action: string;
    fromStatus: string;
    toStatus: string;
    ctx: Phase3AuthContext;
    notes?: string;
  }
): Promise<void> {
  const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'DOCUMENT_APPROVALS')!;
  const existing = await readSheetObjects<DocumentApprovalRecord>(
    accessToken,
    spreadsheetId,
    'DOCUMENT_APPROVALS',
    false
  );
  const approval_id = generateNextId(
    'APR',
    existing.map((a) => a.approval_id)
  );
  const row: DocumentApprovalRecord = {
    approval_id,
    document_type: params.documentType,
    document_id: params.documentId,
    document_number: params.documentNumber,
    unit_id: params.unitId,
    version: params.version,
    action: params.action,
    from_status: params.fromStatus,
    to_status: params.toStatus,
    actor_user_id: params.ctx.userRecord!.user_id,
    actor_email: params.ctx.identity.email,
    actor_role: params.ctx.role!,
    notes: params.notes || '',
    timestamp: new Date().toISOString(),
  };
  await appendSheetRows(accessToken, spreadsheetId, 'DOCUMENT_APPROVALS', schema.headers, [
    row as unknown as Record<string, unknown>,
  ]);
}

function validateBase64Upload(
  fileName: string,
  mimeType: string,
  fileBase64: string,
  imagesOnly = false
): { buffer: Buffer; cleanName: string; resolvedMime: string } {
  const cleanName = String(fileName || '').trim();
  if (!cleanName) {
    throw new Error('Nama file wajib disertakan.');
  }
  const ext = cleanName.split('.').pop()?.toLowerCase() || '';
  const allowedExts = imagesOnly ? ['jpg', 'jpeg', 'png'] : [...ALLOWED_UPLOAD_EXTENSIONS];
  if (!allowedExts.includes(ext)) {
    throw new Error(
      imagesOnly
        ? 'Format gambar tidak didukung. Gunakan JPG atau PNG.'
        : 'Format file tidak didukung. Gunakan PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, JPG, atau PNG.'
    );
  }

  const normalizedMime = String(mimeType || '').trim().toLowerCase();
  const imageMimes = new Set(['image/jpeg', 'image/png']);
  if (imagesOnly) {
    if (!imageMimes.has(normalizedMime)) {
      throw new Error('MIME type gambar harus image/jpeg atau image/png.');
    }
  } else if (normalizedMime && !ALLOWED_UPLOAD_MIME_TYPES.has(normalizedMime)) {
    throw new Error(`Tipe file ${normalizedMime} tidak diizinkan.`);
  }

  const stripped = String(fileBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!stripped) {
    throw new Error('Konten file kosong.');
  }
  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.byteLength === 0) {
    throw new Error('File tidak dapat didekode.');
  }
  if (buffer.byteLength > MAX_UPLOAD_SIZE_BYTES) {
    throw new Error('Ukuran file melebihi batas maksimal 4 MB.');
  }

  return {
    buffer,
    cleanName,
    resolvedMime: normalizedMime || 'application/octet-stream',
  };
}

export function registerPhase3Routes(router: Router, mw: RouteMiddlewares): void {
  const { requireGoogleAuth, requireRegisteredUser, sendRouteError } = mw;

  // =========================================================
  // 1. SOP MANAGEMENT & SOP STEPS
  // =========================================================
  router.get('/sops', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'SOP_DOCUMENTS',
        'SOP_STEPS',
      ]);
      const allSops = (data['SOP_DOCUMENTS'] ?? []).map(normalizeSop);
      const allSteps = (data['SOP_STEPS'] ?? []) as unknown as SopStepRecord[];

      const scoped = isCrossUnitRole(ctx.role)
        ? allSops
        : allSops.filter((s) => s.unit_id === ctx.unitId);

      const stepCountMap: Record<string, number> = {};
      for (const st of allSteps) {
        if (st.status !== 'Nonaktif') {
          stepCountMap[st.sop_id] = (stepCountMap[st.sop_id] ?? 0) + 1;
        }
      }

      res.json({ sops: scoped, stepCounts: stepCountMap });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat daftar SOP.');
    }
  });

  router.get('/sops/:sopId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const sopId = req.params.sopId;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'SOP_DOCUMENTS',
        'SOP_STEPS',
        'WORK_INSTRUCTIONS',
        'UNITS',
        'BUSINESS_PROCESSES',
        'POSITIONS',
        'JOB_DESCRIPTIONS',
        'DOCUMENT_REVISIONS',
        'DOCUMENT_APPROVALS',
        'DOCUMENTS',
      ]);

      const sopRaw = (data['SOP_DOCUMENTS'] ?? []).find((r) => r.sop_id === sopId);
      if (!sopRaw) {
        res.status(404).json({ error: 'SOP tidak ditemukan.' });
        return;
      }
      const sop = normalizeSop(sopRaw);
      if (!isCrossUnitRole(ctx.role) && sop.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke SOP unit lain.' });
        return;
      }

      const steps = ((data['SOP_STEPS'] ?? []) as unknown as SopStepRecord[])
        .filter((st) => st.sop_id === sopId)
        .sort((a, b) => (parseInt(a.step_number, 10) || 0) - (parseInt(b.step_number, 10) || 0));
      const workInstructions = (data['WORK_INSTRUCTIONS'] ?? [])
        .map(normalizeWorkInstruction)
        .filter((w) => w.sop_id === sopId);
      const unit =
        ((data['UNITS'] ?? []) as unknown as UnitRecord[]).find((u) => u.unit_id === sop.unit_id) ??
        null;
      const process =
        ((data['BUSINESS_PROCESSES'] ?? []) as unknown as BusinessProcessRecord[]).find(
          (p) => p.process_id === sop.process_id
        ) ?? null;
      const position =
        ((data['POSITIONS'] ?? []) as unknown as PositionRecord[]).find(
          (p) => p.position_id === sop.position_id
        ) ?? null;
      const jobDescription =
        ((data['JOB_DESCRIPTIONS'] ?? []) as unknown as JobDescriptionRecord[]).find(
          (j) => j.jd_id === sop.jd_id
        ) ?? null;
      const revisions = ((data['DOCUMENT_REVISIONS'] ?? []) as unknown as DocumentRevisionRecord[])
        .filter((r) => r.document_type === 'SOP' && r.document_id === sopId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      const approvals = ((data['DOCUMENT_APPROVALS'] ?? []) as unknown as DocumentApprovalRecord[])
        .filter((a) => a.document_type === 'SOP' && a.document_id === sopId)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      const relatedDocuments = (data['DOCUMENTS'] ?? [])
        .map(normalizeDocument)
        .filter((d) => d.sop_id === sopId);

      res.json({
        sop,
        steps,
        workInstructions,
        unit,
        process,
        position,
        jobDescription,
        revisions,
        approvals,
        relatedDocuments,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat detail SOP.');
    }
  });

  router.post('/sops', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const title = String(req.body?.title ?? '').trim();
      const unit_id = String(req.body?.unit_id ?? ctx.unitId ?? '').trim();
      if (!title || !unit_id) {
        res.status(400).json({ error: 'Judul SOP dan Unit GA wajib diisi.' });
        return;
      }
      if (!canEditUnitDraft(ctx, unit_id)) {
        res.status(403).json({ error: 'Anda hanya dapat membuat SOP pada unit Anda sendiri.' });
        return;
      }

      const [existingSopsRaw, units, settings, existingSteps] = await Promise.all([
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', false),
        readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', true),
        readSheetObjects<DocumentSettingRecord>(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_SETTINGS', true),
        readSheetObjects<SopStepRecord>(ctx.accessToken, ctx.spreadsheetId!, 'SOP_STEPS', false),
      ]);
      const existingSops = existingSopsRaw.map(normalizeSop);
      const unit = units.find((u) => u.unit_id === unit_id);
      if (!unit) {
        res.status(404).json({ error: 'Unit kerja tidak ditemukan.' });
        return;
      }

      const sop_id = generateNextId(
        'SOP',
        existingSops.map((s) => s.sop_id)
      );
      const prefix = getSettingValue(settings, 'SOP_NUMBER_PREFIX', 'SOP-LAZ-GA');
      const requestedNum = String(req.body?.document_number ?? req.body?.sop_code ?? '').trim();
      const document_number =
        requestedNum && ctx.role === 'SUPER_ADMIN'
          ? requestedNum
          : requestedNum ||
            generateDocNumber(
              prefix,
              unit.unit_code,
              existingSops.map((s) => s.document_number || s.sop_code)
            );

      const now = new Date().toISOString();
      const todayIso = now.slice(0, 10);
      const effective_date = String(req.body?.effective_date ?? '').trim();
      const review_date = String(req.body?.review_date ?? '').trim() || defaultReviewDate(effective_date || todayIso);

      const newSop: SopDocumentRecord = {
        sop_id,
        sop_code: document_number,
        document_number,
        process_id: String(req.body?.process_id ?? '').trim(),
        unit_id,
        position_id: String(req.body?.position_id ?? '').trim(),
        jd_id: String(req.body?.jd_id ?? '').trim(),
        title,
        purpose: String(req.body?.purpose ?? '').trim(),
        scope: String(req.body?.scope ?? '').trim(),
        definitions: String(req.body?.definitions ?? '').trim(),
        references: String(req.body?.references ?? '').trim(),
        responsible_parties: String(req.body?.responsible_parties ?? '').trim(),
        tools_documents: String(req.body?.tools_documents ?? '').trim(),
        procedure_summary: String(req.body?.procedure_summary ?? '').trim(),
        service_time_standard: String(req.body?.service_time_standard ?? '').trim(),
        success_indicators: String(req.body?.success_indicators ?? '').trim(),
        risk_control: String(req.body?.risk_control ?? '').trim(),
        version: '1.0',
        created_date: String(req.body?.created_date ?? todayIso).trim() || todayIso,
        effective_date,
        review_date,
        drive_file_id: String(req.body?.drive_file_id ?? '').trim(),
        drive_url: String(req.body?.drive_url ?? '').trim(),
        status: 'Draft',
        reviewed_by: '',
        reviewed_at: '',
        approved_by: '',
        approved_at: '',
        published_by: '',
        published_at: '',
        review_notes: '',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const sopSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'SOP_DOCUMENTS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', sopSchema.headers, [
        newSop as unknown as Record<string, unknown>,
      ]);

      const inputSteps = Array.isArray(req.body?.steps) ? req.body.steps : [];
      if (inputSteps.length > 0) {
        const stepSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'SOP_STEPS')!;
        const stepIds = existingSteps.map((st) => st.step_id);
        const stepRows: SopStepRecord[] = inputSteps.map((st: Record<string, unknown>, idx: number) => {
          const step_id = generateNextId('SSTP', stepIds);
          stepIds.push(step_id);
          return {
            step_id,
            sop_id,
            step_number: String(idx + 1),
            activity: String(st.activity ?? '').trim(),
            responsible_role: String(st.responsible_role ?? '').trim(),
            description: String(st.description ?? '').trim(),
            document_used: String(st.document_used ?? '').trim(),
            output: String(st.output ?? '').trim(),
            time_standard: String(st.time_standard ?? '').trim(),
            status: 'Aktif',
            created_at: now,
            created_by: ctx.identity.email,
            updated_at: now,
            updated_by: ctx.identity.email,
          };
        });
        await appendSheetRows(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'SOP_STEPS',
          stepSchema.headers,
          stepRows as unknown as Record<string, unknown>[]
        );
      }

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'SOP',
        documentId: sop_id,
        documentNumber: document_number,
        unitId: unit_id,
        version: '1.0',
        action: 'CREATE_DRAFT',
        fromStatus: '-',
        toStatus: 'Draft',
        ctx,
        notes: 'Draft SOP dibuat',
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'CREATE_SOP',
        entityType: 'SOP',
        entityId: sop_id,
        unitId: unit_id,
        summary: `Membuat draft SOP ${document_number}: ${title}`,
      });

      res.status(201).json({ sop: newSop });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuat SOP baru.');
    }
  });

  router.put('/sops/:sopId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const sopId = req.params.sopId;
      const allRaw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', false);
      const existingRaw = allRaw.find((r) => r.sop_id === sopId);
      if (!existingRaw) {
        res.status(404).json({ error: 'SOP tidak ditemukan.' });
        return;
      }
      const existing = normalizeSop(existingRaw);

      if (!canEditUnitDraft(ctx, existing.unit_id)) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah SOP unit ini.' });
        return;
      }
      if (['Published', 'Archived', 'Obsolete'].includes(existing.status)) {
        res.status(400).json({
          error: `SOP berstatus ${existing.status} tidak dapat diedit langsung. Gunakan tombol Buat Revisi untuk membuat versi baru.`,
        });
        return;
      }
      if (ctx.role === 'STAFF' && !['Draft', 'Revision Required'].includes(existing.status)) {
        res.status(403).json({
          error: 'Staff hanya dapat mengedit SOP berstatus Draft atau Revision Required.',
        });
        return;
      }

      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        updated_by: ctx.identity.email,
      };
      const editableFields = [
        'title',
        'process_id',
        'position_id',
        'jd_id',
        'purpose',
        'scope',
        'definitions',
        'references',
        'responsible_parties',
        'tools_documents',
        'procedure_summary',
        'service_time_standard',
        'success_indicators',
        'risk_control',
        'effective_date',
        'review_date',
        'created_date',
      ] as const;

      for (const f of editableFields) {
        if (req.body?.[f] !== undefined) {
          patch[f] = String(req.body[f] ?? '').trim();
        }
      }
      if (ctx.role === 'SUPER_ADMIN' && req.body?.unit_id) {
        patch.unit_id = String(req.body.unit_id).trim();
      }
      if (ctx.role === 'SUPER_ADMIN' && req.body?.document_number) {
        const docNum = String(req.body.document_number).trim();
        patch.document_number = docNum;
        patch.sop_code = docNum;
      }

      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'SOP_DOCUMENTS',
        'sop_id',
        sopId,
        patch
      );
      const updated = normalizeSop(updatedRaw);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_SOP',
        entityType: 'SOP',
        entityId: sopId,
        unitId: updated.unit_id,
        summary: `Memperbarui konten SOP ${updated.document_number}: ${updated.title}`,
      });

      res.json({ sop: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui SOP.');
    }
  });

  router.put('/sops/:sopId/steps', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const sopId = req.params.sopId;
      const [allRaw, existingSteps] = await Promise.all([
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', false),
        readSheetObjects<SopStepRecord>(ctx.accessToken, ctx.spreadsheetId!, 'SOP_STEPS', false),
      ]);
      const sopRaw = allRaw.find((r) => r.sop_id === sopId);
      if (!sopRaw) {
        res.status(404).json({ error: 'SOP tidak ditemukan.' });
        return;
      }
      const sop = normalizeSop(sopRaw);

      if (!canEditUnitDraft(ctx, sop.unit_id)) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah langkah SOP unit ini.' });
        return;
      }
      if (['Published', 'Archived', 'Obsolete'].includes(sop.status)) {
        res.status(400).json({
          error: 'Langkah pada SOP yang sudah Published/Archived tidak dapat diubah tanpa membuat revisi baru.',
        });
        return;
      }
      if (ctx.role === 'STAFF' && !['Draft', 'Revision Required'].includes(sop.status)) {
        res.status(403).json({
          error: 'Staff hanya dapat mengubah langkah SOP berstatus Draft atau Revision Required.',
        });
        return;
      }

      const incoming = Array.isArray(req.body?.steps) ? req.body.steps : [];
      const now = new Date().toISOString();
      const usedIds = existingSteps.filter((st) => st.sop_id !== sopId).map((st) => st.step_id);

      const newRows: SopStepRecord[] = incoming.map((st: Record<string, unknown>, idx: number) => {
        const candidateId = typeof st.step_id === 'string' && st.step_id.trim() ? st.step_id.trim() : '';
        let step_id = candidateId;
        if (!step_id || usedIds.includes(step_id)) {
          step_id = generateNextId('SSTP', usedIds);
        }
        usedIds.push(step_id);
        return {
          step_id,
          sop_id: sopId,
          step_number: String(idx + 1),
          activity: String(st.activity ?? '').trim(),
          responsible_role: String(st.responsible_role ?? '').trim(),
          description: String(st.description ?? '').trim(),
          document_used: String(st.document_used ?? '').trim(),
          output: String(st.output ?? '').trim(),
          time_standard: String(st.time_standard ?? '').trim(),
          status: 'Aktif',
          created_at: String(st.created_at ?? now),
          created_by: String(st.created_by ?? ctx.identity.email),
          updated_at: now,
          updated_by: ctx.identity.email,
        };
      });

      await replaceRowsByField(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'SOP_STEPS',
        'sop_id',
        sopId,
        newRows as unknown as Record<string, unknown>[]
      );

      const summary = newRows
        .map((st) => `${st.step_number}. ${st.activity}`)
        .join('; ')
        .slice(0, 500);

      await updateSheetRowById(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', 'sop_id', sopId, {
        procedure_summary: summary,
        updated_at: now,
        updated_by: ctx.identity.email,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'SAVE_SOP_STEPS',
        entityType: 'SOP_STEP',
        entityId: sopId,
        unitId: sop.unit_id,
        summary: `Menyimpan ${newRows.length} langkah prosedur untuk SOP ${sop.document_number}`,
      });

      res.json({ steps: newRows });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan langkah prosedur SOP.');
    }
  });

  router.post('/sops/:sopId/submit', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const sopId = req.params.sopId;
      const [allRaw, steps] = await Promise.all([
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', false),
        readSheetObjects<SopStepRecord>(ctx.accessToken, ctx.spreadsheetId!, 'SOP_STEPS', false),
      ]);
      const sopRaw = allRaw.find((r) => r.sop_id === sopId);
      if (!sopRaw) {
        res.status(404).json({ error: 'SOP tidak ditemukan.' });
        return;
      }
      const sop = normalizeSop(sopRaw);

      if (!canEditUnitDraft(ctx, sop.unit_id)) {
        res.status(403).json({ error: 'Anda tidak dapat mengajukan SOP unit lain.' });
        return;
      }
      if (!['Draft', 'Revision Required'].includes(sop.status)) {
        res.status(400).json({ error: `SOP berstatus ${sop.status} tidak dapat diajukan review.` });
        return;
      }
      const sopSteps = steps.filter((s) => s.sop_id === sopId);
      if (sopSteps.length === 0 && !sop.procedure_summary.trim()) {
        res.status(400).json({ error: 'Tambahkan minimal 1 langkah prosedur sebelum mengajukan review.' });
        return;
      }

      const now = new Date().toISOString();
      const notes = String(req.body?.notes ?? '').trim();
      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'SOP_DOCUMENTS',
        'sop_id',
        sopId,
        {
          status: 'Submitted for Review',
          review_notes: notes || sop.review_notes,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );
      const updated = normalizeSop(updatedRaw);

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'SOP',
        documentId: sopId,
        documentNumber: updated.document_number,
        unitId: updated.unit_id,
        version: updated.version,
        action: 'SUBMIT_FOR_REVIEW',
        fromStatus: sop.status,
        toStatus: 'Submitted for Review',
        ctx,
        notes: notes || 'Diajukan untuk review Unit Head / GA Manager',
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'SUBMIT_SOP_REVIEW',
        entityType: 'SOP',
        entityId: sopId,
        unitId: updated.unit_id,
        summary: `Mengajukan review SOP ${updated.document_number} (v${updated.version})`,
      });

      res.json({ sop: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengajukan review SOP.');
    }
  });

  router.post('/sops/:sopId/review', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const sopId = req.params.sopId;
      const allRaw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', false);
      const sopRaw = allRaw.find((r) => r.sop_id === sopId);
      if (!sopRaw) {
        res.status(404).json({ error: 'SOP tidak ditemukan.' });
        return;
      }
      const sop = normalizeSop(sopRaw);

      if (!canUnitHeadOrManagerAct(ctx, sop.unit_id)) {
        res.status(403).json({
          error: 'Hanya Unit Head unit terkait, GA Manager, atau Super Admin yang dapat melakukan pemeriksaan SOP.',
        });
        return;
      }
      if (!['Submitted for Review', 'Under Review'].includes(sop.status)) {
        res.status(400).json({ error: `Status SOP saat ini (${sop.status}) belum siap direview.` });
        return;
      }

      const decision = String(req.body?.decision ?? 'UNDER_REVIEW').toUpperCase();
      const targetStatus =
        decision === 'REVISION_REQUIRED' ? 'Revision Required' : 'Under Review';
      const notes = String(req.body?.notes ?? '').trim();
      if (targetStatus === 'Revision Required' && !notes) {
        res.status(400).json({ error: 'Catatan revisi wajib diisi saat mengembalikan SOP.' });
        return;
      }

      const now = new Date().toISOString();
      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'SOP_DOCUMENTS',
        'sop_id',
        sopId,
        {
          status: targetStatus,
          reviewed_by: ctx.userRecord!.user_id,
          reviewed_at: now,
          review_notes: notes,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );
      const updated = normalizeSop(updatedRaw);

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'SOP',
        documentId: sopId,
        documentNumber: updated.document_number,
        unitId: updated.unit_id,
        version: updated.version,
        action: targetStatus === 'Revision Required' ? 'REQUEST_REVISION' : 'REVIEW_STARTED',
        fromStatus: sop.status,
        toStatus: targetStatus,
        ctx,
        notes: notes || 'Pemeriksaan awal oleh peninjau',
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: targetStatus === 'Revision Required' ? 'REQUEST_SOP_REVISION' : 'REVIEW_SOP',
        entityType: 'SOP',
        entityId: sopId,
        unitId: updated.unit_id,
        summary: `Review SOP ${updated.document_number} -> ${targetStatus}`,
      });

      res.json({ sop: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memproses review SOP.');
    }
  });

  router.post('/sops/:sopId/approve', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!canApproveOrPublish(ctx)) {
        res.status(403).json({
          error: 'Hanya GA Manager atau Super Admin yang berwenang menyetujui SOP.',
        });
        return;
      }

      const sopId = req.params.sopId;
      const allRaw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', false);
      const sopRaw = allRaw.find((r) => r.sop_id === sopId);
      if (!sopRaw) {
        res.status(404).json({ error: 'SOP tidak ditemukan.' });
        return;
      }
      const sop = normalizeSop(sopRaw);

      if (!['Submitted for Review', 'Under Review'].includes(sop.status)) {
        res.status(400).json({
          error: `Hanya SOP berstatus Submitted for Review atau Under Review yang dapat disetujui (saat ini: ${sop.status}).`,
        });
        return;
      }

      const now = new Date().toISOString();
      const notes = String(req.body?.notes ?? '').trim();
      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'SOP_DOCUMENTS',
        'sop_id',
        sopId,
        {
          status: 'Approved',
          approved_by: ctx.userRecord!.user_id,
          approved_at: now,
          reviewed_by: sop.reviewed_by || ctx.userRecord!.user_id,
          reviewed_at: sop.reviewed_at || now,
          review_notes: notes || sop.review_notes,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );
      const updated = normalizeSop(updatedRaw);

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'SOP',
        documentId: sopId,
        documentNumber: updated.document_number,
        unitId: updated.unit_id,
        version: updated.version,
        action: 'APPROVE',
        fromStatus: sop.status,
        toStatus: 'Approved',
        ctx,
        notes: notes || 'Disetujui oleh GA Manager',
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'APPROVE_SOP',
        entityType: 'SOP',
        entityId: sopId,
        unitId: updated.unit_id,
        summary: `Menyetujui SOP ${updated.document_number} (v${updated.version}) -> Approved`,
      });

      res.json({ sop: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyetujui SOP.');
    }
  });

  router.post('/sops/:sopId/publish', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!canApproveOrPublish(ctx)) {
        res.status(403).json({
          error: 'Hanya GA Manager atau Super Admin yang dapat menerbitkan SOP.',
        });
        return;
      }

      const sopId = req.params.sopId;
      const [allRaw, revisions] = await Promise.all([
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', false),
        readSheetObjects<DocumentRevisionRecord>(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_REVISIONS', false),
      ]);
      const sopRaw = allRaw.find((r) => r.sop_id === sopId);
      if (!sopRaw) {
        res.status(404).json({ error: 'SOP tidak ditemukan.' });
        return;
      }
      const sop = normalizeSop(sopRaw);

      if (sop.status !== 'Approved') {
        res.status(400).json({
          error: `SOP harus berstatus Approved sebelum diterbitkan (saat ini: ${sop.status}).`,
        });
        return;
      }

      const now = new Date().toISOString();
      const effective_date =
        String(req.body?.effective_date ?? '').trim() || sop.effective_date || now.slice(0, 10);
      const review_date =
        String(req.body?.review_date ?? '').trim() ||
        sop.review_date ||
        defaultReviewDate(effective_date);
      const notes = String(req.body?.notes ?? '').trim();

      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'SOP_DOCUMENTS',
        'sop_id',
        sopId,
        {
          status: 'Published',
          effective_date,
          review_date,
          published_by: ctx.userRecord!.user_id,
          published_at: now,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );
      const updated = normalizeSop(updatedRaw);

      // Update any pending revision or log published baseline
      const pendingRev = revisions.find(
        (r) =>
          r.document_type === 'SOP' &&
          r.document_id === sopId &&
          r.version === updated.version &&
          r.status !== 'Published'
      );
      if (pendingRev) {
        await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'DOCUMENT_REVISIONS',
          'revision_id',
          pendingRev.revision_id,
          {
            status: 'Published',
            published_by: ctx.userRecord!.user_id,
            published_at: now,
            updated_at: now,
          }
        );
      } else {
        const revSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'DOCUMENT_REVISIONS')!;
        const revision_id = generateNextId(
          'REV',
          revisions.map((r) => r.revision_id)
        );
        const revRow: DocumentRevisionRecord = {
          revision_id,
          document_type: 'SOP',
          document_id: sopId,
          document_number: updated.document_number,
          unit_id: updated.unit_id,
          version: updated.version,
          previous_version: '',
          change_summary: notes || `Penerbitan resmi SOP v${updated.version}`,
          reason: 'Penerbitan standar operasional resmi',
          drive_file_id: updated.drive_file_id,
          drive_url: updated.drive_url,
          status: 'Published',
          requested_by: updated.created_by,
          requested_at: updated.created_at,
          reviewed_by: updated.reviewed_by,
          reviewed_at: updated.reviewed_at,
          approved_by: updated.approved_by,
          approved_at: updated.approved_at,
          published_by: ctx.userRecord!.user_id,
          published_at: now,
          review_notes: notes,
          created_at: now,
          updated_at: now,
        };
        await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_REVISIONS', revSchema.headers, [
          revRow as unknown as Record<string, unknown>,
        ]);
      }

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'SOP',
        documentId: sopId,
        documentNumber: updated.document_number,
        unitId: updated.unit_id,
        version: updated.version,
        action: 'PUBLISH',
        fromStatus: sop.status,
        toStatus: 'Published',
        ctx,
        notes: notes || `Diterbitkan berlaku mulai ${effective_date}`,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'PUBLISH_SOP',
        entityType: 'SOP',
        entityId: sopId,
        unitId: updated.unit_id,
        summary: `Menerbitkan SOP ${updated.document_number} (v${updated.version}) berlaku ${effective_date}`,
      });

      res.json({ sop: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menerbitkan SOP.');
    }
  });

  router.post('/sops/:sopId/revise', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const sopId = req.params.sopId;
      const [allRaw, revisions] = await Promise.all([
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', false),
        readSheetObjects<DocumentRevisionRecord>(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_REVISIONS', false),
      ]);
      const sopRaw = allRaw.find((r) => r.sop_id === sopId);
      if (!sopRaw) {
        res.status(404).json({ error: 'SOP tidak ditemukan.' });
        return;
      }
      const sop = normalizeSop(sopRaw);

      if (!canUnitHeadOrManagerAct(ctx, sop.unit_id)) {
        res.status(403).json({
          error: 'Hanya Unit Head terkait, GA Manager, atau Super Admin yang dapat membuka revisi SOP.',
        });
        return;
      }
      if (!['Published', 'Approved'].includes(sop.status)) {
        res.status(400).json({ error: 'Hanya SOP berstatus Published/Approved yang perlu dibuatkan revisi baru.' });
        return;
      }

      const bumpMode = req.body?.bump_mode === 'major' ? 'major' : 'minor';
      const nextVersion = bumpVersionString(sop.version, bumpMode);
      const changeSummary = String(req.body?.change_summary ?? '').trim() || `Revisi ke versi ${nextVersion}`;
      const reason = String(req.body?.reason ?? '').trim() || 'Pembaruan prosedur berkala';
      const now = new Date().toISOString();

      const revSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'DOCUMENT_REVISIONS')!;
      const revision_id = generateNextId(
        'REV',
        revisions.map((r) => r.revision_id)
      );
      const revRow: DocumentRevisionRecord = {
        revision_id,
        document_type: 'SOP',
        document_id: sopId,
        document_number: sop.document_number,
        unit_id: sop.unit_id,
        version: nextVersion,
        previous_version: sop.version,
        change_summary: changeSummary,
        reason,
        drive_file_id: sop.drive_file_id,
        drive_url: sop.drive_url,
        status: 'Draft',
        requested_by: ctx.identity.email,
        requested_at: now,
        reviewed_by: '',
        reviewed_at: '',
        approved_by: '',
        approved_at: '',
        published_by: '',
        published_at: '',
        review_notes: '',
        created_at: now,
        updated_at: now,
      };
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_REVISIONS', revSchema.headers, [
        revRow as unknown as Record<string, unknown>,
      ]);

      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'SOP_DOCUMENTS',
        'sop_id',
        sopId,
        {
          version: nextVersion,
          status: 'Draft',
          reviewed_by: '',
          reviewed_at: '',
          approved_by: '',
          approved_at: '',
          published_by: '',
          published_at: '',
          review_notes: `Revisi v${nextVersion}: ${changeSummary}`,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );
      const updated = normalizeSop(updatedRaw);

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'SOP',
        documentId: sopId,
        documentNumber: updated.document_number,
        unitId: updated.unit_id,
        version: nextVersion,
        action: 'CREATE_REVISION',
        fromStatus: sop.status,
        toStatus: 'Draft',
        ctx,
        notes: `${changeSummary} (Alasan: ${reason})`,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'REVISE_SOP',
        entityType: 'SOP',
        entityId: sopId,
        unitId: updated.unit_id,
        summary: `Membuka revisi SOP ${updated.document_number} v${sop.version} -> v${nextVersion}`,
      });

      res.json({ sop: updated, revision: revRow });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuka revisi SOP.');
    }
  });

  router.post('/sops/:sopId/archive', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const sopId = req.params.sopId;
      const allRaw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'SOP_DOCUMENTS', false);
      const sopRaw = allRaw.find((r) => r.sop_id === sopId);
      if (!sopRaw) {
        res.status(404).json({ error: 'SOP tidak ditemukan.' });
        return;
      }
      const sop = normalizeSop(sopRaw);

      if (!canUnitHeadOrManagerAct(ctx, sop.unit_id)) {
        res.status(403).json({ error: 'Anda tidak berwenang mengarsipkan SOP ini.' });
        return;
      }

      const targetStatus = req.body?.status === 'Obsolete' ? 'Obsolete' : 'Archived';
      const notes = String(req.body?.notes ?? '').trim();
      const now = new Date().toISOString();

      if (sop.drive_file_id) {
        const archivedFolderId = await resolveUnitDriveFolder(
          ctx.accessToken,
          ctx.spreadsheetId!,
          sop.unit_id,
          'ARCHIVED'
        ).catch(() => '');
        if (archivedFolderId) {
          await moveDriveFileToFolder(ctx.accessToken, sop.drive_file_id, archivedFolderId).catch(() => undefined);
        }
      }

      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'SOP_DOCUMENTS',
        'sop_id',
        sopId,
        {
          status: targetStatus,
          review_notes: notes || sop.review_notes,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );
      const updated = normalizeSop(updatedRaw);

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'SOP',
        documentId: sopId,
        documentNumber: updated.document_number,
        unitId: updated.unit_id,
        version: updated.version,
        action: 'ARCHIVE',
        fromStatus: sop.status,
        toStatus: targetStatus,
        ctx,
        notes: notes || `SOP ditandai ${targetStatus}`,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'ARCHIVE_SOP',
        entityType: 'SOP',
        entityId: sopId,
        unitId: updated.unit_id,
        summary: `Mengarsipkan SOP ${updated.document_number} (${targetStatus})`,
      });

      res.json({ sop: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengarsipkan SOP.');
    }
  });

  router.get('/sops/:sopId/revisions', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const sopId = req.params.sopId;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'SOP_DOCUMENTS',
        'DOCUMENT_REVISIONS',
        'DOCUMENT_APPROVALS',
      ]);
      const sopRaw = (data['SOP_DOCUMENTS'] ?? []).find((r) => r.sop_id === sopId);
      if (!sopRaw) {
        res.status(404).json({ error: 'SOP tidak ditemukan.' });
        return;
      }
      const sop = normalizeSop(sopRaw);
      if (!isCrossUnitRole(ctx.role) && sop.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }

      const revisions = ((data['DOCUMENT_REVISIONS'] ?? []) as unknown as DocumentRevisionRecord[])
        .filter((r) => r.document_type === 'SOP' && r.document_id === sopId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      const approvals = ((data['DOCUMENT_APPROVALS'] ?? []) as unknown as DocumentApprovalRecord[])
        .filter((a) => a.document_type === 'SOP' && a.document_id === sopId)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

      res.json({ revisions, approvals });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat riwayat revisi SOP.');
    }
  });

  // =========================================================
  // 2. WORK INSTRUCTIONS (INSTRUKSI KERJA) & STEPS
  // =========================================================
  router.get('/work-instructions', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'WORK_INSTRUCTIONS',
        'WORK_INSTRUCTION_STEPS',
      ]);
      const allWis = (data['WORK_INSTRUCTIONS'] ?? []).map(normalizeWorkInstruction);
      const allSteps = (data['WORK_INSTRUCTION_STEPS'] ?? []) as unknown as WorkInstructionStepRecord[];

      const scoped = isCrossUnitRole(ctx.role)
        ? allWis
        : allWis.filter((w) => w.unit_id === ctx.unitId);

      const stepCounts: Record<string, number> = {};
      for (const st of allSteps) {
        if (st.status !== 'Nonaktif') {
          stepCounts[st.wi_id] = (stepCounts[st.wi_id] ?? 0) + 1;
        }
      }

      res.json({ workInstructions: scoped, stepCounts });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat daftar Instruksi Kerja.');
    }
  });

  router.get('/work-instructions/steps/:stepId/image', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const stepId = req.params.stepId;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'WORK_INSTRUCTION_STEPS',
        'WORK_INSTRUCTIONS',
      ]);
      const step = ((data['WORK_INSTRUCTION_STEPS'] ?? []) as unknown as WorkInstructionStepRecord[]).find(
        (s) => s.step_id === stepId
      );
      if (!step || !step.image_drive_file_id) {
        res.status(404).json({ error: 'Gambar langkah kerja tidak ditemukan.' });
        return;
      }
      const wiRaw = (data['WORK_INSTRUCTIONS'] ?? []).find((w) => w.wi_id === step.wi_id);
      const wi = wiRaw ? normalizeWorkInstruction(wiRaw) : null;
      if (wi && !isCrossUnitRole(ctx.role) && wi.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Akses gambar ditolak.' });
        return;
      }

      const file = await downloadDriveFile(ctx.accessToken, step.image_drive_file_id);
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(file.buffer);
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat gambar langkah Instruksi Kerja.');
    }
  });

  router.get('/work-instructions/:wiId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const wiId = req.params.wiId;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'WORK_INSTRUCTIONS',
        'WORK_INSTRUCTION_STEPS',
        'SOP_DOCUMENTS',
        'BUSINESS_PROCESSES',
        'UNITS',
        'POSITIONS',
        'DOCUMENT_REVISIONS',
        'DOCUMENT_APPROVALS',
      ]);
      const wiRaw = (data['WORK_INSTRUCTIONS'] ?? []).find((r) => r.wi_id === wiId);
      if (!wiRaw) {
        res.status(404).json({ error: 'Instruksi Kerja tidak ditemukan.' });
        return;
      }
      const workInstruction = normalizeWorkInstruction(wiRaw);
      if (!isCrossUnitRole(ctx.role) && workInstruction.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke Instruksi Kerja unit lain.' });
        return;
      }

      const steps = ((data['WORK_INSTRUCTION_STEPS'] ?? []) as unknown as WorkInstructionStepRecord[])
        .filter((s) => s.wi_id === wiId)
        .sort((a, b) => (parseInt(a.step_number, 10) || 0) - (parseInt(b.step_number, 10) || 0));
      const sopRaw = (data['SOP_DOCUMENTS'] ?? []).find((s) => s.sop_id === workInstruction.sop_id);
      const sop = sopRaw ? normalizeSop(sopRaw) : null;
      const process =
        ((data['BUSINESS_PROCESSES'] ?? []) as unknown as BusinessProcessRecord[]).find(
          (p) => p.process_id === (workInstruction.process_id || sop?.process_id || '')
        ) ?? null;
      const unit =
        ((data['UNITS'] ?? []) as unknown as UnitRecord[]).find(
          (u) => u.unit_id === workInstruction.unit_id
        ) ?? null;
      const position =
        ((data['POSITIONS'] ?? []) as unknown as PositionRecord[]).find(
          (p) => p.position_id === workInstruction.position_id
        ) ?? null;
      const revisions = ((data['DOCUMENT_REVISIONS'] ?? []) as unknown as DocumentRevisionRecord[])
        .filter((r) => r.document_type === 'WORK_INSTRUCTION' && r.document_id === wiId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      const approvals = ((data['DOCUMENT_APPROVALS'] ?? []) as unknown as DocumentApprovalRecord[])
        .filter((a) => a.document_type === 'WORK_INSTRUCTION' && a.document_id === wiId)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

      res.json({ workInstruction, steps, sop, process, unit, position, revisions, approvals });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat detail Instruksi Kerja.');
    }
  });

  router.post('/work-instructions', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const title = String(req.body?.title ?? '').trim();
      const unit_id = String(req.body?.unit_id ?? ctx.unitId ?? '').trim();
      if (!title || !unit_id) {
        res.status(400).json({ error: 'Judul Instruksi Kerja dan Unit GA wajib diisi.' });
        return;
      }
      if (!canEditUnitDraft(ctx, unit_id)) {
        res.status(403).json({ error: 'Anda hanya dapat membuat Instruksi Kerja pada unit sendiri.' });
        return;
      }

      const [existingWisRaw, units, settings, existingSteps] = await Promise.all([
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'WORK_INSTRUCTIONS', false),
        readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', true),
        readSheetObjects<DocumentSettingRecord>(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_SETTINGS', true),
        readSheetObjects<WorkInstructionStepRecord>(ctx.accessToken, ctx.spreadsheetId!, 'WORK_INSTRUCTION_STEPS', false),
      ]);
      const existingWis = existingWisRaw.map(normalizeWorkInstruction);
      const unit = units.find((u) => u.unit_id === unit_id);
      if (!unit) {
        res.status(404).json({ error: 'Unit tidak ditemukan.' });
        return;
      }

      const wi_id = generateNextId(
        'IK',
        existingWis.map((w) => w.wi_id)
      );
      const prefix = getSettingValue(settings, 'IK_NUMBER_PREFIX', 'IK-LAZ-GA');
      const reqNum = String(req.body?.ik_number ?? '').trim();
      const ik_number =
        reqNum && ctx.role === 'SUPER_ADMIN'
          ? reqNum
          : reqNum || generateDocNumber(prefix, unit.unit_code, existingWis.map((w) => w.ik_number));

      const now = new Date().toISOString();
      const effective_date = String(req.body?.effective_date ?? '').trim();
      const review_date =
        String(req.body?.review_date ?? '').trim() || defaultReviewDate(effective_date || now.slice(0, 10));

      const newWi: WorkInstructionRecord = {
        wi_id,
        ik_number,
        sop_id: String(req.body?.sop_id ?? '').trim(),
        process_id: String(req.body?.process_id ?? '').trim(),
        unit_id,
        position_id: String(req.body?.position_id ?? '').trim(),
        responsible_role: String(req.body?.responsible_role ?? '').trim(),
        title,
        purpose: String(req.body?.purpose ?? '').trim(),
        scope: String(req.body?.scope ?? '').trim(),
        tools_materials: String(req.body?.tools_materials ?? '').trim(),
        safety_warnings: String(req.body?.safety_warnings ?? '').trim(),
        expected_result: String(req.body?.expected_result ?? '').trim(),
        reference: String(req.body?.reference ?? '').trim(),
        steps_summary: String(req.body?.steps_summary ?? '').trim(),
        version: '1.0',
        effective_date,
        review_date,
        drive_file_id: '',
        drive_url: '',
        status: 'Draft',
        reviewed_by: '',
        reviewed_at: '',
        approved_by: '',
        approved_at: '',
        published_by: '',
        published_at: '',
        review_notes: '',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'WORK_INSTRUCTIONS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'WORK_INSTRUCTIONS', schema.headers, [
        newWi as unknown as Record<string, unknown>,
      ]);

      const inputSteps = Array.isArray(req.body?.steps) ? req.body.steps : [];
      if (inputSteps.length > 0) {
        const stepSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'WORK_INSTRUCTION_STEPS')!;
        const usedIds = existingSteps.map((s) => s.step_id);
        const stepRows: WorkInstructionStepRecord[] = inputSteps.map((st: Record<string, unknown>, idx: number) => {
          const step_id = generateNextId('IKS', usedIds);
          usedIds.push(step_id);
          return {
            step_id,
            wi_id,
            step_number: String(idx + 1),
            title: String(st.title ?? '').trim(),
            instruction: String(st.instruction ?? '').trim(),
            warning_note: String(st.warning_note ?? '').trim(),
            standard_time: String(st.standard_time ?? '').trim(),
            image_drive_file_id: String(st.image_drive_file_id ?? '').trim(),
            image_drive_url: String(st.image_drive_url ?? '').trim(),
            expected_output: String(st.expected_output ?? '').trim(),
            status: 'Aktif',
            created_at: now,
            created_by: ctx.identity.email,
            updated_at: now,
            updated_by: ctx.identity.email,
          };
        });
        await appendSheetRows(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_INSTRUCTION_STEPS',
          stepSchema.headers,
          stepRows as unknown as Record<string, unknown>[]
        );
      }

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'WORK_INSTRUCTION',
        documentId: wi_id,
        documentNumber: ik_number,
        unitId: unit_id,
        version: '1.0',
        action: 'CREATE_DRAFT',
        fromStatus: '-',
        toStatus: 'Draft',
        ctx,
        notes: 'Draft Instruksi Kerja dibuat',
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'CREATE_WORK_INSTRUCTION',
        entityType: 'WORK_INSTRUCTION',
        entityId: wi_id,
        unitId: unit_id,
        summary: `Membuat draft Instruksi Kerja ${ik_number}: ${title}`,
      });

      res.status(201).json({ workInstruction: newWi });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuat Instruksi Kerja.');
    }
  });

  router.put('/work-instructions/:wiId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const wiId = req.params.wiId;
      const allRaw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'WORK_INSTRUCTIONS', false);
      const wiRaw = allRaw.find((r) => r.wi_id === wiId);
      if (!wiRaw) {
        res.status(404).json({ error: 'Instruksi Kerja tidak ditemukan.' });
        return;
      }
      const wi = normalizeWorkInstruction(wiRaw);

      if (!canEditUnitDraft(ctx, wi.unit_id)) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah Instruksi Kerja unit ini.' });
        return;
      }
      if (['Published', 'Archived', 'Obsolete'].includes(wi.status)) {
        res.status(400).json({
          error: `Instruksi Kerja berstatus ${wi.status} tidak dapat diedit langsung. Buat revisi baru.`,
        });
        return;
      }
      if (ctx.role === 'STAFF' && !['Draft', 'Revision Required'].includes(wi.status)) {
        res.status(403).json({ error: 'Staff hanya dapat mengedit IK berstatus Draft/Revision Required.' });
        return;
      }

      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        updated_by: ctx.identity.email,
      };
      const editable = [
        'title',
        'sop_id',
        'process_id',
        'position_id',
        'responsible_role',
        'purpose',
        'scope',
        'tools_materials',
        'safety_warnings',
        'expected_result',
        'reference',
        'steps_summary',
        'effective_date',
        'review_date',
      ] as const;
      for (const f of editable) {
        if (req.body?.[f] !== undefined) patch[f] = String(req.body[f] ?? '').trim();
      }
      if (ctx.role === 'SUPER_ADMIN' && req.body?.ik_number) {
        patch.ik_number = String(req.body.ik_number).trim();
      }

      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_INSTRUCTIONS',
        'wi_id',
        wiId,
        patch
      );
      const updated = normalizeWorkInstruction(updatedRaw);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_WORK_INSTRUCTION',
        entityType: 'WORK_INSTRUCTION',
        entityId: wiId,
        unitId: updated.unit_id,
        summary: `Memperbarui Instruksi Kerja ${updated.ik_number}: ${updated.title}`,
      });

      res.json({ workInstruction: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui Instruksi Kerja.');
    }
  });

  router.put('/work-instructions/:wiId/steps', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const wiId = req.params.wiId;
      const [allRaw, existingSteps] = await Promise.all([
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'WORK_INSTRUCTIONS', false),
        readSheetObjects<WorkInstructionStepRecord>(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'WORK_INSTRUCTION_STEPS',
          false
        ),
      ]);
      const wiRaw = allRaw.find((r) => r.wi_id === wiId);
      if (!wiRaw) {
        res.status(404).json({ error: 'Instruksi Kerja tidak ditemukan.' });
        return;
      }
      const wi = normalizeWorkInstruction(wiRaw);

      if (!canEditUnitDraft(ctx, wi.unit_id)) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah langkah IK unit ini.' });
        return;
      }
      if (['Published', 'Archived', 'Obsolete'].includes(wi.status)) {
        res.status(400).json({ error: 'Langkah IK yang sudah terbit tidak dapat diubah tanpa revisi.' });
        return;
      }
      if (ctx.role === 'STAFF' && !['Draft', 'Revision Required'].includes(wi.status)) {
        res.status(403).json({ error: 'Staff hanya dapat mengubah langkah IK berstatus Draft/Revision Required.' });
        return;
      }

      const incoming = Array.isArray(req.body?.steps) ? req.body.steps : [];
      const now = new Date().toISOString();
      const usedIds = existingSteps.filter((st) => st.wi_id !== wiId).map((st) => st.step_id);
      let wiDriveFolderId = '';

      const newRows: WorkInstructionStepRecord[] = [];
      for (let idx = 0; idx < incoming.length; idx++) {
        const st = incoming[idx] as Record<string, unknown>;
        const candidateId = typeof st.step_id === 'string' && st.step_id.trim() ? st.step_id.trim() : '';
        let step_id = candidateId;
        if (!step_id || usedIds.includes(step_id)) {
          step_id = generateNextId('IKS', usedIds);
        }
        usedIds.push(step_id);

        let image_drive_file_id = String(st.image_drive_file_id ?? '').trim();
        let image_drive_url = String(st.image_drive_url ?? '').trim();

        if (typeof st.image_base64 === 'string' && st.image_base64.trim()) {
          const parsedImg = validateBase64Upload(
            String(st.image_file_name ?? `${wi.ik_number}_step_${idx + 1}.png`),
            String(st.image_mime_type ?? 'image/png'),
            st.image_base64,
            true
          );
          if (!wiDriveFolderId) {
            wiDriveFolderId = await resolveUnitDriveFolder(
              ctx.accessToken,
              ctx.spreadsheetId!,
              wi.unit_id,
              'WORK_INSTRUCTIONS'
            );
          }
          const uploaded = await uploadFileToDrive(ctx.accessToken, {
            fileName: `${wi.ik_number}_Langkah_${idx + 1}_${parsedImg.cleanName}`,
            mimeType: parsedImg.resolvedMime,
            buffer: parsedImg.buffer,
            parentFolderId: wiDriveFolderId,
            description: `Ilustrasi Langkah ${idx + 1} - ${wi.ik_number}`,
          });
          image_drive_file_id = uploaded.id;
          image_drive_url = uploaded.webViewLink;
        }

        newRows.push({
          step_id,
          wi_id: wiId,
          step_number: String(idx + 1),
          title: String(st.title ?? '').trim(),
          instruction: String(st.instruction ?? '').trim(),
          warning_note: String(st.warning_note ?? '').trim(),
          standard_time: String(st.standard_time ?? '').trim(),
          image_drive_file_id,
          image_drive_url,
          expected_output: String(st.expected_output ?? '').trim(),
          status: 'Aktif',
          created_at: String(st.created_at ?? now),
          created_by: String(st.created_by ?? ctx.identity.email),
          updated_at: now,
          updated_by: ctx.identity.email,
        });
      }

      await replaceRowsByField(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_INSTRUCTION_STEPS',
        'wi_id',
        wiId,
        newRows as unknown as Record<string, unknown>[]
      );

      const summary = newRows
        .map((st) => `${st.step_number}. ${st.title || st.instruction.slice(0, 60)}`)
        .join('; ')
        .slice(0, 500);

      await updateSheetRowById(ctx.accessToken, ctx.spreadsheetId!, 'WORK_INSTRUCTIONS', 'wi_id', wiId, {
        steps_summary: summary,
        updated_at: now,
        updated_by: ctx.identity.email,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'SAVE_WORK_INSTRUCTION_STEPS',
        entityType: 'WORK_INSTRUCTION_STEP',
        entityId: wiId,
        unitId: wi.unit_id,
        summary: `Menyimpan ${newRows.length} langkah teknis untuk IK ${wi.ik_number}`,
      });

      res.json({ steps: newRows });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan langkah Instruksi Kerja.');
    }
  });

  router.post('/work-instructions/:wiId/:action', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const wiId = req.params.wiId;
      const action = req.params.action;
      if (!['submit', 'review', 'approve', 'publish', 'revise', 'archive'].includes(action)) {
        res.status(404).json({ error: 'Aksi workflow tidak dikenal.' });
        return;
      }

      const [allRaw, revisions] = await Promise.all([
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'WORK_INSTRUCTIONS', false),
        readSheetObjects<DocumentRevisionRecord>(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_REVISIONS', false),
      ]);
      const wiRaw = allRaw.find((r) => r.wi_id === wiId);
      if (!wiRaw) {
        res.status(404).json({ error: 'Instruksi Kerja tidak ditemukan.' });
        return;
      }
      const wi = normalizeWorkInstruction(wiRaw);
      const now = new Date().toISOString();
      const notes = String(req.body?.notes ?? '').trim();

      let patch: Record<string, unknown> = { updated_at: now, updated_by: ctx.identity.email };
      let approvalAction = action.toUpperCase();

      if (action === 'submit') {
        if (!canEditUnitDraft(ctx, wi.unit_id)) {
          res.status(403).json({ error: 'Anda tidak dapat mengajukan IK unit lain.' });
          return;
        }
        if (!['Draft', 'Revision Required'].includes(wi.status)) {
          res.status(400).json({ error: `IK berstatus ${wi.status} tidak dapat diajukan.` });
          return;
        }
        patch.status = 'Submitted for Review';
        patch.review_notes = notes || wi.review_notes;
        approvalAction = 'SUBMIT_FOR_REVIEW';
      } else if (action === 'review') {
        if (!canUnitHeadOrManagerAct(ctx, wi.unit_id)) {
          res.status(403).json({ error: 'Hanya Unit Head/GA Manager yang dapat meninjau IK.' });
          return;
        }
        const decision = String(req.body?.decision ?? 'UNDER_REVIEW').toUpperCase();
        const nextStatus = decision === 'REVISION_REQUIRED' ? 'Revision Required' : 'Under Review';
        if (nextStatus === 'Revision Required' && !notes) {
          res.status(400).json({ error: 'Catatan revisi wajib diisi.' });
          return;
        }
        patch.status = nextStatus;
        patch.reviewed_by = ctx.userRecord!.user_id;
        patch.reviewed_at = now;
        patch.review_notes = notes;
        approvalAction = nextStatus === 'Revision Required' ? 'REQUEST_REVISION' : 'REVIEW_STARTED';
      } else if (action === 'approve') {
        if (!canApproveOrPublish(ctx)) {
          res.status(403).json({ error: 'Hanya GA Manager atau Super Admin yang dapat menyetujui IK.' });
          return;
        }
        if (!['Submitted for Review', 'Under Review'].includes(wi.status)) {
          res.status(400).json({ error: `Status IK saat ini (${wi.status}) belum siap disetujui.` });
          return;
        }
        patch.status = 'Approved';
        patch.approved_by = ctx.userRecord!.user_id;
        patch.approved_at = now;
        patch.reviewed_by = wi.reviewed_by || ctx.userRecord!.user_id;
        patch.reviewed_at = wi.reviewed_at || now;
        patch.review_notes = notes || wi.review_notes;
        approvalAction = 'APPROVE';
      } else if (action === 'publish') {
        if (!canApproveOrPublish(ctx)) {
          res.status(403).json({ error: 'Hanya GA Manager atau Super Admin yang dapat menerbitkan IK.' });
          return;
        }
        if (wi.status !== 'Approved') {
          res.status(400).json({ error: 'IK harus disetujui (Approved) terlebih dahulu sebelum diterbitkan.' });
          return;
        }
        const eff = String(req.body?.effective_date ?? '').trim() || wi.effective_date || now.slice(0, 10);
        const revDate = String(req.body?.review_date ?? '').trim() || wi.review_date || defaultReviewDate(eff);
        patch.status = 'Published';
        patch.effective_date = eff;
        patch.review_date = revDate;
        patch.published_by = ctx.userRecord!.user_id;
        patch.published_at = now;
        approvalAction = 'PUBLISH';
      } else if (action === 'revise') {
        if (!canUnitHeadOrManagerAct(ctx, wi.unit_id)) {
          res.status(403).json({ error: 'Anda tidak berwenang membuka revisi IK.' });
          return;
        }
        const nextVer = bumpVersionString(wi.version, req.body?.bump_mode === 'major' ? 'major' : 'minor');
        const changeSummary = String(req.body?.change_summary ?? '').trim() || `Revisi IK v${nextVer}`;
        const reason = String(req.body?.reason ?? '').trim() || 'Pembaruan instruksi kerja';
        const revSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'DOCUMENT_REVISIONS')!;
        const revision_id = generateNextId('REV', revisions.map((r) => r.revision_id));
        const revRow: DocumentRevisionRecord = {
          revision_id,
          document_type: 'WORK_INSTRUCTION',
          document_id: wiId,
          document_number: wi.ik_number,
          unit_id: wi.unit_id,
          version: nextVer,
          previous_version: wi.version,
          change_summary: changeSummary,
          reason,
          drive_file_id: wi.drive_file_id,
          drive_url: wi.drive_url,
          status: 'Draft',
          requested_by: ctx.identity.email,
          requested_at: now,
          reviewed_by: '',
          reviewed_at: '',
          approved_by: '',
          approved_at: '',
          published_by: '',
          published_at: '',
          review_notes: '',
          created_at: now,
          updated_at: now,
        };
        await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_REVISIONS', revSchema.headers, [
          revRow as unknown as Record<string, unknown>,
        ]);
        patch.version = nextVer;
        patch.status = 'Draft';
        patch.reviewed_by = '';
        patch.reviewed_at = '';
        patch.approved_by = '';
        patch.approved_at = '';
        patch.published_by = '';
        patch.published_at = '';
        patch.review_notes = `Revisi v${nextVer}: ${changeSummary}`;
        approvalAction = 'CREATE_REVISION';
      } else if (action === 'archive') {
        if (!canUnitHeadOrManagerAct(ctx, wi.unit_id)) {
          res.status(403).json({ error: 'Anda tidak berwenang mengarsipkan IK.' });
          return;
        }
        patch.status = req.body?.status === 'Obsolete' ? 'Obsolete' : 'Archived';
        approvalAction = 'ARCHIVE';
      }

      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'WORK_INSTRUCTIONS',
        'wi_id',
        wiId,
        patch
      );
      const updated = normalizeWorkInstruction(updatedRaw);

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'WORK_INSTRUCTION',
        documentId: wiId,
        documentNumber: updated.ik_number,
        unitId: updated.unit_id,
        version: updated.version,
        action: approvalAction,
        fromStatus: wi.status,
        toStatus: updated.status,
        ctx,
        notes: notes || `Perubahan status ke ${updated.status}`,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: `WI_${approvalAction}`,
        entityType: 'WORK_INSTRUCTION',
        entityId: wiId,
        unitId: updated.unit_id,
        summary: `IK ${updated.ik_number} -> ${updated.status} (v${updated.version})`,
      });

      res.json({ workInstruction: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui status Instruksi Kerja.');
    }
  });

  // =========================================================
  // 3. DOCUMENT CENTER (GOOGLE DRIVE FILE REPOSITORY)
  // =========================================================
  router.get('/documents/categories', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const settings = await readSheetObjects<DocumentSettingRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'DOCUMENT_SETTINGS',
        true
      );
      const rawCats = getSettingValue(
        settings,
        'ACTIVE_DOCUMENT_CATEGORIES',
        JSON.stringify([...DOCUMENT_CATEGORIES])
      );
      let categories: string[] = [...DOCUMENT_CATEGORIES];
      try {
        const parsed = JSON.parse(rawCats);
        if (Array.isArray(parsed) && parsed.length > 0) {
          categories = parsed.map((c) => String(c));
        }
      } catch {
        categories = [...DOCUMENT_CATEGORIES];
      }
      res.json({ categories, settings });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat kategori dokumen.');
    }
  });

  router.get('/documents', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'DOCUMENTS',
        'DOCUMENT_SETTINGS',
      ]);
      const allDocs = (data['DOCUMENTS'] ?? []).map(normalizeDocument);
      const settings = (data['DOCUMENT_SETTINGS'] ?? []) as unknown as DocumentSettingRecord[];

      const scoped = isCrossUnitRole(ctx.role)
        ? allDocs
        : allDocs.filter((d) => d.unit_id === ctx.unitId);

      res.json({ documents: scoped, settings });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat Document Center.');
    }
  });

  router.get('/documents/:docId/download', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const docId = req.params.docId;
      const allRaw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENTS', false);
      const docRaw = allRaw.find((r) => r.doc_id === docId);
      if (!docRaw) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      const doc = normalizeDocument(docRaw);
      if (!isCrossUnitRole(ctx.role) && doc.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengunduh dokumen unit lain.' });
        return;
      }
      if (!doc.drive_file_id) {
        res.status(404).json({ error: 'File fisik Google Drive belum terhubung pada dokumen ini.' });
        return;
      }

      const file = await downloadDriveFile(ctx.accessToken, doc.drive_file_id);
      const mode = req.query.mode === 'preview' ? 'inline' : 'attachment';
      const safeDownloadName = doc.file_name || file.fileName;

      res.setHeader('Content-Type', doc.mime_type || file.mimeType);
      res.setHeader(
        'Content-Disposition',
        `${mode}; filename="${safeDownloadName.replace(/"/g, '')}"`
      );
      res.send(file.buffer);
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengunduh file dari Google Drive.');
    }
  });

  router.get('/documents/:docId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const docId = req.params.docId;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'DOCUMENTS',
        'DOCUMENT_REVISIONS',
        'DOCUMENT_APPROVALS',
      ]);
      const docRaw = (data['DOCUMENTS'] ?? []).find((r) => r.doc_id === docId);
      if (!docRaw) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      const document = normalizeDocument(docRaw);
      if (!isCrossUnitRole(ctx.role) && document.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke dokumen unit lain.' });
        return;
      }
      const revisions = ((data['DOCUMENT_REVISIONS'] ?? []) as unknown as DocumentRevisionRecord[])
        .filter((r) => r.document_type === 'DOCUMENT' && r.document_id === docId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      const approvals = ((data['DOCUMENT_APPROVALS'] ?? []) as unknown as DocumentApprovalRecord[])
        .filter((a) => a.document_type === 'DOCUMENT' && a.document_id === docId)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

      res.json({ document, revisions, approvals });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat detail dokumen.');
    }
  });

  router.post('/documents/upload', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const title = String(req.body?.title ?? '').trim();
      const unit_id = String(req.body?.unit_id ?? ctx.unitId ?? '').trim();
      const category = String(req.body?.category ?? 'Dokumen Pendukung').trim();
      const file_name = String(req.body?.file_name ?? '').trim();
      const mime_type = String(req.body?.mime_type ?? '').trim();
      const file_base64 = String(req.body?.file_base64 ?? '').trim();

      if (!title || !unit_id || !file_name || !file_base64) {
        res.status(400).json({ error: 'Judul, Unit GA, dan file wajib dilengkapi.' });
        return;
      }
      if (!canUnitHeadOrManagerAct(ctx, unit_id)) {
        res.status(403).json({
          error: 'Hanya Unit Head unit terkait, GA Manager, atau Super Admin yang dapat mengunggah dokumen ke Document Center.',
        });
        return;
      }

      const validated = validateBase64Upload(file_name, mime_type, file_base64, false);
      const [existingDocsRaw, units, settings, existingRevisions] = await Promise.all([
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENTS', false),
        readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', true),
        readSheetObjects<DocumentSettingRecord>(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_SETTINGS', true),
        readSheetObjects<DocumentRevisionRecord>(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_REVISIONS', false),
      ]);
      const existingDocs = existingDocsRaw.map(normalizeDocument);
      const unit = units.find((u) => u.unit_id === unit_id);
      if (!unit) {
        res.status(404).json({ error: 'Unit kerja tidak ditemukan.' });
        return;
      }

      const subfolder = categoryToDriveSubfolder(category);
      const driveFolderId = await resolveUnitDriveFolder(
        ctx.accessToken,
        ctx.spreadsheetId!,
        unit_id,
        subfolder
      );

      const doc_id = generateNextId(
        'DOC',
        existingDocs.map((d) => d.doc_id)
      );
      const prefix = getSettingValue(settings, 'DOC_NUMBER_PREFIX', 'DOC-LAZ-GA');
      const reqNum = String(req.body?.document_number ?? '').trim();
      const document_number =
        reqNum ||
        generateDocNumber(prefix, unit.unit_code, existingDocs.map((d) => d.document_number));

      const uploaded = await uploadFileToDrive(ctx.accessToken, {
        fileName: `${document_number}_v1.0_${validated.cleanName}`,
        mimeType: validated.resolvedMime,
        buffer: validated.buffer,
        parentFolderId: driveFolderId,
        description: `${category} - ${title} (${unit.unit_name})`,
      });

      const now = new Date().toISOString();
      const effective_date = String(req.body?.effective_date ?? now.slice(0, 10)).trim();
      const review_date = String(req.body?.review_date ?? '').trim() || defaultReviewDate(effective_date);

      const newDoc: DocumentRecord = {
        doc_id,
        document_number,
        unit_id,
        doc_type: category,
        category,
        process_id: String(req.body?.process_id ?? '').trim(),
        sop_id: String(req.body?.sop_id ?? '').trim(),
        wi_id: String(req.body?.wi_id ?? '').trim(),
        title,
        description: String(req.body?.description ?? '').trim(),
        tags: String(req.body?.tags ?? '').trim(),
        file_name: validated.cleanName,
        file_size: String(validated.buffer.byteLength),
        drive_file_id: uploaded.id,
        drive_folder_id: driveFolderId,
        drive_url: uploaded.webViewLink,
        mime_type: uploaded.mimeType,
        version: '1.0',
        effective_date,
        review_date,
        owner_user_id: ctx.userRecord!.user_id,
        uploaded_by: ctx.identity.email,
        uploaded_at: now,
        status: 'Aktif',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const docSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'DOCUMENTS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENTS', docSchema.headers, [
        newDoc as unknown as Record<string, unknown>,
      ]);

      const revSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'DOCUMENT_REVISIONS')!;
      const revision_id = generateNextId(
        'REV',
        existingRevisions.map((r) => r.revision_id)
      );
      const revRow: DocumentRevisionRecord = {
        revision_id,
        document_type: 'DOCUMENT',
        document_id: doc_id,
        document_number,
        unit_id,
        version: '1.0',
        previous_version: '',
        change_summary: `Unggah dokumen awal (${validated.cleanName})`,
        reason: 'Registrasi dokumen Document Center',
        drive_file_id: uploaded.id,
        drive_url: uploaded.webViewLink,
        status: 'Published',
        requested_by: ctx.identity.email,
        requested_at: now,
        reviewed_by: ctx.userRecord!.user_id,
        reviewed_at: now,
        approved_by: ctx.userRecord!.user_id,
        approved_at: now,
        published_by: ctx.userRecord!.user_id,
        published_at: now,
        review_notes: '',
        created_at: now,
        updated_at: now,
      };
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_REVISIONS', revSchema.headers, [
        revRow as unknown as Record<string, unknown>,
      ]);

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'DOCUMENT',
        documentId: doc_id,
        documentNumber: document_number,
        unitId: unit_id,
        version: '1.0',
        action: 'UPLOAD',
        fromStatus: '-',
        toStatus: 'Aktif',
        ctx,
        notes: `Upload file ${validated.cleanName} ke folder Drive ${unit.unit_code}/${subfolder}`,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPLOAD_DOCUMENT',
        entityType: 'DOCUMENT',
        entityId: doc_id,
        unitId: unit_id,
        summary: `Mengunggah dokumen ${document_number} (${validated.cleanName}) ke Google Drive`,
      });

      res.status(201).json({ document: newDoc });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengunggah dokumen ke Google Drive.');
    }
  });

  router.put('/documents/:docId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const docId = req.params.docId;
      const allRaw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENTS', false);
      const docRaw = allRaw.find((r) => r.doc_id === docId);
      if (!docRaw) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      const doc = normalizeDocument(docRaw);
      if (!canUnitHeadOrManagerAct(ctx, doc.unit_id)) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah metadata dokumen ini.' });
        return;
      }

      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        updated_by: ctx.identity.email,
      };
      const editable = [
        'title',
        'category',
        'process_id',
        'sop_id',
        'wi_id',
        'description',
        'tags',
        'effective_date',
        'review_date',
      ] as const;
      for (const f of editable) {
        if (req.body?.[f] !== undefined) patch[f] = String(req.body[f] ?? '').trim();
      }
      if (patch.category) patch.doc_type = patch.category;
      if (ctx.role === 'SUPER_ADMIN' && req.body?.document_number) {
        patch.document_number = String(req.body.document_number).trim();
      }

      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'DOCUMENTS',
        'doc_id',
        docId,
        patch
      );
      const updated = normalizeDocument(updatedRaw);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_DOCUMENT_METADATA',
        entityType: 'DOCUMENT',
        entityId: docId,
        unitId: updated.unit_id,
        summary: `Memperbarui metadata dokumen ${updated.document_number}: ${updated.title}`,
      });

      res.json({ document: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui metadata dokumen.');
    }
  });

  router.post('/documents/:docId/revise', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const docId = req.params.docId;
      const [allRaw, units, existingRevisions] = await Promise.all([
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENTS', false),
        readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', true),
        readSheetObjects<DocumentRevisionRecord>(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_REVISIONS', false),
      ]);
      const docRaw = allRaw.find((r) => r.doc_id === docId);
      if (!docRaw) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      const doc = normalizeDocument(docRaw);
      if (!canUnitHeadOrManagerAct(ctx, doc.unit_id)) {
        res.status(403).json({ error: 'Anda tidak memiliki izin merevisi dokumen ini.' });
        return;
      }

      const file_name = String(req.body?.file_name ?? '').trim();
      const mime_type = String(req.body?.mime_type ?? '').trim();
      const file_base64 = String(req.body?.file_base64 ?? '').trim();
      if (!file_name || !file_base64) {
        res.status(400).json({ error: 'File revisi baru wajib dipilih.' });
        return;
      }

      const validated = validateBase64Upload(file_name, mime_type, file_base64, false);
      const nextVersion = bumpVersionString(doc.version, req.body?.bump_mode === 'major' ? 'major' : 'minor');
      const changeSummary = String(req.body?.change_summary ?? '').trim() || `Pembaruan file ke v${nextVersion}`;
      const reason = String(req.body?.reason ?? '').trim() || 'Revisi dokumen';

      const subfolder = categoryToDriveSubfolder(doc.category);
      const driveFolderId = await resolveUnitDriveFolder(
        ctx.accessToken,
        ctx.spreadsheetId!,
        doc.unit_id,
        subfolder
      );
      const unit = units.find((u) => u.unit_id === doc.unit_id);

      const uploaded = await uploadFileToDrive(ctx.accessToken, {
        fileName: `${doc.document_number}_v${nextVersion}_${validated.cleanName}`,
        mimeType: validated.resolvedMime,
        buffer: validated.buffer,
        parentFolderId: driveFolderId,
        description: `Revisi v${nextVersion} - ${doc.title} (${unit?.unit_name || doc.unit_id})`,
      });

      const now = new Date().toISOString();
      const revSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'DOCUMENT_REVISIONS')!;
      const revision_id = generateNextId('REV', existingRevisions.map((r) => r.revision_id));
      const revRow: DocumentRevisionRecord = {
        revision_id,
        document_type: 'DOCUMENT',
        document_id: docId,
        document_number: doc.document_number,
        unit_id: doc.unit_id,
        version: nextVersion,
        previous_version: doc.version,
        change_summary: changeSummary,
        reason,
        drive_file_id: uploaded.id,
        drive_url: uploaded.webViewLink,
        status: 'Published',
        requested_by: ctx.identity.email,
        requested_at: now,
        reviewed_by: ctx.userRecord!.user_id,
        reviewed_at: now,
        approved_by: ctx.userRecord!.user_id,
        approved_at: now,
        published_by: ctx.userRecord!.user_id,
        published_at: now,
        review_notes: '',
        created_at: now,
        updated_at: now,
      };
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_REVISIONS', revSchema.headers, [
        revRow as unknown as Record<string, unknown>,
      ]);

      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'DOCUMENTS',
        'doc_id',
        docId,
        {
          version: nextVersion,
          file_name: validated.cleanName,
          file_size: String(validated.buffer.byteLength),
          drive_file_id: uploaded.id,
          drive_folder_id: driveFolderId,
          drive_url: uploaded.webViewLink,
          mime_type: uploaded.mimeType,
          uploaded_by: ctx.identity.email,
          uploaded_at: now,
          status: 'Aktif',
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );
      const updated = normalizeDocument(updatedRaw);

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'DOCUMENT',
        documentId: docId,
        documentNumber: doc.document_number,
        unitId: doc.unit_id,
        version: nextVersion,
        action: 'REVISE_UPLOAD',
        fromStatus: doc.version,
        toStatus: nextVersion,
        ctx,
        notes: `${changeSummary} (${validated.cleanName})`,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'REVISE_DOCUMENT',
        entityType: 'DOCUMENT',
        entityId: docId,
        unitId: doc.unit_id,
        summary: `Mengunggah revisi dokumen ${doc.document_number} v${doc.version} -> v${nextVersion}`,
      });

      res.json({ document: updated, revision: revRow });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengunggah revisi dokumen.');
    }
  });

  router.post('/documents/:docId/archive', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const docId = req.params.docId;
      const allRaw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENTS', false);
      const docRaw = allRaw.find((r) => r.doc_id === docId);
      if (!docRaw) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      const doc = normalizeDocument(docRaw);
      if (!canUnitHeadOrManagerAct(ctx, doc.unit_id)) {
        res.status(403).json({ error: 'Anda tidak berwenang mengarsipkan dokumen ini.' });
        return;
      }

      let archivedFolderId = doc.drive_folder_id;
      if (doc.drive_file_id) {
        const target = await resolveUnitDriveFolder(
          ctx.accessToken,
          ctx.spreadsheetId!,
          doc.unit_id,
          'ARCHIVED'
        ).catch(() => '');
        if (target) {
          await moveDriveFileToFolder(ctx.accessToken, doc.drive_file_id, target).catch(() => undefined);
          archivedFolderId = target;
        }
      }

      const now = new Date().toISOString();
      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'DOCUMENTS',
        'doc_id',
        docId,
        {
          status: 'Archived',
          drive_folder_id: archivedFolderId,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );
      const updated = normalizeDocument(updatedRaw);

      await appendDocumentApproval(ctx.accessToken, ctx.spreadsheetId!, {
        documentType: 'DOCUMENT',
        documentId: docId,
        documentNumber: updated.document_number,
        unitId: updated.unit_id,
        version: updated.version,
        action: 'ARCHIVE',
        fromStatus: doc.status,
        toStatus: 'Archived',
        ctx,
        notes: 'Dokumen dipindahkan ke arsip',
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'ARCHIVE_DOCUMENT',
        entityType: 'DOCUMENT',
        entityId: docId,
        unitId: updated.unit_id,
        summary: `Mengarsipkan dokumen ${updated.document_number}: ${updated.title}`,
      });

      res.json({ document: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengarsipkan dokumen.');
    }
  });

  // =========================================================
  // 4. DOCUMENT CONTROL, REVISIONS & ADMIN SETTINGS
  // =========================================================
  router.get('/document-control/overview', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'SOP_DOCUMENTS',
        'WORK_INSTRUCTIONS',
        'DOCUMENTS',
        'DOCUMENT_REVISIONS',
        'DOCUMENT_APPROVALS',
        'DOCUMENT_SETTINGS',
      ]);

      const scopeFilter = <T extends { unit_id: string }>(arr: T[]) =>
        isCrossUnitRole(ctx.role) ? arr : arr.filter((i) => i.unit_id === ctx.unitId);

      const sops = scopeFilter((data['SOP_DOCUMENTS'] ?? []).map(normalizeSop));
      const wis = scopeFilter((data['WORK_INSTRUCTIONS'] ?? []).map(normalizeWorkInstruction));
      const docs = scopeFilter((data['DOCUMENTS'] ?? []).map(normalizeDocument));
      const revisions = scopeFilter(
        (data['DOCUMENT_REVISIONS'] ?? []) as unknown as DocumentRevisionRecord[]
      ).sort((a, b) => b.created_at.localeCompare(a.created_at));
      const approvals = scopeFilter(
        (data['DOCUMENT_APPROVALS'] ?? []) as unknown as DocumentApprovalRecord[]
      ).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      const settings = (data['DOCUMENT_SETTINGS'] ?? []) as unknown as DocumentSettingRecord[];

      const reminderDays = parseInt(getSettingValue(settings, 'REVIEW_REMINDER_DAYS', '30'), 10) || 30;
      const todayMs = new Date(new Date().toISOString().slice(0, 10)).getTime();
      const soonMs = todayMs + reminderDays * 86_400_000;

      const dueForReview: Array<{
        document_type: string;
        document_id: string;
        document_number: string;
        title: string;
        unit_id: string;
        version: string;
        status: string;
        review_date: string;
        days_remaining: number;
      }> = [];
      const overdueReview: typeof dueForReview = [];

      const inspectReviewDate = (item: {
        type: string;
        id: string;
        number: string;
        title: string;
        unit_id: string;
        version: string;
        status: string;
        review_date: string;
      }) => {
        if (!item.review_date || ['Archived', 'Obsolete'].includes(item.status)) return;
        const rMs = new Date(item.review_date.slice(0, 10)).getTime();
        if (Number.isNaN(rMs)) return;
        const days = Math.ceil((rMs - todayMs) / 86_400_000);
        const entry = {
          document_type: item.type,
          document_id: item.id,
          document_number: item.number,
          title: item.title,
          unit_id: item.unit_id,
          version: item.version,
          status: item.status,
          review_date: item.review_date.slice(0, 10),
          days_remaining: days,
        };
        if (rMs < todayMs) {
          overdueReview.push(entry);
        } else if (rMs <= soonMs) {
          dueForReview.push(entry);
        }
      };

      sops.forEach((s) =>
        inspectReviewDate({
          type: 'SOP',
          id: s.sop_id,
          number: s.document_number,
          title: s.title,
          unit_id: s.unit_id,
          version: s.version,
          status: s.status,
          review_date: s.review_date,
        })
      );
      wis.forEach((w) =>
        inspectReviewDate({
          type: 'WORK_INSTRUCTION',
          id: w.wi_id,
          number: w.ik_number,
          title: w.title,
          unit_id: w.unit_id,
          version: w.version,
          status: w.status,
          review_date: w.review_date,
        })
      );
      docs.forEach((d) =>
        inspectReviewDate({
          type: 'DOCUMENT',
          id: d.doc_id,
          number: d.document_number,
          title: d.title,
          unit_id: d.unit_id,
          version: d.version,
          status: d.status,
          review_date: d.review_date,
        })
      );

      const pendingStatuses = new Set(['Submitted for Review', 'Under Review', 'Approved']);
      const pendingApprovals = [
        ...sops
          .filter((s) => pendingStatuses.has(s.status))
          .map((s) => ({
            document_type: 'SOP' as const,
            document_id: s.sop_id,
            document_number: s.document_number,
            title: s.title,
            unit_id: s.unit_id,
            version: s.version,
            status: s.status,
            updated_at: s.updated_at,
          })),
        ...wis
          .filter((w) => pendingStatuses.has(w.status))
          .map((w) => ({
            document_type: 'WORK_INSTRUCTION' as const,
            document_id: w.wi_id,
            document_number: w.ik_number,
            title: w.title,
            unit_id: w.unit_id,
            version: w.version,
            status: w.status,
            updated_at: w.updated_at,
          })),
      ];

      const revisionRequired = [
        ...sops
          .filter((s) => s.status === 'Revision Required')
          .map((s) => ({
            document_type: 'SOP' as const,
            document_id: s.sop_id,
            document_number: s.document_number,
            title: s.title,
            unit_id: s.unit_id,
            version: s.version,
            review_notes: s.review_notes,
            updated_at: s.updated_at,
          })),
        ...wis
          .filter((w) => w.status === 'Revision Required')
          .map((w) => ({
            document_type: 'WORK_INSTRUCTION' as const,
            document_id: w.wi_id,
            document_number: w.ik_number,
            title: w.title,
            unit_id: w.unit_id,
            version: w.version,
            review_notes: w.review_notes,
            updated_at: w.updated_at,
          })),
      ];

      res.json({
        pendingApprovals,
        revisionRequired,
        dueForReview: dueForReview.sort((a, b) => a.days_remaining - b.days_remaining),
        overdueReview: overdueReview.sort((a, b) => a.days_remaining - b.days_remaining),
        revisions,
        approvals: approvals.slice(0, 100),
        settings,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat ringkasan Document Control.');
    }
  });

  router.put('/document-control/settings', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (ctx.role !== 'SUPER_ADMIN') {
        res.status(403).json({
          error: 'Hanya Super Admin yang dapat mengelola pengaturan kategori & penomoran dokumen.',
        });
        return;
      }

      const updates = Array.isArray(req.body?.settings) ? req.body.settings : [];
      const now = new Date().toISOString();
      const existing = await readSheetObjects<DocumentSettingRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'DOCUMENT_SETTINGS',
        false
      );
      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'DOCUMENT_SETTINGS')!;
      const usedIds = existing.map((e) => e.setting_id);

      for (const item of updates) {
        const key = String(item?.setting_key ?? '').trim();
        const val = String(item?.setting_value ?? '').trim();
        if (!key) continue;
        const found = existing.find((e) => e.setting_key === key);
        if (found) {
          await updateSheetRowById(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'DOCUMENT_SETTINGS',
            'setting_id',
            found.setting_id,
            {
              setting_value: val,
              updated_at: now,
              updated_by: ctx.identity.email,
            }
          );
        } else {
          const setting_id = generateNextId('SET', usedIds);
          usedIds.push(setting_id);
          await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'DOCUMENT_SETTINGS', schema.headers, [
            {
              setting_id,
              setting_key: key,
              setting_value: val,
              description: String(item?.description ?? ''),
              updated_at: now,
              updated_by: ctx.identity.email,
            },
          ]);
        }
      }

      const fresh = await readSheetObjects<DocumentSettingRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'DOCUMENT_SETTINGS',
        false
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_DOCUMENT_SETTINGS',
        entityType: 'CONFIG',
        entityId: 'DOCUMENT_SETTINGS',
        summary: 'Memperbarui konfigurasi penomoran & kategori dokumen',
      });

      res.json({ settings: fresh });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan konfigurasi dokumen.');
    }
  });
}

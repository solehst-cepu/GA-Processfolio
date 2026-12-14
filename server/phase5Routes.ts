import type { Request, Response, Router } from 'express';
import {
  ALLOWED_EVIDENCE_EXTENSIONS,
  ALLOWED_EVIDENCE_MIME_TYPES,
  KPI_CATEGORIES,
  KPI_DATA_SOURCES,
  KPI_MEASUREMENT_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  WORKSHEET_SCHEMAS,
  type ChecklistSubmissionRecord,
  type EvidenceRecord,
  type JobDescriptionRecord,
  type KpiAssignmentRecord,
  type KpiIndicatorRecord,
  type KpiPackageSummaryPayload,
  type KpiRealizationRecord,
  type KpiReviewRecord,
  type KpiScoringConfigRecord,
  type KpiTemplateRecord,
  type PerformanceSummaryRecord,
  type PositionRecord,
  type RoleCode,
  type UnitPerformanceDashboardPayload,
  type UnitRecord,
  type UserRecord,
  type WorkAssignmentMemberRecord,
  type WorkAssignmentRecord,
  type WorkLogRecord,
  type WorkOrderRecord,
  type WorkVerificationRecord,
} from '../shared/schema.ts';
import {
  calculatePhase4AutoRealization,
  computeKpiAchievement,
  computePackagePerformance,
  determineStatusBand,
  getPeriodMode,
  matchesPeriod,
  round2,
} from './kpiEngine.ts';
import type { VerifiedGoogleIdentity } from './security.ts';
import {
  appendSheetRows,
  batchGetSheets,
  generateNextId,
  readSheetObjects,
  replaceRowsByField,
  resolveWorkEvidenceFolder,
  updateSheetRowById,
  uploadFileToDrive,
  writeAuditLog,
} from './sheetsClient.ts';

interface Phase5AuthContext {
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

function getAuthCtx(req: Request): Phase5AuthContext {
  return (req as Request & { authCtx?: Phase5AuthContext }).authCtx!;
}

function isCrossUnitRole(role: RoleCode | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'GA_MANAGER';
}

function isManagerOrAdmin(role: RoleCode | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'GA_MANAGER';
}

function canManageUnitScope(ctx: Phase5AuthContext, unitId: string): boolean {
  if (isManagerOrAdmin(ctx.role)) return true;
  return ctx.role === 'UNIT_HEAD' && Boolean(ctx.unitId && ctx.unitId === unitId);
}

function normalizeIndicator(row: Record<string, string>): KpiIndicatorRecord {
  return {
    kpi_id: row.kpi_id || '',
    kpi_code: row.kpi_code || row.kpi_id || '',
    indicator_name: row.indicator_name || '',
    kpi_description: row.kpi_description || row.definition || '',
    definition: row.definition || row.kpi_description || '',
    category: row.category || 'Operational Performance',
    measurement_unit: row.measurement_unit || row.unit_measure || '%',
    unit_measure: row.unit_measure || row.measurement_unit || '%',
    measurement_type: row.measurement_type || 'Percentage',
    formula: row.formula || row.measurement_method || '',
    data_source: row.data_source || 'Manual Input',
    direction: row.direction || 'Higher is Better',
    target_value: row.target_value || '100',
    weight_pct: row.weight_pct || '0',
    frequency: row.frequency || 'Bulanan',
    measurement_method: row.measurement_method || row.formula || '',
    unit_id: row.unit_id || '',
    position_id: row.position_id || '',
    jd_id: row.jd_id || '',
    process_id: row.process_id || '',
    sop_id: row.sop_id || '',
    pic_user_id: row.pic_user_id || '',
    max_cap_pct: row.max_cap_pct || '100',
    rating_scale_max: row.rating_scale_max || '5',
    zero_actual_policy: row.zero_actual_policy || 'na',
    status: row.status || 'Aktif',
    created_at: row.created_at || '',
    created_by: row.created_by || '',
    updated_at: row.updated_at || '',
    updated_by: row.updated_by || '',
  };
}

function normalizeRealization(row: Record<string, string>): KpiRealizationRecord {
  const period = row.period || row.period_month || '';
  const ach = row.achievement_percentage || row.achievement_pct || '';
  const score = row.kpi_score || row.achievement_pct || '';
  const vStatus = row.verification_status || row.status || 'Draft';
  return {
    realization_id: row.realization_id || '',
    kpi_assignment_id: row.kpi_assignment_id || '',
    kpi_id: row.kpi_id || '',
    unit_id: row.unit_id || '',
    user_id: row.user_id || '',
    period,
    period_month: row.period_month || period,
    target_snapshot: row.target_snapshot || '',
    actual_value: row.actual_value || '',
    achievement_percentage: ach,
    achievement_pct: row.achievement_pct || score,
    kpi_score: score,
    weighted_score: row.weighted_score || '0',
    evidence_reference: row.evidence_reference || '',
    evidence_id: row.evidence_id || '',
    data_source: row.data_source || 'Manual Input',
    notes: row.notes || '',
    submitted_by: row.submitted_by || row.created_by || '',
    submitted_at: row.submitted_at || '',
    verification_status: vStatus,
    status: row.status || vStatus,
    verified_by: row.verified_by || '',
    verified_at: row.verified_at || '',
    is_na: row.is_na || (String(score).toUpperCase() === 'N/A' ? 'true' : 'false'),
    excluded_reason: row.excluded_reason || '',
    calculation_snapshot_json: row.calculation_snapshot_json || '',
    is_test_data: row.is_test_data || 'false',
    created_at: row.created_at || '',
    created_by: row.created_by || '',
    updated_at: row.updated_at || '',
    updated_by: row.updated_by || '',
  };
}

function filterTestRows<T extends { is_test_data?: string }>(rows: T[], includeTest: boolean): T[] {
  if (includeTest) {
    return rows.filter((r) => r.is_test_data === 'true');
  }
  return rows.filter((r) => r.is_test_data !== 'true');
}

async function upsertPackageSummary(params: {
  accessToken: string;
  spreadsheetId: string;
  actorEmail: string;
  pkg: KpiPackageSummaryPayload;
  isTestData: boolean;
  reviewStatusOverride?: string;
  finalizedBy?: string;
  finalizedAt?: string;
  correctionNotes?: string;
}): Promise<PerformanceSummaryRecord> {
  const {
    accessToken,
    spreadsheetId,
    pkg,
    isTestData,
    reviewStatusOverride,
    finalizedBy,
    finalizedAt,
    correctionNotes,
  } = params;
  const now = new Date().toISOString();
  const existingRows = await readSheetObjects<PerformanceSummaryRecord>(
    accessToken,
    spreadsheetId,
    'PERFORMANCE_SUMMARIES',
    false
  );
  const match = existingRows.find(
    (s) =>
      s.assignment_level === pkg.assignment_level &&
      s.unit_id === pkg.unit_id &&
      (s.user_id || '') === (pkg.user_id || '') &&
      s.period === pkg.period &&
      (s.is_test_data === 'true') === isTestData
  );

  if (match) {
    const patch: Partial<PerformanceSummaryRecord> = {
      total_weight: String(pkg.total_assigned_weight),
      normalized_weight_json: JSON.stringify(pkg.normalization_notes),
      total_score: String(pkg.total_score),
      performance_category: pkg.performance_category,
      achieved_count: String(pkg.achieved_count),
      not_achieved_count: String(pkg.not_achieved_count),
      not_applicable_count: String(pkg.not_applicable_count),
      indicator_count: String(pkg.indicator_count),
      calculation_version: 'v5.0',
      review_status: reviewStatusOverride || match.review_status || 'In Progress',
      finalized_by: finalizedBy !== undefined ? finalizedBy : match.finalized_by,
      finalized_at: finalizedAt !== undefined ? finalizedAt : match.finalized_at,
      correction_notes: correctionNotes !== undefined ? correctionNotes : match.correction_notes,
      updated_at: now,
    };
    const updatedRow = await updateSheetRowById(
      accessToken,
      spreadsheetId,
      'PERFORMANCE_SUMMARIES',
      'summary_id',
      match.summary_id,
      patch
    );
    return updatedRow as unknown as PerformanceSummaryRecord;
  }

  const nextId = generateNextId('KPS', existingRows.map((r) => r.summary_id));
  const record: PerformanceSummaryRecord = {
    summary_id: nextId,
    assignment_level: pkg.assignment_level,
    unit_id: pkg.unit_id,
    user_id: pkg.user_id || '',
    period: pkg.period,
    total_weight: String(pkg.total_assigned_weight),
    normalized_weight_json: JSON.stringify(pkg.normalization_notes),
    total_score: String(pkg.total_score),
    performance_category: pkg.performance_category,
    achieved_count: String(pkg.achieved_count),
    not_achieved_count: String(pkg.not_achieved_count),
    not_applicable_count: String(pkg.not_applicable_count),
    indicator_count: String(pkg.indicator_count),
    calculation_version: 'v5.0',
    review_status: reviewStatusOverride || 'In Progress',
    finalized_by: finalizedBy || '',
    finalized_at: finalizedAt || '',
    correction_notes: correctionNotes || '',
    is_test_data: isTestData ? 'true' : 'false',
    created_at: now,
    updated_at: now,
  };
  const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'PERFORMANCE_SUMMARIES')!;
  await appendSheetRows(accessToken, spreadsheetId, 'PERFORMANCE_SUMMARIES', schema.headers, [
    record as unknown as Record<string, unknown>,
  ]);
  return record;
}

export function registerPhase5Routes(router: Router, mw: RouteMiddlewares): void {
  const { requireGoogleAuth, requireRegisteredUser, sendRouteError } = mw;

  // ==============================================================
  // 1. KPI MASTER & TEMPLATES & SCORING CONFIG
  // ==============================================================
  router.get('/kpi/indicators', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_INDICATORS',
        'KPI_TEMPLATES',
        'KPI_SCORING_CONFIG',
      ]);
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const templates = (data['KPI_TEMPLATES'] ?? []) as unknown as KpiTemplateRecord[];
      const scoringConfigs = (data['KPI_SCORING_CONFIG'] ?? []) as unknown as KpiScoringConfigRecord[];

      const unitFilter = String(req.query.unit_id ?? '').trim();
      const categoryFilter = String(req.query.category ?? '').trim();
      const statusFilter = String(req.query.status ?? '').trim();

      const filtered = indicators.filter((k) => {
        if (unitFilter && k.unit_id && k.unit_id !== unitFilter) return false;
        if (categoryFilter && k.category !== categoryFilter) return false;
        if (statusFilter && k.status !== statusFilter) return false;
        return true;
      });

      res.json({ indicators: filtered, templates, scoringConfigs });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat KPI Master.');
    }
  });

  router.post('/kpi/indicators', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!isManagerOrAdmin(ctx.role)) {
        res.status(403).json({ error: 'Hanya Super Admin atau GA Manager yang dapat menambah KPI Master.' });
        return;
      }

      const kpi_code = String(req.body?.kpi_code ?? '').trim().toUpperCase();
      const indicator_name = String(req.body?.indicator_name ?? '').trim();
      const category = String(req.body?.category ?? 'Operational Performance').trim();
      const measurement_unit = String(req.body?.measurement_unit ?? '%').trim();
      const measurement_type = String(req.body?.measurement_type ?? 'Percentage').trim();
      const direction = String(req.body?.direction ?? 'Higher is Better').trim();
      const data_source = String(req.body?.data_source ?? 'Manual Input').trim();

      if (!kpi_code || !indicator_name) {
        res.status(400).json({ error: 'Kode KPI dan Nama Indikator KPI wajib diisi.' });
        return;
      }
      if (!KPI_CATEGORIES.includes(category as (typeof KPI_CATEGORIES)[number])) {
        res.status(400).json({ error: 'Kategori KPI tidak valid.' });
        return;
      }
      if (!KPI_MEASUREMENT_TYPES.includes(measurement_type as (typeof KPI_MEASUREMENT_TYPES)[number])) {
        res.status(400).json({ error: 'Jenis pengukuran KPI tidak valid.' });
        return;
      }
      if (!KPI_DATA_SOURCES.includes(data_source as (typeof KPI_DATA_SOURCES)[number])) {
        res.status(400).json({ error: 'Sumber data KPI tidak valid.' });
        return;
      }

      const rawExisting = await readSheetObjects<Record<string, string>>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_INDICATORS',
        false
      );
      const existing = rawExisting.map(normalizeIndicator);
      const duplicate = existing.find(
        (k) =>
          k.kpi_code.trim().toLowerCase() === kpi_code.toLowerCase() ||
          k.indicator_name.trim().toLowerCase() === indicator_name.toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({
          error: `Indikator KPI ganda ditolak: kode "${duplicate.kpi_code}" atau nama "${duplicate.indicator_name}" sudah terdaftar.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const kpi_id = generateNextId('KPI', existing.map((k) => k.kpi_id));
      const description = String(req.body?.kpi_description ?? req.body?.definition ?? '').trim();
      const formula = String(req.body?.formula ?? '').trim();

      const record: KpiIndicatorRecord = {
        kpi_id,
        kpi_code,
        indicator_name,
        kpi_description: description,
        definition: description,
        category,
        measurement_unit,
        unit_measure: measurement_unit,
        measurement_type,
        formula,
        data_source,
        direction: direction === 'Lower is Better' ? 'Lower is Better' : 'Higher is Better',
        target_value: String(req.body?.target_value ?? '100').trim() || '100',
        weight_pct: String(req.body?.weight_pct ?? '0').trim() || '0',
        frequency: String(req.body?.frequency ?? 'Bulanan').trim() || 'Bulanan',
        measurement_method: formula,
        unit_id: String(req.body?.unit_id ?? '').trim(),
        position_id: String(req.body?.position_id ?? '').trim(),
        jd_id: String(req.body?.jd_id ?? '').trim(),
        process_id: String(req.body?.process_id ?? '').trim(),
        sop_id: String(req.body?.sop_id ?? '').trim(),
        pic_user_id: String(req.body?.pic_user_id ?? '').trim(),
        max_cap_pct: String(req.body?.max_cap_pct ?? '100').trim() || '100',
        rating_scale_max: String(req.body?.rating_scale_max ?? '5').trim() || '5',
        zero_actual_policy: req.body?.zero_actual_policy === 'allow_100' ? 'allow_100' : 'na',
        status: req.body?.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'KPI_INDICATORS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'KPI_INDICATORS', schema.headers, [
        record as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'CREATE_KPI_INDICATOR',
        entityType: 'KPI_INDICATOR',
        entityId: kpi_id,
        unitId: record.unit_id,
        summary: `Menambahkan KPI Master ${kpi_code} - ${indicator_name}`,
      });

      res.status(201).json({ indicator: record });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuat KPI Master.');
    }
  });

  router.put('/kpi/indicators/:kpiId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!isManagerOrAdmin(ctx.role)) {
        res.status(403).json({ error: 'Hanya Super Admin atau GA Manager yang dapat mengubah KPI Master.' });
        return;
      }

      const kpiId = req.params.kpiId;
      const rawExisting = await readSheetObjects<Record<string, string>>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_INDICATORS',
        false
      );
      const existing = rawExisting.map(normalizeIndicator);
      const current = existing.find((k) => k.kpi_id === kpiId);
      if (!current) {
        res.status(404).json({ error: 'Indikator KPI tidak ditemukan.' });
        return;
      }

      const nextCode = String(req.body?.kpi_code ?? current.kpi_code).trim().toUpperCase();
      const nextName = String(req.body?.indicator_name ?? current.indicator_name).trim();
      const duplicate = existing.find(
        (k) =>
          k.kpi_id !== kpiId &&
          (k.kpi_code.trim().toLowerCase() === nextCode.toLowerCase() ||
            k.indicator_name.trim().toLowerCase() === nextName.toLowerCase())
      );
      if (duplicate) {
        res.status(409).json({
          error: `Kode KPI atau Nama Indikator sudah digunakan oleh ${duplicate.kpi_id}.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const nextDesc = String(
        req.body?.kpi_description ?? req.body?.definition ?? current.kpi_description
      ).trim();
      const nextUnitMeasure = String(
        req.body?.measurement_unit ?? req.body?.unit_measure ?? current.measurement_unit
      ).trim();
      const nextFormula = String(req.body?.formula ?? current.formula).trim();

      const patch: Partial<KpiIndicatorRecord> = {
        kpi_code: nextCode,
        indicator_name: nextName,
        kpi_description: nextDesc,
        definition: nextDesc,
        category: String(req.body?.category ?? current.category).trim(),
        measurement_unit: nextUnitMeasure,
        unit_measure: nextUnitMeasure,
        measurement_type: String(req.body?.measurement_type ?? current.measurement_type).trim(),
        formula: nextFormula,
        measurement_method: nextFormula,
        data_source: String(req.body?.data_source ?? current.data_source).trim(),
        direction:
          req.body?.direction !== undefined
            ? req.body.direction === 'Lower is Better'
              ? 'Lower is Better'
              : 'Higher is Better'
            : current.direction,
        target_value: String(req.body?.target_value ?? current.target_value).trim(),
        weight_pct: String(req.body?.weight_pct ?? current.weight_pct).trim(),
        frequency: String(req.body?.frequency ?? current.frequency).trim(),
        unit_id: String(req.body?.unit_id ?? current.unit_id).trim(),
        position_id: String(req.body?.position_id ?? current.position_id).trim(),
        jd_id: String(req.body?.jd_id ?? current.jd_id).trim(),
        process_id: String(req.body?.process_id ?? current.process_id).trim(),
        sop_id: String(req.body?.sop_id ?? current.sop_id).trim(),
        max_cap_pct: String(req.body?.max_cap_pct ?? current.max_cap_pct).trim() || '100',
        rating_scale_max: String(req.body?.rating_scale_max ?? current.rating_scale_max).trim() || '5',
        zero_actual_policy:
          req.body?.zero_actual_policy !== undefined
            ? req.body.zero_actual_policy === 'allow_100'
              ? 'allow_100'
              : 'na'
            : current.zero_actual_policy,
        status: req.body?.status !== undefined ? String(req.body.status).trim() : current.status,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_INDICATORS',
        'kpi_id',
        kpiId,
        patch
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_KPI_INDICATOR',
        entityType: 'KPI_INDICATOR',
        entityId: kpiId,
        unitId: updated.unit_id,
        summary: `Memperbarui KPI Master ${updated.kpi_code} - ${updated.indicator_name}`,
      });

      res.json({ indicator: normalizeIndicator(updated as unknown as Record<string, string>) });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui KPI Master.');
    }
  });

  router.post('/kpi/indicators/:kpiId/deactivate', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!isManagerOrAdmin(ctx.role)) {
        res.status(403).json({ error: 'Hanya Super Admin atau GA Manager yang dapat menonaktifkan KPI.' });
        return;
      }
      const kpiId = req.params.kpiId;
      const nextStatus = req.body?.status === 'Aktif' ? 'Aktif' : 'Nonaktif';
      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_INDICATORS',
        'kpi_id',
        kpiId,
        {
          status: nextStatus,
          updated_at: new Date().toISOString(),
          updated_by: ctx.identity.email,
        }
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: nextStatus === 'Nonaktif' ? 'DEACTIVATE_KPI_INDICATOR' : 'ACTIVATE_KPI_INDICATOR',
        entityType: 'KPI_INDICATOR',
        entityId: kpiId,
        summary: `Mengubah status KPI ${kpiId} menjadi ${nextStatus}`,
      });

      res.json({ indicator: normalizeIndicator(updated as unknown as Record<string, string>) });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengubah status KPI.');
    }
  });

  router.get('/kpi/templates', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const templates = await readSheetObjects<KpiTemplateRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_TEMPLATES',
        false
      );
      const unitId = String(req.query.unit_id ?? '').trim();
      const positionId = String(req.query.position_id ?? '').trim();
      const filtered = templates.filter((t) => {
        if (unitId && t.unit_id !== unitId) return false;
        if (positionId && t.position_id && t.position_id !== positionId) return false;
        return true;
      });
      res.json({ templates: filtered });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat template KPI.');
    }
  });

  router.post('/kpi/templates', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!isManagerOrAdmin(ctx.role)) {
        res.status(403).json({ error: 'Hanya Super Admin atau GA Manager yang dapat menambah template KPI.' });
        return;
      }
      const existing = await readSheetObjects<KpiTemplateRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_TEMPLATES',
        false
      );
      const now = new Date().toISOString();
      const template_id = generateNextId('KPT', existing.map((t) => t.template_id));
      const record: KpiTemplateRecord = {
        template_id,
        template_name: String(req.body?.template_name ?? 'Template KPI GA').trim(),
        unit_id: String(req.body?.unit_id ?? '').trim(),
        position_id: String(req.body?.position_id ?? '').trim(),
        kpi_id: String(req.body?.kpi_id ?? '').trim(),
        default_target: String(req.body?.default_target ?? '100').trim(),
        default_weight: String(req.body?.default_weight ?? '20').trim(),
        measurement_period: String(req.body?.measurement_period ?? 'Bulanan').trim(),
        description: String(req.body?.description ?? '').trim(),
        is_active: 'true',
        created_by: ctx.identity.email,
        created_at: now,
        updated_at: now,
      };
      if (!record.kpi_id || !record.unit_id) {
        res.status(400).json({ error: 'Unit kerja dan indikator KPI wajib dipilih untuk template.' });
        return;
      }
      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'KPI_TEMPLATES')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'KPI_TEMPLATES', schema.headers, [
        record as unknown as Record<string, unknown>,
      ]);
      res.status(201).json({ template: record });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuat template KPI.');
    }
  });

  router.get('/kpi/scoring-config', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const configs = await readSheetObjects<KpiScoringConfigRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_SCORING_CONFIG',
        false
      );
      res.json({ configs });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat konfigurasi skala penilaian.');
    }
  });

  router.put('/kpi/scoring-config', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!isManagerOrAdmin(ctx.role)) {
        res.status(403).json({
          error: 'Hanya Super Admin atau GA Manager yang dapat mengubah konfigurasi skala penilaian.',
        });
        return;
      }
      const incoming = Array.isArray(req.body?.configs) ? req.body.configs : [];
      if (incoming.length === 0) {
        res.status(400).json({ error: 'Daftar skala kategori penilaian wajib diisi.' });
        return;
      }

      const now = new Date().toISOString();
      const normalized: KpiScoringConfigRecord[] = [];
      for (let i = 0; i < incoming.length; i++) {
        const item = incoming[i] as Record<string, unknown>;
        const name = String(item.category_name ?? '').trim();
        const min = parseFloat(String(item.minimum_score ?? '0'));
        const max = parseFloat(String(item.maximum_score ?? '100'));
        if (!name || !Number.isFinite(min) || !Number.isFinite(max) || min > max || min < 0) {
          res.status(400).json({
            error: `Rentang skor tidak valid pada kategori "${name || i + 1}" (minimum harus <= maksimum dan >= 0).`,
          });
          return;
        }
        normalized.push({
          config_id: String(item.config_id || `KSC-${String(i + 1).padStart(4, '0')}`),
          category_name: name,
          minimum_score: String(min),
          maximum_score: String(max),
          description: String(item.description ?? '').trim(),
          color_token: String(item.color_token ?? 'slate').trim(),
          is_active: item.is_active === 'false' ? 'false' : 'true',
          created_by: String(item.created_by || ctx.identity.email),
          updated_at: now,
        });
      }

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'KPI_SCORING_CONFIG')!;
      const current = await readSheetObjects<KpiScoringConfigRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_SCORING_CONFIG',
        false
      );
      for (const oldRow of current) {
        await replaceRowsByField(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'KPI_SCORING_CONFIG',
          'config_id',
          oldRow.config_id,
          []
        );
      }
      await appendSheetRows(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_SCORING_CONFIG',
        schema.headers,
        normalized as unknown as Record<string, unknown>[]
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_KPI_SCORING_CONFIG',
        entityType: 'KPI_SCORING_CONFIG',
        entityId: 'GLOBAL',
        summary: `Memperbarui ${normalized.length} kategori skala penilaian kinerja KPI`,
      });

      res.json({ configs: normalized });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan konfigurasi skala penilaian.');
    }
  });

  // ==============================================================
  // 2. KPI ASSIGNMENTS (UNIT KPI & INDIVIDUAL KPI)
  // ==============================================================
  router.get('/kpi/assignments', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const level = String(req.query.level ?? '').trim().toUpperCase();
      const filterUnit = String(req.query.unit_id ?? '').trim();
      const filterUser = String(req.query.user_id ?? '').trim();
      const filterPeriod = String(req.query.period ?? '').trim();
      const includeTest = req.query.include_test === 'true';

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_ASSIGNMENTS',
        'KPI_INDICATORS',
        'UNITS',
        'USERS',
        'POSITIONS',
        'JOB_DESCRIPTIONS',
      ]);

      const allRaw = (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[];
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const indicatorMap = new Map(indicators.map((i) => [i.kpi_id, i]));

      const scoped = filterTestRows(allRaw, includeTest).filter((a) => {
        if (level && a.assignment_level !== level) return false;
        if (filterPeriod && a.measurement_period !== filterPeriod) return false;

        // Strict backend RBAC
        if (ctx.role === 'STAFF') {
          if (a.assignment_level === 'INDIVIDUAL') {
            return a.user_id === ctx.userRecord!.user_id;
          }
          // Staff should only see their own individual KPIs (not other units/individuals)
          return false;
        }
        if (ctx.role === 'UNIT_HEAD') {
          if (a.unit_id !== ctx.unitId) return false;
        } else {
          if (filterUnit && a.unit_id !== filterUnit) return false;
        }

        if (filterUser && a.user_id !== filterUser) return false;
        return true;
      });

      // Group weight totals per package key (level|unit_id|user_id|measurement_period)
      const weightTotals: Record<string, { totalWeight: number; valid: boolean; count: number }> = {};
      for (const a of scoped) {
        const key = `${a.assignment_level}|${a.unit_id}|${a.user_id || ''}|${a.measurement_period}`;
        if (!weightTotals[key]) {
          weightTotals[key] = { totalWeight: 0, valid: false, count: 0 };
        }
        weightTotals[key].totalWeight = round2(weightTotals[key].totalWeight + (parseFloat(a.weight) || 0));
        weightTotals[key].count += 1;
        weightTotals[key].valid = Math.abs(weightTotals[key].totalWeight - 100) <= 0.01;
      }

      const enriched = scoped.map((a) => ({
        ...a,
        indicator: indicatorMap.get(a.kpi_id) ?? null,
      }));

      res.json({
        assignments: enriched,
        weightTotals,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat penetapan KPI.');
    }
  });

  router.post('/kpi/assignments', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (ctx.role === 'STAFF') {
        res.status(403).json({ error: 'Staff tidak memiliki kewenangan menetapkan KPI.' });
        return;
      }

      const assignment_level =
        String(req.body?.assignment_level ?? 'UNIT').trim().toUpperCase() === 'INDIVIDUAL'
          ? 'INDIVIDUAL'
          : 'UNIT';
      const kpi_id = String(req.body?.kpi_id ?? '').trim();
      const targetNum = parseFloat(String(req.body?.target ?? ''));
      const weightNum = parseFloat(String(req.body?.weight ?? ''));
      const measurement_period = String(req.body?.measurement_period ?? 'Bulanan').trim() || 'Bulanan';
      const requestedUnitId = String(req.body?.unit_id ?? '').trim();
      const unit_id = isManagerOrAdmin(ctx.role) ? requestedUnitId || ctx.unitId || '' : ctx.unitId!;
      const user_id = assignment_level === 'INDIVIDUAL' ? String(req.body?.user_id ?? '').trim() : '';
      const position_id = String(req.body?.position_id ?? '').trim();
      const job_description_id = String(req.body?.job_description_id ?? '').trim();
      const is_test_data = req.body?.is_test_data === true || req.body?.is_test_data === 'true' ? 'true' : 'false';

      if (!kpi_id || !unit_id) {
        res.status(400).json({ error: 'Indikator KPI dan Unit kerja wajib dipilih.' });
        return;
      }
      if (assignment_level === 'INDIVIDUAL' && !user_id) {
        res.status(400).json({ error: 'Pegawai (User) wajib dipilih untuk KPI Individu.' });
        return;
      }
      if (!Number.isFinite(targetNum) || targetNum <= 0) {
        res.status(400).json({ error: 'Target KPI harus lebih besar dari 0.' });
        return;
      }
      if (!Number.isFinite(weightNum) || weightNum <= 0 || weightNum > 100) {
        res.status(400).json({ error: 'Bobot KPI harus bernilai antara 0.01 sampai 100.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_ASSIGNMENTS',
        'KPI_INDICATORS',
        'USERS',
      ]);
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const ind = indicators.find((k) => k.kpi_id === kpi_id && k.status !== 'Nonaktif');
      if (!ind) {
        res.status(404).json({ error: 'Indikator KPI aktif tidak ditemukan pada KPI Master.' });
        return;
      }

      const users = (data['USERS'] ?? []) as unknown as UserRecord[];
      let resolvedPosId = position_id || ind.position_id || '';
      if (assignment_level === 'INDIVIDUAL') {
        const targetUser = users.find((u) => u.user_id === user_id && u.status === 'Aktif');
        if (!targetUser) {
          res.status(404).json({ error: 'Pengguna aktif tidak ditemukan.' });
          return;
        }
        if (!isManagerOrAdmin(ctx.role) && targetUser.unit_id !== ctx.unitId) {
          res.status(403).json({ error: 'Unit Head hanya dapat mengusulkan KPI untuk staf unit sendiri.' });
          return;
        }
        resolvedPosId = position_id || targetUser.position_id || resolvedPosId;
      }

      const allAssignments = (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[];
      const dup = allAssignments.find(
        (a) =>
          a.kpi_id === kpi_id &&
          a.assignment_level === assignment_level &&
          a.unit_id === unit_id &&
          (a.user_id || '') === user_id &&
          a.measurement_period === measurement_period &&
          (a.is_test_data === 'true') === (is_test_data === 'true')
      );
      if (dup) {
        res.status(409).json({
          error: 'Indikator KPI ini sudah ditetapkan pada paket unit/individu dan periode yang sama.',
        });
        return;
      }

      // Only GA Manager / Super Admin can approve directly; Unit Head creates as Proposed/Pending Approval
      const approveNow = isManagerOrAdmin(ctx.role) && req.body?.approve_now === true;
      const now = new Date().toISOString();
      const kpi_assignment_id = generateNextId(
        'KPA',
        allAssignments.map((a) => a.kpi_assignment_id)
      );

      const record: KpiAssignmentRecord = {
        kpi_assignment_id,
        kpi_id,
        assignment_level,
        unit_id,
        user_id,
        position_id: resolvedPosId,
        job_description_id: job_description_id || ind.jd_id || '',
        target: String(targetNum),
        weight: String(weightNum),
        measurement_period,
        direction:
          req.body?.direction === 'Lower is Better'
            ? 'Lower is Better'
            : req.body?.direction === 'Higher is Better'
              ? 'Higher is Better'
              : ind.direction,
        max_cap_pct: isManagerOrAdmin(ctx.role)
          ? String(req.body?.max_cap_pct ?? ind.max_cap_pct ?? '100').trim() || '100'
          : '100',
        minimum_standard: String(req.body?.minimum_standard ?? '').trim(),
        maximum_standard: String(req.body?.maximum_standard ?? '').trim(),
        effective_date: String(req.body?.effective_date ?? now.slice(0, 10)).trim(),
        expiry_date: String(req.body?.expiry_date ?? '').trim(),
        approval_status: approveNow ? 'Approved' : 'Pending Approval',
        approved_by: approveNow ? ctx.userRecord!.user_id : '',
        approved_at: approveNow ? now : '',
        revision_notes: '',
        is_test_data,
        created_by: ctx.userRecord!.user_id,
        created_at: now,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'KPI_ASSIGNMENTS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'KPI_ASSIGNMENTS', schema.headers, [
        record as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: approveNow ? 'CREATE_AND_APPROVE_KPI_ASSIGNMENT' : 'PROPOSE_KPI_ASSIGNMENT',
        entityType: 'KPI_ASSIGNMENT',
        entityId: kpi_assignment_id,
        unitId: unit_id,
        summary: `${approveNow ? 'Menetapkan & menyetujui' : 'Mengusulkan'} ${assignment_level} KPI ${ind.kpi_code} (Target: ${targetNum}, Bobot: ${weightNum}%)`,
      });

      res.status(201).json({ assignment: record });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan penetapan KPI.');
    }
  });

  router.post('/kpi/assignments/copy-template', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (ctx.role === 'STAFF') {
        res.status(403).json({ error: 'Staff tidak berhak menyalin template KPI.' });
        return;
      }

      const assignment_level =
        String(req.body?.assignment_level ?? 'UNIT').trim().toUpperCase() === 'INDIVIDUAL'
          ? 'INDIVIDUAL'
          : 'UNIT';
      const requestedUnitId = String(req.body?.unit_id ?? '').trim();
      const unit_id = isManagerOrAdmin(ctx.role) ? requestedUnitId || ctx.unitId || '' : ctx.unitId!;
      const user_id = assignment_level === 'INDIVIDUAL' ? String(req.body?.user_id ?? '').trim() : '';
      const position_id = String(req.body?.position_id ?? '').trim();
      const measurement_period = String(req.body?.measurement_period ?? 'Bulanan').trim() || 'Bulanan';
      const is_test_data = req.body?.is_test_data === true || req.body?.is_test_data === 'true' ? 'true' : 'false';
      const approveNow = isManagerOrAdmin(ctx.role) && req.body?.approve_now === true;

      if (!unit_id) {
        res.status(400).json({ error: 'Unit kerja wajib dipilih.' });
        return;
      }
      if (assignment_level === 'INDIVIDUAL' && !user_id) {
        res.status(400).json({ error: 'Pegawai wajib dipilih untuk salin template KPI Individu.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_TEMPLATES',
        'KPI_INDICATORS',
        'KPI_ASSIGNMENTS',
        'JOB_DESCRIPTIONS',
        'USERS',
      ]);
      const templates = (data['KPI_TEMPLATES'] ?? []) as unknown as KpiTemplateRecord[];
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const indMap = new Map(indicators.map((i) => [i.kpi_id, i]));
      const existingAssignments = (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[];
      const jds = (data['JOB_DESCRIPTIONS'] ?? []) as unknown as JobDescriptionRecord[];
      const users = (data['USERS'] ?? []) as unknown as UserRecord[];

      const targetUser = user_id ? users.find((u) => u.user_id === user_id) : null;
      const resolvedPos = position_id || targetUser?.position_id || '';

      let matchingTemplates = templates.filter((t) => t.is_active !== 'false' && t.unit_id === unit_id);
      if (assignment_level === 'INDIVIDUAL' && resolvedPos) {
        const byPos = matchingTemplates.filter((t) => t.position_id === resolvedPos);
        if (byPos.length > 0) matchingTemplates = byPos;
      }

      if (matchingTemplates.length === 0) {
        res.status(404).json({ error: 'Belum ada template KPI aktif untuk unit/jabatan yang dipilih.' });
        return;
      }

      const now = new Date().toISOString();
      const existingKeys = new Set(
        existingAssignments
          .filter((a) => (a.is_test_data === 'true') === (is_test_data === 'true'))
          .map((a) => `${a.kpi_id}|${a.assignment_level}|${a.unit_id}|${a.user_id || ''}|${a.measurement_period}`)
      );

      const usedIds = existingAssignments.map((a) => a.kpi_assignment_id);
      const created: KpiAssignmentRecord[] = [];
      for (const tpl of matchingTemplates) {
        const key = `${tpl.kpi_id}|${assignment_level}|${unit_id}|${user_id}|${measurement_period}`;
        if (existingKeys.has(key)) continue;
        const ind = indMap.get(tpl.kpi_id);
        if (!ind || ind.status === 'Nonaktif') continue;
        const linkedJd = jds.find(
          (j) =>
            j.status !== 'Archived' &&
            (j.jd_id === ind.jd_id || (resolvedPos && j.position_id === resolvedPos))
        );
        const nextId = generateNextId('KPA', [...usedIds, ...created.map((c) => c.kpi_assignment_id)]);
        created.push({
          kpi_assignment_id: nextId,
          kpi_id: tpl.kpi_id,
          assignment_level,
          unit_id,
          user_id,
          position_id: resolvedPos || tpl.position_id || ind.position_id || '',
          job_description_id: linkedJd?.jd_id || ind.jd_id || '',
          target: tpl.default_target || ind.target_value || '100',
          weight: tpl.default_weight || ind.weight_pct || '20',
          measurement_period,
          direction: ind.direction,
          max_cap_pct: ind.max_cap_pct || '100',
          minimum_standard: '',
          maximum_standard: '',
          effective_date: now.slice(0, 10),
          expiry_date: '',
          approval_status: approveNow ? 'Approved' : 'Pending Approval',
          approved_by: approveNow ? ctx.userRecord!.user_id : '',
          approved_at: approveNow ? now : '',
          revision_notes: 'Disalin dari template rekomendasi awal; mohon verifikasi target & bobot.',
          is_test_data,
          created_by: ctx.userRecord!.user_id,
          created_at: now,
          updated_at: now,
          updated_by: ctx.identity.email,
        });
      }

      if (created.length === 0) {
        res.status(409).json({ error: 'Seluruh indikator pada template sudah terpasang di paket ini.' });
        return;
      }

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'KPI_ASSIGNMENTS')!;
      await appendSheetRows(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_ASSIGNMENTS',
        schema.headers,
        created as unknown as Record<string, unknown>[]
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'COPY_KPI_TEMPLATE',
        entityType: 'KPI_ASSIGNMENT',
        entityId: created[0].kpi_assignment_id,
        unitId: unit_id,
        summary: `Menyalin ${created.length} indikator template KPI (${assignment_level}) untuk ${unit_id}${user_id ? ` / ${user_id}` : ''}`,
      });

      res.status(201).json({ created, count: created.length });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyalin template KPI.');
    }
  });

  router.put('/kpi/assignments/:id', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (ctx.role === 'STAFF') {
        res.status(403).json({ error: 'Staff tidak dapat mengubah penetapan KPI.' });
        return;
      }
      const id = req.params.id;
      const existing = await readSheetObjects<KpiAssignmentRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_ASSIGNMENTS',
        false
      );
      const current = existing.find((a) => a.kpi_assignment_id === id);
      if (!current) {
        res.status(404).json({ error: 'Penetapan KPI tidak ditemukan.' });
        return;
      }
      if (!canManageUnitScope(ctx, current.unit_id)) {
        res.status(403).json({ error: 'Anda tidak berhak mengubah KPI unit lain.' });
        return;
      }
      if (current.approval_status === 'Approved') {
        res.status(400).json({
          error:
            'Target & bobot KPI yang sudah disetujui (Approved) tidak boleh diubah langsung. Gunakan proses Ajukan Revisi & Persetujuan.',
        });
        return;
      }

      const targetNum =
        req.body?.target !== undefined ? parseFloat(String(req.body.target)) : parseFloat(current.target);
      const weightNum =
        req.body?.weight !== undefined ? parseFloat(String(req.body.weight)) : parseFloat(current.weight);
      if (!Number.isFinite(targetNum) || targetNum <= 0) {
        res.status(400).json({ error: 'Target KPI harus lebih besar dari 0.' });
        return;
      }
      if (!Number.isFinite(weightNum) || weightNum <= 0 || weightNum > 100) {
        res.status(400).json({ error: 'Bobot KPI harus di antara 0.01 dan 100.' });
        return;
      }

      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_ASSIGNMENTS',
        'kpi_assignment_id',
        id,
        {
          target: String(targetNum),
          weight: String(weightNum),
          minimum_standard: String(req.body?.minimum_standard ?? current.minimum_standard).trim(),
          maximum_standard: String(req.body?.maximum_standard ?? current.maximum_standard).trim(),
          effective_date: String(req.body?.effective_date ?? current.effective_date).trim(),
          expiry_date: String(req.body?.expiry_date ?? current.expiry_date).trim(),
          max_cap_pct: isManagerOrAdmin(ctx.role)
            ? String(req.body?.max_cap_pct ?? current.max_cap_pct).trim() || '100'
            : current.max_cap_pct,
          updated_at: new Date().toISOString(),
          updated_by: ctx.identity.email,
        }
      );
      res.json({ assignment: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui penetapan KPI.');
    }
  });

  router.post('/kpi/assignments/:id/approve', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!isManagerOrAdmin(ctx.role)) {
        res.status(403).json({
          error: 'Hanya GA Manager atau Super Admin yang berwenang menyetujui target & bobot KPI.',
        });
        return;
      }
      const id = req.params.id;
      const existing = await readSheetObjects<KpiAssignmentRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_ASSIGNMENTS',
        false
      );
      const current = existing.find((a) => a.kpi_assignment_id === id);
      if (!current) {
        res.status(404).json({ error: 'Penetapan KPI tidak ditemukan.' });
        return;
      }

      const now = new Date().toISOString();
      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_ASSIGNMENTS',
        'kpi_assignment_id',
        id,
        {
          approval_status: 'Approved',
          approved_by: ctx.userRecord!.user_id,
          approved_at: now,
          revision_notes: String(req.body?.notes ?? current.revision_notes).trim(),
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'APPROVE_KPI_ASSIGNMENT',
        entityType: 'KPI_ASSIGNMENT',
        entityId: id,
        unitId: current.unit_id,
        summary: `Menyetujui penetapan ${current.assignment_level} KPI ${id} (Target ${current.target}, Bobot ${current.weight}%)`,
      });

      res.json({ assignment: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyetujui penetapan KPI.');
    }
  });

  router.post('/kpi/assignments/:id/revise', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (ctx.role === 'STAFF') {
        res.status(403).json({ error: 'Staff tidak dapat mengajukan revisi penetapan KPI.' });
        return;
      }
      const id = req.params.id;
      const revision_notes = String(req.body?.revision_notes ?? '').trim();
      if (!revision_notes) {
        res.status(400).json({ error: 'Alasan atau catatan revisi wajib diisi.' });
        return;
      }

      const existing = await readSheetObjects<KpiAssignmentRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_ASSIGNMENTS',
        false
      );
      const current = existing.find((a) => a.kpi_assignment_id === id);
      if (!current) {
        res.status(404).json({ error: 'Penetapan KPI tidak ditemukan.' });
        return;
      }
      if (!canManageUnitScope(ctx, current.unit_id)) {
        res.status(403).json({ error: 'Anda tidak berhak merevisi KPI unit lain.' });
        return;
      }

      const nextTarget =
        req.body?.target !== undefined ? parseFloat(String(req.body.target)) : parseFloat(current.target);
      const nextWeight =
        req.body?.weight !== undefined ? parseFloat(String(req.body.weight)) : parseFloat(current.weight);
      if (!Number.isFinite(nextTarget) || nextTarget <= 0 || !Number.isFinite(nextWeight) || nextWeight <= 0) {
        res.status(400).json({ error: 'Target dan bobot revisi harus bernilai positif.' });
        return;
      }

      const now = new Date().toISOString();
      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_ASSIGNMENTS',
        'kpi_assignment_id',
        id,
        {
          target: String(nextTarget),
          weight: String(nextWeight),
          approval_status: 'Revision Requested',
          approved_by: '',
          approved_at: '',
          revision_notes,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'REVISE_KPI_ASSIGNMENT',
        entityType: 'KPI_ASSIGNMENT',
        entityId: id,
        unitId: current.unit_id,
        summary: `Revisi KPI ${id}: ${revision_notes}`,
      });

      res.json({ assignment: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengajukan revisi penetapan KPI.');
    }
  });

  // ==============================================================
  // 3. KPI REALIZATIONS & PHASE 4 AUTO-PULL
  // ==============================================================
  router.get('/kpi/realizations', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const filterPeriod = String(req.query.period ?? '').trim();
      const filterUnit = String(req.query.unit_id ?? '').trim();
      const filterUser = String(req.query.user_id ?? '').trim();
      const filterPosition = String(req.query.position_id ?? '').trim();
      const filterLevel = String(req.query.assignment_level ?? '').trim().toUpperCase();
      const includeTest = req.query.include_test === 'true';

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_REALIZATIONS',
        'KPI_ASSIGNMENTS',
        'KPI_INDICATORS',
      ]);
      const allReal = filterTestRows((data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization), includeTest);
      const assignments = filterTestRows(
        (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[],
        includeTest
      );
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const assignMap = new Map(assignments.map((a) => [a.kpi_assignment_id, a]));
      const indMap = new Map(indicators.map((i) => [i.kpi_id, i]));

      const scoped = allReal
        .filter((r) => {
          const asg = assignMap.get(r.kpi_assignment_id);
          if (ctx.role === 'STAFF') {
            if ((r.user_id || asg?.user_id) !== ctx.userRecord!.user_id) return false;
          } else if (ctx.role === 'UNIT_HEAD') {
            if (r.unit_id !== ctx.unitId) return false;
          } else {
            if (filterUnit && r.unit_id !== filterUnit) return false;
          }

          if (filterPeriod && !matchesPeriod(r.period || r.period_month, filterPeriod)) return false;
          if (filterUser && (r.user_id || asg?.user_id) !== filterUser) return false;
          if (filterLevel && asg && asg.assignment_level !== filterLevel) return false;
          if (filterPosition && asg && asg.position_id !== filterPosition) return false;
          return true;
        })
        .sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at))
        .map((r) => ({
          ...r,
          assignment: assignMap.get(r.kpi_assignment_id) ?? null,
          indicator: indMap.get(r.kpi_id) ?? null,
        }));

      res.json({ realizations: scoped });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat realisasi KPI.');
    }
  });

  router.post('/kpi/realizations/calculate-phase4', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const kpi_assignment_id = String(req.body?.kpi_assignment_id ?? '').trim();
      const period = String(req.body?.period ?? '').trim();
      if (!kpi_assignment_id || !period) {
        res.status(400).json({ error: 'KPI Assignment dan periode wajib dipilih.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_ASSIGNMENTS',
        'KPI_INDICATORS',
        'WORK_ASSIGNMENTS',
        'WORK_ASSIGNMENT_MEMBERS',
        'WORK_VERIFICATIONS',
        'WORK_ORDERS',
        'WORK_LOGS',
        'CHECKLIST_SUBMISSIONS',
        'EVIDENCE',
      ]);

      const assignments = (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[];
      const asg = assignments.find((a) => a.kpi_assignment_id === kpi_assignment_id);
      if (!asg) {
        res.status(404).json({ error: 'Penetapan KPI tidak ditemukan.' });
        return;
      }

      if (ctx.role === 'STAFF' && asg.user_id !== ctx.userRecord!.user_id) {
        res.status(403).json({ error: 'Anda tidak berhak menghitung KPI milik pengguna lain.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && asg.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Anda tidak berhak menghitung KPI unit lain.' });
        return;
      }

      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const ind = indicators.find((i) => i.kpi_id === asg.kpi_id);
      if (!ind) {
        res.status(404).json({ error: 'Indikator KPI Master tidak ditemukan.' });
        return;
      }

      const autoResult = calculatePhase4AutoRealization({
        indicator: ind,
        unitId: asg.unit_id,
        userId: asg.assignment_level === 'INDIVIDUAL' ? asg.user_id : undefined,
        period,
        workAssignments: (data['WORK_ASSIGNMENTS'] ?? []) as unknown as WorkAssignmentRecord[],
        workMembers: (data['WORK_ASSIGNMENT_MEMBERS'] ?? []) as unknown as WorkAssignmentMemberRecord[],
        workVerifications: (data['WORK_VERIFICATIONS'] ?? []) as unknown as WorkVerificationRecord[],
        workOrders: (data['WORK_ORDERS'] ?? []) as unknown as WorkOrderRecord[],
        workLogs: (data['WORK_LOGS'] ?? []) as unknown as WorkLogRecord[],
        checklistSubmissions: (data['CHECKLIST_SUBMISSIONS'] ?? []) as unknown as ChecklistSubmissionRecord[],
        evidences: (data['EVIDENCE'] ?? []) as unknown as EvidenceRecord[],
      });

      const calc = computeKpiAchievement({
        measurementType: ind.measurement_type,
        direction: asg.direction || ind.direction,
        targetRaw: asg.target,
        actualRaw: autoResult.actual_value,
        maxCapPct: parseFloat(asg.max_cap_pct || ind.max_cap_pct || '100'),
        ratingScaleMax: parseFloat(ind.rating_scale_max || '5'),
        zeroActualPolicy: ind.zero_actual_policy,
        explicitNa: autoResult.actual_value === 'N/A',
      });

      const weight = parseFloat(asg.weight) || 0;
      const weightedScore =
        calc.is_na || calc.kpi_score === null ? 0 : round2((calc.kpi_score * weight) / 100);

      res.json({
        autoResult,
        calculation: {
          ...calc,
          weighted_score: weightedScore,
          target_snapshot: asg.target,
          weight,
        },
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menarik data realisasi otomatis dari Phase 4.');
    }
  });

  router.post('/kpi/realizations', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const kpi_assignment_id = String(req.body?.kpi_assignment_id ?? '').trim();
      const period = String(req.body?.period ?? '').trim();
      const submitNow = req.body?.submit === true;
      const explicitNa = req.body?.is_na === true || String(req.body?.actual_value ?? '').trim().toUpperCase() === 'N/A';
      const excluded_reason = String(req.body?.excluded_reason ?? '').trim();

      if (!kpi_assignment_id || !period) {
        res.status(400).json({ error: 'KPI Assignment dan periode pengukuran wajib diisi.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_ASSIGNMENTS',
        'KPI_INDICATORS',
        'KPI_REALIZATIONS',
        'PERFORMANCE_SUMMARIES',
        'KPI_SCORING_CONFIG',
        'WORK_ASSIGNMENTS',
        'WORK_ASSIGNMENT_MEMBERS',
        'WORK_VERIFICATIONS',
        'WORK_ORDERS',
        'WORK_LOGS',
        'CHECKLIST_SUBMISSIONS',
        'EVIDENCE',
      ]);

      const assignments = (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[];
      const asg = assignments.find((a) => a.kpi_assignment_id === kpi_assignment_id);
      if (!asg) {
        res.status(404).json({ error: 'Penetapan KPI tidak ditemukan.' });
        return;
      }

      if (asg.approval_status !== 'Approved' && asg.is_test_data !== 'true') {
        res.status(400).json({
          error: `KPI "${asg.kpi_assignment_id}" berstatus "${asg.approval_status}". Target dan bobot harus disetujui GA Manager sebelum realisasi dicatat.`,
        });
        return;
      }

      if (ctx.role === 'STAFF' && asg.user_id !== ctx.userRecord!.user_id) {
        res.status(403).json({ error: 'Staff hanya dapat mengisi realisasi KPI miliknya sendiri.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && asg.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat mengelola realisasi unitnya sendiri.' });
        return;
      }

      const isTestData = asg.is_test_data === 'true';
      const summaries = (data['PERFORMANCE_SUMMARIES'] ?? []) as unknown as PerformanceSummaryRecord[];
      const lockedSummary = summaries.find(
        (s) =>
          s.assignment_level === asg.assignment_level &&
          s.unit_id === asg.unit_id &&
          (s.user_id || '') === (asg.user_id || '') &&
          s.period === period &&
          (s.is_test_data === 'true') === isTestData &&
          s.review_status === 'Finalized'
      );
      if (lockedSummary) {
        res.status(400).json({
          error:
            'Penilaian kinerja periode ini telah Finalized. Tidak dapat menambah atau mengubah realisasi tanpa prosedur koreksi GA Manager.',
        });
        return;
      }

      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const ind = indicators.find((i) => i.kpi_id === asg.kpi_id);
      if (!ind) {
        res.status(404).json({ error: 'Indikator KPI Master tidak ditemukan.' });
        return;
      }

      let actualRaw = String(req.body?.actual_value ?? '').trim();
      let evidence_reference = String(req.body?.evidence_reference ?? '').trim();
      let evidence_id = String(req.body?.evidence_id ?? '').trim();
      let notes = String(req.body?.notes ?? '').trim();
      let data_source = ind.data_source || 'Manual Input';
      let isNaFinal = explicitNa;

      // Auto-pull Phase 4 when source is Phase 4 and auto_pull is requested
      if (data_source !== 'Manual Input' && data_source !== 'Other Approved Data Sources' && req.body?.auto_pull === true) {
        const autoRes = calculatePhase4AutoRealization({
          indicator: ind,
          unitId: asg.unit_id,
          userId: asg.assignment_level === 'INDIVIDUAL' ? asg.user_id : undefined,
          period,
          workAssignments: (data['WORK_ASSIGNMENTS'] ?? []) as unknown as WorkAssignmentRecord[],
          workMembers: (data['WORK_ASSIGNMENT_MEMBERS'] ?? []) as unknown as WorkAssignmentMemberRecord[],
          workVerifications: (data['WORK_VERIFICATIONS'] ?? []) as unknown as WorkVerificationRecord[],
          workOrders: (data['WORK_ORDERS'] ?? []) as unknown as WorkOrderRecord[],
          workLogs: (data['WORK_LOGS'] ?? []) as unknown as WorkLogRecord[],
          checklistSubmissions: (data['CHECKLIST_SUBMISSIONS'] ?? []) as unknown as ChecklistSubmissionRecord[],
          evidences: (data['EVIDENCE'] ?? []) as unknown as EvidenceRecord[],
        });
        actualRaw = autoRes.actual_value;
        isNaFinal = autoRes.actual_value === 'N/A';
        evidence_reference = evidence_reference || autoRes.evidence_reference;
        evidence_id = evidence_id || autoRes.evidence_id;
        notes = notes || autoRes.summary_note;
      }

      if (
        submitNow &&
        !isNaFinal &&
        data_source === 'Manual Input' &&
        !evidence_reference &&
        !evidence_id
      ) {
        res.status(400).json({
          error: 'Realisasi input manual wajib menyertakan referensi sumber atau unggahan bukti (Google Drive) sebelum disubmit.',
        });
        return;
      }

      if (isNaFinal && submitNow && !excluded_reason) {
        res.status(400).json({ error: 'Alasan status N/A wajib diisi untuk menjaga transparansi audit bobot.' });
        return;
      }

      const calc = computeKpiAchievement({
        measurementType: ind.measurement_type,
        direction: asg.direction || ind.direction,
        targetRaw: asg.target,
        actualRaw,
        maxCapPct: parseFloat(asg.max_cap_pct || ind.max_cap_pct || '100'),
        ratingScaleMax: parseFloat(ind.rating_scale_max || '5'),
        zeroActualPolicy: ind.zero_actual_policy,
        explicitNa: isNaFinal,
      });

      const weight = parseFloat(asg.weight) || 0;
      const weightedScore =
        calc.is_na || calc.kpi_score === null ? 0 : round2((calc.kpi_score * weight) / 100);

      const allReal = (data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization);
      const existingReal = allReal.find(
        (r) =>
          r.kpi_assignment_id === kpi_assignment_id &&
          (r.period || r.period_month) === period &&
          (r.is_test_data === 'true') === isTestData
      );
      if (existingReal) {
        res.status(409).json({
          error: `Realisasi untuk indikator ini pada periode ${period} sudah tercatat (${existingReal.realization_id}). Silakan edit baris yang sudah ada.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const realization_id = generateNextId(
        'KPR',
        allReal.map((r) => r.realization_id)
      );
      const nextStatus = submitNow ? 'Submitted' : 'Draft';

      const record: KpiRealizationRecord = {
        realization_id,
        kpi_assignment_id,
        kpi_id: asg.kpi_id,
        unit_id: asg.unit_id,
        user_id: asg.user_id || '',
        period,
        period_month: period,
        target_snapshot: asg.target,
        actual_value: calc.is_na ? 'N/A' : actualRaw,
        achievement_percentage:
          calc.is_na || calc.achievement_percentage === null ? 'N/A' : String(calc.achievement_percentage),
        achievement_pct: calc.is_na || calc.kpi_score === null ? 'N/A' : String(calc.kpi_score),
        kpi_score: calc.is_na || calc.kpi_score === null ? 'N/A' : String(calc.kpi_score),
        weighted_score: String(weightedScore),
        evidence_reference,
        evidence_id,
        data_source,
        notes,
        submitted_by: ctx.userRecord!.user_id,
        submitted_at: submitNow ? now : '',
        verification_status: nextStatus,
        status: nextStatus,
        verified_by: '',
        verified_at: '',
        is_na: calc.is_na ? 'true' : 'false',
        excluded_reason: calc.is_na ? excluded_reason : '',
        calculation_snapshot_json: JSON.stringify({
          formula_note: calc.formula_note,
          target: asg.target,
          actual: actualRaw,
          direction: asg.direction || ind.direction,
          max_cap_pct: asg.max_cap_pct || ind.max_cap_pct,
          weight,
        }),
        is_test_data: isTestData ? 'true' : 'false',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'KPI_REALIZATIONS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'KPI_REALIZATIONS', schema.headers, [
        record as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: submitNow ? 'SUBMIT_KPI_REALIZATION' : 'CREATE_KPI_REALIZATION',
        entityType: 'KPI_REALIZATION',
        entityId: realization_id,
        unitId: asg.unit_id,
        summary: `${submitNow ? 'Submit' : 'Simpan draft'} realisasi KPI ${ind.kpi_code} periode ${period} (Aktual: ${record.actual_value}, Skor: ${record.kpi_score})`,
      });

      res.status(201).json({ realization: record, calculation: calc });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan realisasi KPI.');
    }
  });

  router.put('/kpi/realizations/:id', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const id = req.params.id;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_REALIZATIONS',
        'KPI_ASSIGNMENTS',
        'KPI_INDICATORS',
        'PERFORMANCE_SUMMARIES',
      ]);

      const allReal = (data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization);
      const current = allReal.find((r) => r.realization_id === id);
      if (!current) {
        res.status(404).json({ error: 'Realisasi KPI tidak ditemukan.' });
        return;
      }

      if (ctx.role === 'STAFF' && current.user_id !== ctx.userRecord!.user_id && current.submitted_by !== ctx.userRecord!.user_id) {
        res.status(403).json({ error: 'Anda hanya dapat mengedit realisasi milik sendiri.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && current.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Anda tidak dapat mengedit realisasi unit lain.' });
        return;
      }

      if (!['Draft', 'Revision Required'].includes(current.verification_status)) {
        res.status(400).json({
          error: `Realisasi berstatus "${current.verification_status}" tidak dapat diedit langsung (hanya Draft atau Revision Required sebelum disubmit).`,
        });
        return;
      }

      const assignments = (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[];
      const asg = assignments.find((a) => a.kpi_assignment_id === current.kpi_assignment_id);
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const ind = indicators.find((i) => i.kpi_id === current.kpi_id);
      if (!asg || !ind) {
        res.status(404).json({ error: 'Referensi Assignment / KPI Master tidak ditemukan.' });
        return;
      }

      const actualRaw =
        req.body?.actual_value !== undefined ? String(req.body.actual_value).trim() : current.actual_value;
      const explicitNa =
        req.body?.is_na === true || actualRaw.toUpperCase() === 'N/A';
      const evidence_reference =
        req.body?.evidence_reference !== undefined
          ? String(req.body.evidence_reference).trim()
          : current.evidence_reference;
      const evidence_id =
        req.body?.evidence_id !== undefined ? String(req.body.evidence_id).trim() : current.evidence_id;
      const notes = req.body?.notes !== undefined ? String(req.body.notes).trim() : current.notes;
      const excluded_reason =
        req.body?.excluded_reason !== undefined
          ? String(req.body.excluded_reason).trim()
          : current.excluded_reason;

      const calc = computeKpiAchievement({
        measurementType: ind.measurement_type,
        direction: asg.direction || ind.direction,
        targetRaw: asg.target,
        actualRaw,
        maxCapPct: parseFloat(asg.max_cap_pct || ind.max_cap_pct || '100'),
        ratingScaleMax: parseFloat(ind.rating_scale_max || '5'),
        zeroActualPolicy: ind.zero_actual_policy,
        explicitNa,
      });
      const weight = parseFloat(asg.weight) || 0;
      const weightedScore =
        calc.is_na || calc.kpi_score === null ? 0 : round2((calc.kpi_score * weight) / 100);

      const now = new Date().toISOString();
      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_REALIZATIONS',
        'realization_id',
        id,
        {
          target_snapshot: asg.target,
          actual_value: calc.is_na ? 'N/A' : actualRaw,
          achievement_percentage:
            calc.is_na || calc.achievement_percentage === null ? 'N/A' : String(calc.achievement_percentage),
          achievement_pct: calc.is_na || calc.kpi_score === null ? 'N/A' : String(calc.kpi_score),
          kpi_score: calc.is_na || calc.kpi_score === null ? 'N/A' : String(calc.kpi_score),
          weighted_score: String(weightedScore),
          evidence_reference,
          evidence_id,
          notes,
          is_na: calc.is_na ? 'true' : 'false',
          excluded_reason: calc.is_na ? excluded_reason : '',
          calculation_snapshot_json: JSON.stringify({
            formula_note: calc.formula_note,
            target: asg.target,
            actual: actualRaw,
            direction: asg.direction || ind.direction,
            max_cap_pct: asg.max_cap_pct || ind.max_cap_pct,
            weight,
          }),
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );

      res.json({ realization: normalizeRealization(updated as unknown as Record<string, string>) });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui realisasi KPI.');
    }
  });

  router.post('/kpi/realizations/:id/submit', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const id = req.params.id;
      const raw = await readSheetObjects<Record<string, string>>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_REALIZATIONS',
        false
      );
      const current = raw.map(normalizeRealization).find((r) => r.realization_id === id);
      if (!current) {
        res.status(404).json({ error: 'Realisasi KPI tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'STAFF' && current.user_id !== ctx.userRecord!.user_id && current.submitted_by !== ctx.userRecord!.user_id) {
        res.status(403).json({ error: 'Akses submit ditolak.' });
        return;
      }
      if (!['Draft', 'Revision Required'].includes(current.verification_status)) {
        res.status(400).json({ error: `Status saat ini "${current.verification_status}" sudah diajukan.` });
        return;
      }
      if (
        current.is_na !== 'true' &&
        current.data_source === 'Manual Input' &&
        !current.evidence_reference &&
        !current.evidence_id
      ) {
        res.status(400).json({
          error: 'Realisasi input manual wajib menyertakan referensi bukti atau unggahan Drive sebelum disubmit.',
        });
        return;
      }

      const now = new Date().toISOString();
      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_REALIZATIONS',
        'realization_id',
        id,
        {
          verification_status: 'Submitted',
          status: 'Submitted',
          submitted_by: ctx.userRecord!.user_id,
          submitted_at: now,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'SUBMIT_KPI_REALIZATION',
        entityType: 'KPI_REALIZATION',
        entityId: id,
        unitId: current.unit_id,
        summary: `Mengajukan realisasi KPI ${id} untuk verifikasi`,
      });

      res.json({ realization: normalizeRealization(updated as unknown as Record<string, string>) });
    } catch (err) {
      sendRouteError(res, err, 'Gagal submit realisasi KPI.');
    }
  });

  router.post('/kpi/realizations/:id/verify', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (ctx.role === 'STAFF') {
        res.status(403).json({ error: 'Staff tidak berwenang memverifikasi realisasi KPI.' });
        return;
      }
      const id = req.params.id;
      const decision = req.body?.decision === 'Revision Required' ? 'Revision Required' : 'Verified';
      const notes = String(req.body?.notes ?? '').trim();

      if (decision === 'Revision Required' && !notes) {
        res.status(400).json({ error: 'Catatan perbaikan wajib diisi saat mengembalikan realisasi.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_REALIZATIONS',
        'KPI_ASSIGNMENTS',
        'KPI_INDICATORS',
        'KPI_SCORING_CONFIG',
      ]);

      const allReal = (data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization);
      const current = allReal.find((r) => r.realization_id === id);
      if (!current) {
        res.status(404).json({ error: 'Realisasi KPI tidak ditemukan.' });
        return;
      }
      if (!canManageUnitScope(ctx, current.unit_id)) {
        res.status(403).json({ error: 'Anda tidak berhak memverifikasi KPI unit lain.' });
        return;
      }

      // Strict non-self-verification enforcement
      const actorId = ctx.userRecord!.user_id;
      if (
        (current.submitted_by === actorId || current.user_id === actorId) &&
        ctx.role !== 'SUPER_ADMIN'
      ) {
        res.status(403).json({
          error: 'Pengirim atau pemilik KPI tidak diperbolehkan memverifikasi realisasinya sendiri.',
        });
        return;
      }

      const now = new Date().toISOString();
      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'KPI_REALIZATIONS',
        'realization_id',
        id,
        {
          verification_status: decision,
          status: decision,
          verified_by: actorId,
          verified_at: now,
          notes: notes ? `${current.notes ? `${current.notes}\n` : ''}[Verifikasi: ${notes}]` : current.notes,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );

      // Recalculate and sync PERFORMANCE_SUMMARIES package snapshot
      const assignments = (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[];
      const asg = assignments.find((a) => a.kpi_assignment_id === current.kpi_assignment_id);
      if (asg) {
        const isTest = current.is_test_data === 'true';
        const pkgAssignments = assignments.filter(
          (a) =>
            a.assignment_level === asg.assignment_level &&
            a.unit_id === asg.unit_id &&
            (a.user_id || '') === (asg.user_id || '') &&
            a.measurement_period === asg.measurement_period &&
            (a.is_test_data === 'true') === isTest
        );
        const normalizedAll = allReal.map((r) =>
          r.realization_id === id ? normalizeRealization(updated as unknown as Record<string, string>) : r
        );
        const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
        const scoringConfigs = (data['KPI_SCORING_CONFIG'] ?? []) as unknown as KpiScoringConfigRecord[];
        const pkg = computePackagePerformance({
          assignmentLevel: asg.assignment_level === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'UNIT',
          unitId: asg.unit_id,
          userId: asg.user_id || '',
          period: current.period,
          assignments: pkgAssignments,
          realizations: normalizedAll.filter((r) => (r.is_test_data === 'true') === isTest),
          indicatorsById: new Map(indicators.map((i) => [i.kpi_id, i])),
          scoringConfigs,
          onlyVerifiedRealizations: true,
        });
        await upsertPackageSummary({
          accessToken: ctx.accessToken,
          spreadsheetId: ctx.spreadsheetId!,
          actorEmail: ctx.identity.email,
          pkg,
          isTestData: isTest,
        });
      }

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: actorId,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: decision === 'Verified' ? 'VERIFY_KPI_REALIZATION' : 'RETURN_KPI_REALIZATION',
        entityType: 'KPI_REALIZATION',
        entityId: id,
        unitId: current.unit_id,
        summary: `${decision === 'Verified' ? 'Memverifikasi' : 'Mengembalikan untuk revisi'} realisasi KPI ${id}`,
      });

      res.json({ realization: normalizeRealization(updated as unknown as Record<string, string>) });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memverifikasi realisasi KPI.');
    }
  });

  router.post(
    '/kpi/realizations/:id/upload-evidence',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const id = req.params.id;
        const file_name = String(req.body?.file_name ?? '').trim();
        const mime_type = String(req.body?.mime_type ?? '').trim();
        const file_base64 = String(req.body?.file_base64 ?? '').trim();
        const description = String(req.body?.description ?? '').trim();

        if (!file_name || !mime_type || !file_base64) {
          res.status(400).json({ error: 'Berkas bukti wajib dipilih.' });
          return;
        }
        const ext = file_name.split('.').pop()?.toLowerCase() ?? '';
        if (
          !ALLOWED_EVIDENCE_EXTENSIONS.includes(ext as (typeof ALLOWED_EVIDENCE_EXTENSIONS)[number]) ||
          !ALLOWED_EVIDENCE_MIME_TYPES.has(mime_type)
        ) {
          res.status(400).json({ error: 'Format bukti harus JPG, PNG, atau PDF.' });
          return;
        }
        const rawB64 = file_base64.replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(rawB64, 'base64');
        if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_SIZE_BYTES) {
          res.status(400).json({ error: 'Ukuran bukti maksimal 4 MB.' });
          return;
        }

        const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
          'KPI_REALIZATIONS',
          'UNITS',
          'EVIDENCE',
        ]);
        const current = (data['KPI_REALIZATIONS'] ?? [])
          .map(normalizeRealization)
          .find((r) => r.realization_id === id);
        if (!current) {
          res.status(404).json({ error: 'Realisasi KPI tidak ditemukan.' });
          return;
        }
        if (ctx.role === 'STAFF' && current.user_id !== ctx.userRecord!.user_id && current.submitted_by !== ctx.userRecord!.user_id) {
          res.status(403).json({ error: 'Akses unggah bukti ditolak.' });
          return;
        }
        if (ctx.role === 'UNIT_HEAD' && current.unit_id !== ctx.unitId) {
          res.status(403).json({ error: 'Tidak dapat mengunggah bukti untuk unit lain.' });
          return;
        }

        const unit = ((data['UNITS'] ?? []) as unknown as UnitRecord[]).find(
          (u) => u.unit_id === current.unit_id
        );
        const targetFolderId = await resolveWorkEvidenceFolder(ctx.accessToken, unit?.unit_code);
        const uploaded = await uploadFileToDrive(ctx.accessToken, {
          fileName: file_name,
          mimeType: mime_type,
          buffer,
          parentFolderId: targetFolderId,
          description: description || `Bukti Realisasi KPI ${id}`,
        });

        const now = new Date().toISOString();
        const existingEv = (data['EVIDENCE'] ?? []) as unknown as EvidenceRecord[];
        const evidence_id = generateNextId('EVD', existingEv.map((e) => e.evidence_id));
        const evRecord: EvidenceRecord = {
          evidence_id,
          work_id: '',
          work_order_id: '',
          work_log_id: '',
          checklist_submission_id: '',
          file_name: uploaded.name,
          evidence_type: 'Dokumen',
          description: description || `Bukti Realisasi KPI ${id} (${current.period})`,
          drive_file_id: uploaded.id,
          drive_file_url: uploaded.webViewLink,
          drive_url: uploaded.webViewLink,
          mime_type: uploaded.mimeType,
          file_size: uploaded.size,
          uploaded_by: ctx.userRecord!.user_id,
          uploaded_at: now,
          unit_id: current.unit_id,
          status: 'Aktif',
          created_at: now,
          created_by: ctx.identity.email,
          updated_at: now,
          updated_by: ctx.identity.email,
        };
        const evSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'EVIDENCE')!;
        await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'EVIDENCE', evSchema.headers, [
          evRecord as unknown as Record<string, unknown>,
        ]);

        const updatedReal = await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'KPI_REALIZATIONS',
          'realization_id',
          id,
          {
            evidence_id,
            evidence_reference: current.evidence_reference
              ? `${current.evidence_reference} | Drive: ${uploaded.name} (${evidence_id})`
              : `Drive: ${uploaded.name} (${evidence_id})`,
            updated_at: now,
            updated_by: ctx.identity.email,
          }
        );

        await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
          actorUserId: ctx.userRecord!.user_id,
          actorEmail: ctx.identity.email,
          actorRole: ctx.role!,
          action: 'UPLOAD_KPI_EVIDENCE',
          entityType: 'KPI_REALIZATION',
          entityId: id,
          unitId: current.unit_id,
          summary: `Mengunggah bukti Drive ${uploaded.name} (${evidence_id}) untuk realisasi ${id}`,
        });

        res.json({
          evidence: evRecord,
          realization: normalizeRealization(updatedReal as unknown as Record<string, string>),
        });
      } catch (err) {
        sendRouteError(res, err, 'Gagal mengunggah bukti KPI ke Google Drive.');
      }
    }
  );

  // ==============================================================
  // 4. PERFORMANCE CALCULATION & DASHBOARDS (UNIT & INDIVIDUAL)
  // ==============================================================
  router.post('/kpi/performance/calculate', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const assignment_level =
        String(req.body?.assignment_level ?? 'UNIT').trim().toUpperCase() === 'INDIVIDUAL'
          ? 'INDIVIDUAL'
          : 'UNIT';
      const unit_id = isManagerOrAdmin(ctx.role)
        ? String(req.body?.unit_id ?? ctx.unitId ?? '').trim()
        : ctx.unitId!;
      const user_id = assignment_level === 'INDIVIDUAL'
        ? ctx.role === 'STAFF'
          ? ctx.userRecord!.user_id
          : String(req.body?.user_id ?? '').trim()
        : '';
      const period = String(req.body?.period ?? '').trim();
      const isTest = req.body?.is_test_data === true || req.body?.is_test_data === 'true';

      if (!unit_id || !period) {
        res.status(400).json({ error: 'Unit dan periode penilaian wajib diisi.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_ASSIGNMENTS',
        'KPI_REALIZATIONS',
        'KPI_INDICATORS',
        'KPI_SCORING_CONFIG',
        'PERFORMANCE_SUMMARIES',
      ]);

      const assignments = filterTestRows(
        (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[],
        isTest
      ).filter(
        (a) =>
          a.assignment_level === assignment_level &&
          a.unit_id === unit_id &&
          (a.user_id || '') === user_id &&
          (a.approval_status === 'Approved' || isTest)
      );
      const realizations = filterTestRows((data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization), isTest);
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const configs = (data['KPI_SCORING_CONFIG'] ?? []) as unknown as KpiScoringConfigRecord[];
      const summaries = filterTestRows(
        (data['PERFORMANCE_SUMMARIES'] ?? []) as unknown as PerformanceSummaryRecord[],
        isTest
      );
      const existingSummary =
        summaries.find(
          (s) =>
            s.assignment_level === assignment_level &&
            s.unit_id === unit_id &&
            (s.user_id || '') === user_id &&
            s.period === period
        ) ?? null;

      const pkg = computePackagePerformance({
        assignmentLevel: assignment_level,
        unitId: unit_id,
        userId: user_id,
        period,
        assignments,
        realizations,
        indicatorsById: new Map(indicators.map((i) => [i.kpi_id, i])),
        scoringConfigs: configs,
        summaryRecord: existingSummary,
        onlyVerifiedRealizations: req.body?.include_unverified !== true,
      });

      let savedSummary = existingSummary;
      if (req.body?.persist !== false && assignments.length > 0) {
        savedSummary = await upsertPackageSummary({
          accessToken: ctx.accessToken,
          spreadsheetId: ctx.spreadsheetId!,
          actorEmail: ctx.identity.email,
          pkg,
          isTestData: isTest,
        });
      }

      res.json({ packageSummary: { ...pkg, summary_record: savedSummary } });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menghitung skor kinerja.');
    }
  });

  router.get('/kpi/performance/unit-dashboard', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (ctx.role === 'STAFF') {
        res.status(403).json({
          error: 'Dashboard kinerja unit hanya dapat diakses oleh Unit Head, GA Manager, dan Super Admin.',
        });
        return;
      }

      const period = String(req.query.period ?? new Date().toISOString().slice(0, 7)).trim();
      const filterUnit = String(req.query.unit_id ?? '').trim();
      const filterCategory = String(req.query.category ?? '').trim();
      const includeTest = req.query.include_test === 'true';

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'UNITS',
        'KPI_INDICATORS',
        'KPI_ASSIGNMENTS',
        'KPI_REALIZATIONS',
        'KPI_SCORING_CONFIG',
        'PERFORMANCE_SUMMARIES',
        'WORK_ASSIGNMENTS',
        'WORK_VERIFICATIONS',
        'CHECKLIST_SUBMISSIONS',
      ]);

      const units = ((data['UNITS'] ?? []) as unknown as UnitRecord[]).filter((u) => u.status !== 'Archived');
      const scopedUnits = isManagerOrAdmin(ctx.role)
        ? filterUnit
          ? units.filter((u) => u.unit_id === filterUnit)
          : units
        : units.filter((u) => u.unit_id === ctx.unitId);

      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const indMap = new Map(indicators.map((i) => [i.kpi_id, i]));
      const allAssignments = filterTestRows(
        (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[],
        includeTest
      ).filter((a) => a.assignment_level === 'UNIT' && (a.approval_status === 'Approved' || includeTest));
      const allReals = filterTestRows((data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization), includeTest);
      const configs = (data['KPI_SCORING_CONFIG'] ?? []) as unknown as KpiScoringConfigRecord[];
      const summaries = filterTestRows(
        (data['PERFORMANCE_SUMMARIES'] ?? []) as unknown as PerformanceSummaryRecord[],
        includeTest
      );

      const workAssignments = (data['WORK_ASSIGNMENTS'] ?? []) as unknown as WorkAssignmentRecord[];
      const workVerifications = (data['WORK_VERIFICATIONS'] ?? []) as unknown as WorkVerificationRecord[];
      const approvedWorkIds = new Set(
        workVerifications.filter((v) => v.result === 'Approved').map((v) => v.work_id)
      );
      const checklistSubs = (data['CHECKLIST_SUBMISSIONS'] ?? []) as unknown as ChecklistSubmissionRecord[];

      const targetVsActual: UnitPerformanceDashboardPayload['charts']['target_vs_actual'] = [];
      const allKpiScoresForRanking: Array<{
        kpi_code: string;
        kpi_name: string;
        unit_name: string;
        kpi_score: number;
        achievement_pct: number;
        target: number;
        actual: number;
      }> = [];
      const categoryCounts = new Map<string, { count: number; color_token: string }>();

      const unitCards = scopedUnits.map((u) => {
        const uAssign = allAssignments.filter((a) => {
          if (a.unit_id !== u.unit_id) return false;
          if (filterCategory) {
            const ind = indMap.get(a.kpi_id);
            if (!ind || ind.category !== filterCategory) return false;
          }
          return true;
        });

        const summaryRow =
          summaries.find(
            (s) => s.assignment_level === 'UNIT' && s.unit_id === u.unit_id && s.period === period
          ) ?? null;

        const pkg = computePackagePerformance({
          assignmentLevel: 'UNIT',
          unitId: u.unit_id,
          userId: '',
          period,
          assignments: uAssign,
          realizations: allReals,
          indicatorsById: indMap,
          scoringConfigs: configs,
          summaryRecord: summaryRow,
          onlyVerifiedRealizations: false,
        });

        // Category scores for Service Performance & Improvement Performance
        const catBucket = { Service: [] as number[], Improvement: [] as number[] };
        for (const a of uAssign) {
          const ind = indMap.get(a.kpi_id);
          const rel = allReals.find(
            (r) =>
              r.kpi_assignment_id === a.kpi_assignment_id &&
              matchesPeriod(r.period || r.period_month, period)
          );
          const scoreNum = rel && rel.is_na !== 'true' ? parseFloat(rel.kpi_score || rel.achievement_pct) : NaN;
          const achNum = rel && rel.is_na !== 'true' ? parseFloat(rel.achievement_percentage || rel.achievement_pct) : NaN;
          const actualNum = rel && rel.is_na !== 'true' ? parseFloat(rel.actual_value) : NaN;
          const targetNum = parseFloat(a.target) || 0;

          if (ind && Number.isFinite(scoreNum)) {
            if (ind.category === 'Service Performance') catBucket.Service.push(scoreNum);
            if (ind.category === 'Improvement Performance') catBucket.Improvement.push(scoreNum);
            allKpiScoresForRanking.push({
              kpi_code: ind.kpi_code,
              kpi_name: ind.indicator_name,
              unit_name: u.unit_name,
              kpi_score: round2(scoreNum),
              achievement_pct: Number.isFinite(achNum) ? round2(achNum) : round2(scoreNum),
              target: targetNum,
              actual: Number.isFinite(actualNum) ? actualNum : 0,
            });
          }

          targetVsActual.push({
            kpi_code: ind?.kpi_code || a.kpi_id,
            kpi_name: ind?.indicator_name || a.kpi_id,
            unit_code: u.unit_code,
            target: targetNum,
            actual: Number.isFinite(actualNum) ? actualNum : 0,
            achievement_pct: Number.isFinite(achNum) ? round2(achNum) : null,
            kpi_score: Number.isFinite(scoreNum) ? round2(scoreNum) : null,
            direction: a.direction,
            status_band: determineStatusBand(Number.isFinite(scoreNum) ? scoreNum : null, !Number.isFinite(scoreNum)),
          });
        }

        const catKey = pkg.performance_category;
        const prevCat = categoryCounts.get(catKey) || { count: 0, color_token: pkg.color_token };
        categoryCounts.set(catKey, { count: prevCat.count + 1, color_token: pkg.color_token });

        // Phase 4 operational compliance & work completion for the selected period
        const uWorks = workAssignments.filter(
          (w) =>
            w.unit_id === u.unit_id &&
            !['Cancelled', 'Draft'].includes(w.status) &&
            matchesPeriod(w.due_date || w.start_date || w.created_at, period)
        );
        const uVerifiedWorks = uWorks.filter((w) => w.status === 'Completed' && approvedWorkIds.has(w.work_id));
        const workCompletionPct =
          uWorks.length > 0 ? round2((uVerifiedWorks.length / uWorks.length) * 100) : null;

        const uChecklists = checklistSubs.filter(
          (c) =>
            c.unit_id === u.unit_id &&
            c.status === 'Verified' &&
            matchesPeriod(c.scheduled_date || c.submitted_at, period)
        );
        const chkNums = uChecklists
          .map((c) => parseFloat(c.compliance_percentage))
          .filter((n) => Number.isFinite(n));
        const opCompliancePct =
          chkNums.length > 0 ? round2(chkNums.reduce((a, b) => a + b, 0) / chkNums.length) : null;

        return {
          unit_id: u.unit_id,
          unit_code: u.unit_code,
          unit_name: u.unit_name,
          total_score: pkg.total_score,
          performance_category: pkg.performance_category,
          color_token: pkg.color_token,
          target_achievement_pct: pkg.avg_achievement_pct,
          kpi_count: pkg.indicator_count,
          achieved_count: pkg.achieved_count,
          not_achieved_count: pkg.not_achieved_count,
          na_count: pkg.not_applicable_count,
          total_weight: pkg.total_assigned_weight,
          weight_valid: pkg.weight_valid,
          operational_compliance_pct: opCompliancePct,
          work_completion_pct: workCompletionPct,
          service_performance_score:
            catBucket.Service.length > 0
              ? round2(catBucket.Service.reduce((a, b) => a + b, 0) / catBucket.Service.length)
              : null,
          improvement_performance_score:
            catBucket.Improvement.length > 0
              ? round2(catBucket.Improvement.reduce((a, b) => a + b, 0) / catBucket.Improvement.length)
              : null,
          review_status: summaryRow?.review_status || 'In Progress',
        };
      });

      // Overall KPI averages across scoped units
      const evaluatedUnits = unitCards.filter((u) => u.achieved_count + u.not_achieved_count > 0);
      const avgUnitScore =
        evaluatedUnits.length > 0
          ? round2(evaluatedUnits.reduce((s, u) => s + u.total_score, 0) / evaluatedUnits.length)
          : 0;
      const totalKpis = unitCards.reduce((s, u) => s + u.kpi_count, 0);
      const achievedKpis = unitCards.reduce((s, u) => s + u.achieved_count, 0);
      const notAchievedKpis = unitCards.reduce((s, u) => s + u.not_achieved_count, 0);
      const naKpis = unitCards.reduce((s, u) => s + u.na_count, 0);
      const targetAchAvg =
        evaluatedUnits.length > 0
          ? round2(evaluatedUnits.reduce((s, u) => s + u.target_achievement_pct, 0) / evaluatedUnits.length)
          : 0;

      const compVals = unitCards.map((u) => u.operational_compliance_pct).filter((v): v is number => v !== null);
      const workVals = unitCards.map((u) => u.work_completion_pct).filter((v): v is number => v !== null);
      const svcVals = unitCards.map((u) => u.service_performance_score).filter((v): v is number => v !== null);
      const impVals = unitCards.map((u) => u.improvement_performance_score).filter((v): v is number => v !== null);

      // Monthly trend for selected year or across months
      const yearPrefix = /^\d{4}/.exec(period)?.[0] || '';
      const scopedUnitIdSet = new Set(scopedUnits.map((u) => u.unit_id));
      const monthBuckets = new Map<string, number[]>();
      for (const r of allReals) {
        if (!scopedUnitIdSet.has(r.unit_id)) continue;
        if (r.is_na === 'true') continue;
        const p = r.period || r.period_month;
        if (!/^\d{4}-\d{2}/.test(p)) continue;
        if (yearPrefix && !p.startsWith(yearPrefix)) continue;
        const sc = parseFloat(r.kpi_score || r.achievement_pct);
        if (!Number.isFinite(sc)) continue;
        const ym = p.slice(0, 7);
        const arr = monthBuckets.get(ym) || [];
        arr.push(sc);
        monthBuckets.set(ym, arr);
      }
      const monthlyTrend = Array.from(monthBuckets.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([p, vals]) => ({
          period: p,
          score: round2(vals.reduce((s, v) => s + v, 0) / vals.length),
          target: 90,
        }));

      const topKpis = [...allKpiScoresForRanking]
        .sort((a, b) => b.kpi_score - a.kpi_score)
        .slice(0, 5)
        .map((x) => ({
          kpi_code: x.kpi_code,
          kpi_name: x.kpi_name,
          unit_name: x.unit_name,
          kpi_score: x.kpi_score,
          achievement_pct: x.achievement_pct,
        }));

      const underperformingKpis = [...allKpiScoresForRanking]
        .filter((x) => x.kpi_score < 90)
        .sort((a, b) => a.kpi_score - b.kpi_score)
        .slice(0, 5)
        .map((x) => ({
          kpi_code: x.kpi_code,
          kpi_name: x.kpi_name,
          unit_name: x.unit_name,
          kpi_score: x.kpi_score,
          target: x.target,
          actual: x.actual,
        }));

      const payload: UnitPerformanceDashboardPayload = {
        role: ctx.role!,
        period,
        period_mode: getPeriodMode(period),
        generated_at: new Date().toISOString(),
        overall: {
          avg_unit_score: avgUnitScore,
          total_units: unitCards.length,
          total_kpis: totalKpis,
          achieved_kpis: achievedKpis,
          not_achieved_kpis: notAchievedKpis,
          na_kpis: naKpis,
          target_achievement_pct: targetAchAvg,
          operational_compliance_pct:
            compVals.length > 0 ? round2(compVals.reduce((a, b) => a + b, 0) / compVals.length) : null,
          work_completion_pct:
            workVals.length > 0 ? round2(workVals.reduce((a, b) => a + b, 0) / workVals.length) : null,
          service_performance_score:
            svcVals.length > 0 ? round2(svcVals.reduce((a, b) => a + b, 0) / svcVals.length) : null,
          improvement_performance_score:
            impVals.length > 0 ? round2(impVals.reduce((a, b) => a + b, 0) / impVals.length) : null,
        },
        unit_cards: unitCards,
        charts: {
          unit_comparison: unitCards.map((u) => ({
            unit_id: u.unit_id,
            unit_code: u.unit_code,
            unit_name: u.unit_name,
            score: u.total_score,
            category: u.performance_category,
          })),
          monthly_trend: monthlyTrend,
          target_vs_actual: targetVsActual,
          top_kpis: topKpis,
          underperforming_kpis: underperformingKpis,
          category_distribution: Array.from(categoryCounts.entries()).map(([category_name, v]) => ({
            category_name,
            count: v.count,
            color_token: v.color_token,
          })),
        },
      };

      res.json(payload);
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat dashboard kinerja unit.');
    }
  });

  router.get('/kpi/performance/individual-dashboard', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const period = String(req.query.period ?? new Date().toISOString().slice(0, 7)).trim();
      const filterUnit = String(req.query.unit_id ?? '').trim();
      const filterUser = String(req.query.user_id ?? '').trim();
      const filterPos = String(req.query.position_id ?? '').trim();
      const includeTest = req.query.include_test === 'true';

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'USERS',
        'UNITS',
        'POSITIONS',
        'KPI_INDICATORS',
        'KPI_ASSIGNMENTS',
        'KPI_REALIZATIONS',
        'KPI_SCORING_CONFIG',
        'PERFORMANCE_SUMMARIES',
        'KPI_REVIEWS',
      ]);

      const users = ((data['USERS'] ?? []) as unknown as UserRecord[]).filter((u) => u.status === 'Aktif');
      const unitMap = new Map(
        ((data['UNITS'] ?? []) as unknown as UnitRecord[]).map((u) => [u.unit_id, u])
      );
      const posMap = new Map(
        ((data['POSITIONS'] ?? []) as unknown as PositionRecord[]).map((p) => [p.position_id, p])
      );
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const indMap = new Map(indicators.map((i) => [i.kpi_id, i]));
      const configs = (data['KPI_SCORING_CONFIG'] ?? []) as unknown as KpiScoringConfigRecord[];

      const allIndAssign = filterTestRows(
        (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[],
        includeTest
      ).filter((a) => a.assignment_level === 'INDIVIDUAL' && (a.approval_status === 'Approved' || includeTest));
      const allReals = filterTestRows((data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization), includeTest);
      const summaries = filterTestRows(
        (data['PERFORMANCE_SUMMARIES'] ?? []) as unknown as PerformanceSummaryRecord[],
        includeTest
      );
      const reviews = (data['KPI_REVIEWS'] ?? []) as unknown as KpiReviewRecord[];

      // Strict privacy/RBAC: Staff sees ONLY self; Unit Head sees own unit; GA Manager / Super Admin sees all
      const scopedUsers = users.filter((u) => {
        if (ctx.role === 'STAFF') return u.user_id === ctx.userRecord!.user_id;
        if (ctx.role === 'UNIT_HEAD') {
          if (u.unit_id !== ctx.unitId) return false;
        } else {
          if (filterUnit && u.unit_id !== filterUnit) return false;
        }
        if (filterUser && u.user_id !== filterUser) return false;
        if (filterPos && u.position_id !== filterPos) return false;
        return true;
      });

      const profiles = scopedUsers
        .map((usr) => {
          const uAssign = allIndAssign.filter((a) => a.user_id === usr.user_id);
          const summaryRow =
            summaries.find(
              (s) =>
                s.assignment_level === 'INDIVIDUAL' &&
                s.user_id === usr.user_id &&
                s.period === period
            ) ?? null;
          const pkg = computePackagePerformance({
            assignmentLevel: 'INDIVIDUAL',
            unitId: usr.unit_id,
            userId: usr.user_id,
            period,
            assignments: uAssign,
            realizations: allReals,
            indicatorsById: indMap,
            scoringConfigs: configs,
            summaryRecord: summaryRow,
            onlyVerifiedRealizations: false,
          });

          const normMap = new Map(pkg.normalization_notes.map((n) => [n.kpi_assignment_id, n]));
          const items = uAssign.map((a) => {
            const ind = indMap.get(a.kpi_id);
            const rel = allReals.find(
              (r) =>
                r.kpi_assignment_id === a.kpi_assignment_id &&
                matchesPeriod(r.period || r.period_month, period)
            );
            const norm = normMap.get(a.kpi_assignment_id);
            const scoreNum = rel && rel.is_na !== 'true' ? parseFloat(rel.kpi_score || rel.achievement_pct) : NaN;
            return {
              kpi_assignment_id: a.kpi_assignment_id,
              kpi_id: a.kpi_id,
              kpi_code: ind?.kpi_code || a.kpi_id,
              kpi_name: ind?.indicator_name || a.kpi_id,
              category: ind?.category || 'Operational Performance',
              measurement_type: ind?.measurement_type || 'Percentage',
              measurement_unit: ind?.measurement_unit || '%',
              direction: a.direction,
              target: a.target,
              weight: parseFloat(a.weight) || 0,
              effective_weight: norm?.effective_weight ?? (parseFloat(a.weight) || 0),
              actual_value: rel?.actual_value || '-',
              achievement_percentage: rel?.achievement_percentage || '-',
              kpi_score: rel?.kpi_score || '-',
              weighted_score: norm ? String(norm.weighted_score) : '0',
              is_na: norm?.is_na ?? false,
              verification_status: rel?.verification_status || 'Belum Diisi',
              evidence_reference: rel?.evidence_reference || '',
              evidence_id: rel?.evidence_id || '',
              realization_id: rel?.realization_id || '',
              status_band: determineStatusBand(
                Number.isFinite(scoreNum) ? scoreNum : null,
                norm?.is_na ?? !Number.isFinite(scoreNum)
              ),
            };
          });

          const userReviews = reviews
            .filter(
              (rv) =>
                rv.assignment_level === 'INDIVIDUAL' &&
                rv.user_id === usr.user_id &&
                rv.period === period
            )
            .sort((a, b) => (b.reviewed_at || b.created_at).localeCompare(a.reviewed_at || a.created_at));

          return {
            user_id: usr.user_id,
            full_name: usr.full_name,
            email: usr.email,
            unit_id: usr.unit_id,
            unit_name: unitMap.get(usr.unit_id)?.unit_name || usr.unit_id,
            position_id: usr.position_id,
            position_name: posMap.get(usr.position_id)?.position_name || usr.position_id,
            jd_id: uAssign[0]?.job_description_id || '',
            period,
            total_weight: pkg.total_assigned_weight,
            weight_valid: pkg.weight_valid,
            total_score: pkg.total_score,
            performance_category: pkg.performance_category,
            color_token: pkg.color_token,
            achieved_count: pkg.achieved_count,
            not_achieved_count: pkg.not_achieved_count,
            not_applicable_count: pkg.not_applicable_count,
            indicator_count: pkg.indicator_count,
            review_status: summaryRow?.review_status || 'In Progress',
            summary_id: summaryRow?.summary_id || '',
            items,
            reviews: userReviews,
          };
        })
        .filter((p) => p.indicator_count > 0 || p.user_id === filterUser || ctx.role === 'STAFF');

      res.json({
        role: ctx.role!,
        period,
        generated_at: new Date().toISOString(),
        profiles,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat dashboard kinerja individu.');
    }
  });

  // ==============================================================
  // 5. PERFORMANCE REVIEW & FINALIZATION WORKFLOW
  // ==============================================================
  router.get('/kpi/reviews', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const period = String(req.query.period ?? '').trim();
      const unitId = String(req.query.unit_id ?? '').trim();
      const includeTest = req.query.include_test === 'true';

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'PERFORMANCE_SUMMARIES',
        'KPI_REVIEWS',
        'KPI_ASSIGNMENTS',
        'KPI_REALIZATIONS',
        'KPI_INDICATORS',
        'KPI_SCORING_CONFIG',
        'UNITS',
        'USERS',
      ]);

      const assignments = filterTestRows(
        (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[],
        includeTest
      ).filter((a) => a.approval_status === 'Approved' || includeTest);
      const realizations = filterTestRows((data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization), includeTest);
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const indMap = new Map(indicators.map((i) => [i.kpi_id, i]));
      const configs = (data['KPI_SCORING_CONFIG'] ?? []) as unknown as KpiScoringConfigRecord[];
      const summaries = filterTestRows(
        (data['PERFORMANCE_SUMMARIES'] ?? []) as unknown as PerformanceSummaryRecord[],
        includeTest
      );
      const reviews = (data['KPI_REVIEWS'] ?? []) as unknown as KpiReviewRecord[];

      // Discover all packages (unit + individual) for target period
      const packageKeys = new Set<string>();
      for (const a of assignments) {
        if (ctx.role === 'STAFF' && (a.assignment_level !== 'INDIVIDUAL' || a.user_id !== ctx.userRecord!.user_id)) {
          continue;
        }
        if (ctx.role === 'UNIT_HEAD' && a.unit_id !== ctx.unitId) continue;
        if (isManagerOrAdmin(ctx.role) && unitId && a.unit_id !== unitId) continue;
        packageKeys.add(`${a.assignment_level}|${a.unit_id}|${a.user_id || ''}`);
      }

      const targetPeriod = period || new Date().toISOString().slice(0, 7);
      const packages = Array.from(packageKeys).map((key) => {
        const [level, uId, usrId] = key.split('|');
        const pkgAssign = assignments.filter(
          (a) => a.assignment_level === level && a.unit_id === uId && (a.user_id || '') === usrId
        );
        const existingSummary =
          summaries.find(
            (s) =>
              s.assignment_level === level &&
              s.unit_id === uId &&
              (s.user_id || '') === usrId &&
              s.period === targetPeriod
          ) ?? null;
        const pkg = computePackagePerformance({
          assignmentLevel: level === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'UNIT',
          unitId: uId,
          userId: usrId,
          period: targetPeriod,
          assignments: pkgAssign,
          realizations,
          indicatorsById: indMap,
          scoringConfigs: configs,
          summaryRecord: existingSummary,
          onlyVerifiedRealizations: false,
        });
        const pkgReviews = reviews
          .filter(
            (rv) =>
              rv.assignment_level === level &&
              rv.unit_id === uId &&
              (rv.user_id || '') === usrId &&
              rv.period === targetPeriod
          )
          .sort((a, b) => (b.reviewed_at || b.created_at).localeCompare(a.reviewed_at || a.created_at));
        const pkgRealizations = pkgAssign.map((a) => ({
          assignment: a,
          indicator: indMap.get(a.kpi_id) ?? null,
          realization:
            realizations.find(
              (r) => r.kpi_assignment_id === a.kpi_assignment_id && matchesPeriod(r.period || r.period_month, targetPeriod)
            ) ?? null,
        }));
        return {
          ...pkg,
          review_status: existingSummary?.review_status || 'In Progress',
          reviews: pkgReviews,
          items: pkgRealizations,
        };
      });

      res.json({
        period: targetPeriod,
        packages,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat antrean Performance Review.');
    }
  });

  router.post('/kpi/reviews/submit', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const assignment_level =
        String(req.body?.assignment_level ?? 'UNIT').trim().toUpperCase() === 'INDIVIDUAL'
          ? 'INDIVIDUAL'
          : 'UNIT';
      const unit_id = isManagerOrAdmin(ctx.role)
        ? String(req.body?.unit_id ?? ctx.unitId ?? '').trim()
        : ctx.unitId!;
      const user_id =
        assignment_level === 'INDIVIDUAL'
          ? ctx.role === 'STAFF'
            ? ctx.userRecord!.user_id
            : String(req.body?.user_id ?? '').trim()
          : '';
      const period = String(req.body?.period ?? '').trim();
      const isTest = req.body?.is_test_data === true || req.body?.is_test_data === 'true';

      if (!unit_id || !period) {
        res.status(400).json({ error: 'Unit dan periode penilaian wajib diisi.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_ASSIGNMENTS',
        'KPI_REALIZATIONS',
        'KPI_INDICATORS',
        'KPI_SCORING_CONFIG',
        'PERFORMANCE_SUMMARIES',
      ]);
      const assignments = filterTestRows(
        (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[],
        isTest
      ).filter(
        (a) =>
          a.assignment_level === assignment_level &&
          a.unit_id === unit_id &&
          (a.user_id || '') === user_id &&
          (a.approval_status === 'Approved' || isTest)
      );
      const realizations = filterTestRows((data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization), isTest);
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const configs = (data['KPI_SCORING_CONFIG'] ?? []) as unknown as KpiScoringConfigRecord[];
      const existingSummary = filterTestRows(
        (data['PERFORMANCE_SUMMARIES'] ?? []) as unknown as PerformanceSummaryRecord[],
        isTest
      ).find(
        (s) =>
          s.assignment_level === assignment_level &&
          s.unit_id === unit_id &&
          (s.user_id || '') === user_id &&
          s.period === period
      );

      if (existingSummary?.review_status === 'Finalized') {
        res.status(400).json({ error: 'Paket penilaian ini sudah Finalized.' });
        return;
      }

      const pkg = computePackagePerformance({
        assignmentLevel: assignment_level,
        unitId: unit_id,
        userId: user_id,
        period,
        assignments,
        realizations,
        indicatorsById: new Map(indicators.map((i) => [i.kpi_id, i])),
        scoringConfigs: configs,
        summaryRecord: existingSummary ?? null,
      });

      const saved = await upsertPackageSummary({
        accessToken: ctx.accessToken,
        spreadsheetId: ctx.spreadsheetId!,
        actorEmail: ctx.identity.email,
        pkg,
        isTestData: isTest,
        reviewStatusOverride: 'Submitted',
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'SUBMIT_PERFORMANCE_REVIEW',
        entityType: 'PERFORMANCE_SUMMARY',
        entityId: saved.summary_id,
        unitId: unit_id,
        summary: `Mengajukan paket kinerja ${assignment_level} (${unit_id}${user_id ? `/${user_id}` : ''}) periode ${period}`,
      });

      res.json({ summary: saved, packageSummary: pkg });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengajukan paket kinerja untuk review.');
    }
  });

  router.post('/kpi/reviews/unit-head', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (ctx.role === 'STAFF') {
        res.status(403).json({ error: 'Staff tidak berwenang melakukan Unit Head Review.' });
        return;
      }

      const assignment_level =
        String(req.body?.assignment_level ?? 'UNIT').trim().toUpperCase() === 'INDIVIDUAL'
          ? 'INDIVIDUAL'
          : 'UNIT';
      const unit_id = isManagerOrAdmin(ctx.role) ? String(req.body?.unit_id ?? '').trim() : ctx.unitId!;
      const user_id = assignment_level === 'INDIVIDUAL' ? String(req.body?.user_id ?? '').trim() : '';
      const period = String(req.body?.period ?? '').trim();
      const decision = req.body?.decision === 'Revision Required' ? 'Revision Required' : 'Under Review';
      const comments = String(req.body?.comments ?? '').trim();
      const strengths = String(req.body?.strengths ?? '').trim();
      const improvement_areas = String(req.body?.improvement_areas ?? '').trim();
      const recommendation = String(req.body?.recommendation ?? '').trim();
      const isTest = req.body?.is_test_data === true || req.body?.is_test_data === 'true';

      if (!unit_id || !period || !comments) {
        res.status(400).json({ error: 'Unit, periode, dan catatan review wajib diisi.' });
        return;
      }
      if (!canManageUnitScope(ctx, unit_id)) {
        res.status(403).json({ error: 'Anda tidak dapat mereview unit lain.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_ASSIGNMENTS',
        'KPI_REALIZATIONS',
        'KPI_INDICATORS',
        'KPI_SCORING_CONFIG',
        'PERFORMANCE_SUMMARIES',
        'KPI_REVIEWS',
      ]);
      const existingSummary = filterTestRows(
        (data['PERFORMANCE_SUMMARIES'] ?? []) as unknown as PerformanceSummaryRecord[],
        isTest
      ).find(
        (s) =>
          s.assignment_level === assignment_level &&
          s.unit_id === unit_id &&
          (s.user_id || '') === user_id &&
          s.period === period
      );
      if (existingSummary?.review_status === 'Finalized') {
        res.status(400).json({ error: 'Penilaian sudah Finalized.' });
        return;
      }

      const assignments = filterTestRows(
        (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[],
        isTest
      ).filter(
        (a) =>
          a.assignment_level === assignment_level &&
          a.unit_id === unit_id &&
          (a.user_id || '') === user_id &&
          (a.approval_status === 'Approved' || isTest)
      );
      const realizations = filterTestRows((data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization), isTest);
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const configs = (data['KPI_SCORING_CONFIG'] ?? []) as unknown as KpiScoringConfigRecord[];

      const pkg = computePackagePerformance({
        assignmentLevel: assignment_level,
        unitId: unit_id,
        userId: user_id,
        period,
        assignments,
        realizations,
        indicatorsById: new Map(indicators.map((i) => [i.kpi_id, i])),
        scoringConfigs: configs,
        summaryRecord: existingSummary ?? null,
      });

      const savedSummary = await upsertPackageSummary({
        accessToken: ctx.accessToken,
        spreadsheetId: ctx.spreadsheetId!,
        actorEmail: ctx.identity.email,
        pkg,
        isTestData: isTest,
        reviewStatusOverride: decision,
      });

      const now = new Date().toISOString();
      const allReviews = (data['KPI_REVIEWS'] ?? []) as unknown as KpiReviewRecord[];
      const review_id = generateNextId('KRV', allReviews.map((r) => r.review_id));
      const reviewRecord: KpiReviewRecord = {
        review_id,
        realization_id: '',
        summary_id: savedSummary.summary_id,
        assignment_level,
        unit_id,
        user_id,
        period,
        reviewer_id: ctx.userRecord!.user_id,
        review_stage: 'Unit Head Review',
        review_status: decision,
        comments,
        strengths,
        improvement_areas,
        recommendation,
        reviewed_at: now,
        created_at: now,
      };
      const revSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'KPI_REVIEWS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'KPI_REVIEWS', revSchema.headers, [
        reviewRecord as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UNIT_HEAD_PERFORMANCE_REVIEW',
        entityType: 'PERFORMANCE_SUMMARY',
        entityId: savedSummary.summary_id,
        unitId: unit_id,
        summary: `Unit Head Review (${decision}) untuk ${assignment_level} ${unit_id}${user_id ? `/${user_id}` : ''} periode ${period}`,
      });

      res.json({ summary: savedSummary, review: reviewRecord });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan Unit Head Review.');
    }
  });

  router.post('/kpi/reviews/finalize', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!isManagerOrAdmin(ctx.role)) {
        res.status(403).json({
          error: 'Hanya GA Manager atau Super Admin yang berwenang memfinalisasi hasil kinerja.',
        });
        return;
      }

      const assignment_level =
        String(req.body?.assignment_level ?? 'UNIT').trim().toUpperCase() === 'INDIVIDUAL'
          ? 'INDIVIDUAL'
          : 'UNIT';
      const unit_id = String(req.body?.unit_id ?? '').trim();
      const user_id = assignment_level === 'INDIVIDUAL' ? String(req.body?.user_id ?? '').trim() : '';
      const period = String(req.body?.period ?? '').trim();
      const decision =
        req.body?.decision === 'Revision Required'
          ? 'Revision Required'
          : req.body?.decision === 'Approved'
            ? 'Approved'
            : 'Finalized';
      const comments = String(req.body?.comments ?? '').trim();
      const strengths = String(req.body?.strengths ?? '').trim();
      const improvement_areas = String(req.body?.improvement_areas ?? '').trim();
      const recommendation = String(req.body?.recommendation ?? '').trim();
      const isTest = req.body?.is_test_data === true || req.body?.is_test_data === 'true';

      if (!unit_id || !period) {
        res.status(400).json({ error: 'Unit dan periode penilaian wajib diisi.' });
        return;
      }
      if (decision === 'Revision Required' && !comments) {
        res.status(400).json({ error: 'Catatan alasan pengembalian wajib diisi saat meminta revisi.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'KPI_ASSIGNMENTS',
        'KPI_REALIZATIONS',
        'KPI_INDICATORS',
        'KPI_SCORING_CONFIG',
        'PERFORMANCE_SUMMARIES',
        'KPI_REVIEWS',
      ]);

      const existingSummary = filterTestRows(
        (data['PERFORMANCE_SUMMARIES'] ?? []) as unknown as PerformanceSummaryRecord[],
        isTest
      ).find(
        (s) =>
          s.assignment_level === assignment_level &&
          s.unit_id === unit_id &&
          (s.user_id || '') === user_id &&
          s.period === period
      );
      if (existingSummary?.review_status === 'Finalized') {
        res.status(400).json({
          error: 'Hasil penilaian ini sudah Finalized. Gunakan prosedur Buka Koreksi (Reopen) jika ada perbaikan.',
        });
        return;
      }

      const assignments = filterTestRows(
        (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[],
        isTest
      ).filter(
        (a) =>
          a.assignment_level === assignment_level &&
          a.unit_id === unit_id &&
          (a.user_id || '') === user_id &&
          (a.approval_status === 'Approved' || isTest)
      );
      const realizations = filterTestRows((data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization), isTest);
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const configs = (data['KPI_SCORING_CONFIG'] ?? []) as unknown as KpiScoringConfigRecord[];

      const pkg = computePackagePerformance({
        assignmentLevel: assignment_level,
        unitId: unit_id,
        userId: user_id,
        period,
        assignments,
        realizations,
        indicatorsById: new Map(indicators.map((i) => [i.kpi_id, i])),
        scoringConfigs: configs,
        summaryRecord: existingSummary ?? null,
        onlyVerifiedRealizations: decision === 'Finalized' || decision === 'Approved',
      });

      if ((decision === 'Finalized' || decision === 'Approved') && !pkg.weight_valid) {
        res.status(400).json({
          error: pkg.weight_warning || 'Total bobot KPI harus 100% sebelum hasil final dapat disetujui/difinalisasi.',
        });
        return;
      }

      // Check that submitted realizations exist for non-N/A indicators when finalizing
      if (decision === 'Finalized') {
        const pkgReals = realizations.filter(
          (r) =>
            assignments.some((a) => a.kpi_assignment_id === r.kpi_assignment_id) &&
            matchesPeriod(r.period || r.period_month, period)
        );
        const unverified = pkgReals.filter(
          (r) => !['Verified', 'Approved', 'Finalized'].includes(r.verification_status)
        );
        if (unverified.length > 0) {
          res.status(400).json({
            error: `Terdapat ${unverified.length} realisasi yang belum diverifikasi. Verifikasi atau kembalikan realisasi sebelum Finalized.`,
          });
          return;
        }
      }

      const now = new Date().toISOString();
      const savedSummary = await upsertPackageSummary({
        accessToken: ctx.accessToken,
        spreadsheetId: ctx.spreadsheetId!,
        actorEmail: ctx.identity.email,
        pkg,
        isTestData: isTest,
        reviewStatusOverride: decision,
        finalizedBy: decision === 'Finalized' ? ctx.userRecord!.user_id : undefined,
        finalizedAt: decision === 'Finalized' ? now : undefined,
      });

      const allReviews = (data['KPI_REVIEWS'] ?? []) as unknown as KpiReviewRecord[];
      const review_id = generateNextId('KRV', allReviews.map((r) => r.review_id));
      const reviewRecord: KpiReviewRecord = {
        review_id,
        realization_id: '',
        summary_id: savedSummary.summary_id,
        assignment_level,
        unit_id,
        user_id,
        period,
        reviewer_id: ctx.userRecord!.user_id,
        review_stage: 'GA Manager Review',
        review_status: decision,
        comments: comments || (decision === 'Finalized' ? 'Hasil kinerja disetujui dan difinalisasi.' : ''),
        strengths,
        improvement_areas,
        recommendation,
        reviewed_at: now,
        created_at: now,
      };
      const revSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'KPI_REVIEWS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'KPI_REVIEWS', revSchema.headers, [
        reviewRecord as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action:
          decision === 'Finalized'
            ? 'FINALIZE_PERFORMANCE'
            : decision === 'Revision Required'
              ? 'RETURN_PERFORMANCE_REVISION'
              : 'APPROVE_PERFORMANCE',
        entityType: 'PERFORMANCE_SUMMARY',
        entityId: savedSummary.summary_id,
        unitId: unit_id,
        summary: `GA Manager ${decision} untuk ${assignment_level} ${unit_id}${user_id ? `/${user_id}` : ''} periode ${period} (Skor: ${pkg.total_score}, ${pkg.performance_category})`,
      });

      res.json({ summary: savedSummary, review: reviewRecord, packageSummary: pkg });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memfinalisasi hasil penilaian kinerja.');
    }
  });

  router.post('/kpi/reviews/reopen', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      if (!isManagerOrAdmin(ctx.role)) {
        res.status(403).json({
          error: 'Hanya GA Manager atau Super Admin yang dapat membuka koreksi penilaian Finalized.',
        });
        return;
      }
      const summary_id = String(req.body?.summary_id ?? '').trim();
      const correction_notes = String(req.body?.correction_notes ?? '').trim();
      if (!summary_id || !correction_notes) {
        res.status(400).json({ error: 'ID Ringkasan dan alasan koreksi wajib diisi untuk audit trail.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'PERFORMANCE_SUMMARIES',
        'KPI_REVIEWS',
      ]);
      const summaries = (data['PERFORMANCE_SUMMARIES'] ?? []) as unknown as PerformanceSummaryRecord[];
      const current = summaries.find((s) => s.summary_id === summary_id);
      if (!current) {
        res.status(404).json({ error: 'Ringkasan kinerja tidak ditemukan.' });
        return;
      }

      const now = new Date().toISOString();
      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'PERFORMANCE_SUMMARIES',
        'summary_id',
        summary_id,
        {
          review_status: 'Revision Required',
          correction_notes,
          updated_at: now,
        }
      );

      const allReviews = (data['KPI_REVIEWS'] ?? []) as unknown as KpiReviewRecord[];
      const review_id = generateNextId('KRV', allReviews.map((r) => r.review_id));
      const revRecord: KpiReviewRecord = {
        review_id,
        realization_id: '',
        summary_id,
        assignment_level: current.assignment_level,
        unit_id: current.unit_id,
        user_id: current.user_id,
        period: current.period,
        reviewer_id: ctx.userRecord!.user_id,
        review_stage: 'Correction Reopen',
        review_status: 'Revision Required',
        comments: correction_notes,
        strengths: '',
        improvement_areas: '',
        recommendation: 'Koreksi hasil Finalized dibuka dengan persetujuan GA Manager.',
        reviewed_at: now,
        created_at: now,
      };
      const revSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'KPI_REVIEWS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'KPI_REVIEWS', revSchema.headers, [
        revRecord as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'REOPEN_FINALIZED_PERFORMANCE',
        entityType: 'PERFORMANCE_SUMMARY',
        entityId: summary_id,
        unitId: current.unit_id,
        summary: `Membuka koreksi hasil Finalized ${summary_id} (${current.period}): ${correction_notes}`,
      });

      res.json({ summary: updated, review: revRecord });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuka koreksi hasil Finalized.');
    }
  });

  // ==============================================================
  // 6. PERFORMANCE REPORTS & PERIOD COMPARISON
  // ==============================================================
  router.get('/kpi/reports', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const reportType = String(req.query.report_type ?? 'unit_kpi').trim();
      const period = String(req.query.period ?? new Date().toISOString().slice(0, 7)).trim();
      const comparePeriod = String(req.query.compare_period ?? '').trim();
      const filterUnit = String(req.query.unit_id ?? '').trim();
      const filterPos = String(req.query.position_id ?? '').trim();
      const filterUser = String(req.query.user_id ?? '').trim();
      const includeTest = req.query.include_test === 'true';

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'UNITS',
        'USERS',
        'POSITIONS',
        'KPI_INDICATORS',
        'KPI_ASSIGNMENTS',
        'KPI_REALIZATIONS',
        'KPI_SCORING_CONFIG',
        'PERFORMANCE_SUMMARIES',
        'KPI_REVIEWS',
      ]);

      const units = ((data['UNITS'] ?? []) as unknown as UnitRecord[]).filter((u) => u.status !== 'Archived');
      const unitMap = new Map(units.map((u) => [u.unit_id, u]));
      const users = ((data['USERS'] ?? []) as unknown as UserRecord[]).filter((u) => u.status === 'Aktif');
      const userMap = new Map(users.map((u) => [u.user_id, u]));
      const posMap = new Map(
        ((data['POSITIONS'] ?? []) as unknown as PositionRecord[]).map((p) => [p.position_id, p])
      );
      const indicators = (data['KPI_INDICATORS'] ?? []).map(normalizeIndicator);
      const indMap = new Map(indicators.map((i) => [i.kpi_id, i]));
      const configs = (data['KPI_SCORING_CONFIG'] ?? []) as unknown as KpiScoringConfigRecord[];

      const assignments = filterTestRows(
        (data['KPI_ASSIGNMENTS'] ?? []) as unknown as KpiAssignmentRecord[],
        includeTest
      ).filter((a) => a.approval_status === 'Approved' || includeTest);
      const realizations = filterTestRows((data['KPI_REALIZATIONS'] ?? []).map(normalizeRealization), includeTest);
      const summaries = filterTestRows(
        (data['PERFORMANCE_SUMMARIES'] ?? []) as unknown as PerformanceSummaryRecord[],
        includeTest
      );
      const reviews = (data['KPI_REVIEWS'] ?? []) as unknown as KpiReviewRecord[];

      // Enforce RBAC for report items
      const isUnitScopedReport = ['unit_kpi', 'semester_eval', 'annual_eval', 'period_comparison'].includes(
        reportType
      );
      if (ctx.role === 'STAFF' && reportType !== 'individual_kpi' && reportType !== 'target_achieved' && reportType !== 'target_missed') {
        res.status(403).json({ error: 'Staff hanya dapat mengunduh laporan KPI individu miliknya sendiri.' });
        return;
      }

      const rows: Array<{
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
      }> = [];

      const relevantAssignments = assignments.filter((a) => {
        if (ctx.role === 'STAFF') {
          if (a.assignment_level !== 'INDIVIDUAL' || a.user_id !== ctx.userRecord!.user_id) return false;
        } else if (ctx.role === 'UNIT_HEAD') {
          if (a.unit_id !== ctx.unitId) return false;
        } else {
          if (filterUnit && a.unit_id !== filterUnit) return false;
        }

        if (reportType === 'individual_kpi' && a.assignment_level !== 'INDIVIDUAL') return false;
        if (isUnitScopedReport && reportType !== 'period_comparison' && a.assignment_level !== 'UNIT') return false;
        if (filterPos && a.position_id !== filterPos) return false;
        if (filterUser && a.user_id !== filterUser) return false;
        return true;
      });

      // Precompute package score & review per (level|unit|user)
      const pkgCache = new Map<string, { pkg: KpiPackageSummaryPayload; compPkg?: KpiPackageSummaryPayload; latestRev?: KpiReviewRecord }>();
      const getPkg = (a: KpiAssignmentRecord) => {
        const key = `${a.assignment_level}|${a.unit_id}|${a.user_id || ''}`;
        if (pkgCache.has(key)) return pkgCache.get(key)!;
        const pkgAssign = relevantAssignments.filter(
          (x) => x.assignment_level === a.assignment_level && x.unit_id === a.unit_id && (x.user_id || '') === (a.user_id || '')
        );
        const sumRow =
          summaries.find(
            (s) =>
              s.assignment_level === a.assignment_level &&
              s.unit_id === a.unit_id &&
              (s.user_id || '') === (a.user_id || '') &&
              s.period === period
          ) ?? null;
        const pkg = computePackagePerformance({
          assignmentLevel: a.assignment_level === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'UNIT',
          unitId: a.unit_id,
          userId: a.user_id || '',
          period,
          assignments: pkgAssign,
          realizations,
          indicatorsById: indMap,
          scoringConfigs: configs,
          summaryRecord: sumRow,
        });
        let compPkg: KpiPackageSummaryPayload | undefined;
        if (comparePeriod) {
          compPkg = computePackagePerformance({
            assignmentLevel: a.assignment_level === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'UNIT',
            unitId: a.unit_id,
            userId: a.user_id || '',
            period: comparePeriod,
            assignments: pkgAssign,
            realizations,
            indicatorsById: indMap,
            scoringConfigs: configs,
          });
        }
        const latestRev = reviews
          .filter(
            (rv) =>
              rv.assignment_level === a.assignment_level &&
              rv.unit_id === a.unit_id &&
              (rv.user_id || '') === (a.user_id || '') &&
              rv.period === period
          )
          .sort((x, y) => (y.reviewed_at || y.created_at).localeCompare(x.reviewed_at || x.created_at))[0];

        const entry = { pkg, compPkg, latestRev };
        pkgCache.set(key, entry);
        return entry;
      };

      for (const a of relevantAssignments) {
        const ind = indMap.get(a.kpi_id);
        const { pkg, compPkg, latestRev } = getPkg(a);
        const rel = realizations.find(
          (r) =>
            r.kpi_assignment_id === a.kpi_assignment_id &&
            matchesPeriod(r.period || r.period_month, period)
        );
        const scoreNum = rel && rel.is_na !== 'true' ? parseFloat(rel.kpi_score || rel.achievement_pct) : NaN;
        const achieved = Number.isFinite(scoreNum) && scoreNum >= 90;

        if (reportType === 'target_achieved' && !achieved) continue;
        if (reportType === 'target_missed' && (!Number.isFinite(scoreNum) || achieved)) continue;

        const compRel = comparePeriod
          ? realizations.find(
              (r) =>
                r.kpi_assignment_id === a.kpi_assignment_id &&
                matchesPeriod(r.period || r.period_month, comparePeriod)
            )
          : undefined;
        const compScoreNum =
          compRel && compRel.is_na !== 'true' ? parseFloat(compRel.kpi_score || compRel.achievement_pct) : NaN;
        const delta =
          Number.isFinite(scoreNum) && Number.isFinite(compScoreNum)
            ? round2(scoreNum - compScoreNum)
            : null;

        const normItem = pkg.normalization_notes.find((n) => n.kpi_assignment_id === a.kpi_assignment_id);

        rows.push({
          row_id: `${a.kpi_assignment_id}-${period}`,
          level: a.assignment_level,
          unit_id: a.unit_id,
          unit_name: unitMap.get(a.unit_id)?.unit_name || a.unit_id,
          user_id: a.user_id || '',
          person_name: a.user_id ? userMap.get(a.user_id)?.full_name || a.user_id : 'Tingkat Unit',
          position_name: a.position_id ? posMap.get(a.position_id)?.position_name || a.position_id : '-',
          kpi_code: ind?.kpi_code || a.kpi_id,
          kpi_name: ind?.indicator_name || a.kpi_id,
          period,
          target: a.target,
          actual: rel?.actual_value || '-',
          achievement_pct: rel?.achievement_percentage || '-',
          kpi_score: rel?.kpi_score || '-',
          weight: `${a.weight}%`,
          weighted_score: normItem ? String(normItem.weighted_score) : '0',
          package_total_score: String(pkg.total_score),
          performance_category: pkg.performance_category,
          verification_status: rel?.verification_status || 'Belum Diisi',
          reviewer_notes: latestRev?.comments || rel?.notes || '-',
          recommendation: latestRev?.recommendation || '-',
          compare_period: comparePeriod || undefined,
          compare_score: compRel?.kpi_score || (compPkg ? String(compPkg.total_score) : '-'),
          delta_score: delta !== null ? `${delta >= 0 ? '+' : ''}${delta}` : '-',
        });
      }

      const packageSummaries = Array.from(pkgCache.entries()).map(([key, v]) => {
        const [level, unitIdVal, userIdVal] = key.split('|');
        return {
          level,
          unit_id: unitIdVal,
          unit_name: unitMap.get(unitIdVal)?.unit_name || unitIdVal,
          user_id: userIdVal,
          person_name: userIdVal ? userMap.get(userIdVal)?.full_name || userIdVal : 'Tingkat Unit',
          period,
          total_score: v.pkg.total_score,
          performance_category: v.pkg.performance_category,
          achieved_count: v.pkg.achieved_count,
          not_achieved_count: v.pkg.not_achieved_count,
          not_applicable_count: v.pkg.not_applicable_count,
          compare_score: v.compPkg?.total_score ?? null,
          delta_total:
            v.compPkg !== undefined ? round2(v.pkg.total_score - v.compPkg.total_score) : null,
          reviewer_notes: v.latestRev?.comments || '-',
          recommendation: v.latestRev?.recommendation || '-',
        };
      });

      res.json({
        report_type: reportType,
        period,
        compare_period: comparePeriod || null,
        generated_at: new Date().toISOString(),
        rows,
        packageSummaries,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menghasilkan laporan kinerja KPI.');
    }
  });
}

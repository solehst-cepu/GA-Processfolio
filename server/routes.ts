import type { NextFunction, Request, Response, Router } from 'express';
import express from 'express';
import {
  GA_MANAGER_EMAIL,
  POSITION_LEVELS,
  WORKSHEET_SCHEMAS,
  toPublicPortalSummary,
  type AuditLogRecord,
  type BusinessProcessRecord,
  type DashboardPayload,
  type EmployeeAssignmentRecord,
  type JobDescriptionRecord,
  type PositionRecord,
  type ProcessFlowchartRecord,
  type ProcessStakeholderRecord,
  type ProcessStepRecord,
  type RoleCode,
  type RoleRecord,
  type SessionInfo,
  type UnitRecord,
  type UnitSummaryMetric,
  type UserRecord,
  type WorkAssignmentRecord,
  type WorkOrderRecord,
} from '../shared/schema.ts';
import {
  getCanonicalGaManagerSpreadsheetId,
  getPublicPortalSummary,
  getRuntimeConfig,
  hasRolePrivilege,
  isEmailPermitted,
  isGoogleAuthError,
  isValidSpreadsheetId,
  setCanonicalGaManagerSpreadsheet,
  setPublicPortalSummary,
  updateDomainPolicy,
  verifyGoogleAccessToken,
  type VerifiedGoogleIdentity,
} from './security.ts';
import {
  appendSheetRows,
  batchGetSheets,
  batchUpdateSheetRowsById,
  ensureAllUnitSubfolders,
  ensureDriveStructure,
  ensurePhase2Migration,
  findExistingSpreadsheet,
  generateNextId,
  getDriveFileOwnerEmails,
  getSpreadsheetMetadata,
  initializeDatabaseAndDrive,
  readSheetObjects,
  replaceRowsByField,
  updateSheetRowById,
  writeAuditLog,
} from './sheetsClient.ts';
import { registerPhase3Routes } from './phase3Routes.ts';
import { registerPhase4Routes } from './phase4Routes.ts';
import { registerPhase5Routes } from './phase5Routes.ts';
import { registerAchievementRoutes } from './achievementRoutes.ts';
import { registerStaffPortfolioRoutes } from './portfolioRoutes.ts';

interface AuthContext {
  accessToken: string;
  identity: VerifiedGoogleIdentity;
  spreadsheetId: string | null;
  userRecord: UserRecord | null;
  role: RoleCode | null;
  unitId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      authCtx?: AuthContext;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 10 ? token : null;
}

function resolveRequestedSpreadsheetId(req: Request): string | null {
  const canonicalId = getCanonicalGaManagerSpreadsheetId();
  if (canonicalId) {
    return canonicalId;
  }
  const headerId = req.headers['x-spreadsheet-id'];
  if (typeof headerId === 'string' && headerId.trim() && isValidSpreadsheetId(headerId)) {
    return headerId.trim();
  }
  return getRuntimeConfig().spreadsheetId;
}

function validatePositionHierarchyGraph(
  positions: Array<{ position_id: string; reports_to_position_id: string }>
): string | null {
  const parentMap = new Map<string, string>();
  for (const p of positions) {
    const pid = p.position_id.trim();
    const sup = (p.reports_to_position_id || '').trim();
    if (sup && sup === pid) {
      return `Jabatan ${pid} tidak dapat melapor ke dirinya sendiri.`;
    }
    parentMap.set(pid, sup);
  }
  for (const p of positions) {
    const pid = p.position_id.trim();
    const visited = new Set<string>([pid]);
    let cur = parentMap.get(pid) || '';
    while (cur) {
      if (visited.has(cur)) {
        return `Terdeteksi garis pelaporan melingkar (cycle) yang melibatkan jabatan ${cur}.`;
      }
      visited.add(cur);
      cur = parentMap.get(cur) || '';
    }
  }
  return null;
}

function sendRouteError(res: Response, err: unknown, fallbackMessage: string, defaultStatus = 500) {
  if (isGoogleAuthError(err)) {
    res.status(401).json({
      error: 'Sesi Google Workspace telah kedaluwarsa. Silakan perbarui sesi login.',
      code: 'GOOGLE_TOKEN_EXPIRED',
    });
    return;
  }
  const msg = err instanceof Error ? err.message : fallbackMessage;
  res.status(defaultStatus).json({ error: msg || fallbackMessage });
}

async function requireGoogleAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error: 'Token otentikasi Google tidak ditemukan.',
        code: 'GOOGLE_TOKEN_EXPIRED',
      });
      return;
    }

    const identity = await verifyGoogleAccessToken(token);
    const canonicalId = getCanonicalGaManagerSpreadsheetId();
    let spreadsheetId = resolveRequestedSpreadsheetId(req);
    let usersFromSheet: UserRecord[] | null = null;

    if (spreadsheetId && !canonicalId) {
      // Verify that an unlocked header/config spreadsheet truly belongs to GA Manager
      const [candidateUsers, ownerEmails] = await Promise.all([
        readSheetObjects<UserRecord>(token, spreadsheetId, 'USERS', false).catch((err) => {
          if (isGoogleAuthError(err)) throw err;
          return [] as UserRecord[];
        }),
        getDriveFileOwnerEmails(token, spreadsheetId).catch(() => [] as string[]),
      ]);
      const isGaManagerOwnedOrSeeded =
        identity.email === GA_MANAGER_EMAIL ||
        ownerEmails.includes(GA_MANAGER_EMAIL) ||
        candidateUsers.some(
          (u) =>
            u.email.trim().toLowerCase() === GA_MANAGER_EMAIL ||
            u.created_by.trim().toLowerCase() === GA_MANAGER_EMAIL
        );
      if (isGaManagerOwnedOrSeeded) {
        usersFromSheet = candidateUsers;
        setCanonicalGaManagerSpreadsheet(spreadsheetId);
      } else {
        spreadsheetId = null;
      }
    }

    if (!spreadsheetId) {
      const existing = await findExistingSpreadsheet(token, GA_MANAGER_EMAIL).catch((err) => {
        if (isGoogleAuthError(err)) throw err;
        return null;
      });
      if (existing) {
        if (identity.email === GA_MANAGER_EMAIL || existing.isOwnedByPreferred) {
          spreadsheetId = existing.id;
          setCanonicalGaManagerSpreadsheet(existing.id);
        } else {
          // Verify whether this shared spreadsheet belongs to GA Manager via USERS roster
          const candidateUsers = await readSheetObjects<UserRecord>(token, existing.id, 'USERS', false).catch(
            (err) => {
              if (isGoogleAuthError(err)) throw err;
              return [] as UserRecord[];
            }
          );
          const hasGaManager = candidateUsers.some(
            (u) =>
              u.email.trim().toLowerCase() === GA_MANAGER_EMAIL ||
              u.created_by.trim().toLowerCase() === GA_MANAGER_EMAIL
          );
          if (hasGaManager) {
            spreadsheetId = existing.id;
            usersFromSheet = candidateUsers;
            setCanonicalGaManagerSpreadsheet(existing.id);
          }
        }
      }
    }

    let userRecord: UserRecord | null = null;
    if (spreadsheetId) {
      const users =
        usersFromSheet ??
        (await readSheetObjects<UserRecord>(token, spreadsheetId, 'USERS', false).catch((err) => {
          if (isGoogleAuthError(err)) throw err;
          return [] as UserRecord[];
        }));
      userRecord =
        users.find((u) => u.email.trim().toLowerCase() === identity.email) ?? null;
    }

    const permittedByDomain = isEmailPermitted(identity.email);
    const registeredActive = userRecord !== null && userRecord.status === 'Aktif';

    if (!permittedByDomain && !registeredActive) {
      res.status(403).json({
        error: `Akses ditolak. Akun ${identity.email} tidak termasuk domain @${getRuntimeConfig().allowedDomain} atau daftar izin admin.`,
      });
      return;
    }

    if (userRecord && userRecord.status !== 'Aktif') {
      res.status(403).json({
        error: `Akun Anda berstatus ${userRecord.status}. Hubungi Super Admin GA Lazuardi.`,
      });
      return;
    }

    req.authCtx = {
      accessToken: token,
      identity,
      spreadsheetId,
      userRecord,
      role: userRecord ? (userRecord.role_code as RoleCode) : null,
      unitId: userRecord ? userRecord.unit_id : null,
    };

    next();
  } catch (err) {
    if (isGoogleAuthError(err)) {
      res.status(401).json({
        error: 'Sesi Google Workspace telah kedaluwarsa. Silakan perbarui sesi login.',
        code: 'GOOGLE_TOKEN_EXPIRED',
      });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Verifikasi otentikasi gagal.';
    res.status(401).json({ error: msg });
  }
}

async function requireRegisteredUser(req: Request, res: Response, next: NextFunction) {
  const ctx = req.authCtx;
  if (!ctx || !ctx.spreadsheetId) {
    res.status(400).json({ error: 'Database Google Sheets belum diinisialisasi.' });
    return;
  }
  if (!ctx.userRecord || !ctx.role) {
    res.status(403).json({
      error: 'Email Anda belum terdaftar pada worksheet USERS. Hubungi Super Admin untuk aktivasi peran.',
    });
    return;
  }
  try {
    await ensurePhase2Migration(ctx.accessToken, ctx.spreadsheetId, ctx.identity.email);
  } catch (err) {
    if (isGoogleAuthError(err)) {
      res.status(401).json({
        error: 'Sesi Google Workspace telah kedaluwarsa. Silakan perbarui sesi login.',
        code: 'GOOGLE_TOKEN_EXPIRED',
      });
      return;
    }
    sendRouteError(res, err, 'Gagal menyinkronkan skema Google Sheets.');
    return;
  }
  next();
}

export function createApiRouter(): Router {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'lazuardi-ga-processfolio', timestamp: new Date().toISOString() });
  });

  // Public anonymized aggregate dashboard summary (zero PII/tokens) for landing page sync
  router.get('/public/dashboard-summary', (_req, res) => {
    res.json(getPublicPortalSummary());
  });

  // 1. Session & Auth Check
  router.get('/auth/session', requireGoogleAuth, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const cfg = getRuntimeConfig();

      if (!ctx.spreadsheetId) {
        const canInit = ctx.identity.email === GA_MANAGER_EMAIL;
        const payload: SessionInfo = {
          authenticated: true,
          email: ctx.identity.email,
          name: ctx.identity.name,
          picture: ctx.identity.picture,
          spreadsheetId: null,
          spreadsheetUrl: null,
          driveRootFolderId: cfg.driveRootFolderId,
          needsSetup: true,
          canInitialize: canInit,
          canonicalDatabaseOwnerEmail: GA_MANAGER_EMAIL,
          isCanonicalDatabaseLocked: false,
          user: null,
          unit: null,
          position: null,
          allowedDomain: cfg.allowedDomain,
          allowlistEmails: cfg.adminAllowlist,
        };
        res.json(payload);
        return;
      }

      const [units, positions, meta] = await Promise.all([
        readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId, 'UNITS', true).catch((err) => {
          if (isGoogleAuthError(err)) throw err;
          return [];
        }),
        readSheetObjects<PositionRecord>(ctx.accessToken, ctx.spreadsheetId, 'POSITIONS', true).catch((err) => {
          if (isGoogleAuthError(err)) throw err;
          return [];
        }),
        getSpreadsheetMetadata(ctx.accessToken, ctx.spreadsheetId).catch((err) => {
          if (isGoogleAuthError(err)) throw err;
          return null;
        }),
      ]);

      const unit = ctx.userRecord
        ? units.find((u) => u.unit_id === ctx.userRecord!.unit_id) ?? null
        : null;
      const position = ctx.userRecord
        ? positions.find((p) => p.position_id === ctx.userRecord!.position_id) ?? null
        : null;

      // Check if spreadsheet has 0 users (fresh sheet needing init)
      const needsSetup = !meta || units.length === 0;
      const canInit =
        ctx.identity.email === GA_MANAGER_EMAIL ||
        (Boolean(cfg.gaManagerSpreadsheetId) && ctx.userRecord?.role_code === 'SUPER_ADMIN');

      const payload: SessionInfo = {
        authenticated: true,
        email: ctx.identity.email,
        name: ctx.identity.name,
        picture: ctx.identity.picture,
        spreadsheetId: ctx.spreadsheetId,
        spreadsheetUrl: meta?.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${ctx.spreadsheetId}`,
        driveRootFolderId: cfg.driveRootFolderId,
        needsSetup,
        canInitialize: canInit,
        canonicalDatabaseOwnerEmail: GA_MANAGER_EMAIL,
        isCanonicalDatabaseLocked: Boolean(cfg.gaManagerSpreadsheetId),
        user: ctx.userRecord,
        unit,
        position,
        allowedDomain: cfg.allowedDomain,
        allowlistEmails: cfg.adminAllowlist,
      };
      res.json(payload);
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat sesi.');
    }
  });

  // 2. Database & Drive Initialization (Idempotent)
  router.post('/setup/initialize', requireGoogleAuth, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const canonicalId = getCanonicalGaManagerSpreadsheetId();
      const bodySpreadsheetId =
        typeof req.body?.spreadsheetId === 'string' && req.body.spreadsheetId.trim()
          ? req.body.spreadsheetId.trim()
          : null;

      if (bodySpreadsheetId && !isValidSpreadsheetId(bodySpreadsheetId)) {
        res.status(400).json({ error: 'Format Spreadsheet ID tidak valid.' });
        return;
      }

      // If already initialized with a Super Admin roster, enforce SUPER_ADMIN role
      if (ctx.userRecord && ctx.userRecord.role_code !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Hanya Super Admin yang dapat menjalankan inisialisasi database.' });
        return;
      }

      // Never allow creating a separate DB if canonical GA Manager DB exists or caller is not GA Manager
      let targetSpreadsheetId = canonicalId || ctx.spreadsheetId || bodySpreadsheetId;
      if (!targetSpreadsheetId && ctx.identity.email !== GA_MANAGER_EMAIL) {
        const existing = await findExistingSpreadsheet(ctx.accessToken, GA_MANAGER_EMAIL).catch(() => null);
        if (existing && existing.isOwnedByPreferred) {
          targetSpreadsheetId = existing.id;
        } else {
          res.status(403).json({
            error: `Database utama harus dibuat terlebih dahulu oleh GA Manager (${GA_MANAGER_EMAIL}). Super Admin akan langsung terhubung ke database tersebut tanpa membuat database baru.`,
          });
          return;
        }
      }

      if (canonicalId && targetSpreadsheetId !== canonicalId) {
        targetSpreadsheetId = canonicalId;
      }

      const result = await initializeDatabaseAndDrive(
        ctx.accessToken,
        ctx.identity.email,
        ctx.identity.name,
        targetSpreadsheetId
      );

      setCanonicalGaManagerSpreadsheet(result.spreadsheetId, result.driveRootFolderId);
      res.json(result);
    } catch (err) {
      sendRouteError(res, err, 'Gagal menginisialisasi database.');
    }
  });

  router.post('/setup/connect', requireGoogleAuth, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const spreadsheetId = String(req.body?.spreadsheetId ?? '').trim();
      if (!isValidSpreadsheetId(spreadsheetId)) {
        res.status(400).json({ error: 'Format Spreadsheet ID tidak valid.' });
        return;
      }

      const canonicalId = getCanonicalGaManagerSpreadsheetId();
      if (canonicalId && spreadsheetId !== canonicalId) {
        res.status(403).json({
          error: `Role Super Admin selalu menggunakan database utama milik GA Manager (${GA_MANAGER_EMAIL}) dan tidak dapat menghubungkan ke database baru atau berbeda.`,
        });
        return;
      }

      const meta = await getSpreadsheetMetadata(ctx.accessToken, spreadsheetId);
      const [users, ownerEmails] = await Promise.all([
        readSheetObjects<UserRecord>(ctx.accessToken, spreadsheetId, 'USERS', false).catch(
          () => [] as UserRecord[]
        ),
        getDriveFileOwnerEmails(ctx.accessToken, spreadsheetId),
      ]);

      const isGaManagerOwnedOrSeeded =
        ctx.identity.email === GA_MANAGER_EMAIL ||
        ownerEmails.includes(GA_MANAGER_EMAIL) ||
        users.some(
          (u) =>
            u.email.trim().toLowerCase() === GA_MANAGER_EMAIL ||
            u.created_by.trim().toLowerCase() === GA_MANAGER_EMAIL
        );

      if (!isGaManagerOwnedOrSeeded) {
        res.status(403).json({
          error: `Spreadsheet tujuan bukan milik GA Manager (${GA_MANAGER_EMAIL}). Super Admin harus selalu terhubung ke database utama milik GA Manager.`,
        });
        return;
      }

      const caller = users.find((u) => u.email.toLowerCase() === ctx.identity.email);
      if (users.length > 0 && (!caller || caller.status !== 'Aktif')) {
        res.status(403).json({
          error: 'Email Anda belum terdaftar aktif pada spreadsheet tujuan.',
        });
        return;
      }

      setCanonicalGaManagerSpreadsheet(spreadsheetId);
      res.json({
        spreadsheetId,
        title: meta.properties.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        sheetCount: meta.sheets.length,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal terhubung ke Spreadsheet ID tersebut.', 400);
    }
  });

  router.put('/setup/domain-policy', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (ctx.role !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah kebijakan domain.' });
        return;
      }
      const allowedDomain = String(req.body?.allowedDomain ?? 'lazuardi.sch.id');
      const allowlistRaw = Array.isArray(req.body?.allowlistEmails) ? req.body.allowlistEmails : [];
      const allowlist = allowlistRaw.map((e: unknown) => String(e));
      if (!allowlist.includes(ctx.identity.email)) {
        allowlist.push(ctx.identity.email);
      }
      updateDomainPolicy(allowedDomain, allowlist);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role,
        action: 'UPDATE_DOMAIN_POLICY',
        entityType: 'CONFIG',
        entityId: 'WORKSPACE_POLICY',
        summary: `Kebijakan domain diperbarui ke @${getRuntimeConfig().allowedDomain}`,
        details: { allowedDomain: getRuntimeConfig().allowedDomain, allowlist: getRuntimeConfig().adminAllowlist },
      });

      res.json({
        allowedDomain: getRuntimeConfig().allowedDomain,
        allowlistEmails: getRuntimeConfig().adminAllowlist,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui kebijakan.');
    }
  });

  // 3. Role-Scoped Dashboard
  router.get('/dashboard', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const spreadsheetId = ctx.spreadsheetId!;
      const requestedUnitFilter =
        typeof req.query.unit_id === 'string' && req.query.unit_id.trim()
          ? req.query.unit_id.trim()
          : null;

      const data = await batchGetSheets(ctx.accessToken, spreadsheetId, [
        'UNITS',
        'USERS',
        'POSITIONS',
        'BUSINESS_PROCESSES',
        'SOP_DOCUMENTS',
        'WORK_INSTRUCTIONS',
        'DOCUMENTS',
        'DOCUMENT_SETTINGS',
        'KPI_INDICATORS',
        'KPI_REALIZATIONS',
        'WORK_LOGS',
        'WORK_ASSIGNMENTS',
        'WORK_ORDERS',
        'IMPROVEMENT_ACTIONS',
        'AUDIT_LOGS',
      ]);

      const allUnits = (data['UNITS'] ?? []) as unknown as UnitRecord[];
      const allUsers = (data['USERS'] ?? []) as unknown as UserRecord[];
      const allPositions = (data['POSITIONS'] ?? []) as unknown as PositionRecord[];
      const allBps = data['BUSINESS_PROCESSES'] ?? [];
      const allSops = data['SOP_DOCUMENTS'] ?? [];
      const allWis = data['WORK_INSTRUCTIONS'] ?? [];
      const allDocs = data['DOCUMENTS'] ?? [];
      const docSettings = data['DOCUMENT_SETTINGS'] ?? [];
      const allKpiReal = data['KPI_REALIZATIONS'] ?? [];
      const allWorkLogs = data['WORK_LOGS'] ?? [];
      const allWorkAssignments = (data['WORK_ASSIGNMENTS'] ?? []) as unknown as WorkAssignmentRecord[];
      const allWorkOrders = (data['WORK_ORDERS'] ?? []) as unknown as WorkOrderRecord[];
      const allImprovements = data['IMPROVEMENT_ACTIONS'] ?? [];
      const allAuditLogs = (data['AUDIT_LOGS'] ?? []) as unknown as AuditLogRecord[];

      const isCrossUnitRole = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      const activeUnits = allUnits.filter((u) => u.status !== 'Archived');
      const scopedUnits = isCrossUnitRole
        ? requestedUnitFilter
          ? activeUnits.filter((u) => u.unit_id === requestedUnitFilter)
          : activeUnits
        : activeUnits.filter((u) => u.unit_id === ctx.unitId);

      const scopedUnitIds = new Set(scopedUnits.map((u) => u.unit_id));

      const scopedUsers = allUsers.filter(
        (u) => u.status === 'Aktif' && (isCrossUnitRole ? (!requestedUnitFilter || u.unit_id === requestedUnitFilter) : u.unit_id === ctx.unitId)
      );
      const scopedBps = allBps.filter((b) => b.status !== 'Archived' && scopedUnitIds.has(b.unit_id));
      const scopedSops = allSops.filter((s) => s.status !== 'Obsolete' && s.status !== 'Archived' && scopedUnitIds.has(s.unit_id));
      const approvedSops = scopedSops.filter((s) => s.status === 'Approved' || s.status === 'Published');
      const publishedSopsCount = scopedSops.filter((s) => s.status === 'Published').length;
      const draftSopsCount = scopedSops.filter((s) => s.status === 'Draft' || s.status === 'Revision Required').length;
      const pendingApprovals = scopedSops.filter(
        (s) => s.status === 'Submitted' || s.status === 'Submitted for Review' || s.status === 'Under Review' || s.status === 'Approved'
      ).length;

      const scopedWis = allWis.filter((w) => w.status !== 'Obsolete' && w.status !== 'Archived' && scopedUnitIds.has(w.unit_id));
      const scopedDocs = allDocs.filter((d) => d.status !== 'Archived' && scopedUnitIds.has(d.unit_id));

      const reminderSetting = docSettings.find((s) => s.setting_key === 'REVIEW_REMINDER_DAYS')?.setting_value;
      const reminderDays = parseInt(String(reminderSetting || '30'), 10) || 30;
      const todayMs = new Date(new Date().toISOString().slice(0, 10)).getTime();
      const soonMs = todayMs + reminderDays * 86_400_000;
      let docsDueReview = 0;
      let docsOverdueReview = 0;
      const inspectReview = (row: Record<string, string>) => {
        if (!row.review_date || ['Archived', 'Obsolete'].includes(row.status)) return;
        const rMs = new Date(String(row.review_date).slice(0, 10)).getTime();
        if (Number.isNaN(rMs)) return;
        if (rMs < todayMs) docsOverdueReview++;
        else if (rMs <= soonMs) docsDueReview++;
      };
      scopedSops.forEach(inspectReview);
      scopedWis.forEach(inspectReview);
      scopedDocs.forEach(inspectReview);

      const scopedWorkLogs = allWorkLogs.filter((w) => {
        if (!scopedUnitIds.has(w.unit_id)) return false;
        if (ctx.role === 'STAFF') {
          const staffId = w.staff_user_id || w.user_id || '';
          return staffId === ctx.userRecord!.user_id || w.unit_id === ctx.unitId;
        }
        return true;
      });

      const todayDate = new Date().toISOString().slice(0, 10);
      const scopedAssignments = allWorkAssignments.filter((w) => {
        if (!scopedUnitIds.has(w.unit_id) || w.status === 'Cancelled') return false;
        if (ctx.role === 'STAFF') {
          return w.responsible_user_id === ctx.userRecord!.user_id || w.unit_id === ctx.unitId;
        }
        return true;
      });
      const scopedWorkOrders = allWorkOrders.filter((o) => {
        if (!scopedUnitIds.has(o.unit_id)) return false;
        if (ctx.role === 'STAFF') {
          return (
            o.assigned_user_id === ctx.userRecord!.user_id ||
            o.reporter_id === ctx.userRecord!.user_id ||
            o.unit_id === ctx.unitId
          );
        }
        return true;
      });

      const overdueAssignmentCount = scopedAssignments.filter(
        (w) => w.due_date && w.due_date.slice(0, 10) < todayDate && w.status !== 'Completed'
      ).length;

      const overdueTasks =
        scopedWorkLogs.filter(
          (w) => w.status === 'Pending' || w.status === 'Not Started' || w.status === 'Rejected'
        ).length + overdueAssignmentCount;

      const openImprovements = allImprovements.filter(
        (i) => scopedUnitIds.has(i.unit_id) && i.completion_status !== 'Completed' && i.completion_status !== 'Closed'
      ).length;

      const validProdKpiReal = allKpiReal.filter((r) => {
        if (r.is_test_data === 'true' || r.is_na === 'true') return false;
        const vStatus = String(r.verification_status || '').trim();
        if (vStatus) {
          if (!['Verified', 'Approved', 'Finalized'].includes(vStatus)) return false;
        } else if (['Draft', 'Revision Required', 'Archived', 'Nonaktif'].includes(String(r.status || ''))) {
          return false;
        }
        const rawScore = r.kpi_score || r.achievement_pct;
        if (!rawScore || rawScore === 'N/A') return false;
        return Number.isFinite(parseFloat(rawScore));
      });
      const getKpiNumericScore = (r: Record<string, string>) =>
        parseFloat(r.kpi_score || r.achievement_pct || '0') || 0;

      const scopedKpiReal = validProdKpiReal.filter((r) => scopedUnitIds.has(r.unit_id));
      const avgKpi =
        scopedKpiReal.length > 0
          ? Number(
              (
                scopedKpiReal.reduce((acc, r) => acc + getKpiNumericScore(r), 0) /
                scopedKpiReal.length
              ).toFixed(1)
            )
          : 0;

      const sopApprovedPct =
        scopedSops.length > 0 ? Math.round((approvedSops.length / scopedSops.length) * 100) : 0;

      const docCompletenessPct =
        scopedBps.length > 0
          ? Math.min(100, Math.round((scopedSops.length / scopedBps.length) * 100))
          : 0;

      const userById = new Map(allUsers.map((u) => [u.user_id, u]));
      const unitById = new Map(allUnits.map((u) => [u.unit_id, u]));

      const unitBreakdown: UnitSummaryMetric[] = scopedUnits.map((u) => {
        const uUsers = allUsers.filter((usr) => usr.unit_id === u.unit_id && usr.status === 'Aktif');
        const uPositions = allPositions.filter((p) => p.unit_id === u.unit_id && p.status === 'Aktif');
        const uBps = allBps.filter((b) => b.unit_id === u.unit_id && b.status !== 'Archived');
        const uSops = allSops.filter((s) => s.unit_id === u.unit_id && s.status !== 'Obsolete' && s.status !== 'Archived');
        const uApprovedSops = uSops.filter((s) => s.status === 'Approved' || s.status === 'Published');
        const uPublishedSops = uSops.filter((s) => s.status === 'Published');
        const uWis = allWis.filter((w) => w.unit_id === u.unit_id && w.status !== 'Obsolete' && w.status !== 'Archived');
        const uDocs = allDocs.filter((d) => d.unit_id === u.unit_id && d.status !== 'Archived');
        const uKpis = validProdKpiReal.filter((k) => k.unit_id === u.unit_id);
        const uAvgKpi =
          uKpis.length > 0
            ? Number(
                (
                  uKpis.reduce((sum, item) => sum + getKpiNumericScore(item), 0) /
                  uKpis.length
                ).toFixed(1)
              )
            : 0;
        const uWorks = allWorkLogs.filter((w) => w.unit_id === u.unit_id);
        const uAssignments = allWorkAssignments.filter(
          (w) => w.unit_id === u.unit_id && w.status !== 'Cancelled'
        );
        const uOrders = allWorkOrders.filter((o) => o.unit_id === u.unit_id);
        const uOpenWorks =
          uWorks.filter((w) => w.status !== 'Completed' && w.status !== 'Verified').length +
          uAssignments.filter((w) => w.status !== 'Completed').length +
          uOrders.filter((o) => !['Verified', 'Closed'].includes(o.status)).length;
        const uVerifyWorks =
          uWorks.filter((w) => w.status === 'Submitted').length +
          uAssignments.filter((w) => ['Submitted', 'Under Verification'].includes(w.status)).length +
          uOrders.filter((o) => o.status === 'Submitted').length;

        const headUser = userById.get(u.head_user_id);

        return {
          unit_id: u.unit_id,
          unit_code: u.unit_code,
          unit_name: u.unit_name,
          head_name: headUser?.full_name || 'Belum ditetapkan',
          staff_count: uUsers.length,
          position_count: uPositions.length,
          process_count: uBps.length,
          sop_count: uSops.length,
          sop_approved_count: uApprovedSops.length,
          sop_published_count: uPublishedSops.length,
          wi_count: uWis.length,
          doc_count: uDocs.length,
          kpi_avg_pct: uAvgKpi,
          work_open_count: uOpenWorks,
          work_pending_verify_count: uVerifyWorks,
          drive_folder_id: u.drive_folder_id,
        };
      });

      // Monthly KPI Trend grouped by period_month or period
      const monthBuckets = new Map<string, number[]>();
      for (const r of scopedKpiReal) {
        const pKey = r.period_month || r.period;
        if (!pKey) continue;
        const list = monthBuckets.get(pKey) ?? [];
        list.push(getKpiNumericScore(r));
        monthBuckets.set(pKey, list);
      }
      const monthlyTrend = Array.from(monthBuckets.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, vals]) => ({
          month,
          target: 100,
          actual: Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(1)),
        }));

      const workDistMap = new Map<string, number>();
      for (const w of scopedWorkLogs) {
        const key = w.status || 'Not Started';
        workDistMap.set(key, (workDistMap.get(key) ?? 0) + 1);
      }
      for (const a of scopedAssignments) {
        const key = a.status || 'Assigned';
        workDistMap.set(key, (workDistMap.get(key) ?? 0) + 1);
      }
      for (const o of scopedWorkOrders) {
        const key = o.status || 'Reported';
        workDistMap.set(key, (workDistMap.get(key) ?? 0) + 1);
      }
      const workStatusDistribution = Array.from(workDistMap.entries()).map(([status, count]) => ({
        status,
        count,
      }));

      const recentWorkLogs = [...scopedWorkLogs]
        .sort((a, b) => (b.updated_at || b.work_date).localeCompare(a.updated_at || a.work_date))
        .slice(0, 8)
        .map((w) => {
          const staffId = w.staff_user_id || w.user_id || '';
          const fallbackTitle = w.activity_description
            ? w.activity_description.slice(0, 90)
            : 'Log Pekerjaan';
          return {
            work_log_id: w.work_log_id,
            unit_id: w.unit_id,
            unit_name: unitById.get(w.unit_id)?.unit_name || w.unit_id,
            title: w.title || fallbackTitle,
            staff_name: userById.get(staffId)?.full_name || staffId || '-',
            work_date: w.work_date,
            status: w.status,
            result_summary: w.result_summary || w.result || '',
          };
        });

      const recentAudits = [...allAuditLogs]
        .filter((log) => isCrossUnitRole || !log.unit_id || log.unit_id === ctx.unitId)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, 8);

      const payload: DashboardPayload = {
        role: ctx.role!,
        generated_at: new Date().toISOString(),
        metrics: {
          total_units: scopedUnits.length,
          total_employees: scopedUsers.length,
          total_processes: scopedBps.length,
          total_active_sops: scopedSops.length,
          sop_approved_pct: sopApprovedPct,
          doc_completeness_pct: docCompletenessPct,
          pending_approvals: pendingApprovals,
          overdue_tasks: overdueTasks,
          open_improvements: openImprovements,
          avg_kpi_pct: avgKpi,
          total_sops: scopedSops.length,
          sops_published: publishedSopsCount,
          sops_draft: draftSopsCount,
          sops_pending_approval: pendingApprovals,
          total_work_instructions: scopedWis.length,
          total_documents: scopedDocs.length,
          docs_due_review: docsDueReview,
          docs_overdue_review: docsOverdueReview,
        },
        unit_breakdown: unitBreakdown,
        monthly_kpi_trend: monthlyTrend,
        work_status_distribution: workStatusDistribution,
        recent_work_logs: recentWorkLogs,
        recent_audit_logs: recentAudits,
      };

      if (isCrossUnitRole && !requestedUnitFilter) {
        setPublicPortalSummary(toPublicPortalSummary(payload, 'live'));
      }

      res.json(payload);
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat dashboard.');
    }
  });

  // 4. Roles
  router.get('/roles', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const roles = await readSheetObjects<RoleRecord>(ctx.accessToken, ctx.spreadsheetId!, 'ROLES', true);
      res.json({ roles });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat data peran.');
    }
  });

  // 5. Users CRUD (strict RBAC)
  router.get('/users', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const allUsers = await readSheetObjects<UserRecord>(ctx.accessToken, ctx.spreadsheetId!, 'USERS', false);

      let filtered = allUsers;
      if (ctx.role === 'UNIT_HEAD') {
        filtered = allUsers.filter((u) => u.unit_id === ctx.unitId);
      } else if (ctx.role === 'STAFF') {
        filtered = allUsers.filter((u) => u.user_id === ctx.userRecord!.user_id);
      }

      res.json({ users: filtered });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat pengguna.');
    }
  });

  router.post('/users', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk menambah pengguna.' });
        return;
      }

      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const full_name = String(req.body?.full_name ?? '').trim();
      const requestedRole = String(req.body?.role_code ?? 'STAFF').trim() as RoleCode;
      const requestedUnitId = String(req.body?.unit_id ?? '').trim();
      const position_id = String(req.body?.position_id ?? '').trim();
      const phone = String(req.body?.phone ?? '').trim();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Format email tidak valid.' });
        return;
      }
      if (!full_name) {
        res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
        return;
      }

      // Enforce Unit Head boundary
      let role_code: RoleCode = requestedRole;
      let unit_id = requestedUnitId;
      if (ctx.role === 'UNIT_HEAD') {
        role_code = 'STAFF';
        unit_id = ctx.unitId!;
      }

      const [existingUsers, roles] = await Promise.all([
        readSheetObjects<UserRecord>(ctx.accessToken, ctx.spreadsheetId!, 'USERS', false),
        readSheetObjects<RoleRecord>(ctx.accessToken, ctx.spreadsheetId!, 'ROLES', true),
      ]);

      if (existingUsers.some((u) => u.email.trim().toLowerCase() === email)) {
        res.status(409).json({ error: `Email ${email} sudah terdaftar di sistem.` });
        return;
      }

      const matchedRole = roles.find((r) => r.role_code === role_code);
      if (!matchedRole) {
        res.status(400).json({ error: `Role ${role_code} tidak valid.` });
        return;
      }

      const now = new Date().toISOString();
      const newUserId = generateNextId(
        'USR',
        existingUsers.map((u) => u.user_id)
      );

      const newUser: UserRecord = {
        user_id: newUserId,
        email,
        full_name,
        role_id: matchedRole.role_id,
        role_code,
        unit_id,
        position_id,
        phone,
        status: 'Aktif',
        last_login: '',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'USERS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'USERS', schema.headers, [
        newUser as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'CREATE_USER',
        entityType: 'USER',
        entityId: newUserId,
        unitId: unit_id,
        summary: `Menambahkan pengguna ${full_name} (${email}) sebagai ${role_code}`,
      });

      res.status(201).json({ user: newUser });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menambah pengguna.');
    }
  });

  router.put('/users/:userId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk mengubah data pengguna.' });
        return;
      }

      const targetUserId = String(req.params.userId ?? '').trim();
      const [allUsers, roles] = await Promise.all([
        readSheetObjects<UserRecord>(ctx.accessToken, ctx.spreadsheetId!, 'USERS', false),
        readSheetObjects<RoleRecord>(ctx.accessToken, ctx.spreadsheetId!, 'ROLES', true),
      ]);

      const target = allUsers.find((u) => u.user_id === targetUserId);
      if (!target) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }

      if (ctx.role === 'UNIT_HEAD') {
        if (target.unit_id !== ctx.unitId || target.role_code !== 'STAFF') {
          res.status(403).json({ error: 'Unit Head hanya dapat mengelola staf di unitnya sendiri.' });
          return;
        }
      }

      const isEditingSelf = targetUserId === ctx.userRecord!.user_id;

      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        updated_by: ctx.identity.email,
      };

      if (req.body?.full_name !== undefined) {
        const cleanName = String(req.body.full_name).trim();
        if (!cleanName) {
          res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
          return;
        }
        patch.full_name = cleanName;
      }
      if (req.body?.phone !== undefined) patch.phone = String(req.body.phone).trim();
      if (req.body?.position_id !== undefined) patch.position_id = String(req.body.position_id).trim();
      if (req.body?.status !== undefined) {
        const s = String(req.body.status).trim();
        if (!['Aktif', 'Nonaktif', 'Archived'].includes(s)) {
          res.status(400).json({ error: 'Status akun tidak valid.' });
          return;
        }
        if (isEditingSelf && s !== 'Aktif') {
          res.status(400).json({
            error: 'Tidak dapat menonaktifkan atau mengarsipkan akun sendiri yang sedang digunakan.',
          });
          return;
        }
        patch.status = s;
      }

      if (ctx.role === 'SUPER_ADMIN') {
        if (req.body?.email !== undefined) {
          const nextEmail = String(req.body.email).trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
            res.status(400).json({ error: 'Format email tidak valid.' });
            return;
          }
          if (isEditingSelf && nextEmail !== target.email.trim().toLowerCase()) {
            res.status(400).json({
              error: 'Tidak dapat mengubah email akun sendiri yang sedang digunakan untuk login.',
            });
            return;
          }
          if (
            allUsers.some(
              (u) => u.user_id !== targetUserId && u.email.trim().toLowerCase() === nextEmail
            )
          ) {
            res.status(409).json({ error: `Email ${nextEmail} sudah digunakan oleh akun lain.` });
            return;
          }
          patch.email = nextEmail;
        }

        if (req.body?.unit_id !== undefined) patch.unit_id = String(req.body.unit_id).trim();
        if (req.body?.role_code !== undefined) {
          const rc = String(req.body.role_code).trim() as RoleCode;
          const rObj = roles.find((r) => r.role_code === rc);
          if (!rObj) {
            res.status(400).json({ error: `Role ${rc} tidak valid.` });
            return;
          }
          if (isEditingSelf && rObj.role_code !== 'SUPER_ADMIN') {
            res.status(400).json({
              error: 'Tidak dapat menurunkan role Super Admin milik akun sendiri.',
            });
            return;
          }
          patch.role_code = rObj.role_code;
          patch.role_id = rObj.role_id;
        }
      }

      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'USERS',
        'user_id',
        targetUserId,
        patch
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: patch.status === 'Archived' ? 'ARCHIVE_USER' : 'UPDATE_USER',
        entityType: 'USER',
        entityId: targetUserId,
        unitId: updated.unit_id,
        summary: `Memperbarui pengguna ${updated.full_name} (${updated.email})`,
        details: patch,
      });

      res.json({ user: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui pengguna.');
    }
  });

  router.delete('/users/:userId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (ctx.role !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Hanya Super Admin yang berhak menghapus akun pengguna.' });
        return;
      }

      const targetUserId = String(req.params.userId ?? '').trim();
      if (!targetUserId) {
        res.status(400).json({ error: 'User ID tidak valid.' });
        return;
      }

      if (targetUserId === ctx.userRecord!.user_id) {
        res.status(400).json({
          error: 'Tidak dapat menghapus akun Anda sendiri yang sedang digunakan.',
        });
        return;
      }

      const [allUsers, allUnits] = await Promise.all([
        readSheetObjects<UserRecord>(ctx.accessToken, ctx.spreadsheetId!, 'USERS', false),
        readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', true),
      ]);

      const target = allUsers.find((u) => u.user_id === targetUserId);
      if (!target) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }

      const otherActiveSuperAdmins = allUsers.filter(
        (u) => u.user_id !== targetUserId && u.role_code === 'SUPER_ADMIN' && u.status === 'Aktif'
      );
      if (target.role_code === 'SUPER_ADMIN' && otherActiveSuperAdmins.length === 0) {
        res.status(400).json({
          error: 'Minimal harus terdapat satu akun Super Admin aktif di sistem.',
        });
        return;
      }

      await replaceRowsByField(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'USERS',
        'user_id',
        targetUserId,
        []
      );

      await replaceRowsByField(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'EMPLOYEE_ASSIGNMENTS',
        'user_id',
        targetUserId,
        []
      );

      const affectedUnits = allUnits.filter((u) => u.head_user_id === targetUserId);
      for (const unit of affectedUnits) {
        await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'UNITS',
          'unit_id',
          unit.unit_id,
          {
            head_user_id: '',
            updated_at: new Date().toISOString(),
            updated_by: ctx.identity.email,
          }
        );
      }

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'DELETE_USER',
        entityType: 'USER',
        entityId: targetUserId,
        unitId: target.unit_id,
        summary: `Menghapus permanen akun ${target.full_name} (${target.email})`,
        details: {
          deleted_email: target.email,
          deleted_role: target.role_code,
          deleted_unit_id: target.unit_id,
        },
      });

      res.json({ ok: true, user_id: targetUserId });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menghapus akun pengguna.');
    }
  });

  // 6. Units CRUD
  router.get('/units', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const allUnits = await readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', true);
      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      const units = isCrossUnit ? allUnits : allUnits.filter((u) => u.unit_id === ctx.unitId);
      res.json({ units });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat unit.');
    }
  });

  router.post('/units', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (ctx.role !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Hanya Super Admin yang dapat menambah unit organisasi.' });
        return;
      }

      const unit_code = String(req.body?.unit_code ?? '').trim().toUpperCase();
      const unit_name = String(req.body?.unit_name ?? '').trim();
      const head_user_id = String(req.body?.head_user_id ?? '').trim();
      const description = String(req.body?.description ?? '').trim();

      if (!unit_code || !unit_name) {
        res.status(400).json({ error: 'Kode unit dan nama unit wajib diisi.' });
        return;
      }

      const existingUnits = await readSheetObjects<UnitRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'UNITS',
        false
      );

      if (existingUnits.some((u) => u.unit_code.toUpperCase() === unit_code)) {
        res.status(409).json({ error: `Kode unit ${unit_code} sudah digunakan.` });
        return;
      }

      // Create corresponding subfolder in Drive under root folder
      const driveStruct = await ensureDriveStructure(ctx.accessToken).catch(() => null);
      let drive_folder_id = '';
      if (driveStruct?.rootFolderId) {
        const folderRes = await fetch('https://www.googleapis.com/drive/v3/files', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${ctx.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: unit_code,
            mimeType: 'application/vnd.google-apps.folder',
            parents: [driveStruct.rootFolderId],
          }),
        });
        if (folderRes.ok) {
          const folderData = (await folderRes.json()) as { id: string };
          drive_folder_id = folderData.id;
          await ensureAllUnitSubfolders(ctx.accessToken, drive_folder_id).catch(() => undefined);
        }
      }

      const now = new Date().toISOString();
      const unit_id = generateNextId(
        'UNT',
        existingUnits.map((u) => u.unit_id)
      );

      const newUnit: UnitRecord = {
        unit_id,
        unit_code,
        unit_name,
        head_user_id,
        drive_folder_id,
        description,
        status: 'Aktif',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'UNITS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', schema.headers, [
        newUnit as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'CREATE_UNIT',
        entityType: 'UNIT',
        entityId: unit_id,
        unitId: unit_id,
        summary: `Menambahkan unit baru ${unit_name} (${unit_code})`,
      });

      res.status(201).json({ unit: newUnit });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menambah unit.');
    }
  });

  router.put('/units/:unitId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const unitId = req.params.unitId;
      if (ctx.role !== 'SUPER_ADMIN' && !(ctx.role === 'UNIT_HEAD' && ctx.unitId === unitId)) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk mengubah unit ini.' });
        return;
      }

      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        updated_by: ctx.identity.email,
      };

      if (req.body?.unit_name !== undefined && ctx.role === 'SUPER_ADMIN') {
        patch.unit_name = String(req.body.unit_name).trim();
      }
      if (req.body?.description !== undefined) patch.description = String(req.body.description).trim();
      if (req.body?.head_user_id !== undefined && ctx.role === 'SUPER_ADMIN') {
        patch.head_user_id = String(req.body.head_user_id).trim();
      }
      if (req.body?.status !== undefined && ctx.role === 'SUPER_ADMIN') {
        const s = String(req.body.status);
        if (['Aktif', 'Nonaktif', 'Archived'].includes(s)) patch.status = s;
      }
      if (req.body?.hierarchy_order !== undefined && ctx.role === 'SUPER_ADMIN') {
        patch.hierarchy_order = String(req.body.hierarchy_order).trim();
      }

      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'UNITS',
        'unit_id',
        unitId,
        patch
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_UNIT',
        entityType: 'UNIT',
        entityId: unitId,
        unitId,
        summary: `Memperbarui unit ${updated.unit_name}`,
        details: patch,
      });

      res.json({ unit: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui unit.');
    }
  });

  router.delete('/units/:unitId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (ctx.role !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Hanya Super Admin yang berhak menghapus unit.' });
        return;
      }

      const unitId = String(req.params.unitId ?? '').trim();
      if (!unitId) {
        res.status(400).json({ error: 'Unit ID tidak valid.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'UNITS',
        'POSITIONS',
        'USERS',
        'BUSINESS_PROCESSES',
        'SOP_DOCUMENTS',
      ]);

      const allUnits = (data['UNITS'] ?? []) as unknown as UnitRecord[];
      const target = allUnits.find((u) => u.unit_id === unitId);
      if (!target) {
        res.status(404).json({ error: 'Unit tidak ditemukan.' });
        return;
      }

      const remainingUnits = allUnits.filter((u) => u.unit_id !== unitId && u.status !== 'Archived');
      if (remainingUnits.length === 0) {
        res.status(400).json({ error: 'Minimal harus terdapat satu unit di sistem.' });
        return;
      }

      const activeUsers = ((data['USERS'] ?? []) as unknown as UserRecord[]).filter(
        (u) => u.unit_id === unitId && u.status === 'Aktif'
      );
      if (activeUsers.length > 0) {
        res.status(400).json({
          error: `Unit ${target.unit_name} masih memiliki ${activeUsers.length} personel aktif. Pindahkan unit personel terlebih dahulu sebelum menghapus unit.`,
        });
        return;
      }

      const unitPositions = ((data['POSITIONS'] ?? []) as unknown as PositionRecord[]).filter(
        (p) => p.unit_id === unitId && p.status !== 'Archived'
      );
      if (unitPositions.length > 0) {
        res.status(400).json({
          error: `Unit ${target.unit_name} masih memiliki ${unitPositions.length} jabatan terkait. Hapus atau pindahkan jabatan ke unit lain terlebih dahulu.`,
        });
        return;
      }

      const unitBps = ((data['BUSINESS_PROCESSES'] ?? []) as unknown as BusinessProcessRecord[]).filter(
        (b) => b.unit_id === unitId && b.status !== 'Archived'
      );
      const unitSops = ((data['SOP_DOCUMENTS'] ?? []) as unknown as Array<{ unit_id?: string; status?: string }>).filter(
        (s) => s.unit_id === unitId && s.status !== 'Archived'
      );
      if (unitBps.length > 0 || unitSops.length > 0) {
        res.status(400).json({
          error: `Unit ${target.unit_name} masih terhubung dengan ${unitBps.length} Business Process dan ${unitSops.length} SOP aktif.`,
        });
        return;
      }

      await replaceRowsByField(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'UNITS',
        'unit_id',
        unitId,
        []
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'DELETE_UNIT',
        entityType: 'UNIT',
        entityId: unitId,
        unitId,
        summary: `Super Admin menghapus permanen unit ${target.unit_name} (${target.unit_code})`,
        details: {
          deleted_unit_code: target.unit_code,
          deleted_unit_name: target.unit_name,
        },
      });

      res.json({ ok: true, unit_id: unitId });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menghapus unit.');
    }
  });

  // 7. Positions CRUD
  router.get('/positions', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const allPositions = await readSheetObjects<PositionRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'POSITIONS',
        true
      );
      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      const positions = isCrossUnit
        ? allPositions
        : allPositions.filter((p) => p.unit_id === ctx.unitId);
      res.json({ positions });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat jabatan.');
    }
  });

  router.post('/positions', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk menambah jabatan.' });
        return;
      }

      const unit_id = ctx.role === 'UNIT_HEAD' ? ctx.unitId! : String(req.body?.unit_id ?? '').trim();
      const position_code = String(req.body?.position_code ?? '').trim().toUpperCase();
      const position_name = String(req.body?.position_name ?? '').trim();
      const level = String(req.body?.level ?? 'Staff').trim();
      const reports_to_position_id = String(req.body?.reports_to_position_id ?? '').trim();
      const purpose = String(req.body?.purpose ?? '').trim();

      if (!unit_id || !position_code || !position_name) {
        res.status(400).json({ error: 'Unit, kode jabatan, dan nama jabatan wajib diisi.' });
        return;
      }

      const existing = await readSheetObjects<PositionRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'POSITIONS',
        false
      );

      const now = new Date().toISOString();
      const position_id = generateNextId(
        'POS',
        existing.map((p) => p.position_id)
      );

      const hierarchy_order = String(req.body?.hierarchy_order ?? '').trim();

      const newPos: PositionRecord = {
        position_id,
        unit_id,
        position_code,
        position_name,
        level,
        reports_to_position_id,
        hierarchy_order,
        purpose,
        status: 'Aktif',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'POSITIONS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'POSITIONS', schema.headers, [
        newPos as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'CREATE_POSITION',
        entityType: 'POSITION',
        entityId: position_id,
        unitId: unit_id,
        summary: `Menambahkan jabatan ${position_name} (${position_code})`,
      });

      res.status(201).json({ position: newPos });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menambah jabatan.');
    }
  });

  router.put('/positions/:positionId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk mengubah jabatan.' });
        return;
      }

      const positionId = req.params.positionId;
      const positions = await readSheetObjects<PositionRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'POSITIONS',
        false
      );
      const target = positions.find((p) => p.position_id === positionId);
      if (!target) {
        res.status(404).json({ error: 'Jabatan tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && target.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat mengubah jabatan di unitnya sendiri.' });
        return;
      }

      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        updated_by: ctx.identity.email,
      };
      if (req.body?.position_name !== undefined) patch.position_name = String(req.body.position_name).trim();
      if (req.body?.position_code !== undefined) patch.position_code = String(req.body.position_code).trim().toUpperCase();
      if (req.body?.level !== undefined) patch.level = String(req.body.level).trim();
      if (req.body?.reports_to_position_id !== undefined) {
        patch.reports_to_position_id = String(req.body.reports_to_position_id).trim();
      }
      if (req.body?.hierarchy_order !== undefined && ctx.role === 'SUPER_ADMIN') {
        patch.hierarchy_order = String(req.body.hierarchy_order).trim();
      }
      if (req.body?.purpose !== undefined) patch.purpose = String(req.body.purpose).trim();
      if (req.body?.status !== undefined && ['Aktif', 'Nonaktif', 'Archived'].includes(String(req.body.status))) {
        patch.status = String(req.body.status);
      }
      if (req.body?.unit_id !== undefined && ctx.role === 'SUPER_ADMIN') {
        patch.unit_id = String(req.body.unit_id).trim();
      }

      if (patch.reports_to_position_id !== undefined) {
        const simulated = positions.map((p) =>
          p.position_id === positionId
            ? { position_id: p.position_id, reports_to_position_id: String(patch.reports_to_position_id) }
            : { position_id: p.position_id, reports_to_position_id: p.reports_to_position_id }
        );
        const cycleError = validatePositionHierarchyGraph(simulated);
        if (cycleError) {
          res.status(400).json({ error: cycleError });
          return;
        }
      }

      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'POSITIONS',
        'position_id',
        positionId,
        patch
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_POSITION',
        entityType: 'POSITION',
        entityId: positionId,
        unitId: updated.unit_id,
        summary: `Memperbarui jabatan ${updated.position_name} (${updated.position_code})`,
        details: patch,
      });

      res.json({ position: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui jabatan.');
    }
  });

  router.delete('/positions/:positionId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (ctx.role !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Hanya Super Admin yang berhak menghapus jabatan.' });
        return;
      }

      const positionId = String(req.params.positionId ?? '').trim();
      if (!positionId) {
        res.status(400).json({ error: 'Position ID tidak valid.' });
        return;
      }

      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'POSITIONS',
        'USERS',
        'EMPLOYEE_ASSIGNMENTS',
      ]);

      const positions = (data['POSITIONS'] ?? []) as unknown as PositionRecord[];
      const target = positions.find((p) => p.position_id === positionId);
      if (!target) {
        res.status(404).json({ error: 'Jabatan tidak ditemukan.' });
        return;
      }

      const activeUsers = ((data['USERS'] ?? []) as unknown as UserRecord[]).filter(
        (u) => u.position_id === positionId && u.status === 'Aktif'
      );
      const activeAssignments = (
        (data['EMPLOYEE_ASSIGNMENTS'] ?? []) as unknown as EmployeeAssignmentRecord[]
      ).filter((a) => a.position_id === positionId && a.status === 'Aktif');

      if (activeUsers.length > 0 || activeAssignments.length > 0) {
        const names = activeUsers.map((u) => u.full_name).filter(Boolean).join(', ');
        res.status(400).json({
          error: `Jabatan ${target.position_name} masih ditempati personel aktif${names ? ` (${names})` : ''}. Pindahkan atau akhiri penempatan personel terlebih dahulu sebelum menghapus jabatan.`,
        });
        return;
      }

      // Automatically reparent any direct subordinate positions to the deleted position's superior
      const now = new Date().toISOString();
      const children = positions.filter(
        (p) => p.position_id !== positionId && p.reports_to_position_id === positionId
      );
      if (children.length > 0) {
        await batchUpdateSheetRowsById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'POSITIONS',
          'position_id',
          children.map((child) => ({
            id: child.position_id,
            patch: {
              reports_to_position_id: target.reports_to_position_id || '',
              updated_at: now,
              updated_by: ctx.identity.email,
            },
          }))
        );
      }

      await replaceRowsByField(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'POSITIONS',
        'position_id',
        positionId,
        []
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'DELETE_POSITION',
        entityType: 'POSITION',
        entityId: positionId,
        unitId: target.unit_id,
        summary: `Super Admin menghapus permanen jabatan ${target.position_name} (${target.position_code})`,
        details: {
          deleted_position_code: target.position_code,
          deleted_position_name: target.position_name,
          reparented_children: children.map((c) => c.position_id),
        },
      });

      res.json({
        ok: true,
        position_id: positionId,
        reparentedChildrenCount: children.length,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menghapus jabatan.');
    }
  });

  // 7b. Super Admin Organization Hierarchy Reordering & Reparenting
  router.post(
    '/organization/hierarchy/init-executives',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = req.authCtx!;
        if (ctx.role !== 'SUPER_ADMIN') {
          res.status(403).json({
            error: 'Hanya Super Admin yang memiliki izin untuk mengatur susunan bagan struktur hierarki.',
          });
          return;
        }

        const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, ['UNITS', 'POSITIONS']);
        const units = (data['UNITS'] ?? []) as unknown as UnitRecord[];
        const positions = (data['POSITIONS'] ?? []) as unknown as PositionRecord[];
        const defaultUnitId =
          units.find((u) => u.unit_code === 'RES')?.unit_id || units[0]?.unit_id || 'UNT-0002';
        const now = new Date().toISOString();
        const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'POSITIONS')!;

        const existingIds = positions.map((p) => p.position_id);
        let dirPos =
          positions.find(
            (p) =>
              p.status !== 'Archived' &&
              (p.position_code.toUpperCase() === 'DIR' ||
                p.level === 'Direktur' ||
                p.position_name.trim().toLowerCase() === 'direktur')
          ) ?? null;

        let dgmPos =
          positions.find(
            (p) =>
              p.status !== 'Archived' &&
              (p.position_code.toUpperCase() === 'DGM' ||
                p.level === 'Deputy General Manager' ||
                p.position_name.toLowerCase().includes('deputy general manager') ||
                p.position_name.toLowerCase().includes('deputy gm'))
          ) ?? null;

        const gaMgrPos =
          positions.find(
            (p) =>
              p.status !== 'Archived' &&
              (p.position_id === 'POS-0001' ||
                p.position_code.toUpperCase() === 'GA-MGR' ||
                p.position_name.toLowerCase().includes('ga manager'))
          ) ?? null;

        const toInsert: PositionRecord[] = [];
        if (!dirPos) {
          const newDirId = generateNextId('POS', [...existingIds, ...toInsert.map((r) => r.position_id)]);
          dirPos = {
            position_id: newDirId,
            unit_id: defaultUnitId,
            position_code: 'DIR',
            position_name: 'Direktur',
            level: 'Direktur',
            reports_to_position_id: '',
            hierarchy_order: '1',
            purpose: 'Menetapkan arah strategis, tata kelola institusi, dan pengawasan manajemen puncak Sekolah Lazuardi.',
            status: 'Aktif',
            created_at: now,
            created_by: ctx.identity.email,
            updated_at: now,
            updated_by: ctx.identity.email,
          };
          toInsert.push(dirPos);
        }

        if (!dgmPos) {
          const newDgmId = generateNextId('POS', [...existingIds, ...toInsert.map((r) => r.position_id)]);
          dgmPos = {
            position_id: newDgmId,
            unit_id: defaultUnitId,
            position_code: 'DGM',
            position_name: 'Deputy General Manager',
            level: 'Deputy General Manager',
            reports_to_position_id: dirPos.position_id,
            hierarchy_order: '2',
            purpose: 'Mengkoordinasikan operasional lintas departemen dan membawahi langsung GA Manager.',
            status: 'Aktif',
            created_at: now,
            created_by: ctx.identity.email,
            updated_at: now,
            updated_by: ctx.identity.email,
          };
          toInsert.push(dgmPos);
        }

        if (toInsert.length > 0) {
          await appendSheetRows(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'POSITIONS',
            schema.headers,
            toInsert as unknown as Record<string, unknown>[]
          );
        }

        if (gaMgrPos && !gaMgrPos.reports_to_position_id) {
          await updateSheetRowById(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'POSITIONS',
            'position_id',
            gaMgrPos.position_id,
            {
              reports_to_position_id: dgmPos.position_id,
              hierarchy_order: gaMgrPos.hierarchy_order || '3',
              updated_at: now,
              updated_by: ctx.identity.email,
            }
          );
        }

        await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
          actorUserId: ctx.userRecord!.user_id,
          actorEmail: ctx.identity.email,
          actorRole: ctx.role!,
          action: 'INIT_EXECUTIVE_HIERARCHY',
          entityType: 'ORGANIZATION',
          entityId: ctx.spreadsheetId!,
          summary: `Mengaktifkan posisi pimpinan (Direktur & Deputy GM) pada bagan struktur hierarki (${toInsert.length} posisi ditambahkan)`,
        });

        res.json({
          ok: true,
          createdCount: toInsert.length,
          directorPositionId: dirPos.position_id,
          deputyGmPositionId: dgmPos.position_id,
        });
      } catch (err) {
        sendRouteError(res, err, 'Gagal mendaftarkan posisi pimpinan ke database.');
      }
    }
  );

  router.put(
    '/organization/hierarchy',
    requireGoogleAuth,
    requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = req.authCtx!;
        if (ctx.role !== 'SUPER_ADMIN') {
          res.status(403).json({
            error: 'Hanya Super Admin yang memiliki izin untuk merubah susunan bagan struktur hierarki.',
          });
          return;
        }

        const unitUpdatesRaw = Array.isArray(req.body?.units) ? req.body.units : [];
        const positionUpdatesRaw = Array.isArray(req.body?.positions) ? req.body.positions : [];

        if (unitUpdatesRaw.length === 0 && positionUpdatesRaw.length === 0) {
          res.status(400).json({ error: 'Tidak ada perubahan susunan hierarki yang dikirim.' });
          return;
        }

        const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, ['UNITS', 'POSITIONS']);
        const existingUnits = (data['UNITS'] ?? []) as unknown as UnitRecord[];
        const existingPositions = (data['POSITIONS'] ?? []) as unknown as PositionRecord[];

        const unitById = new Map(existingUnits.map((u) => [u.unit_id, u]));
        const posById = new Map(existingPositions.map((p) => [p.position_id, p]));
        const now = new Date().toISOString();

        const unitPatches: Array<{ id: string; patch: Record<string, unknown> }> = [];
        for (const item of unitUpdatesRaw) {
          const unitId = String(item?.unit_id ?? '').trim();
          if (!unitId || !unitById.has(unitId)) {
            res.status(400).json({ error: `Unit ${unitId || '(kosong)'} tidak ditemukan.` });
            return;
          }
          const orderStr = String(item?.hierarchy_order ?? '').trim();
          if (orderStr && !/^\d+$/.test(orderStr)) {
            res.status(400).json({ error: `Urutan hierarki unit ${unitId} harus berupa angka.` });
            return;
          }
          unitPatches.push({
            id: unitId,
            patch: {
              hierarchy_order: orderStr,
              updated_at: now,
              updated_by: ctx.identity.email,
            },
          });
        }

        const simulatedPosMap = new Map(
          existingPositions.map((p) => [
            p.position_id,
            {
              position_id: p.position_id,
              reports_to_position_id: p.reports_to_position_id,
            },
          ])
        );

        const posPatches: Array<{ id: string; patch: Record<string, unknown> }> = [];
        const allowedLevels = new Set<string>(POSITION_LEVELS);
        for (const item of positionUpdatesRaw) {
          const posId = String(item?.position_id ?? '').trim();
          const currentPos = posById.get(posId);
          if (!posId || !currentPos) {
            res.status(400).json({ error: `Jabatan ${posId || '(kosong)'} tidak ditemukan.` });
            return;
          }

          const patch: Record<string, unknown> = {
            updated_at: now,
            updated_by: ctx.identity.email,
          };

          if (item.unit_id !== undefined) {
            const nextUnitId = String(item.unit_id).trim();
            if (!unitById.has(nextUnitId)) {
              res.status(400).json({ error: `Unit tujuan ${nextUnitId} tidak ditemukan.` });
              return;
            }
            patch.unit_id = nextUnitId;
          }

          if (item.level !== undefined) {
            const nextLevel = String(item.level).trim();
            if (!allowedLevels.has(nextLevel)) {
              res.status(400).json({ error: `Level jabatan "${nextLevel}" tidak valid.` });
              return;
            }
            patch.level = nextLevel;
          }

          if (item.reports_to_position_id !== undefined) {
            const nextSup = String(item.reports_to_position_id).trim();
            if (nextSup && !posById.has(nextSup)) {
              res.status(400).json({ error: `Jabatan atasan ${nextSup} tidak ditemukan.` });
              return;
            }
            patch.reports_to_position_id = nextSup;
            simulatedPosMap.set(posId, {
              position_id: posId,
              reports_to_position_id: nextSup,
            });
          }

          if (item.hierarchy_order !== undefined) {
            const orderStr = String(item.hierarchy_order).trim();
            if (orderStr && !/^\d+$/.test(orderStr)) {
              res.status(400).json({ error: `Urutan hierarki jabatan ${posId} harus berupa angka.` });
              return;
            }
            patch.hierarchy_order = orderStr;
          }

          posPatches.push({ id: posId, patch });
        }

        const cycleError = validatePositionHierarchyGraph([...simulatedPosMap.values()]);
        if (cycleError) {
          res.status(400).json({ error: cycleError });
          return;
        }

        if (unitPatches.length > 0) {
          await batchUpdateSheetRowsById(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'UNITS',
            'unit_id',
            unitPatches
          );
        }
        if (posPatches.length > 0) {
          await batchUpdateSheetRowsById(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'POSITIONS',
            'position_id',
            posPatches
          );
        }

        await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
          actorUserId: ctx.userRecord!.user_id,
          actorEmail: ctx.identity.email,
          actorRole: ctx.role!,
          action: 'UPDATE_ORG_HIERARCHY',
          entityType: 'ORGANIZATION',
          entityId: ctx.spreadsheetId!,
          summary: `Super Admin memperbarui susunan bagan struktur hierarki (${posPatches.length} jabatan, ${unitPatches.length} unit)`,
          details: {
            updatedPositions: posPatches.map((p) => p.id),
            updatedUnits: unitPatches.map((u) => u.id),
          },
        });

        res.json({
          ok: true,
          updatedUnits: unitPatches.length,
          updatedPositions: posPatches.length,
        });
      } catch (err) {
        sendRouteError(res, err, 'Gagal menyimpan perubahan susunan bagan struktur hierarki.');
      }
    }
  );

  // ==========================================================
  // PHASE 2: ORGANIZATION, ASSIGNMENTS, JOB DESCRIPTIONS,
  // BUSINESS PROCESSES, PROCESS STEPS & FLOWCHARTS
  // ==========================================================

  router.post('/setup/migrate-phase2', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (ctx.role !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Hanya Super Admin yang dapat menjalankan migrasi skema.' });
        return;
      }
      await ensurePhase2Migration(ctx.accessToken, ctx.spreadsheetId!, ctx.identity.email);
      res.json({ ok: true, message: 'Skema Phase 2 telah disinkronkan pada Google Sheets.' });
    } catch (err) {
      sendRouteError(res, err, 'Gagal migrasi Phase 2.');
    }
  });

  // 9. Organization Structure & Employee Assignments
  router.get('/organization/structure', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'UNITS',
        'POSITIONS',
        'USERS',
        'EMPLOYEE_ASSIGNMENTS',
        'JOB_DESCRIPTIONS',
        'BUSINESS_PROCESSES',
      ]);

      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      const units = ((data['UNITS'] ?? []) as unknown as UnitRecord[]).filter((u) => u.status !== 'Archived');
      const positions = ((data['POSITIONS'] ?? []) as unknown as PositionRecord[]).filter((p) => p.status !== 'Archived');
      const users = ((data['USERS'] ?? []) as unknown as UserRecord[]).filter((u) => u.status !== 'Archived');
      const assignments = (data['EMPLOYEE_ASSIGNMENTS'] ?? []) as unknown as EmployeeAssignmentRecord[];
      const jobDescriptions = ((data['JOB_DESCRIPTIONS'] ?? []) as unknown as JobDescriptionRecord[]).filter(
        (j) => j.status !== 'Archived'
      );
      const businessProcesses = ((data['BUSINESS_PROCESSES'] ?? []) as unknown as BusinessProcessRecord[]).filter(
        (b) => b.status !== 'Archived'
      );

      res.json({
        units: isCrossUnit ? units : units.filter((u) => u.unit_id === ctx.unitId),
        positions: isCrossUnit
          ? positions
          : positions.filter((p) => p.unit_id === ctx.unitId || p.position_id === 'POS-0001'),
        users: isCrossUnit ? users : users.filter((u) => u.unit_id === ctx.unitId || u.role_code === 'GA_MANAGER'),
        assignments: isCrossUnit ? assignments : assignments.filter((a) => a.unit_id === ctx.unitId),
        jobDescriptions: isCrossUnit
          ? jobDescriptions
          : jobDescriptions.filter((j) => j.unit_id === ctx.unitId),
        businessProcesses: isCrossUnit
          ? businessProcesses
          : businessProcesses.filter((b) => b.unit_id === ctx.unitId),
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat struktur organisasi.');
    }
  });

  router.get('/assignments', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const all = await readSheetObjects<EmployeeAssignmentRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'EMPLOYEE_ASSIGNMENTS',
        false
      );
      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      const assignments = isCrossUnit ? all : all.filter((a) => a.unit_id === ctx.unitId);
      res.json({ assignments });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat penempatan pegawai.');
    }
  });

  router.post('/assignments', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk menetapkan penempatan pegawai.' });
        return;
      }

      const user_id = String(req.body?.user_id ?? '').trim();
      const position_id = String(req.body?.position_id ?? '').trim();
      const assignment_type = String(req.body?.assignment_type ?? 'Utama').trim() === 'Tambahan' ? 'Tambahan' : 'Utama';
      const start_date = String(req.body?.start_date ?? new Date().toISOString().slice(0, 10)).trim();
      const notes = String(req.body?.notes ?? '').trim();
      const requestedPrimary =
        assignment_type === 'Utama' ? 'true' : req.body?.is_primary === true || req.body?.is_primary === 'true' ? 'true' : 'false';

      if (!user_id || !position_id) {
        res.status(400).json({ error: 'Pegawai dan jabatan wajib dipilih.' });
        return;
      }

      if (assignment_type === 'Tambahan' && ctx.role !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Hanya Super Admin yang dapat menetapkan penugasan ganda/tambahan.' });
        return;
      }

      const [users, positions, assignments] = await Promise.all([
        readSheetObjects<UserRecord>(ctx.accessToken, ctx.spreadsheetId!, 'USERS', false),
        readSheetObjects<PositionRecord>(ctx.accessToken, ctx.spreadsheetId!, 'POSITIONS', false),
        readSheetObjects<EmployeeAssignmentRecord>(ctx.accessToken, ctx.spreadsheetId!, 'EMPLOYEE_ASSIGNMENTS', false),
      ]);

      const user = users.find((u) => u.user_id === user_id);
      const position = positions.find((p) => p.position_id === position_id);
      if (!user || !position) {
        res.status(404).json({ error: 'Data pegawai atau jabatan tidak ditemukan.' });
        return;
      }

      if (ctx.role === 'UNIT_HEAD' && position.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat menempatkan pegawai pada jabatannya sendiri.' });
        return;
      }

      const now = new Date().toISOString();

      // Close previous primary active assignments if setting a new primary assignment
      if (requestedPrimary === 'true') {
        const previousPrimaries = assignments.filter(
          (a) => a.user_id === user_id && a.status === 'Aktif' && a.is_primary === 'true'
        );
        for (const prev of previousPrimaries) {
          await updateSheetRowById(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'EMPLOYEE_ASSIGNMENTS',
            'assignment_id',
            prev.assignment_id,
            {
              status: 'Selesai',
              end_date: start_date || now.slice(0, 10),
              updated_at: now,
              updated_by: ctx.identity.email,
            }
          );
        }

        await updateSheetRowById(ctx.accessToken, ctx.spreadsheetId!, 'USERS', 'user_id', user_id, {
          unit_id: position.unit_id,
          position_id: position.position_id,
          updated_at: now,
          updated_by: ctx.identity.email,
        });
      }

      const assignment_id = generateNextId(
        'ASG',
        assignments.map((a) => a.assignment_id)
      );

      const newAssignment: EmployeeAssignmentRecord = {
        assignment_id,
        user_id,
        position_id,
        unit_id: position.unit_id,
        assignment_type,
        is_primary: requestedPrimary,
        start_date,
        end_date: '',
        notes,
        status: 'Aktif',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'EMPLOYEE_ASSIGNMENTS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'EMPLOYEE_ASSIGNMENTS', schema.headers, [
        newAssignment as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'ASSIGN_EMPLOYEE',
        entityType: 'ASSIGNMENT',
        entityId: assignment_id,
        unitId: position.unit_id,
        summary: `Menempatkan ${user.full_name} ke jabatan ${position.position_name} (${assignment_type})`,
      });

      res.status(201).json({ assignment: newAssignment });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menetapkan penempatan.');
    }
  });

  router.put('/assignments/:assignmentId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk mengubah penempatan.' });
        return;
      }

      const assignmentId = req.params.assignmentId;
      const assignments = await readSheetObjects<EmployeeAssignmentRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'EMPLOYEE_ASSIGNMENTS',
        false
      );
      const target = assignments.find((a) => a.assignment_id === assignmentId);
      if (!target) {
        res.status(404).json({ error: 'Penempatan tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && target.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat mengelola penempatan di unitnya sendiri.' });
        return;
      }

      const now = new Date().toISOString();
      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'EMPLOYEE_ASSIGNMENTS',
        'assignment_id',
        assignmentId,
        {
          status: String(req.body?.status ?? 'Selesai'),
          end_date: String(req.body?.end_date ?? now.slice(0, 10)),
          notes: req.body?.notes !== undefined ? String(req.body.notes) : target.notes,
          updated_at: now,
          updated_by: ctx.identity.email,
        }
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_ASSIGNMENT',
        entityType: 'ASSIGNMENT',
        entityId: assignmentId,
        unitId: updated.unit_id,
        summary: `Memperbarui status penempatan ${assignmentId} menjadi ${updated.status}`,
      });

      res.json({ assignment: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui penempatan.');
    }
  });

  // 10. Job Descriptions Management
  router.get('/job-descriptions', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const all = await readSheetObjects<JobDescriptionRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'JOB_DESCRIPTIONS',
        false
      );
      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      const filtered = all.filter((j) => {
        if (j.status === 'Archived') return false;
        if (isCrossUnit) return true;
        return j.unit_id === ctx.unitId;
      });
      res.json({ jobDescriptions: filtered });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat Job Description.');
    }
  });

  router.get('/job-descriptions/:jdId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const jdId = req.params.jdId;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'JOB_DESCRIPTIONS',
        'POSITIONS',
        'UNITS',
        'BUSINESS_PROCESSES',
      ]);

      const jds = (data['JOB_DESCRIPTIONS'] ?? []) as unknown as JobDescriptionRecord[];
      const jd = jds.find((j) => j.jd_id === jdId);
      if (!jd) {
        res.status(404).json({ error: 'Job Description tidak ditemukan.' });
        return;
      }

      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      if (!isCrossUnit && jd.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Anda tidak berhak melihat Job Description unit lain.' });
        return;
      }

      const positions = (data['POSITIONS'] ?? []) as unknown as PositionRecord[];
      const units = (data['UNITS'] ?? []) as unknown as UnitRecord[];
      const bps = (data['BUSINESS_PROCESSES'] ?? []) as unknown as BusinessProcessRecord[];

      const relatedBps = bps.filter(
        (b) => b.status !== 'Archived' && (b.jd_id === jd.jd_id || b.position_id === jd.position_id)
      );

      res.json({
        jobDescription: jd,
        position: positions.find((p) => p.position_id === jd.position_id) ?? null,
        unit: units.find((u) => u.unit_id === jd.unit_id) ?? null,
        businessProcesses: relatedBps,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat detail Job Description.');
    }
  });

  router.post('/job-descriptions', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Hanya Super Admin atau Unit Head yang dapat membuat Job Description.' });
        return;
      }

      const position_id = String(req.body?.position_id ?? '').trim();
      const unit_id = ctx.role === 'UNIT_HEAD' ? ctx.unitId! : String(req.body?.unit_id ?? '').trim();
      const title = String(req.body?.title ?? '').trim();
      const purpose = String(req.body?.purpose ?? '').trim();

      if (!position_id || !unit_id || !title || !purpose) {
        res.status(400).json({ error: 'Unit, jabatan, judul, dan tujuan jabatan wajib diisi.' });
        return;
      }

      const existing = await readSheetObjects<JobDescriptionRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'JOB_DESCRIPTIONS',
        false
      );

      const now = new Date().toISOString();
      const jd_id = generateNextId(
        'JD',
        existing.map((j) => j.jd_id)
      );

      const history = [{ version: '1.0', date: now, actor: ctx.identity.email, action: 'CREATE', note: 'Dokumen dibuat sebagai Draft' }];

      const record: JobDescriptionRecord = {
        jd_id,
        position_id,
        unit_id,
        title,
        purpose,
        responsibilities: String(req.body?.responsibilities ?? '').trim(),
        activities: String(req.body?.activities ?? '').trim(),
        authority: String(req.body?.authority ?? '').trim(),
        coordination: String(req.body?.coordination ?? '').trim(),
        outputs: String(req.body?.outputs ?? '').trim(),
        routine_duties: String(req.body?.routine_duties ?? '').trim(),
        periodic_duties: String(req.body?.periodic_duties ?? '').trim(),
        incidental_duties: String(req.body?.incidental_duties ?? '').trim(),
        decision_limits: String(req.body?.decision_limits ?? '').trim(),
        coordination_authority: String(req.body?.coordination_authority ?? '').trim(),
        superior_relation: String(req.body?.superior_relation ?? '').trim(),
        subordinate_relation: String(req.body?.subordinate_relation ?? '').trim(),
        internal_relation: String(req.body?.internal_relation ?? '').trim(),
        external_relation: String(req.body?.external_relation ?? '').trim(),
        quality_standards: String(req.body?.quality_standards ?? '').trim(),
        work_frequency: String(req.body?.work_frequency ?? 'Daily').trim(),
        version: '1.0',
        approved_by: '',
        approved_at: '',
        history_json: JSON.stringify(history),
        status: 'Draft',
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'JOB_DESCRIPTIONS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'JOB_DESCRIPTIONS', schema.headers, [
        record as unknown as Record<string, unknown>,
      ]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'CREATE_JOB_DESCRIPTION',
        entityType: 'JOB_DESCRIPTION',
        entityId: jd_id,
        unitId: unit_id,
        summary: `Membuat Job Description ${title} (${jd_id})`,
      });

      res.status(201).json({ jobDescription: record });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuat Job Description.');
    }
  });

  router.put('/job-descriptions/:jdId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk mengubah Job Description.' });
        return;
      }

      const jdId = req.params.jdId;
      const all = await readSheetObjects<JobDescriptionRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'JOB_DESCRIPTIONS',
        false
      );
      const target = all.find((j) => j.jd_id === jdId);
      if (!target) {
        res.status(404).json({ error: 'Job Description tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && target.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat mengubah Job Description unitnya sendiri.' });
        return;
      }

      const now = new Date().toISOString();
      const currentVer = parseFloat(target.version || '1.0') || 1.0;
      const nextVer = target.status === 'Approved' || target.status === 'Active' ? (currentVer + 0.1).toFixed(1) : target.version || '1.0';
      const existingHistory = (() => {
        try {
          const parsed = JSON.parse(target.history_json || '[]');
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      })();
      existingHistory.push({
        version: nextVer,
        date: now,
        actor: ctx.identity.email,
        action: 'UPDATE',
        note: String(req.body?.revision_note ?? 'Pembaruan isi Job Description'),
      });

      const editableFields = [
        'position_id',
        'title',
        'purpose',
        'responsibilities',
        'activities',
        'authority',
        'coordination',
        'outputs',
        'routine_duties',
        'periodic_duties',
        'incidental_duties',
        'decision_limits',
        'coordination_authority',
        'superior_relation',
        'subordinate_relation',
        'internal_relation',
        'external_relation',
        'quality_standards',
        'work_frequency',
      ] as const;

      const patch: Record<string, unknown> = {
        version: nextVer,
        status: target.status === 'Approved' || target.status === 'Active' ? 'Draft' : target.status,
        history_json: JSON.stringify(existingHistory),
        updated_at: now,
        updated_by: ctx.identity.email,
      };
      if (ctx.role === 'SUPER_ADMIN' && req.body?.unit_id !== undefined) {
        patch.unit_id = String(req.body.unit_id).trim();
      }
      for (const f of editableFields) {
        if (req.body?.[f] !== undefined) {
          patch[f] = String(req.body[f]).trim();
        }
      }

      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'JOB_DESCRIPTIONS',
        'jd_id',
        jdId,
        patch
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_JOB_DESCRIPTION',
        entityType: 'JOB_DESCRIPTION',
        entityId: jdId,
        unitId: updated.unit_id,
        summary: `Memperbarui Job Description ${updated.title} ke versi ${nextVer}`,
      });

      res.json({ jobDescription: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui Job Description.');
    }
  });

  router.post('/job-descriptions/:jdId/submit', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk mengajukan Job Description.' });
        return;
      }

      const jdId = req.params.jdId;
      const all = await readSheetObjects<JobDescriptionRecord>(ctx.accessToken, ctx.spreadsheetId!, 'JOB_DESCRIPTIONS', false);
      const target = all.find((j) => j.jd_id === jdId);
      if (!target) {
        res.status(404).json({ error: 'Job Description tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && target.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat mengajukan Job Description unitnya sendiri.' });
        return;
      }

      const now = new Date().toISOString();
      const history = (() => {
        try {
          const p = JSON.parse(target.history_json || '[]');
          return Array.isArray(p) ? p : [];
        } catch {
          return [];
        }
      })();
      history.push({ version: target.version || '1.0', date: now, actor: ctx.identity.email, action: 'SUBMIT', note: 'Diajukan untuk persetujuan GA Manager' });

      const updated = await updateSheetRowById(ctx.accessToken, ctx.spreadsheetId!, 'JOB_DESCRIPTIONS', 'jd_id', jdId, {
        status: 'Submitted',
        history_json: JSON.stringify(history),
        updated_at: now,
        updated_by: ctx.identity.email,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'SUBMIT_JOB_DESCRIPTION',
        entityType: 'JOB_DESCRIPTION',
        entityId: jdId,
        unitId: updated.unit_id,
        summary: `Mengajukan Job Description ${updated.title} untuk persetujuan`,
      });

      res.json({ jobDescription: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengajukan Job Description.');
    }
  });

  router.post('/job-descriptions/:jdId/approve', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'GA_MANAGER'])) {
        res.status(403).json({ error: 'Hanya GA Manager atau Super Admin yang berhak menyetujui Job Description.' });
        return;
      }

      const jdId = req.params.jdId;
      const all = await readSheetObjects<JobDescriptionRecord>(ctx.accessToken, ctx.spreadsheetId!, 'JOB_DESCRIPTIONS', false);
      const target = all.find((j) => j.jd_id === jdId);
      if (!target) {
        res.status(404).json({ error: 'Job Description tidak ditemukan.' });
        return;
      }

      const now = new Date().toISOString();
      const history = (() => {
        try {
          const p = JSON.parse(target.history_json || '[]');
          return Array.isArray(p) ? p : [];
        } catch {
          return [];
        }
      })();
      history.push({ version: target.version || '1.0', date: now, actor: ctx.identity.email, action: 'APPROVE', note: String(req.body?.note ?? 'Disetujui dan berlaku resmi') });

      const updated = await updateSheetRowById(ctx.accessToken, ctx.spreadsheetId!, 'JOB_DESCRIPTIONS', 'jd_id', jdId, {
        status: 'Approved',
        approved_by: ctx.userRecord!.user_id,
        approved_at: now,
        history_json: JSON.stringify(history),
        updated_at: now,
        updated_by: ctx.identity.email,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'APPROVE_JOB_DESCRIPTION',
        entityType: 'JOB_DESCRIPTION',
        entityId: jdId,
        unitId: updated.unit_id,
        summary: `Menyetujui Job Description ${updated.title} (v${updated.version})`,
      });

      res.json({ jobDescription: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyetujui Job Description.');
    }
  });

  // 11. Business Processes Management, Stakeholders & Steps
  router.get('/business-processes', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const all = await readSheetObjects<BusinessProcessRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'BUSINESS_PROCESSES',
        false
      );
      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      const filtered = all.filter((b) => {
        if (b.status === 'Archived') return false;
        return isCrossUnit || b.unit_id === ctx.unitId;
      });
      res.json({ businessProcesses: filtered });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat Business Process.');
    }
  });

  router.get('/business-processes/:processId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const processId = req.params.processId;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'BUSINESS_PROCESSES',
        'PROCESS_STEPS',
        'PROCESS_FLOWCHARTS',
        'PROCESS_STAKEHOLDERS',
        'JOB_DESCRIPTIONS',
        'POSITIONS',
        'UNITS',
        'USERS',
        'KPI_INDICATORS',
      ]);

      const allBps = (data['BUSINESS_PROCESSES'] ?? []) as unknown as BusinessProcessRecord[];
      const bp = allBps.find((b) => b.process_id === processId);
      if (!bp) {
        res.status(404).json({ error: 'Business Process tidak ditemukan.' });
        return;
      }

      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      if (!isCrossUnit && bp.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Anda tidak berhak melihat Business Process unit lain.' });
        return;
      }

      const steps = ((data['PROCESS_STEPS'] ?? []) as unknown as ProcessStepRecord[])
        .filter((s) => s.process_id === processId && s.status !== 'Archived')
        .sort((a, b) => (parseInt(a.step_order, 10) || 0) - (parseInt(b.step_order, 10) || 0));

      const flowchart = ((data['PROCESS_FLOWCHARTS'] ?? []) as unknown as ProcessFlowchartRecord[]).find(
        (f) => f.process_id === processId
      ) ?? null;

      const stakeholdersList = ((data['PROCESS_STAKEHOLDERS'] ?? []) as unknown as ProcessStakeholderRecord[]).filter(
        (s) => s.process_id === processId && s.status !== 'Archived'
      );

      const jds = (data['JOB_DESCRIPTIONS'] ?? []) as unknown as JobDescriptionRecord[];
      const positions = (data['POSITIONS'] ?? []) as unknown as PositionRecord[];
      const units = (data['UNITS'] ?? []) as unknown as UnitRecord[];
      const users = (data['USERS'] ?? []) as unknown as UserRecord[];
      const kpis = (data['KPI_INDICATORS'] ?? []).filter((k) => k.process_id === processId);

      res.json({
        process: bp,
        unit: units.find((u) => u.unit_id === bp.unit_id) ?? null,
        owner: users.find((u) => u.user_id === bp.owner_user_id) ?? null,
        position: positions.find((p) => p.position_id === bp.position_id) ?? null,
        jobDescription: jds.find((j) => j.jd_id === bp.jd_id) ?? null,
        steps,
        flowchart,
        stakeholdersList,
        kpis,
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat detail Business Process.');
    }
  });

  router.post('/business-processes', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Hanya Super Admin atau Unit Head yang dapat membuat Business Process.' });
        return;
      }

      const unit_id = ctx.role === 'UNIT_HEAD' ? ctx.unitId! : String(req.body?.unit_id ?? '').trim();
      const process_code = String(req.body?.process_code ?? '').trim().toUpperCase();
      const process_name = String(req.body?.process_name ?? '').trim();
      const duplicate_from_id = String(req.body?.duplicate_from_id ?? '').trim();

      if (!unit_id || !process_code || !process_name) {
        res.status(400).json({ error: 'Unit, kode proses, dan nama proses wajib diisi.' });
        return;
      }

      const existing = await readSheetObjects<BusinessProcessRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'BUSINESS_PROCESSES',
        false
      );

      if (existing.some((b) => b.process_code.toUpperCase() === process_code && b.status !== 'Archived')) {
        res.status(409).json({ error: `Kode proses ${process_code} sudah digunakan.` });
        return;
      }

      const now = new Date().toISOString();
      const process_id = generateNextId(
        'BP',
        existing.map((b) => b.process_id)
      );

      const history = [{ version: '1.0', date: now, actor: ctx.identity.email, action: 'CREATE', note: duplicate_from_id ? `Diduplikasi dari ${duplicate_from_id}` : 'Dokumen proses dibuat sebagai Draft' }];

      const record: BusinessProcessRecord = {
        process_id,
        process_code,
        process_name,
        unit_id,
        owner_user_id: String(req.body?.owner_user_id ?? ctx.userRecord!.user_id).trim(),
        position_id: String(req.body?.position_id ?? '').trim(),
        jd_id: String(req.body?.jd_id ?? '').trim(),
        category: String(req.body?.category ?? 'Core Operational Process').trim(),
        objective: String(req.body?.objective ?? '').trim(),
        scope: String(req.body?.scope ?? '').trim(),
        input: String(req.body?.input ?? '').trim(),
        output: String(req.body?.output ?? '').trim(),
        frequency: String(req.body?.frequency ?? 'Daily').trim(),
        stakeholders: String(req.body?.stakeholders ?? '').trim(),
        tools_resources: String(req.body?.tools_resources ?? '').trim(),
        risk: String(req.body?.risk ?? '').trim(),
        performance_indicator: String(req.body?.performance_indicator ?? '').trim(),
        status: 'Draft',
        version: '1.0',
        approved_by: '',
        approved_at: '',
        history_json: JSON.stringify(history),
        created_at: now,
        created_by: ctx.identity.email,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'BUSINESS_PROCESSES')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', schema.headers, [
        record as unknown as Record<string, unknown>,
      ]);

      // Optional duplication of steps & flowchart
      if (duplicate_from_id) {
        const [allSteps, allFlowcharts] = await Promise.all([
          readSheetObjects<ProcessStepRecord>(ctx.accessToken, ctx.spreadsheetId!, 'PROCESS_STEPS', false),
          readSheetObjects<ProcessFlowchartRecord>(ctx.accessToken, ctx.spreadsheetId!, 'PROCESS_FLOWCHARTS', false),
        ]);
        const srcSteps = allSteps.filter((s) => s.process_id === duplicate_from_id && s.status !== 'Archived');
        if (srcSteps.length > 0) {
          const stepSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'PROCESS_STEPS')!;
          let existingStepIds = allSteps.map((s) => s.step_id);
          const clonedSteps: ProcessStepRecord[] = srcSteps.map((st, idx) => {
            const newStepId = generateNextId('STP', existingStepIds);
            existingStepIds = [...existingStepIds, newStepId];
            return {
              ...st,
              step_id: newStepId,
              process_id,
              step_order: String(idx + 1),
              created_at: now,
              created_by: ctx.identity.email,
              updated_at: now,
              updated_by: ctx.identity.email,
            };
          });
          await appendSheetRows(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'PROCESS_STEPS',
            stepSchema.headers,
            clonedSteps as unknown as Record<string, unknown>[]
          );
        }

        const srcFlow = allFlowcharts.find((f) => f.process_id === duplicate_from_id);
        if (srcFlow) {
          const flowSchema = WORKSHEET_SCHEMAS.find((s) => s.name === 'PROCESS_FLOWCHARTS')!;
          const flowchart_id = generateNextId('FLW', allFlowcharts.map((f) => f.flowchart_id));
          await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'PROCESS_FLOWCHARTS', flowSchema.headers, [
            {
              ...srcFlow,
              flowchart_id,
              process_id,
              unit_id,
              version: '1.0',
              created_at: now,
              created_by: ctx.identity.email,
              updated_at: now,
              updated_by: ctx.identity.email,
            },
          ]);
        }
      }

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'CREATE_BUSINESS_PROCESS',
        entityType: 'BUSINESS_PROCESS',
        entityId: process_id,
        unitId: unit_id,
        summary: `Membuat Business Process ${process_name} (${process_code})`,
      });

      res.status(201).json({ businessProcess: record });
    } catch (err) {
      sendRouteError(res, err, 'Gagal membuat Business Process.');
    }
  });

  router.put('/business-processes/:processId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk mengubah Business Process.' });
        return;
      }

      const processId = req.params.processId;
      const all = await readSheetObjects<BusinessProcessRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'BUSINESS_PROCESSES',
        false
      );
      const target = all.find((b) => b.process_id === processId);
      if (!target) {
        res.status(404).json({ error: 'Business Process tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && target.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat mengubah Business Process unitnya sendiri.' });
        return;
      }

      const now = new Date().toISOString();
      const currentVer = parseFloat(target.version || '1.0') || 1.0;
      const isOfficial = target.status === 'Approved' || target.status === 'Active';
      const nextVer = isOfficial ? (currentVer + 0.1).toFixed(1) : target.version || '1.0';
      const history = (() => {
        try {
          const p = JSON.parse(target.history_json || '[]');
          return Array.isArray(p) ? p : [];
        } catch {
          return [];
        }
      })();
      history.push({
        version: nextVer,
        date: now,
        actor: ctx.identity.email,
        action: 'UPDATE',
        note: String(req.body?.revision_note ?? 'Pembaruan detail Business Process'),
      });

      const editableFields = [
        'process_code',
        'process_name',
        'owner_user_id',
        'position_id',
        'jd_id',
        'category',
        'objective',
        'scope',
        'input',
        'output',
        'frequency',
        'stakeholders',
        'tools_resources',
        'risk',
        'performance_indicator',
      ] as const;

      const patch: Record<string, unknown> = {
        version: nextVer,
        status: isOfficial ? 'Draft' : target.status,
        history_json: JSON.stringify(history),
        updated_at: now,
        updated_by: ctx.identity.email,
      };
      if (ctx.role === 'SUPER_ADMIN' && req.body?.unit_id !== undefined) {
        patch.unit_id = String(req.body.unit_id).trim();
      }
      for (const f of editableFields) {
        if (req.body?.[f] !== undefined) {
          patch[f] = f === 'process_code' ? String(req.body[f]).trim().toUpperCase() : String(req.body[f]).trim();
        }
      }

      const updated = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'BUSINESS_PROCESSES',
        'process_id',
        processId,
        patch
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPDATE_BUSINESS_PROCESS',
        entityType: 'BUSINESS_PROCESS',
        entityId: processId,
        unitId: updated.unit_id,
        summary: `Memperbarui Business Process ${updated.process_name} (v${nextVer})`,
      });

      res.json({ businessProcess: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memperbarui Business Process.');
    }
  });

  router.post('/business-processes/:processId/submit', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk mengajukan Business Process.' });
        return;
      }

      const processId = req.params.processId;
      const all = await readSheetObjects<BusinessProcessRecord>(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', false);
      const target = all.find((b) => b.process_id === processId);
      if (!target) {
        res.status(404).json({ error: 'Business Process tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && target.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat mengajukan Business Process unitnya sendiri.' });
        return;
      }

      const now = new Date().toISOString();
      const history = (() => {
        try {
          const p = JSON.parse(target.history_json || '[]');
          return Array.isArray(p) ? p : [];
        } catch {
          return [];
        }
      })();
      history.push({ version: target.version || '1.0', date: now, actor: ctx.identity.email, action: 'SUBMIT', note: 'Diajukan untuk review GA Manager' });

      const updated = await updateSheetRowById(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', 'process_id', processId, {
        status: 'Submitted',
        history_json: JSON.stringify(history),
        updated_at: now,
        updated_by: ctx.identity.email,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'SUBMIT_BUSINESS_PROCESS',
        entityType: 'BUSINESS_PROCESS',
        entityId: processId,
        unitId: updated.unit_id,
        summary: `Mengajukan Business Process ${updated.process_name} untuk review`,
      });

      res.json({ businessProcess: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengajukan Business Process.');
    }
  });

  router.post('/business-processes/:processId/approve', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'GA_MANAGER'])) {
        res.status(403).json({ error: 'Hanya GA Manager atau Super Admin yang dapat menyetujui Business Process.' });
        return;
      }

      const processId = req.params.processId;
      const all = await readSheetObjects<BusinessProcessRecord>(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', false);
      const target = all.find((b) => b.process_id === processId);
      if (!target) {
        res.status(404).json({ error: 'Business Process tidak ditemukan.' });
        return;
      }

      const nextStatus = req.body?.status === 'Approved' ? 'Approved' : 'Active';
      const now = new Date().toISOString();
      const history = (() => {
        try {
          const p = JSON.parse(target.history_json || '[]');
          return Array.isArray(p) ? p : [];
        } catch {
          return [];
        }
      })();
      history.push({ version: target.version || '1.0', date: now, actor: ctx.identity.email, action: 'APPROVE', note: String(req.body?.note ?? `Disetujui dengan status ${nextStatus}`) });

      const updated = await updateSheetRowById(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', 'process_id', processId, {
        status: nextStatus,
        approved_by: ctx.userRecord!.user_id,
        approved_at: now,
        history_json: JSON.stringify(history),
        updated_at: now,
        updated_by: ctx.identity.email,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'APPROVE_BUSINESS_PROCESS',
        entityType: 'BUSINESS_PROCESS',
        entityId: processId,
        unitId: updated.unit_id,
        summary: `Menyetujui Business Process ${updated.process_name} -> ${nextStatus}`,
      });

      res.json({ businessProcess: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyetujui Business Process.');
    }
  });

  router.post('/business-processes/:processId/archive', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'GA_MANAGER', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Anda tidak memiliki hak untuk mengarsipkan Business Process.' });
        return;
      }

      const processId = req.params.processId;
      const all = await readSheetObjects<BusinessProcessRecord>(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', false);
      const target = all.find((b) => b.process_id === processId);
      if (!target) {
        res.status(404).json({ error: 'Business Process tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD') {
        if (target.unit_id !== ctx.unitId) {
          res.status(403).json({ error: 'Unit Head hanya dapat mengelola Business Process unitnya sendiri.' });
          return;
        }
        if (target.status !== 'Draft' && target.status !== 'Inactive') {
          res.status(403).json({ error: 'Hanya proses berstatus Draft/Nonaktif yang dapat dihapus/diarsipkan oleh Unit Head.' });
          return;
        }
      }

      const now = new Date().toISOString();
      const nextStatus = req.body?.status === 'Inactive' ? 'Inactive' : 'Archived';
      const updated = await updateSheetRowById(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', 'process_id', processId, {
        status: nextStatus,
        updated_at: now,
        updated_by: ctx.identity.email,
      });

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'ARCHIVE_BUSINESS_PROCESS',
        entityType: 'BUSINESS_PROCESS',
        entityId: processId,
        unitId: updated.unit_id,
        summary: `Mengarsipkan Business Process ${updated.process_name} (${nextStatus})`,
      });

      res.json({ businessProcess: updated });
    } catch (err) {
      sendRouteError(res, err, 'Gagal mengarsipkan Business Process.');
    }
  });

  // Process Steps
  router.get('/business-processes/:processId/steps', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const processId = req.params.processId;
      const [bps, allSteps] = await Promise.all([
        readSheetObjects<BusinessProcessRecord>(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', false),
        readSheetObjects<ProcessStepRecord>(ctx.accessToken, ctx.spreadsheetId!, 'PROCESS_STEPS', false),
      ]);
      const bp = bps.find((b) => b.process_id === processId);
      if (!bp) {
        res.status(404).json({ error: 'Business Process tidak ditemukan.' });
        return;
      }
      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      if (!isCrossUnit && bp.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Akses langkah proses ditolak.' });
        return;
      }
      const steps = allSteps
        .filter((s) => s.process_id === processId && s.status !== 'Archived')
        .sort((a, b) => (parseInt(a.step_order, 10) || 0) - (parseInt(b.step_order, 10) || 0));
      res.json({ steps });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat langkah proses.');
    }
  });

  router.put('/business-processes/:processId/steps', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Hanya Super Admin atau Unit Head yang dapat mengubah langkah proses.' });
        return;
      }

      const processId = req.params.processId;
      const [bps, allSteps] = await Promise.all([
        readSheetObjects<BusinessProcessRecord>(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', false),
        readSheetObjects<ProcessStepRecord>(ctx.accessToken, ctx.spreadsheetId!, 'PROCESS_STEPS', false),
      ]);
      const bp = bps.find((b) => b.process_id === processId);
      if (!bp) {
        res.status(404).json({ error: 'Business Process tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && bp.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat mengubah langkah proses unitnya sendiri.' });
        return;
      }

      const incomingSteps = Array.isArray(req.body?.steps) ? req.body.steps : [];
      const now = new Date().toISOString();
      let knownIds = allSteps.map((s) => s.step_id);

      const normalizedSteps: ProcessStepRecord[] = incomingSteps.map((raw: Record<string, unknown>, idx: number) => {
        const providedId = typeof raw.step_id === 'string' && raw.step_id.startsWith('STP-') ? raw.step_id : '';
        const stepId = providedId || generateNextId('STP', knownIds);
        if (!knownIds.includes(stepId)) knownIds = [...knownIds, stepId];

        return {
          step_id: stepId,
          process_id: processId,
          step_order: String(idx + 1),
          node_type: String(raw.node_type ?? 'ACTIVITY'),
          label: String(raw.label ?? '').trim() || `Langkah ${idx + 1}`,
          description: String(raw.description ?? '').trim(),
          role_responsible: String(raw.role_responsible ?? '').trim(),
          input: String(raw.input ?? '').trim(),
          output: String(raw.output ?? '').trim(),
          tools: String(raw.tools ?? '').trim(),
          duration: String(raw.duration ?? '').trim(),
          decision: String(raw.decision ?? '').trim(),
          next_step_id: String(raw.next_step_id ?? '').trim(),
          risk_control: String(raw.risk_control ?? '').trim(),
          status: 'Aktif',
          created_at: typeof raw.created_at === 'string' && raw.created_at ? raw.created_at : now,
          created_by: typeof raw.created_by === 'string' && raw.created_by ? raw.created_by : ctx.identity.email,
          updated_at: now,
          updated_by: ctx.identity.email,
        };
      });

      await replaceRowsByField(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'PROCESS_STEPS',
        'process_id',
        processId,
        normalizedSteps as unknown as Record<string, unknown>[]
      );

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'SAVE_PROCESS_STEPS',
        entityType: 'PROCESS_STEPS',
        entityId: processId,
        unitId: bp.unit_id,
        summary: `Menyimpan ${normalizedSteps.length} langkah proses untuk ${bp.process_name}`,
      });

      res.json({ steps: normalizedSteps });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan langkah proses.');
    }
  });

  // Process Stakeholders
  router.put('/business-processes/:processId/stakeholders', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Hanya Super Admin atau Unit Head yang dapat memperbarui stakeholder.' });
        return;
      }

      const processId = req.params.processId;
      const [bps, allStakeholders] = await Promise.all([
        readSheetObjects<BusinessProcessRecord>(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', false),
        readSheetObjects<ProcessStakeholderRecord>(ctx.accessToken, ctx.spreadsheetId!, 'PROCESS_STAKEHOLDERS', false),
      ]);
      const bp = bps.find((b) => b.process_id === processId);
      if (!bp) {
        res.status(404).json({ error: 'Business Process tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && bp.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat mengubah stakeholder unitnya sendiri.' });
        return;
      }

      const incoming = Array.isArray(req.body?.stakeholders) ? req.body.stakeholders : [];
      const now = new Date().toISOString();
      let knownIds = allStakeholders.map((s) => s.stakeholder_id);

      const rows: ProcessStakeholderRecord[] = incoming
        .filter((r: Record<string, unknown>) => String(r.stakeholder_name ?? '').trim())
        .map((raw: Record<string, unknown>) => {
          const provided =
            typeof raw.stakeholder_id === 'string' && raw.stakeholder_id.startsWith('STK-')
              ? raw.stakeholder_id
              : '';
          const stakeholder_id = provided || generateNextId('STK', knownIds);
          if (!knownIds.includes(stakeholder_id)) knownIds = [...knownIds, stakeholder_id];
          return {
            stakeholder_id,
            process_id: processId,
            unit_id: bp.unit_id,
            stakeholder_name: String(raw.stakeholder_name ?? '').trim(),
            stakeholder_role: String(raw.stakeholder_role ?? '').trim(),
            interaction_type: String(raw.interaction_type ?? 'Internal').trim(),
            status: 'Aktif',
            created_at: typeof raw.created_at === 'string' && raw.created_at ? raw.created_at : now,
            created_by: typeof raw.created_by === 'string' && raw.created_by ? raw.created_by : ctx.identity.email,
            updated_at: now,
            updated_by: ctx.identity.email,
          };
        });

      await replaceRowsByField(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'PROCESS_STAKEHOLDERS',
        'process_id',
        processId,
        rows as unknown as Record<string, unknown>[]
      );

      res.json({ stakeholders: rows });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan stakeholder proses.');
    }
  });

  // 12. Interactive Process Flowcharts
  router.get('/flowcharts/:processId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const processId = req.params.processId;
      const data = await batchGetSheets(ctx.accessToken, ctx.spreadsheetId!, [
        'BUSINESS_PROCESSES',
        'PROCESS_FLOWCHARTS',
        'PROCESS_STEPS',
      ]);

      const bps = (data['BUSINESS_PROCESSES'] ?? []) as unknown as BusinessProcessRecord[];
      const bp = bps.find((b) => b.process_id === processId);
      if (!bp) {
        res.status(404).json({ error: 'Business Process tidak ditemukan.' });
        return;
      }
      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      if (!isCrossUnit && bp.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Anda tidak berhak melihat flowchart unit lain.' });
        return;
      }

      const flowcharts = (data['PROCESS_FLOWCHARTS'] ?? []) as unknown as ProcessFlowchartRecord[];
      const flowchart = flowcharts.find((f) => f.process_id === processId) ?? null;
      const steps = ((data['PROCESS_STEPS'] ?? []) as unknown as ProcessStepRecord[])
        .filter((s) => s.process_id === processId && s.status !== 'Archived')
        .sort((a, b) => (parseInt(a.step_order, 10) || 0) - (parseInt(b.step_order, 10) || 0));

      res.json({ flowchart, process: bp, steps });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat Process Flowchart.');
    }
  });

  router.put('/flowcharts/:processId', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      if (!hasRolePrivilege(ctx.role!, ['SUPER_ADMIN', 'UNIT_HEAD'])) {
        res.status(403).json({ error: 'Hanya Super Admin atau Unit Head yang dapat menyimpan Process Flowchart.' });
        return;
      }

      const processId = req.params.processId;
      const [bps, flowcharts] = await Promise.all([
        readSheetObjects<BusinessProcessRecord>(ctx.accessToken, ctx.spreadsheetId!, 'BUSINESS_PROCESSES', false),
        readSheetObjects<ProcessFlowchartRecord>(ctx.accessToken, ctx.spreadsheetId!, 'PROCESS_FLOWCHARTS', false),
      ]);

      const bp = bps.find((b) => b.process_id === processId);
      if (!bp) {
        res.status(404).json({ error: 'Business Process tidak ditemukan.' });
        return;
      }
      if (ctx.role === 'UNIT_HEAD' && bp.unit_id !== ctx.unitId) {
        res.status(403).json({ error: 'Unit Head hanya dapat menyimpan flowchart unitnya sendiri.' });
        return;
      }

      const nodes = Array.isArray(req.body?.nodes) ? req.body.nodes : [];
      const edges = Array.isArray(req.body?.edges) ? req.body.edges : [];
      const viewport = req.body?.viewport && typeof req.body.viewport === 'object' ? req.body.viewport : { x: 0, y: 0, zoom: 1 };

      const existing = flowcharts.find((f) => f.process_id === processId);
      const now = new Date().toISOString();

      let saved: ProcessFlowchartRecord;
      if (existing) {
        const nextVer = ((parseFloat(existing.version || '1.0') || 1.0) + 0.1).toFixed(1);
        saved = (await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'PROCESS_FLOWCHARTS',
          'flowchart_id',
          existing.flowchart_id,
          {
            nodes_json: JSON.stringify(nodes),
            edges_json: JSON.stringify(edges),
            viewport_json: JSON.stringify(viewport),
            version: nextVer,
            status: 'Aktif',
            updated_at: now,
            updated_by: ctx.identity.email,
          }
        )) as unknown as ProcessFlowchartRecord;
      } else {
        const flowchart_id = generateNextId('FLW', flowcharts.map((f) => f.flowchart_id));
        saved = {
          flowchart_id,
          process_id: processId,
          unit_id: bp.unit_id,
          nodes_json: JSON.stringify(nodes),
          edges_json: JSON.stringify(edges),
          viewport_json: JSON.stringify(viewport),
          version: '1.0',
          status: 'Aktif',
          created_at: now,
          created_by: ctx.identity.email,
          updated_at: now,
          updated_by: ctx.identity.email,
        };
        const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'PROCESS_FLOWCHARTS')!;
        await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'PROCESS_FLOWCHARTS', schema.headers, [
          saved as unknown as Record<string, unknown>,
        ]);
      }

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'SAVE_FLOWCHART',
        entityType: 'PROCESS_FLOWCHART',
        entityId: saved.flowchart_id,
        unitId: bp.unit_id,
        summary: `Menyimpan Process Flowchart ${bp.process_name} (v${saved.version}, ${nodes.length} node, ${edges.length} koneksi)`,
      });

      res.json({ flowchart: saved });
    } catch (err) {
      sendRouteError(res, err, 'Gagal menyimpan Process Flowchart.');
    }
  });

  // 8. Audit Logs (with pagination)
  router.get('/audit-logs', requireGoogleAuth, requireRegisteredUser, async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
      const limit = Math.min(100, Math.max(5, parseInt(String(req.query.limit ?? '25'), 10) || 25));

      const allLogs = await readSheetObjects<AuditLogRecord>(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'AUDIT_LOGS',
        false
      );

      const isCrossUnit = ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER';
      const filtered = allLogs
        .filter((l) => {
          if (isCrossUnit) return true;
          if (ctx.role === 'UNIT_HEAD') return l.unit_id === ctx.unitId || l.actor_user_id === ctx.userRecord!.user_id;
          return l.actor_user_id === ctx.userRecord!.user_id;
        })
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

      const start = (page - 1) * limit;
      const items = filtered.slice(start, start + limit);

      res.json({
        logs: items,
        total: filtered.length,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
      });
    } catch (err) {
      sendRouteError(res, err, 'Gagal memuat log audit.');
    }
  });

  registerPhase3Routes(router, {
    requireGoogleAuth,
    requireRegisteredUser,
    sendRouteError,
  });

  registerPhase4Routes(router, {
    requireGoogleAuth,
    requireRegisteredUser,
    sendRouteError,
  });

  registerPhase5Routes(router, {
    requireGoogleAuth,
    requireRegisteredUser,
    sendRouteError,
  });

  registerAchievementRoutes(router, {
    requireGoogleAuth,
    requireRegisteredUser,
    sendRouteError,
  });

  registerStaffPortfolioRoutes(router, {
    requireGoogleAuth,
    requireRegisteredUser,
    sendRouteError,
  });

  return router;
}

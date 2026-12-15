import type { Request, Response, Router } from 'express';
import {
  ACHIEVEMENT_CATEGORIES,
  ALLOWED_EVIDENCE_EXTENSIONS,
  ALLOWED_EVIDENCE_MIME_TYPES,
  CURRENT_ACHIEVEMENT_SEMESTER,
  MAX_UPLOAD_SIZE_BYTES,
  WORKSHEET_SCHEMAS,
  type AchievementRecord,
  type PublicAchievementItem,
  type RoleCode,
  type UnitRecord,
  type UserRecord,
} from '../shared/schema.ts';
import {
  getPublicAchievements,
  setPublicAchievements,
  type VerifiedGoogleIdentity,
} from './security.ts';
import {
  appendSheetRows,
  downloadDriveFile,
  ensureDriveStructure,
  ensureUnitSubfolder,
  generateNextId,
  readSheetObjects,
  trashDriveFile,
  unitCodeToDriveFolderKey,
  updateSheetRowById,
  uploadFileToDrive,
  writeAuditLog,
} from './sheetsClient.ts';

interface AuthContext {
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

function getAuthCtx(req: Request): AuthContext {
  return (req as Request & { authCtx?: AuthContext }).authCtx!;
}

function normalizeAchievement(row: Record<string, string>): AchievementRecord {
  return {
    achievement_id: row.achievement_id || '',
    category: row.category || 'Sertifikat Training',
    title: row.title || '',
    issuer: row.issuer || '',
    recipient_name: row.recipient_name || '',
    recipient_user_id: row.recipient_user_id || '',
    unit_id: row.unit_id || '',
    unit_name: row.unit_name || '',
    semester: row.semester || CURRENT_ACHIEVEMENT_SEMESTER,
    issued_date: row.issued_date || '',
    expiry_date: row.expiry_date || '',
    certificate_number: row.certificate_number || '',
    upload_method: row.upload_method || 'UPLOAD_FILE_DRIVE',
    file_name: row.file_name || '',
    mime_type: row.mime_type || '',
    file_size: row.file_size || '0',
    drive_file_id: row.drive_file_id || '',
    drive_url: row.drive_url || '',
    description: row.description || '',
    status: row.status || 'Aktif',
    uploaded_by: row.uploaded_by || '',
    created_at: row.created_at || '',
    updated_at: row.updated_at || '',
    updated_by: row.updated_by || '',
  };
}

function toPublicAchievementItem(rec: AchievementRecord): PublicAchievementItem {
  return {
    achievement_id: rec.achievement_id,
    category: rec.category,
    title: rec.title,
    issuer: rec.issuer,
    recipient_name: rec.recipient_name,
    unit_id: rec.unit_id,
    unit_name: rec.unit_name,
    semester: rec.semester,
    issued_date: rec.issued_date,
    expiry_date: rec.expiry_date,
    certificate_number: rec.certificate_number,
    upload_method: rec.upload_method,
    file_name: rec.file_name,
    mime_type: rec.mime_type,
    file_size: rec.file_size,
    drive_url: rec.drive_url,
    description: rec.description,
    created_at: rec.created_at,
    storage_scope: 'drive_synced',
  };
}

function syncPublicAchievementsFromRows(rows: AchievementRecord[]): void {
  const active = rows
    .filter((r) => r.status === 'Aktif')
    .sort((a, b) => (b.issued_date || b.created_at).localeCompare(a.issued_date || a.created_at))
    .map(toPublicAchievementItem);
  setPublicAchievements(active);
}

function validateCertificateFile(fileName: string, mimeType: string, fileBase64: string) {
  const cleanName = fileName.trim();
  const ext = cleanName.split('.').pop()?.toLowerCase() ?? '';
  if (!(ALLOWED_EVIDENCE_EXTENSIONS as readonly string[]).includes(ext)) {
    throw new Error('Format sertifikat tidak didukung. Gunakan PDF, JPG, JPEG, atau PNG.');
  }

  const extMimeMap: Record<string, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
  };
  const resolvedMime = mimeType.trim() || extMimeMap[ext] || 'application/octet-stream';
  if (!ALLOWED_EVIDENCE_MIME_TYPES.has(resolvedMime)) {
    throw new Error(`Tipe berkas ${resolvedMime} tidak diizinkan. Gunakan PDF, JPG, atau PNG.`);
  }

  const stripped = fileBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!stripped) {
    throw new Error('Konten berkas sertifikat kosong.');
  }
  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.byteLength === 0) {
    throw new Error('Berkas sertifikat gagal didekode.');
  }
  if (buffer.byteLength > MAX_UPLOAD_SIZE_BYTES) {
    throw new Error('Ukuran berkas sertifikat melebihi batas maksimum 4 MB.');
  }
  return { buffer, cleanName, resolvedMime };
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function registerAchievementRoutes(router: Router, mw: RouteMiddlewares): void {
  // Public endpoint: synced active achievements for Landing Page
  router.get('/public/achievements', (_req, res) => {
    res.json({
      current_semester: CURRENT_ACHIEVEMENT_SEMESTER,
      items: getPublicAchievements(),
    });
  });

  // Authenticated list
  router.get('/achievements', mw.requireGoogleAuth, mw.requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'ACHIEVEMENTS', false);
      const achievements = raw
        .map(normalizeAchievement)
        .filter((a) => a.status !== 'Deleted')
        .sort((a, b) => (b.issued_date || b.created_at).localeCompare(a.issued_date || a.created_at));

      syncPublicAchievementsFromRows(achievements);

      res.json({
        achievements,
        current_semester: CURRENT_ACHIEVEMENT_SEMESTER,
      });
    } catch (err) {
      mw.sendRouteError(res, err, 'Gagal memuat daftar sertifikat dan penghargaan.');
    }
  });

  // Upload certificate (File to Google Drive OR External URL)
  router.post('/achievements/upload', mw.requireGoogleAuth, mw.requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const categoryRaw = String(req.body?.category ?? '').trim();
      const category = (ACHIEVEMENT_CATEGORIES as readonly string[]).includes(categoryRaw)
        ? categoryRaw
        : 'Sertifikat Training';
      const title = String(req.body?.title ?? '').trim();
      const issuer = String(req.body?.issuer ?? '').trim();
      const recipient_name = String(req.body?.recipient_name ?? ctx.userRecord?.full_name ?? '').trim();
      const recipient_user_id = String(req.body?.recipient_user_id ?? ctx.userRecord?.user_id ?? '').trim();
      const semester = String(req.body?.semester ?? CURRENT_ACHIEVEMENT_SEMESTER).trim();
      const issued_date = String(req.body?.issued_date ?? new Date().toISOString().slice(0, 10)).trim();
      const expiry_date = String(req.body?.expiry_date ?? '').trim();
      const certificate_number = String(req.body?.certificate_number ?? '').trim();
      const description = String(req.body?.description ?? '').trim();
      const upload_method =
        String(req.body?.upload_method ?? '').trim() === 'EXTERNAL_URL'
          ? 'EXTERNAL_URL'
          : 'UPLOAD_FILE_DRIVE';

      const requestedUnitId = String(req.body?.unit_id ?? ctx.unitId ?? '').trim();
      const unit_id =
        ctx.role === 'SUPER_ADMIN' || ctx.role === 'GA_MANAGER'
          ? requestedUnitId
          : ctx.unitId || requestedUnitId;

      if (!title || !issuer || !recipient_name) {
        res.status(400).json({
          error: 'Judul sertifikat/penghargaan, lembaga penerbit, dan nama penerima wajib diisi.',
        });
        return;
      }

      const [units, existingRaw] = await Promise.all([
        readSheetObjects<UnitRecord>(ctx.accessToken, ctx.spreadsheetId!, 'UNITS', true),
        readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'ACHIEVEMENTS', false),
      ]);
      const existing = existingRaw.map(normalizeAchievement);
      const matchedUnit = units.find((u) => u.unit_id === unit_id);
      const unit_name =
        String(req.body?.unit_name ?? '').trim() || matchedUnit?.unit_name || 'General Affairs';

      let file_name = '';
      let mime_type = '';
      let file_size = '0';
      let drive_file_id = '';
      let drive_url = '';

      if (upload_method === 'UPLOAD_FILE_DRIVE') {
        const rawFileName = String(req.body?.file_name ?? '').trim();
        const rawMime = String(req.body?.mime_type ?? '').trim();
        const rawBase64 = String(req.body?.file_base64 ?? '').trim();
        if (!rawFileName || !rawBase64) {
          res.status(400).json({
            error: 'Pilih berkas sertifikat (PDF, JPG, atau PNG maks. 4 MB) untuk diunggah ke Google Drive.',
          });
          return;
        }
        const validated = validateCertificateFile(rawFileName, rawMime, rawBase64);
        const { folderMap } = await ensureDriveStructure(ctx.accessToken);
        const unitFolderKey = unitCodeToDriveFolderKey(matchedUnit?.unit_code);
        const unitRootId = folderMap[unitFolderKey] || folderMap['GENERAL_DOCUMENTS'];
        const supportingFolderId = await ensureUnitSubfolder(
          ctx.accessToken,
          unitRootId,
          'SUPPORTING_DOCUMENTS'
        );

        const safePrefix = category === 'Surat Penghargaan' ? 'PENGHARGAAN' : 'TRAINING';
        const uploaded = await uploadFileToDrive(ctx.accessToken, {
          fileName: `${safePrefix}_${issued_date}_${validated.cleanName}`,
          mimeType: validated.resolvedMime,
          buffer: validated.buffer,
          parentFolderId: supportingFolderId,
          description: `${category}: ${title} (${recipient_name} - ${issuer})`,
        });

        file_name = validated.cleanName;
        mime_type = uploaded.mimeType || validated.resolvedMime;
        file_size = uploaded.size || String(validated.buffer.byteLength);
        drive_file_id = uploaded.id;
        drive_url = uploaded.webViewLink;
      } else {
        const extUrl = String(req.body?.drive_url ?? '').trim();
        if (!extUrl || !isSafeHttpUrl(extUrl)) {
          res.status(400).json({
            error: 'Masukkan tautan sertifikat/Google Drive yang valid (diawali https:// atau http://).',
          });
          return;
        }
        drive_url = extUrl;
        file_name = String(req.body?.file_name ?? '').trim() || 'Tautan Sertifikat Digital';
        mime_type = 'text/uri-list';
      }

      const achievement_id = generateNextId(
        'ACH',
        existing.map((a) => a.achievement_id)
      );
      const now = new Date().toISOString();

      const newRecord: AchievementRecord = {
        achievement_id,
        category,
        title,
        issuer,
        recipient_name,
        recipient_user_id,
        unit_id,
        unit_name,
        semester: semester || CURRENT_ACHIEVEMENT_SEMESTER,
        issued_date,
        expiry_date,
        certificate_number,
        upload_method,
        file_name,
        mime_type,
        file_size,
        drive_file_id,
        drive_url,
        description,
        status: 'Aktif',
        uploaded_by: ctx.userRecord!.user_id,
        created_at: now,
        updated_at: now,
        updated_by: ctx.identity.email,
      };

      const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'ACHIEVEMENTS')!;
      await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'ACHIEVEMENTS', schema.headers, [
        newRecord as unknown as Record<string, unknown>,
      ]);

      syncPublicAchievementsFromRows([newRecord, ...existing]);

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'UPLOAD_ACHIEVEMENT',
        entityType: 'ACHIEVEMENT',
        entityId: achievement_id,
        unitId: unit_id,
        summary: `Mengunggah ${category}: ${title} (${recipient_name})`,
      });

      res.status(201).json({ achievement: newRecord });
    } catch (err) {
      mw.sendRouteError(res, err, 'Gagal menyimpan sertifikat atau surat penghargaan.', 400);
    }
  });

  // Preview / download file from Google Drive
  router.get('/achievements/:achievementId/file', mw.requireGoogleAuth, mw.requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'ACHIEVEMENTS', false);
      const found = raw
        .map(normalizeAchievement)
        .find((a) => a.achievement_id === req.params.achievementId);

      if (!found || found.status === 'Deleted' || !found.drive_file_id) {
        res.status(404).json({ error: 'Berkas sertifikat di Google Drive tidak ditemukan.' });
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
      mw.sendRouteError(res, err, 'Gagal mengunduh berkas sertifikat dari Google Drive.');
    }
  });

  // Archive achievement
  router.post('/achievements/:achievementId/archive', mw.requireGoogleAuth, mw.requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const id = req.params.achievementId;
      const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'ACHIEVEMENTS', false);
      const all = raw.map(normalizeAchievement);
      const found = all.find((a) => a.achievement_id === id);
      if (!found || found.status === 'Deleted') {
        res.status(404).json({ error: 'Data sertifikat tidak ditemukan.' });
        return;
      }
      const canManage =
        ctx.role === 'SUPER_ADMIN' ||
        ctx.role === 'GA_MANAGER' ||
        (ctx.role === 'UNIT_HEAD' && found.unit_id === ctx.unitId) ||
        found.uploaded_by === ctx.userRecord!.user_id;
      if (!canManage) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengarsipkan sertifikat ini.' });
        return;
      }

      const updatedRaw = await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'ACHIEVEMENTS',
        'achievement_id',
        id,
        {
          status: 'Archived',
          updated_at: new Date().toISOString(),
          updated_by: ctx.identity.email,
        }
      );
      const updated = normalizeAchievement(updatedRaw);
      syncPublicAchievementsFromRows(all.map((a) => (a.achievement_id === id ? updated : a)));

      res.json({ achievement: updated });
    } catch (err) {
      mw.sendRouteError(res, err, 'Gagal mengarsipkan sertifikat.');
    }
  });

  // Delete achievement
  router.delete('/achievements/:achievementId', mw.requireGoogleAuth, mw.requireRegisteredUser, async (req, res) => {
    try {
      const ctx = getAuthCtx(req);
      const id = req.params.achievementId;
      const raw = await readSheetObjects(ctx.accessToken, ctx.spreadsheetId!, 'ACHIEVEMENTS', false);
      const all = raw.map(normalizeAchievement);
      const found = all.find((a) => a.achievement_id === id);
      if (!found || found.status === 'Deleted') {
        res.status(404).json({ error: 'Data sertifikat tidak ditemukan.' });
        return;
      }
      const canManage =
        ctx.role === 'SUPER_ADMIN' ||
        ctx.role === 'GA_MANAGER' ||
        (ctx.role === 'UNIT_HEAD' && found.unit_id === ctx.unitId) ||
        found.uploaded_by === ctx.userRecord!.user_id;
      if (!canManage) {
        res.status(403).json({ error: 'Anda tidak memiliki izin menghapus sertifikat ini.' });
        return;
      }

      if (found.drive_file_id) {
        await trashDriveFile(ctx.accessToken, found.drive_file_id).catch(() => undefined);
      }

      await updateSheetRowById(
        ctx.accessToken,
        ctx.spreadsheetId!,
        'ACHIEVEMENTS',
        'achievement_id',
        id,
        {
          status: 'Deleted',
          updated_at: new Date().toISOString(),
          updated_by: ctx.identity.email,
        }
      );

      syncPublicAchievementsFromRows(all.filter((a) => a.achievement_id !== id));

      await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
        actorUserId: ctx.userRecord!.user_id,
        actorEmail: ctx.identity.email,
        actorRole: ctx.role!,
        action: 'DELETE_ACHIEVEMENT',
        entityType: 'ACHIEVEMENT',
        entityId: id,
        unitId: found.unit_id,
        summary: `Menghapus ${found.category}: ${found.title}`,
      });

      res.json({ ok: true, achievement_id: id });
    } catch (err) {
      mw.sendRouteError(res, err, 'Gagal menghapus sertifikat.');
    }
  });
}

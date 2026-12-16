import type { Request, Response, Router } from 'express';
import {
  STAFF_PORTFOLIO_PLATFORMS,
  WORKSHEET_SCHEMAS,
  type PublicStaffPortfolioItem,
  type RoleCode,
  type StaffPortfolioRecord,
  type UserRecord,
} from '../shared/schema.ts';
import {
  getPublicStaffPortfolios,
  setPublicStaffPortfolios,
  type VerifiedGoogleIdentity,
} from './security.ts';
import {
  appendSheetRows,
  generateNextId,
  readSheetObjects,
  updateSheetRowById,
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

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function clampString(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function normalizeStaffKey(staffKey: string, staffName: string): string {
  if (staffKey) return staffKey;
  const slug = staffName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return `STF-EXT-${slug || Date.now()}`;
}

function normalizeStaffPortfolio(row: Record<string, string>): StaffPortfolioRecord {
  return {
    portfolio_id: row.portfolio_id || '',
    staff_key: row.staff_key || '',
    staff_name: row.staff_name || '',
    unit_name: row.unit_name || 'General Affairs',
    position_title: row.position_title || 'Staff General Affairs',
    portfolio_title: row.portfolio_title || 'Portal Portofolio Staff',
    platform: row.platform || 'Lainnya',
    portfolio_url: row.portfolio_url || '',
    bio: row.bio || '',
    status: row.status || 'Aktif',
    uploaded_by: row.uploaded_by || '',
    created_at: row.created_at || '',
    updated_at: row.updated_at || '',
    updated_by: row.updated_by || '',
  };
}

function toPublicPortfolioItem(rec: StaffPortfolioRecord): PublicStaffPortfolioItem {
  return {
    portfolio_id: rec.portfolio_id,
    staff_key: rec.staff_key,
    staff_name: rec.staff_name,
    unit_name: rec.unit_name,
    position_title: rec.position_title,
    portfolio_title: rec.portfolio_title,
    platform: rec.platform,
    portfolio_url: rec.portfolio_url,
    bio: rec.bio,
    updated_at: rec.updated_at || rec.created_at,
    storage_scope: 'sheets_synced',
  };
}

function syncPublicPortfoliosFromRows(rows: StaffPortfolioRecord[]): void {
  const active = rows
    .filter((r) => r.status === 'Aktif' && r.portfolio_url && isSafeHttpUrl(r.portfolio_url))
    .map(toPublicPortfolioItem);

  // Merge non-sheets public entries so public-uploaded items remain visible too
  const existingPublic = getPublicStaffPortfolios();
  const byStaffKey = new Map<string, PublicStaffPortfolioItem>();
  for (const item of existingPublic) {
    if (item.storage_scope === 'public_portal' && isSafeHttpUrl(item.portfolio_url)) {
      byStaffKey.set(item.staff_key || item.portfolio_id, item);
    }
  }
  for (const item of active) {
    byStaffKey.set(item.staff_key || item.portfolio_id, item);
  }
  setPublicStaffPortfolios(Array.from(byStaffKey.values()));
}

export function registerStaffPortfolioRoutes(router: Router, mw: RouteMiddlewares): void {
  // Public endpoint for Landing Page staff portfolio directory
  router.get('/public/staff-portfolios', (_req, res) => {
    const items = getPublicStaffPortfolios().filter((item) => isSafeHttpUrl(item.portfolio_url));
    res.json({ items });
  });

  // Public "Upload Link" endpoint on Landing Page (saved to persistent server cache & validated strictly)
  router.post('/public/staff-portfolios', (req, res) => {
    const staff_name = clampString(req.body?.staff_name, 100);
    const staff_key = normalizeStaffKey(clampString(req.body?.staff_key, 48), staff_name);
    const unit_name = clampString(req.body?.unit_name, 64) || 'General Affairs';
    const position_title = clampString(req.body?.position_title, 120) || 'Staff General Affairs';
    const portfolio_title =
      clampString(req.body?.portfolio_title, 160) || `Portofolio Kerja — ${staff_name}`;
    const platformRaw = clampString(req.body?.platform, 48);
    const platform = (STAFF_PORTFOLIO_PLATFORMS as readonly string[]).includes(platformRaw)
      ? platformRaw
      : 'Lainnya';
    const portfolio_url = clampString(req.body?.portfolio_url, 500);
    const bio = clampString(req.body?.bio, 400);

    if (!staff_name) {
      res.status(400).json({ error: 'Nama staff General Affairs wajib dipilih atau diisi.' });
      return;
    }

    if (!portfolio_url || !isSafeHttpUrl(portfolio_url)) {
      res.status(400).json({
        error: 'Masukkan tautan portofolio yang valid (wajib diawali https:// atau http://).',
      });
      return;
    }

    const now = new Date().toISOString();
    const current = getPublicStaffPortfolios();
    const existingIndex = current.findIndex(
      (i) =>
        (i.staff_key && i.staff_key === staff_key) ||
        i.staff_name.trim().toLowerCase() === staff_name.toLowerCase()
    );

    const savedItem: PublicStaffPortfolioItem = {
      portfolio_id:
        existingIndex >= 0 ? current[existingIndex].portfolio_id : `PRT-PUB-${Date.now()}`,
      staff_key,
      staff_name,
      unit_name,
      position_title,
      portfolio_title,
      platform,
      portfolio_url,
      bio,
      updated_at: now,
      storage_scope: 'public_portal',
    };

    const next = [...current];
    if (existingIndex >= 0) {
      next[existingIndex] = savedItem;
    } else {
      next.unshift(savedItem);
    }
    setPublicStaffPortfolios(next);

    res.status(201).json({ item: savedItem });
  });

  router.delete('/public/staff-portfolios/:portfolioId', (req, res) => {
    const id = clampString(req.params.portfolioId, 80);
    const current = getPublicStaffPortfolios();
    const target = current.find((i) => i.portfolio_id === id);
    if (!target) {
      res.status(404).json({ error: 'Link portofolio staff tidak ditemukan.' });
      return;
    }
    if (target.storage_scope === 'sheets_synced') {
      res.status(403).json({
        error: 'Link yang tersinkron dengan Google Sheets hanya dapat dihapus melalui Portal GA.',
      });
      return;
    }
    const next = current.filter((i) => i.portfolio_id !== id);
    setPublicStaffPortfolios(next);
    res.json({ ok: true, portfolio_id: id });
  });

  // Authenticated Google Sheets CRUD
  router.get(
    '/staff-portfolios',
    mw.requireGoogleAuth,
    mw.requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const raw = await readSheetObjects(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'STAFF_PORTFOLIOS',
          false
        );
        const portfolios = raw
          .map(normalizeStaffPortfolio)
          .filter((p) => p.status !== 'Deleted')
          .sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at));

        syncPublicPortfoliosFromRows(portfolios);
        res.json({ portfolios });
      } catch (err) {
        mw.sendRouteError(res, err, 'Gagal memuat daftar link portofolio staff.');
      }
    }
  );

  router.post(
    '/staff-portfolios',
    mw.requireGoogleAuth,
    mw.requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const staff_name = clampString(req.body?.staff_name, 100);
        const staff_key = normalizeStaffKey(clampString(req.body?.staff_key, 48), staff_name);
        const unit_name = clampString(req.body?.unit_name, 64) || 'General Affairs';
        const position_title = clampString(req.body?.position_title, 120) || 'Staff General Affairs';
        const portfolio_title =
          clampString(req.body?.portfolio_title, 160) || `Portofolio Kerja — ${staff_name}`;
        const platformRaw = clampString(req.body?.platform, 48);
        const platform = (STAFF_PORTFOLIO_PLATFORMS as readonly string[]).includes(platformRaw)
          ? platformRaw
          : 'Lainnya';
        const portfolio_url = clampString(req.body?.portfolio_url, 500);
        const bio = clampString(req.body?.bio, 400);

        if (!staff_name) {
          res.status(400).json({ error: 'Nama staff General Affairs wajib diisi.' });
          return;
        }

        if (!portfolio_url || !isSafeHttpUrl(portfolio_url)) {
          res.status(400).json({
            error: 'Masukkan tautan portofolio yang valid (diawali https:// atau http://).',
          });
          return;
        }

        const raw = await readSheetObjects(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'STAFF_PORTFOLIOS',
          false
        );
        const existing = raw.map(normalizeStaffPortfolio);
        const activeMatch = existing.find(
          (p) =>
            p.status !== 'Deleted' &&
            ((p.staff_key && p.staff_key === staff_key) ||
              p.staff_name.trim().toLowerCase() === staff_name.toLowerCase())
        );

        const now = new Date().toISOString();
        let saved: StaffPortfolioRecord;

        if (activeMatch) {
          const updatedRaw = await updateSheetRowById(
            ctx.accessToken,
            ctx.spreadsheetId!,
            'STAFF_PORTFOLIOS',
            'portfolio_id',
            activeMatch.portfolio_id,
            {
              staff_key,
              staff_name,
              unit_name,
              position_title,
              portfolio_title,
              platform,
              portfolio_url,
              bio,
              status: 'Aktif',
              updated_at: now,
              updated_by: ctx.identity.email,
            }
          );
          saved = normalizeStaffPortfolio(updatedRaw);
          syncPublicPortfoliosFromRows(
            existing.map((p) => (p.portfolio_id === saved.portfolio_id ? saved : p))
          );
        } else {
          const portfolio_id = generateNextId(
            'PRT',
            existing.map((p) => p.portfolio_id)
          );
          saved = {
            portfolio_id,
            staff_key,
            staff_name,
            unit_name,
            position_title,
            portfolio_title,
            platform,
            portfolio_url,
            bio,
            status: 'Aktif',
            uploaded_by: ctx.userRecord!.user_id,
            created_at: now,
            updated_at: now,
            updated_by: ctx.identity.email,
          };
          const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'STAFF_PORTFOLIOS')!;
          await appendSheetRows(ctx.accessToken, ctx.spreadsheetId!, 'STAFF_PORTFOLIOS', schema.headers, [
            saved as unknown as Record<string, unknown>,
          ]);
          syncPublicPortfoliosFromRows([saved, ...existing]);
        }

        await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
          actorUserId: ctx.userRecord!.user_id,
          actorEmail: ctx.identity.email,
          actorRole: ctx.role!,
          action: activeMatch ? 'UPDATE_STAFF_PORTFOLIO' : 'UPLOAD_STAFF_PORTFOLIO',
          entityType: 'STAFF_PORTFOLIO',
          entityId: saved.portfolio_id,
          unitId: ctx.unitId || '',
          summary: `Menyimpan link portofolio staff ${staff_name} (${unit_name}): ${portfolio_url}`,
        });

        res.status(activeMatch ? 200 : 201).json({ portfolio: saved });
      } catch (err) {
        mw.sendRouteError(res, err, 'Gagal menyimpan link portofolio staff.', 400);
      }
    }
  );

  router.delete(
    '/staff-portfolios/:portfolioId',
    mw.requireGoogleAuth,
    mw.requireRegisteredUser,
    async (req, res) => {
      try {
        const ctx = getAuthCtx(req);
        const id = req.params.portfolioId;
        const raw = await readSheetObjects(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'STAFF_PORTFOLIOS',
          false
        );
        const all = raw.map(normalizeStaffPortfolio);
        const found = all.find((p) => p.portfolio_id === id);
        if (!found || found.status === 'Deleted') {
          res.status(404).json({ error: 'Data portofolio staff tidak ditemukan.' });
          return;
        }

        const canManage =
          ctx.role === 'SUPER_ADMIN' ||
          ctx.role === 'GA_MANAGER' ||
          ctx.role === 'UNIT_HEAD' ||
          found.uploaded_by === ctx.userRecord!.user_id;
        if (!canManage) {
          res.status(403).json({ error: 'Anda tidak memiliki izin menghapus link portofolio ini.' });
          return;
        }

        await updateSheetRowById(
          ctx.accessToken,
          ctx.spreadsheetId!,
          'STAFF_PORTFOLIOS',
          'portfolio_id',
          id,
          {
            status: 'Deleted',
            updated_at: new Date().toISOString(),
            updated_by: ctx.identity.email,
          }
        );

        syncPublicPortfoliosFromRows(all.filter((p) => p.portfolio_id !== id));

        await writeAuditLog(ctx.accessToken, ctx.spreadsheetId!, {
          actorUserId: ctx.userRecord!.user_id,
          actorEmail: ctx.identity.email,
          actorRole: ctx.role!,
          action: 'DELETE_STAFF_PORTFOLIO',
          entityType: 'STAFF_PORTFOLIO',
          entityId: id,
          unitId: ctx.unitId || '',
          summary: `Menghapus link portofolio staff ${found.staff_name}`,
        });

        res.json({ ok: true, portfolio_id: id });
      } catch (err) {
        mw.sendRouteError(res, err, 'Gagal menghapus link portofolio staff.');
      }
    }
  );
}

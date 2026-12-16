import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  BASELINE_PORTAL_SUMMARY,
  GA_MANAGER_EMAIL,
  type PublicAchievementItem,
  type PublicPortalSummary,
  type PublicStaffPortfolioItem,
  type RoleCode,
} from '../shared/schema.ts';

export interface VerifiedGoogleIdentity {
  email: string;
  name: string;
  picture?: string;
  emailVerified: boolean;
  tokenHash: string;
  expiresAt: number;
}

interface RuntimeConfig {
  spreadsheetId: string | null;
  driveRootFolderId: string | null;
  gaManagerSpreadsheetId: string | null;
  gaManagerDriveRootFolderId: string | null;
  allowedDomain: string;
  adminAllowlist: string[];
}

const RUNTIME_CONFIG_TMP_PATH = '/tmp/lazuardi-ga-runtime-config.json';

const DEFAULT_ALLOWLIST = [
  GA_MANAGER_EMAIL,
  ...(process.env.INITIAL_ADMIN_EMAIL
    ? process.env.INITIAL_ADMIN_EMAIL.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
    : []),
];

const envSpreadsheetId = process.env.DEFAULT_SPREADSHEET_ID?.trim() || null;

function loadPersistedRuntimeConfig(): Partial<RuntimeConfig> {
  try {
    if (fs.existsSync(RUNTIME_CONFIG_TMP_PATH)) {
      const raw = fs.readFileSync(RUNTIME_CONFIG_TMP_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<RuntimeConfig>;
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch {
    // Ignore malformed temp cache
  }
  return {};
}

const persistedConfig = loadPersistedRuntimeConfig();

const runtimeConfig: RuntimeConfig = {
  spreadsheetId:
    envSpreadsheetId ||
    (typeof persistedConfig.gaManagerSpreadsheetId === 'string' && persistedConfig.gaManagerSpreadsheetId.trim()
      ? persistedConfig.gaManagerSpreadsheetId.trim()
      : null) ||
    (typeof persistedConfig.spreadsheetId === 'string' && persistedConfig.spreadsheetId.trim()
      ? persistedConfig.spreadsheetId.trim()
      : null),
  driveRootFolderId:
    typeof persistedConfig.gaManagerDriveRootFolderId === 'string' &&
    persistedConfig.gaManagerDriveRootFolderId.trim()
      ? persistedConfig.gaManagerDriveRootFolderId.trim()
      : typeof persistedConfig.driveRootFolderId === 'string' &&
          persistedConfig.driveRootFolderId.trim()
        ? persistedConfig.driveRootFolderId.trim()
        : null,
  gaManagerSpreadsheetId:
    envSpreadsheetId ||
    (typeof persistedConfig.gaManagerSpreadsheetId === 'string' && persistedConfig.gaManagerSpreadsheetId.trim()
      ? persistedConfig.gaManagerSpreadsheetId.trim()
      : null),
  gaManagerDriveRootFolderId:
    typeof persistedConfig.gaManagerDriveRootFolderId === 'string' &&
    persistedConfig.gaManagerDriveRootFolderId.trim()
      ? persistedConfig.gaManagerDriveRootFolderId.trim()
      : null,
  allowedDomain:
    (typeof persistedConfig.allowedDomain === 'string' && persistedConfig.allowedDomain.trim()
      ? persistedConfig.allowedDomain.trim().toLowerCase()
      : process.env.ALLOWED_WORKSPACE_DOMAIN?.trim().toLowerCase()) || 'lazuardi.sch.id',
  adminAllowlist: Array.from(
    new Set([
      ...DEFAULT_ALLOWLIST,
      ...(Array.isArray(persistedConfig.adminAllowlist)
        ? persistedConfig.adminAllowlist
            .map((e) => String(e).trim().toLowerCase())
            .filter(Boolean)
        : []),
    ])
  ),
};

function persistRuntimeConfig(): void {
  try {
    fs.writeFileSync(RUNTIME_CONFIG_TMP_PATH, JSON.stringify(runtimeConfig), 'utf8');
  } catch {
    // Ignore read-only filesystem edge cases
  }
}

const tokenCache = new Map<string, VerifiedGoogleIdentity>();
const sheetLocks = new Map<string, Promise<unknown>>();
const masterCache = new Map<string, { data: unknown; expiresAt: number }>();

export function getRuntimeConfig(): RuntimeConfig {
  return {
    ...runtimeConfig,
    adminAllowlist: [...runtimeConfig.adminAllowlist],
  };
}

export function getCanonicalGaManagerSpreadsheetId(): string | null {
  return runtimeConfig.gaManagerSpreadsheetId || runtimeConfig.spreadsheetId;
}

export function setCanonicalGaManagerSpreadsheet(
  spreadsheetId: string | null,
  driveRootFolderId?: string | null
) {
  const cleanId = spreadsheetId ? spreadsheetId.trim() : null;
  runtimeConfig.gaManagerSpreadsheetId = cleanId;
  runtimeConfig.spreadsheetId = cleanId;
  if (driveRootFolderId !== undefined) {
    const cleanFolder = driveRootFolderId ? driveRootFolderId.trim() : null;
    runtimeConfig.gaManagerDriveRootFolderId = cleanFolder;
    runtimeConfig.driveRootFolderId = cleanFolder;
  }
  persistRuntimeConfig();
}

export function setActiveSpreadsheet(spreadsheetId: string | null, driveRootFolderId?: string | null) {
  runtimeConfig.spreadsheetId = spreadsheetId ? spreadsheetId.trim() : null;
  if (driveRootFolderId !== undefined) {
    runtimeConfig.driveRootFolderId = driveRootFolderId ? driveRootFolderId.trim() : null;
  }
  persistRuntimeConfig();
}

export function updateDomainPolicy(allowedDomain: string, adminAllowlist: string[]) {
  const cleanDomain = allowedDomain.trim().toLowerCase().replace(/^@/, '');
  if (cleanDomain) {
    runtimeConfig.allowedDomain = cleanDomain;
  }
  const cleanEmails = adminAllowlist
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  if (cleanEmails.length > 0) {
    runtimeConfig.adminAllowlist = Array.from(new Set([GA_MANAGER_EMAIL, ...cleanEmails]));
  }
  persistRuntimeConfig();
}

export function isEmailPermitted(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes('@')) return false;
  if (runtimeConfig.adminAllowlist.includes(normalized)) return true;
  const domain = normalized.split('@')[1];
  return domain === runtimeConfig.allowedDomain;
}

export class GoogleTokenExpiredError extends Error {
  status = 401;
  code = 'GOOGLE_TOKEN_EXPIRED';

  constructor(message = 'Sesi Google Workspace telah kedaluwarsa. Silakan perbarui sesi login.') {
    super(message);
    this.name = 'GoogleTokenExpiredError';
  }
}

export function evictVerifiedToken(accessToken: string): void {
  const tokenHash = crypto.createHash('sha256').update(accessToken).digest('hex');
  tokenCache.delete(tokenHash);
}

export function isGoogleAuthError(err: unknown): boolean {
  if (err instanceof GoogleTokenExpiredError) return true;
  if (typeof err === 'object' && err !== null) {
    const maybeStatus = (err as { status?: unknown }).status;
    const maybeCode = (err as { code?: unknown }).code;
    if (maybeStatus === 401 || maybeCode === 'GOOGLE_TOKEN_EXPIRED') return true;
  }
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('Google API error (401)') ||
    msg.includes('Token Google tidak valid atau kedaluwarsa (401)') ||
    msg.includes('Invalid Credentials') ||
    msg.includes('UNAUTHENTICATED')
  );
}

export async function verifyGoogleAccessToken(accessToken: string): Promise<VerifiedGoogleIdentity> {
  const tokenHash = crypto.createHash('sha256').update(accessToken).digest('hex');
  const cached = tokenCache.get(tokenHash);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    tokenCache.delete(tokenHash);
    if (res.status === 401) {
      throw new GoogleTokenExpiredError(
        'Sesi Google Workspace telah kedaluwarsa. Silakan perbarui sesi login.'
      );
    }
    const errText = await res.text().catch(() => '');
    throw new Error(`Verifikasi token Google gagal (${res.status}): ${errText}`);
  }

  const profile = (await res.json()) as {
    email?: string;
    name?: string;
    picture?: string;
    email_verified?: boolean;
  };

  if (!profile.email || profile.email_verified === false) {
    throw new Error('Akun Google belum memiliki email terverifikasi.');
  }

  const identity: VerifiedGoogleIdentity = {
    email: profile.email.toLowerCase(),
    name: profile.name || profile.email.split('@')[0],
    picture: profile.picture,
    emailVerified: true,
    tokenHash,
    expiresAt: Date.now() + 30_000,
  };

  tokenCache.set(tokenHash, identity);
  return identity;
}

export async function withSheetLock<T>(spreadsheetId: string, task: () => Promise<T>): Promise<T> {
  const previous = sheetLocks.get(spreadsheetId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current, () => current);
  sheetLocks.set(spreadsheetId, chained);

  await previous.catch(() => undefined);
  try {
    return await task();
  } finally {
    release();
    if (sheetLocks.get(spreadsheetId) === chained) {
      sheetLocks.delete(spreadsheetId);
    }
  }
}

export function getMasterCache<T>(key: string): T | null {
  const entry = masterCache.get(key);
  if (!entry || entry.expiresAt < Date.now()) {
    masterCache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setMasterCache<T>(key: string, data: T, ttlMs = 30_000): void {
  masterCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function invalidateSpreadsheetCache(spreadsheetId: string): void {
  for (const key of masterCache.keys()) {
    if (key.startsWith(`${spreadsheetId}:`)) {
      masterCache.delete(key);
    }
  }
}

export function sanitizeCellValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    // Allow negative numbers cleanly, escape formulas
    if (/^-\d+(\.\d+)?$/.test(str)) {
      return str;
    }
    return `'${str}`;
  }
  return str;
}

export function isValidSpreadsheetId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{15,120}$/.test(id.trim());
}

export function hasRolePrivilege(role: RoleCode, allowed: RoleCode[]): boolean {
  return allowed.includes(role);
}

const PUBLIC_SUMMARY_TMP_PATH = '/tmp/lazuardi-ga-public-summary.json';
let cachedPublicSummary: PublicPortalSummary | null = null;

export function setPublicPortalSummary(summary: PublicPortalSummary): void {
  cachedPublicSummary = summary;
  try {
    fs.writeFileSync(PUBLIC_SUMMARY_TMP_PATH, JSON.stringify(summary), 'utf8');
  } catch {
    // Ignore read-only filesystem edge cases
  }
}

export function getPublicPortalSummary(): PublicPortalSummary {
  if (cachedPublicSummary) {
    return cachedPublicSummary;
  }
  try {
    if (fs.existsSync(PUBLIC_SUMMARY_TMP_PATH)) {
      const raw = fs.readFileSync(PUBLIC_SUMMARY_TMP_PATH, 'utf8');
      const parsed = JSON.parse(raw) as PublicPortalSummary;
      if (parsed && parsed.metrics && Array.isArray(parsed.unit_breakdown)) {
        cachedPublicSummary = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore malformed temp cache
  }
  return BASELINE_PORTAL_SUMMARY;
}

const PUBLIC_ACHIEVEMENTS_TMP_PATH = '/tmp/lazuardi-ga-public-achievements.json';
let cachedPublicAchievements: PublicAchievementItem[] | null = null;

export function setPublicAchievements(items: PublicAchievementItem[]): void {
  cachedPublicAchievements = items;
  try {
    fs.writeFileSync(PUBLIC_ACHIEVEMENTS_TMP_PATH, JSON.stringify(items), 'utf8');
  } catch {
    // Ignore read-only filesystem edge cases
  }
}

export function getPublicAchievements(): PublicAchievementItem[] {
  if (cachedPublicAchievements) {
    return cachedPublicAchievements;
  }
  try {
    if (fs.existsSync(PUBLIC_ACHIEVEMENTS_TMP_PATH)) {
      const raw = fs.readFileSync(PUBLIC_ACHIEVEMENTS_TMP_PATH, 'utf8');
      const parsed = JSON.parse(raw) as PublicAchievementItem[];
      if (Array.isArray(parsed)) {
        cachedPublicAchievements = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore malformed temp cache
  }
  return [];
}

const PUBLIC_STAFF_PORTFOLIOS_TMP_PATH = '/tmp/lazuardi-ga-public-staff-portfolios.json';
let cachedPublicStaffPortfolios: PublicStaffPortfolioItem[] | null = null;

export function setPublicStaffPortfolios(items: PublicStaffPortfolioItem[]): void {
  cachedPublicStaffPortfolios = items;
  try {
    fs.writeFileSync(PUBLIC_STAFF_PORTFOLIOS_TMP_PATH, JSON.stringify(items), 'utf8');
  } catch {
    // Ignore read-only filesystem edge cases
  }
}

export function getPublicStaffPortfolios(): PublicStaffPortfolioItem[] {
  if (cachedPublicStaffPortfolios) {
    return cachedPublicStaffPortfolios;
  }
  try {
    if (fs.existsSync(PUBLIC_STAFF_PORTFOLIOS_TMP_PATH)) {
      const raw = fs.readFileSync(PUBLIC_STAFF_PORTFOLIOS_TMP_PATH, 'utf8');
      const parsed = JSON.parse(raw) as PublicStaffPortfolioItem[];
      if (Array.isArray(parsed)) {
        cachedPublicStaffPortfolios = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore malformed temp cache
  }
  return [];
}

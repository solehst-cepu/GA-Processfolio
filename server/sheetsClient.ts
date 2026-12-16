import {
  DOCUMENT_CATEGORIES,
  DRIVE_ROOT_FOLDER_NAME,
  DRIVE_SUBFOLDERS,
  GA_MANAGER_EMAIL,
  SPREADSHEET_TITLE,
  UNIT_DRIVE_SUBFOLDERS,
  WORKSHEET_SCHEMAS,
  WORK_EVIDENCE_ROOT_SUBFOLDER,
  WORK_EVIDENCE_UNIT_FOLDERS,
  type AuditLogRecord,
  type BusinessProcessRecord,
  type ChecklistItemRecord,
  type ChecklistTemplateRecord,
  type DocumentSettingRecord,
  type EmployeeAssignmentRecord,
  type JobDescriptionRecord,
  type KpiIndicatorRecord,
  type KpiScoringConfigRecord,
  type KpiTemplateRecord,
  type PositionRecord,
  type ProcessFlowchartRecord,
  type ProcessStakeholderRecord,
  type ProcessStepRecord,
  type RoleRecord,
  type SopDocumentRecord,
  type SopStepRecord,
  type UnitDriveSubfolder,
  type UnitRecord,
  type UserRecord,
  type WorkInstructionRecord,
  type WorkInstructionStepRecord,
} from '../shared/schema.ts';
import {
  evictVerifiedToken,
  getMasterCache,
  GoogleTokenExpiredError,
  invalidateSpreadsheetCache,
  sanitizeCellValue,
  setMasterCache,
  withSheetLock,
} from './security.ts';

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_BASE = 'https://www.googleapis.com/drive/v3/files';

async function googleFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    if (res.status === 401) {
      evictVerifiedToken(accessToken);
      throw new GoogleTokenExpiredError(
        'Sesi Google Workspace telah kedaluwarsa. Silakan perbarui sesi login.'
      );
    }
    const text = await res.text().catch(() => '');
    throw new Error(`Google API error (${res.status}): ${text}`);
  }
  return (await res.json()) as T;
}

interface DriveFilesResponse {
  files?: Array<{
    id: string;
    name: string;
    webViewLink?: string;
    modifiedTime?: string;
    owners?: Array<{ emailAddress?: string }>;
  }>;
}

async function findOrCreateDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<string> {
  const qParts = [
    `name = '${folderName.replace(/'/g, "\\'")}'`,
    `mimeType = 'application/vnd.google-apps.folder'`,
    'trashed = false',
  ];
  if (parentId) {
    qParts.push(`'${parentId}' in parents`);
  }

  const query = encodeURIComponent(qParts.join(' and '));
  const search = await googleFetch<DriveFilesResponse>(
    `${DRIVE_BASE}?q=${query}&fields=files(id,name)&pageSize=5`,
    accessToken
  );

  if (search.files && search.files.length > 0) {
    return search.files[0].id;
  }

  const body: Record<string, unknown> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    body.parents = [parentId];
  }

  const created = await googleFetch<{ id: string }>(DRIVE_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return created.id;
}

export async function ensureUnitSubfolder(
  accessToken: string,
  unitFolderId: string,
  subfolderName: UnitDriveSubfolder | string
): Promise<string> {
  return findOrCreateDriveFolder(accessToken, subfolderName, unitFolderId);
}

export async function ensureAllUnitSubfolders(
  accessToken: string,
  unitFolderId: string
): Promise<Record<string, string>> {
  const map: Record<string, string> = {};
  const results = await Promise.all(
    UNIT_DRIVE_SUBFOLDERS.map(async (sub) => {
      const id = await findOrCreateDriveFolder(accessToken, sub, unitFolderId);
      return [sub, id] as const;
    })
  );
  for (const [sub, id] of results) {
    map[sub] = id;
  }
  return map;
}

export function unitCodeToDriveFolderKey(unitCode?: string): string {
  const code = String(unitCode || '').trim().toUpperCase();
  if (code === 'SEC') return 'SECURITY';
  if (code === 'RES') return 'RESOURCES';
  if (code === 'DRV') return 'DRIVER_TRANSPORTATION';
  if (code === 'IT') return 'IT';
  if (code === 'KLM') return 'KANTIN_LAZMART';
  if (code === 'AJS') return 'ANTAR_JEMPUT';
  return 'GENERAL_DOCUMENTS';
}

export async function ensureWorkEvidenceStructure(
  accessToken: string,
  rootFolderId?: string
): Promise<{
  evidenceRootFolderId: string;
  unitEvidenceFolders: Record<string, string>;
}> {
  const resolvedRootId =
    rootFolderId || (await findOrCreateDriveFolder(accessToken, DRIVE_ROOT_FOLDER_NAME));
  const evidenceRootFolderId = await findOrCreateDriveFolder(
    accessToken,
    WORK_EVIDENCE_ROOT_SUBFOLDER,
    resolvedRootId
  );

  const unitEvidenceFolders: Record<string, string> = {};
  const results = await Promise.all(
    WORK_EVIDENCE_UNIT_FOLDERS.map(async (folderName) => {
      const id = await findOrCreateDriveFolder(accessToken, folderName, evidenceRootFolderId);
      return [folderName, id] as const;
    })
  );
  for (const [name, id] of results) {
    unitEvidenceFolders[name] = id;
  }

  return { evidenceRootFolderId, unitEvidenceFolders };
}

export async function resolveWorkEvidenceFolder(
  accessToken: string,
  unitCode?: string,
  rootFolderId?: string
): Promise<string> {
  const resolvedRootId =
    rootFolderId || (await findOrCreateDriveFolder(accessToken, DRIVE_ROOT_FOLDER_NAME));
  const evidenceRootId = await findOrCreateDriveFolder(
    accessToken,
    WORK_EVIDENCE_ROOT_SUBFOLDER,
    resolvedRootId
  );
  const key = unitCodeToDriveFolderKey(unitCode);
  return findOrCreateDriveFolder(accessToken, key, evidenceRootId);
}

export async function ensureDriveStructure(accessToken: string): Promise<{
  rootFolderId: string;
  folderMap: Record<string, string>;
  subfolderMap: Record<string, Record<string, string>>;
  evidenceRootFolderId: string;
  evidenceFolderMap: Record<string, string>;
}> {
  const rootFolderId = await findOrCreateDriveFolder(accessToken, DRIVE_ROOT_FOLDER_NAME);
  const folderMap: Record<string, string> = {};
  const subfolderMap: Record<string, Record<string, string>> = {};

  for (const sub of DRIVE_SUBFOLDERS) {
    const id = await findOrCreateDriveFolder(accessToken, sub.folderName, rootFolderId);
    folderMap[sub.key] = id;
    subfolderMap[sub.key] = await ensureAllUnitSubfolders(accessToken, id);
  }

  const evidenceStruct = await ensureWorkEvidenceStructure(accessToken, rootFolderId);

  return {
    rootFolderId,
    folderMap,
    subfolderMap,
    evidenceRootFolderId: evidenceStruct.evidenceRootFolderId,
    evidenceFolderMap: evidenceStruct.unitEvidenceFolders,
  };
}

export function sanitizeDriveFileName(fileName: string): string {
  const cleaned = String(fileName || 'document')
    .replace(/[\r\n\t\\/:"*?<>|]+/g, '_')
    .trim();
  return cleaned.slice(0, 180) || 'document';
}

export async function uploadFileToDrive(
  accessToken: string,
  params: {
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    parentFolderId: string;
    description?: string;
  }
): Promise<{
  id: string;
  name: string;
  mimeType: string;
  size: string;
  webViewLink: string;
}> {
  const safeName = sanitizeDriveFileName(params.fileName);
  const boundary = `lazuardi_ga_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const metadata = JSON.stringify({
    name: safeName,
    parents: [params.parentFolderId],
    description: params.description || 'Dokumen Lazuardi GA Processfolio',
  });

  const prefix = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${params.mimeType}\r\n\r\n`,
    'utf8'
  );
  const suffix = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const body = Buffer.concat([prefix, params.buffer, suffix]);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (!res.ok) {
    if (res.status === 401) {
      evictVerifiedToken(accessToken);
      throw new GoogleTokenExpiredError(
        'Sesi Google Workspace telah kedaluwarsa. Silakan perbarui sesi login.'
      );
    }
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal mengunggah file ke Google Drive (${res.status}): ${errText}`);
  }

  const uploaded = (await res.json()) as {
    id: string;
    name?: string;
    mimeType?: string;
    size?: string;
    webViewLink?: string;
  };

  return {
    id: uploaded.id,
    name: uploaded.name || safeName,
    mimeType: uploaded.mimeType || params.mimeType,
    size: uploaded.size || String(params.buffer.byteLength),
    webViewLink: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
  };
}

export async function downloadDriveFile(
  accessToken: string,
  driveFileId: string
): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
  const meta = await googleFetch<{ id: string; name?: string; mimeType?: string }>(
    `${DRIVE_BASE}/${encodeURIComponent(driveFileId)}?fields=id,name,mimeType`,
    accessToken
  );

  const res = await fetch(`${DRIVE_BASE}/${encodeURIComponent(driveFileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    if (res.status === 401) {
      evictVerifiedToken(accessToken);
      throw new GoogleTokenExpiredError(
        'Sesi Google Workspace telah kedaluwarsa. Silakan perbarui sesi login.'
      );
    }
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal mengunduh file dari Google Drive (${res.status}): ${errText}`);
  }

  const arrBuf = await res.arrayBuffer();
  return {
    buffer: Buffer.from(arrBuf),
    mimeType: meta.mimeType || res.headers.get('content-type') || 'application/octet-stream',
    fileName: sanitizeDriveFileName(meta.name || 'document'),
  };
}

export async function moveDriveFileToFolder(
  accessToken: string,
  driveFileId: string,
  targetFolderId: string
): Promise<void> {
  const meta = await googleFetch<{ parents?: string[] }>(
    `${DRIVE_BASE}/${encodeURIComponent(driveFileId)}?fields=parents`,
    accessToken
  );
  const removeParents = (meta.parents ?? []).join(',');
  const qs = new URLSearchParams({ addParents: targetFolderId });
  if (removeParents) {
    qs.set('removeParents', removeParents);
  }
  await googleFetch(`${DRIVE_BASE}/${encodeURIComponent(driveFileId)}?${qs.toString()}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({}),
  });
}

export async function trashDriveFile(accessToken: string, driveFileId: string): Promise<void> {
  if (!driveFileId) return;
  await googleFetch(`${DRIVE_BASE}/${encodeURIComponent(driveFileId)}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({ trashed: true }),
  });
}

export async function getDriveFileOwnerEmails(
  accessToken: string,
  fileId: string
): Promise<string[]> {
  try {
    const meta = await googleFetch<{ owners?: Array<{ emailAddress?: string }> }>(
      `${DRIVE_BASE}/${encodeURIComponent(fileId)}?fields=owners(emailAddress)&supportsAllDrives=true`,
      accessToken
    );
    return (meta.owners ?? [])
      .map((o) => String(o.emailAddress ?? '').trim().toLowerCase())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function findExistingSpreadsheet(
  accessToken: string,
  preferredOwnerEmail = GA_MANAGER_EMAIL
): Promise<{
  id: string;
  url: string;
  ownerEmails: string[];
  isOwnedByPreferred: boolean;
} | null> {
  const query = encodeURIComponent(
    `name = '${SPREADSHEET_TITLE}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
  );
  const res = await googleFetch<DriveFilesResponse>(
    `${DRIVE_BASE}?q=${query}&includeItemsFromAllDrives=true&supportsAllDrives=true&orderBy=modifiedTime desc&fields=files(id,name,webViewLink,modifiedTime,owners(emailAddress))&pageSize=20`,
    accessToken
  );
  const files = res.files ?? [];
  if (files.length === 0) {
    return null;
  }

  const targetOwner = preferredOwnerEmail.trim().toLowerCase();
  const preferredMatch = files.find((f) =>
    (f.owners ?? []).some((o) => String(o.emailAddress ?? '').trim().toLowerCase() === targetOwner)
  );
  const picked = preferredMatch ?? files[0];
  const ownerEmails = (picked.owners ?? [])
    .map((o) => String(o.emailAddress ?? '').trim().toLowerCase())
    .filter(Boolean);

  return {
    id: picked.id,
    url: picked.webViewLink || `https://docs.google.com/spreadsheets/d/${picked.id}`,
    ownerEmails,
    isOwnedByPreferred: Boolean(preferredMatch),
  };
}

interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl: string;
  properties: { title: string };
  sheets: Array<{
    properties: {
      sheetId: number;
      title: string;
      index: number;
    };
  }>;
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  return googleFetch<SpreadsheetMetadata>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title,index)`,
    accessToken
  );
}

export async function batchGetSheets(
  accessToken: string,
  spreadsheetId: string,
  sheetNames: string[]
): Promise<Record<string, Record<string, string>[]>> {
  const ranges = sheetNames.map((n) => `ranges=${encodeURIComponent(`'${n}'!A1:AZ2000`)}`).join('&');
  const res = await googleFetch<{
    valueRanges?: Array<{ range: string; values?: string[][] }>;
  }>(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${ranges}`, accessToken);

  const output: Record<string, Record<string, string>[]> = {};
  const schemaMap = new Map(WORKSHEET_SCHEMAS.map((s) => [s.name, s.headers]));

  sheetNames.forEach((name, idx) => {
    const rows = res.valueRanges?.[idx]?.values ?? [];
    if (rows.length <= 1) {
      output[name] = [];
      return;
    }
    const headers = rows[0].length > 0 ? rows[0] : (schemaMap.get(name) ?? []);
    const records: Record<string, string>[] = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.every((cell) => !String(cell ?? '').trim())) continue;
      const obj: Record<string, string> = {};
      headers.forEach((h, colIdx) => {
        obj[h] = row[colIdx] !== undefined ? String(row[colIdx]) : '';
      });
      records.push(obj);
    }
    output[name] = records;
  });

  return output;
}

export async function readSheetObjects<T = Record<string, string>>(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  useCache = false
): Promise<T[]> {
  const cacheKey = `${spreadsheetId}:${sheetName}`;
  if (useCache) {
    const cached = getMasterCache<T[]>(cacheKey);
    if (cached) return cached;
  }

  const data = await batchGetSheets(accessToken, spreadsheetId, [sheetName]);
  const rows = (data[sheetName] ?? []) as unknown as T[];
  if (useCache) {
    setMasterCache(cacheKey, rows, 30_000);
  }
  return rows;
}

async function getActualHeaders(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  fallbackHeaders: string[]
): Promise<string[]> {
  const cacheKey = `${spreadsheetId}:HEADERS:${sheetName}`;
  const cached = getMasterCache<string[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  const res = await googleFetch<{ values?: string[][] }>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1:AZ1`)}`,
    accessToken
  );
  const actual = res.values?.[0]?.filter((h) => String(h ?? '').trim() !== '') ?? [];
  const resolved = actual.length > 0 ? actual : fallbackHeaders;
  setMasterCache(cacheKey, resolved, 30_000);
  return resolved;
}

export async function appendSheetRows(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  headers: string[],
  objects: Record<string, unknown>[]
): Promise<void> {
  if (objects.length === 0) return;

  await withSheetLock(spreadsheetId, async () => {
    const actualHeaders = await getActualHeaders(accessToken, spreadsheetId, sheetName, headers);
    const values = objects.map((obj) => actualHeaders.map((h) => sanitizeCellValue(obj[h])));

    await googleFetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ values }),
      }
    );
    invalidateSpreadsheetCache(spreadsheetId);
  });
}

export async function updateSheetRowById(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  idColumn: string,
  targetId: string,
  patch: Record<string, unknown>
): Promise<Record<string, string>> {
  const schema = WORKSHEET_SCHEMAS.find((s) => s.name === sheetName);
  if (!schema) throw new Error(`Worksheet ${sheetName} tidak ditemukan pada skema.`);

  return withSheetLock(spreadsheetId, async () => {
    const res = await googleFetch<{ values?: string[][] }>(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1:AZ2000`)}`,
      accessToken
    );

    const rows = res.values ?? [];
    if (rows.length < 2) {
      throw new Error(`Data pada worksheet ${sheetName} kosong.`);
    }

    const headers = rows[0];
    const idIdx = headers.indexOf(idColumn);
    if (idIdx === -1) {
      throw new Error(`Kolom kunci ${idColumn} tidak ditemukan di ${sheetName}.`);
    }

    let targetRowIndex = -1;
    for (let i = 1; i < rows.length; i++) {
      if ((rows[i][idIdx] ?? '').trim() === targetId.trim()) {
        targetRowIndex = i;
        break;
      }
    }

    if (targetRowIndex === -1) {
      throw new Error(`Record ${targetId} tidak ditemukan pada ${sheetName}.`);
    }

    const existingRow = rows[targetRowIndex];
    const mergedObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      const currentVal = existingRow[idx] ?? '';
      mergedObj[h] = patch[h] !== undefined ? String(patch[h]) : String(currentVal);
    });

    const rowNumber = targetRowIndex + 1;
    const rowValues = headers.map((h) => sanitizeCellValue(mergedObj[h]));

    await googleFetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A${rowNumber}`)}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [rowValues] }),
      }
    );

    invalidateSpreadsheetCache(spreadsheetId);
    return mergedObj;
  });
}

export async function batchUpdateSheetRowsById(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  idColumn: string,
  patches: Array<{ id: string; patch: Record<string, unknown> }>
): Promise<Record<string, string>[]> {
  if (patches.length === 0) return [];
  const schema = WORKSHEET_SCHEMAS.find((s) => s.name === sheetName);
  if (!schema) throw new Error(`Worksheet ${sheetName} tidak ditemukan pada skema.`);

  return withSheetLock(spreadsheetId, async () => {
    const res = await googleFetch<{ values?: string[][] }>(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1:AZ2000`)}`,
      accessToken
    );

    const rows = res.values ?? [];
    if (rows.length < 2) {
      throw new Error(`Data pada worksheet ${sheetName} kosong.`);
    }

    const currentRow1 = rows[0].map((c) => String(c ?? '').trim());
    const missingHeaders = schema.headers.filter((h) => !currentRow1.includes(h));
    const headers = missingHeaders.length > 0 ? [...currentRow1, ...missingHeaders] : currentRow1;
    const idIdx = headers.indexOf(idColumn);
    if (idIdx === -1) {
      throw new Error(`Kolom kunci ${idColumn} tidak ditemukan di ${sheetName}.`);
    }

    const rowIdxById = new Map<string, number>();
    for (let i = 1; i < rows.length; i++) {
      const idVal = (rows[i][idIdx] ?? '').trim();
      if (idVal) rowIdxById.set(idVal, i);
    }

    const updates: Array<{ range: string; values: string[][] }> = [];
    if (missingHeaders.length > 0) {
      updates.push({ range: `'${sheetName}'!A1`, values: [headers] });
    }

    const updatedRows: Record<string, string>[] = [];
    for (const item of patches) {
      const targetRowIndex = rowIdxById.get(item.id.trim());
      if (targetRowIndex === undefined) {
        throw new Error(`Record ${item.id} tidak ditemukan pada ${sheetName}.`);
      }

      const existingRow = rows[targetRowIndex];
      const mergedObj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        const currentVal = existingRow[idx] ?? '';
        mergedObj[h] = item.patch[h] !== undefined ? String(item.patch[h]) : String(currentVal);
      });

      const rowNumber = targetRowIndex + 1;
      const rowValues = headers.map((h) => sanitizeCellValue(mergedObj[h]));
      updates.push({
        range: `'${sheetName}'!A${rowNumber}`,
        values: [rowValues],
      });
      updatedRows.push(mergedObj);
    }

    await googleFetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: updates,
        }),
      }
    );

    invalidateSpreadsheetCache(spreadsheetId);
    return updatedRows;
  });
}

export async function replaceRowsByField(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  matchField: string,
  matchValue: string,
  newObjects: Record<string, unknown>[]
): Promise<void> {
  const schema = WORKSHEET_SCHEMAS.find((s) => s.name === sheetName);
  if (!schema) throw new Error(`Worksheet ${sheetName} tidak ditemukan.`);

  await withSheetLock(spreadsheetId, async () => {
    const res = await googleFetch<{ values?: string[][] }>(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1:AZ2000`)}`,
      accessToken
    );

    const rows = res.values ?? [];
    const headers = rows[0]?.length ? rows[0] : schema.headers;
    const matchIdx = headers.indexOf(matchField);

    const preservedRows: string[][] = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.every((c) => !String(c ?? '').trim())) continue;
      if (matchIdx !== -1 && (row[matchIdx] ?? '').trim() === matchValue.trim()) {
        continue;
      }
      preservedRows.push(headers.map((_, colIdx) => String(row[colIdx] ?? '')));
    }

    const appendedRows = newObjects.map((obj) => headers.map((h) => sanitizeCellValue(obj[h])));
    const allValues = [headers, ...preservedRows, ...appendedRows];

    await googleFetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1:AZ2000`)}:clear`,
      accessToken,
      { method: 'POST' }
    );

    await googleFetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1`)}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: allValues }),
      }
    );

    invalidateSpreadsheetCache(spreadsheetId);
  });
}

export function generateNextId(prefix: string, existingIds: string[]): string {
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  for (const id of existingIds) {
    const m = regex.exec(id.trim());
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  return `${prefix}-${String(next).padStart(4, '0')}`;
}

export async function writeAuditLog(
  accessToken: string,
  spreadsheetId: string,
  params: {
    actorUserId: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    unitId?: string;
    summary: string;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  const schema = WORKSHEET_SCHEMAS.find((s) => s.name === 'AUDIT_LOGS')!;
  const logId = `LOG-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
  const row: AuditLogRecord = {
    log_id: logId,
    timestamp: new Date().toISOString(),
    actor_user_id: params.actorUserId,
    actor_email: params.actorEmail,
    actor_role: params.actorRole,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId,
    unit_id: params.unitId ?? '',
    summary: params.summary,
    details_json: JSON.stringify(params.details ?? {}),
  };

  await appendSheetRows(accessToken, spreadsheetId, 'AUDIT_LOGS', schema.headers, [
    row as unknown as Record<string, unknown>,
  ]);
}

export async function initializeDatabaseAndDrive(
  accessToken: string,
  actorEmail: string,
  actorName: string,
  existingSpreadsheetId?: string | null
): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  driveRootFolderId: string;
  createdSheets: string[];
  seededSheets: string[];
}> {
  const { rootFolderId, folderMap } = await ensureDriveStructure(accessToken);

  let spreadsheetId = existingSpreadsheetId?.trim() || '';
  let spreadsheetUrl = '';

  if (!spreadsheetId) {
    const found = await findExistingSpreadsheet(accessToken, GA_MANAGER_EMAIL);
    if (found) {
      spreadsheetId = found.id;
      spreadsheetUrl = found.url;
    }
  }

  if (!spreadsheetId) {
    const created = await googleFetch<SpreadsheetMetadata>(SHEETS_BASE, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        properties: {
          title: SPREADSHEET_TITLE,
          locale: 'en_US',
          timeZone: 'Asia/Jakarta',
        },
        sheets: WORKSHEET_SCHEMAS.map((s) => ({
          properties: {
            title: s.name,
            gridProperties: { frozenRowCount: 1 },
          },
        })),
      }),
    });
    spreadsheetId = created.spreadsheetId;
    spreadsheetUrl = created.spreadsheetUrl;
  }

  return withSheetLock(spreadsheetId, async () => {
    const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
    spreadsheetUrl = meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
    const existingTitles = new Set(meta.sheets.map((s) => s.properties.title));

    const addSheetRequests = WORKSHEET_SCHEMAS.filter((s) => !existingTitles.has(s.name)).map((s) => ({
      addSheet: {
        properties: {
          title: s.name,
          gridProperties: { frozenRowCount: 1 },
        },
      },
    }));

    const createdSheets: string[] = addSheetRequests.map((r) => r.addSheet.properties.title);

    if (addSheetRequests.length > 0) {
      await googleFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ requests: addSheetRequests }),
      });
    }

    const updatedMeta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
    const sheetIdByTitle = new Map(updatedMeta.sheets.map((s) => [s.properties.title, s.properties.sheetId]));

    // Check existing headers/rows across all 17 worksheets in one batchGet
    const allNames = WORKSHEET_SCHEMAS.map((s) => s.name);
    const currentData = await batchGetSheets(accessToken, spreadsheetId, allNames);

    // Ensure row 1 headers exist and append any newly introduced Phase 2 columns safely
    const rawRanges = allNames.map((n) => `ranges=${encodeURIComponent(`'${n}'!A1:AZ2`)}`).join('&');
    const rawRes = await googleFetch<{ valueRanges?: Array<{ values?: string[][] }> }>(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${rawRanges}`,
      accessToken
    );

    const headerUpdates: Array<{ range: string; values: string[][] }> = [];
    const formatRequests: Array<Record<string, unknown>> = [];
    const actualHeaderMap = new Map<string, string[]>();

    WORKSHEET_SCHEMAS.forEach((schema, idx) => {
      const existingRows = rawRes.valueRanges?.[idx]?.values ?? [];
      const currentRow1 = (existingRows[0] ?? []).map((c) => String(c ?? '').trim()).filter(Boolean);

      if (currentRow1.length === 0) {
        headerUpdates.push({
          range: `'${schema.name}'!A1`,
          values: [schema.headers],
        });
        actualHeaderMap.set(schema.name, schema.headers);
      } else {
        const existingSet = new Set(currentRow1);
        const missing = schema.headers.filter((h) => !existingSet.has(h));
        const mergedHeaders = [...currentRow1, ...missing];
        if (missing.length > 0) {
          headerUpdates.push({
            range: `'${schema.name}'!A1`,
            values: [mergedHeaders],
          });
        }
        actualHeaderMap.set(schema.name, mergedHeaders);
      }

      const sid = sheetIdByTitle.get(schema.name);
      const finalLen = actualHeaderMap.get(schema.name)?.length || schema.headers.length;
      if (sid !== undefined && (existingRows.length === 0 || createdSheets.includes(schema.name))) {
        formatRequests.push({
          repeatCell: {
            range: {
              sheetId: sid,
              startRowIndex: 0,
              endRowIndex: 1,
              startColumnIndex: 0,
              endColumnIndex: finalLen,
            },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.078, green: 0.325, blue: 0.176 },
                textFormat: {
                  foregroundColor: { red: 1, green: 1, blue: 1 },
                  bold: true,
                },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        });
      }
    });

    if (headerUpdates.length > 0) {
      await googleFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: headerUpdates,
        }),
      });
    }

    if (formatRequests.length > 0) {
      await googleFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ requests: formatRequests }),
      });
    }

    // Seed initial data ONLY for empty worksheets (non-destructive)
    const now = new Date().toISOString();
    const seededSheets: string[] = [];
    const seedPayloads: Array<{ sheet: string; rows: Record<string, unknown>[] }> = [];

    if ((currentData['ROLES'] ?? []).length === 0) {
      const roles: RoleRecord[] = [
        {
          role_id: 'ROL-0001',
          role_code: 'SUPER_ADMIN',
          role_name: 'Super Admin',
          description: 'Akses penuh sistem, kelola pengguna, unit, jabatan, konfigurasi database, dan audit.',
          permissions_json: JSON.stringify(['*']),
          status: 'Aktif',
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
        {
          role_id: 'ROL-0002',
          role_code: 'GA_MANAGER',
          role_name: 'GA Manager',
          description: 'Monitoring lintas 6 unit, review & approval SOP, pemantauan KPI, evaluasi, dan laporan.',
          permissions_json: JSON.stringify(['dashboard:all', 'units:read', 'sop:approve', 'kpi:read', 'evaluation:write']),
          status: 'Aktif',
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
        {
          role_id: 'ROL-0003',
          role_code: 'UNIT_HEAD',
          role_name: 'Unit Head',
          description: 'Mengelola data unit sendiri, job description, proses bisnis, SOP, KPI, verifikasi staff, dan evaluasi.',
          permissions_json: JSON.stringify(['unit:manage_own', 'worklog:verify', 'sop:manage_own', 'kpi:manage_own']),
          status: 'Aktif',
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
        {
          role_id: 'ROL-0004',
          role_code: 'STAFF',
          role_name: 'Staff',
          description: 'Melihat job description & SOP unit, mengisi work logs, checklist pekerjaan, dan unggah evidence.',
          permissions_json: JSON.stringify(['unit:read_own', 'worklog:write_own', 'evidence:upload']),
          status: 'Aktif',
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
      ];
      seedPayloads.push({ sheet: 'ROLES', rows: roles as unknown as Record<string, unknown>[] });
    }

    if ((currentData['UNITS'] ?? []).length === 0) {
      const unitDefinitions: Array<{
        unit_id: string;
        unit_code: string;
        unit_name: string;
        folderKey: string;
        head_user_id: string;
        description: string;
      }> = [
        {
          unit_id: 'UNT-0001',
          unit_code: 'SEC',
          unit_name: 'Security',
          folderKey: 'SECURITY',
          head_user_id: 'USR-0003',
          description: 'Pengamanan area sekolah, kontrol akses tamu, patroli berkala, dan kesiapsiagaan darurat.',
        },
        {
          unit_id: 'UNT-0002',
          unit_code: 'RES',
          unit_name: 'Resources',
          folderKey: 'RESOURCES',
          head_user_id: 'USR-0004',
          description: 'Pengelolaan sarana prasarana, inventaris aset, pemeliharaan gedung, dan logistik kebersihan.',
        },
        {
          unit_id: 'UNT-0003',
          unit_code: 'DRV',
          unit_name: 'Driver & Transportation',
          folderKey: 'DRIVER_TRANSPORTATION',
          head_user_id: 'USR-0005',
          description: 'Operasional kendaraan dinas sekolah, penjadwalan driver, perawatan armada, dan BBM.',
        },
        {
          unit_id: 'UNT-0004',
          unit_code: 'IT',
          unit_name: 'Information Technology',
          folderKey: 'IT',
          head_user_id: 'USR-0006',
          description: 'Infrastruktur jaringan, perangkat pembelajaran, helpdesk TIK, dan keamanan data sekolah.',
        },
        {
          unit_id: 'UNT-0005',
          unit_code: 'KLM',
          unit_name: 'Kantin & Lazmart',
          folderKey: 'KANTIN_LAZMART',
          head_user_id: 'USR-0007',
          description: 'Layanan konsumsi sehat siswa/guru, pengawasan higienitas kantin, dan operasional Lazmart.',
        },
        {
          unit_id: 'UNT-0006',
          unit_code: 'AJS',
          unit_name: 'Antar Jemput Sekolah',
          folderKey: 'ANTAR_JEMPUT',
          head_user_id: 'USR-0008',
          description: 'Koordinasi rute antar jemput siswa, absensi naik-turun armada, dan komunikasi orang tua.',
        },
      ];

      const units: UnitRecord[] = unitDefinitions.map((u, idx) => ({
        unit_id: u.unit_id,
        unit_code: u.unit_code,
        unit_name: u.unit_name,
        head_user_id: u.head_user_id,
        drive_folder_id: folderMap[u.folderKey] || '',
        description: u.description,
        hierarchy_order: String(idx + 1),
        status: 'Aktif',
        created_at: now,
        created_by: actorEmail,
        updated_at: now,
        updated_by: actorEmail,
      }));
      seedPayloads.push({ sheet: 'UNITS', rows: units as unknown as Record<string, unknown>[] });
    }

    if ((currentData['POSITIONS'] ?? []).length === 0) {
      const positions: PositionRecord[] = [
        { position_id: 'POS-0014', unit_id: 'UNT-0002', position_code: 'DIR', position_name: 'Direktur', level: 'Direktur', reports_to_position_id: '', hierarchy_order: '1', purpose: 'Menetapkan arah strategis, tata kelola institusi, dan pengawasan manajemen puncak Sekolah Lazuardi.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0015', unit_id: 'UNT-0002', position_code: 'DGM', position_name: 'Deputy General Manager', level: 'Deputy General Manager', reports_to_position_id: 'POS-0014', hierarchy_order: '2', purpose: 'Mengkoordinasikan operasional lintas departemen dan membawahi langsung GA Manager.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0001', unit_id: 'UNT-0002', position_code: 'GA-MGR', position_name: 'GA Manager', level: 'Manager', reports_to_position_id: 'POS-0015', hierarchy_order: '3', purpose: 'Memimpin dan mengawasi seluruh operasi 6 unit General Affairs Sekolah Lazuardi.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0002', unit_id: 'UNT-0001', position_code: 'SEC-HEAD', position_name: 'Kepala Unit Security', level: 'Unit Head', reports_to_position_id: 'POS-0001', hierarchy_order: '1', purpose: 'Memastikan keamanan, ketertiban, dan kesiapsiagaan area sekolah 24 jam.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0003', unit_id: 'UNT-0001', position_code: 'SEC-STF', position_name: 'Petugas Security Shift', level: 'Staff', reports_to_position_id: 'POS-0002', hierarchy_order: '2', purpose: 'Melaksanakan patroli berkala, kontrol akses tamu, dan penjagaan gerbang.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0004', unit_id: 'UNT-0002', position_code: 'RES-HEAD', position_name: 'Kepala Unit Resources', level: 'Unit Head', reports_to_position_id: 'POS-0001', hierarchy_order: '1', purpose: 'Mengelola sarana prasarana, logistik, inventaris, dan pemeliharaan gedung.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0005', unit_id: 'UNT-0002', position_code: 'RES-STF', position_name: 'Teknisi Sarana & Aset', level: 'Staff', reports_to_position_id: 'POS-0004', hierarchy_order: '2', purpose: 'Melakukan pemeliharaan preventif, perbaikan ringan, dan pencatatan inventaris.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0006', unit_id: 'UNT-0003', position_code: 'DRV-HEAD', position_name: 'Koordinator Driver & Transport', level: 'Unit Head', reports_to_position_id: 'POS-0001', hierarchy_order: '1', purpose: 'Mengatur jadwal perjalanan dinas, kelaikan armada, dan koordinasi driver.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0007', unit_id: 'UNT-0003', position_code: 'DRV-STF', position_name: 'Driver Operasional', level: 'Staff', reports_to_position_id: 'POS-0006', hierarchy_order: '2', purpose: 'Mengemudikan kendaraan operasional sekolah secara aman dan tepat waktu.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0008', unit_id: 'UNT-0004', position_code: 'IT-HEAD', position_name: 'Kepala Unit IT', level: 'Unit Head', reports_to_position_id: 'POS-0001', hierarchy_order: '1', purpose: 'Menjaga ketersediaan infrastruktur jaringan, sistem, dan layanan TIK sekolah.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0009', unit_id: 'UNT-0004', position_code: 'IT-STF', position_name: 'IT Support Sekolah', level: 'Staff', reports_to_position_id: 'POS-0008', hierarchy_order: '2', purpose: 'Menangani tiket gangguan perangkat kelas, jaringan, dan dukungan guru.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0010', unit_id: 'UNT-0005', position_code: 'KLM-HEAD', position_name: 'Kepala Unit Kantin & Lazmart', level: 'Unit Head', reports_to_position_id: 'POS-0001', hierarchy_order: '1', purpose: 'Mengawasi layanan pangan sehat kantin, kebersihan dapur, dan operasional Lazmart.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0011', unit_id: 'UNT-0005', position_code: 'KLM-STF', position_name: 'Staf Operasional Lazmart', level: 'Staff', reports_to_position_id: 'POS-0010', hierarchy_order: '2', purpose: 'Melayani transaksi Lazmart, kontrol stok harian, dan inspeksi higienitas.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0012', unit_id: 'UNT-0006', position_code: 'AJS-HEAD', position_name: 'Koordinator Antar Jemput', level: 'Unit Head', reports_to_position_id: 'POS-0001', hierarchy_order: '1', purpose: 'Mengelola rute shuttle siswa, jadwal penjemputan, dan keselamatan penumpang.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { position_id: 'POS-0013', unit_id: 'UNT-0006', position_code: 'AJS-STF', position_name: 'Pendamping Rute Antar Jemput', level: 'Staff', reports_to_position_id: 'POS-0012', hierarchy_order: '2', purpose: 'Mencatat absensi naik-turun siswa dan mendampingi keselamatan selama perjalanan.', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
      ];
      seedPayloads.push({ sheet: 'POSITIONS', rows: positions as unknown as Record<string, unknown>[] });
    }

    if ((currentData['USERS'] ?? []).length === 0) {
      const users: UserRecord[] = [
        {
          user_id: 'USR-0001',
          email: actorEmail,
          full_name: actorName || 'Administrator Lazuardi',
          role_id: 'ROL-0001',
          role_code: 'SUPER_ADMIN',
          unit_id: 'UNT-0004',
          position_id: 'POS-0008',
          phone: '08110000001',
          status: 'Aktif',
          last_login: now,
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
        { user_id: 'USR-0002', email: 'ga.manager@lazuardi.sch.id', full_name: 'Hendra Wijaya', role_id: 'ROL-0002', role_code: 'GA_MANAGER', unit_id: 'UNT-0002', position_id: 'POS-0001', phone: '08110000002', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0003', email: 'head.security@lazuardi.sch.id', full_name: 'Bambang Sutrisno', role_id: 'ROL-0003', role_code: 'UNIT_HEAD', unit_id: 'UNT-0001', position_id: 'POS-0002', phone: '08110000003', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0004', email: 'head.resources@lazuardi.sch.id', full_name: 'Rina Kusuma', role_id: 'ROL-0003', role_code: 'UNIT_HEAD', unit_id: 'UNT-0002', position_id: 'POS-0004', phone: '08110000004', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0005', email: 'head.driver@lazuardi.sch.id', full_name: 'Dedi Setiawan', role_id: 'ROL-0003', role_code: 'UNIT_HEAD', unit_id: 'UNT-0003', position_id: 'POS-0006', phone: '08110000005', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0006', email: 'head.it@lazuardi.sch.id', full_name: 'Fajar Pratama', role_id: 'ROL-0003', role_code: 'UNIT_HEAD', unit_id: 'UNT-0004', position_id: 'POS-0008', phone: '08110000006', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0007', email: 'head.kantin@lazuardi.sch.id', full_name: 'Siti Aminah', role_id: 'ROL-0003', role_code: 'UNIT_HEAD', unit_id: 'UNT-0005', position_id: 'POS-0010', phone: '08110000007', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0008', email: 'head.antarjemput@lazuardi.sch.id', full_name: 'Agus Santoso', role_id: 'ROL-0003', role_code: 'UNIT_HEAD', unit_id: 'UNT-0006', position_id: 'POS-0012', phone: '08110000008', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0009', email: 'staff.security@lazuardi.sch.id', full_name: 'Wahyu Hidayat', role_id: 'ROL-0004', role_code: 'STAFF', unit_id: 'UNT-0001', position_id: 'POS-0003', phone: '08110000009', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0010', email: 'staff.resources@lazuardi.sch.id', full_name: 'Taufik Rahman', role_id: 'ROL-0004', role_code: 'STAFF', unit_id: 'UNT-0002', position_id: 'POS-0005', phone: '08110000010', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0011', email: 'staff.driver@lazuardi.sch.id', full_name: 'Mulyono', role_id: 'ROL-0004', role_code: 'STAFF', unit_id: 'UNT-0003', position_id: 'POS-0007', phone: '08110000011', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0012', email: 'staff.it@lazuardi.sch.id', full_name: 'Nadia Putri', role_id: 'ROL-0004', role_code: 'STAFF', unit_id: 'UNT-0004', position_id: 'POS-0009', phone: '08110000012', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0013', email: 'staff.kantin@lazuardi.sch.id', full_name: 'Dewi Lestari', role_id: 'ROL-0004', role_code: 'STAFF', unit_id: 'UNT-0005', position_id: 'POS-0011', phone: '08110000013', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { user_id: 'USR-0014', email: 'staff.antarjemput@lazuardi.sch.id', full_name: 'Rizky Maulana', role_id: 'ROL-0004', role_code: 'STAFF', unit_id: 'UNT-0006', position_id: 'POS-0013', phone: '08110000014', status: 'Aktif', last_login: '', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
      ];
      seedPayloads.push({ sheet: 'USERS', rows: users as unknown as Record<string, unknown>[] });
    }

    if ((currentData['JOB_DESCRIPTIONS'] ?? []).length === 0) {
      const jds: JobDescriptionRecord[] = [
        {
          jd_id: 'JD-0001',
          position_id: 'POS-0002',
          unit_id: 'UNT-0001',
          title: 'Job Description Kepala Unit Security',
          purpose: 'Menjamin keamanan, ketertiban, dan pengendalian risiko akses di seluruh lingkungan Sekolah Lazuardi.',
          responsibilities: 'Mengawasi operasional shift pengamanan, mengevaluasi laporan patroli, dan memimpin koordinasi tanggap darurat.',
          activities: 'Inspeksi pos jaga pagi, verifikasi buku tamu, briefing shift, audit rekaman CCTV.',
          authority: 'Mengatur jadwal shift security dan memberikan izin masuk tamu khusus sesuai prosedur.',
          coordination: 'GA Manager, seluruh Kepala Unit, Pimpinan Sekolah, dan aparat kewilayahan.',
          outputs: 'Laporan Keamanan Harian, Jadwal Shift Bulanan, Berita Acara Insiden.',
          routine_duties: 'Briefing tim security pagi & pengecekan log akses tamu harian.',
          periodic_duties: 'Evaluasi kepatuhan patroli mingguan dan simulasi tanggap darurat semesteran.',
          incidental_duties: 'Penanganan keadaan darurat, pengamanan acara besar sekolah, dan investigasi awal insiden.',
          decision_limits: 'Persetujuan pergantian shift internal; penutupan akses darurat dilaporkan ke GA Manager.',
          coordination_authority: 'Berkoordinasi langsung dengan koordinator acara sekolah dan pihak keamanan eksternal.',
          superior_relation: 'GA Manager (POS-0001)',
          subordinate_relation: 'Petugas Security Shift (POS-0003)',
          internal_relation: 'Resources, Driver, Antar Jemput, Kepala Sekolah, Guru Piket',
          external_relation: 'Tamu sekolah, orang tua siswa, Polsek/Damkar setempat',
          quality_standards: 'Zero Security Incident, 100% kelengkapan registrasi tamu, respons darurat <= 3 menit.',
          work_frequency: 'Daily',
          version: '1.0',
          approved_by: 'USR-0002',
          approved_at: now,
          history_json: JSON.stringify([{ version: '1.0', date: now, actor: actorEmail, note: 'Dokumen standar awal' }]),
          status: 'Approved',
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
        {
          jd_id: 'JD-0002',
          position_id: 'POS-0004',
          unit_id: 'UNT-0002',
          title: 'Job Description Kepala Unit Resources',
          purpose: 'Mengelola ketersediaan sarana prasarana, logistik, seragam, dan pemeliharaan gedung sekolah secara efisien.',
          responsibilities: 'Merencanakan pemeliharaan preventif, mengontrol stok logistik & seragam, serta memantau SLA perbaikan.',
          activities: 'Inspeksi fasilitas kelas, review tiket perbaikan sarana, audit inventaris aset.',
          authority: 'Menyetujui pengeluaran stok logistik rutin dan penugasan teknisi perbaikan.',
          coordination: 'GA Manager, Security, IT, vendor pemeliharaan gedung.',
          outputs: 'Laporan Pemeliharaan Sarana, Kartu Inventaris Aset, Rekap Stok Seragam.',
          routine_duties: 'Monitoring tiket perbaikan harian dan pemeriksaan kesiapan ruang kelas.',
          periodic_duties: 'Stock opname inventaris bulanan dan perawatan berkala AC/kelistrikan.',
          incidental_duties: 'Penataan logistik kegiatan sekolah dan perbaikan darurat fasilitas.',
          decision_limits: 'Pengadaan suku cadang rutin sesuai pagu operasional unit.',
          coordination_authority: 'Mengkoordinasikan teknisi dan vendor pemeliharaan fasilitas.',
          superior_relation: 'GA Manager (POS-0001)',
          subordinate_relation: 'Teknisi Sarana & Aset (POS-0005)',
          internal_relation: 'Seluruh unit akademik, IT, Kantin & Lazmart',
          external_relation: 'Vendor AC, kontraktor bangunan, pemasok seragam & ATK',
          quality_standards: 'SLA perbaikan ringan <= 24 jam, akurasi stok aset >= 98%.',
          work_frequency: 'Daily',
          version: '1.0',
          approved_by: 'USR-0002',
          approved_at: now,
          history_json: JSON.stringify([{ version: '1.0', date: now, actor: actorEmail, note: 'Dokumen standar awal' }]),
          status: 'Approved',
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
        {
          jd_id: 'JD-0004',
          position_id: 'POS-0008',
          unit_id: 'UNT-0004',
          title: 'Job Description Kepala Unit Information Technology',
          purpose: 'Menjamin keandalan infrastruktur jaringan, perangkat pembelajaran, dan layanan helpdesk TIK sekolah.',
          responsibilities: 'Mengelola jaringan Wi-Fi kampus, mengawasi penyelesaian tiket helpdesk, dan menjaga keamanan data.',
          activities: 'Monitoring uptime server/router, review SLA tiket IT Support, manajemen lisensi sistem.',
          authority: 'Mengatur kebijakan akses jaringan kampus dan alokasi perangkat TIK.',
          coordination: 'GA Manager, Tim Akademik, vendor ISP & sistem informasi.',
          outputs: 'Laporan Uptime Jaringan, Rekap SLA Helpdesk, Audit Aset Perangkat IT.',
          routine_duties: 'Pemeriksaan konektivitas pagi dan eskalasi tiket gangguan KBM.',
          periodic_duties: 'Backup konfigurasi jaringan mingguan dan pemeliharaan lab komputer bulanan.',
          incidental_duties: 'Dukungan teknis ujian berbasis komputer dan acara live streaming sekolah.',
          decision_limits: 'Konfigurasi teknis jaringan dan penggantian perangkat cadangan di unit.',
          coordination_authority: 'Mengatur prioritas penanganan insiden tim IT Support.',
          superior_relation: 'GA Manager (POS-0001)',
          subordinate_relation: 'IT Support Sekolah (POS-0009)',
          internal_relation: 'Guru, Tata Usaha, Resources, Antar Jemput',
          external_relation: 'Penyedia layanan internet (ISP) dan vendor perangkat TIK',
          quality_standards: 'Uptime Wi-Fi >= 99%, respons tiket KBM <= 15 menit.',
          work_frequency: 'Daily',
          version: '1.0',
          approved_by: 'USR-0002',
          approved_at: now,
          history_json: JSON.stringify([{ version: '1.0', date: now, actor: actorEmail, note: 'Dokumen standar awal' }]),
          status: 'Approved',
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
      ];
      seedPayloads.push({ sheet: 'JOB_DESCRIPTIONS', rows: jds as unknown as Record<string, unknown>[] });
    }

    if ((currentData['EMPLOYEE_ASSIGNMENTS'] ?? []).length === 0) {
      const assignments: EmployeeAssignmentRecord[] = [
        { assignment_id: 'ASG-0001', user_id: 'USR-0002', position_id: 'POS-0001', unit_id: 'UNT-0002', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Penempatan GA Manager', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0002', user_id: 'USR-0003', position_id: 'POS-0002', unit_id: 'UNT-0001', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Kepala Unit Security', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0003', user_id: 'USR-0004', position_id: 'POS-0004', unit_id: 'UNT-0002', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Kepala Unit Resources', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0004', user_id: 'USR-0005', position_id: 'POS-0006', unit_id: 'UNT-0003', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Koordinator Driver & Transport', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0005', user_id: 'USR-0006', position_id: 'POS-0008', unit_id: 'UNT-0004', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Kepala Unit IT', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0006', user_id: 'USR-0007', position_id: 'POS-0010', unit_id: 'UNT-0005', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Kepala Unit Kantin & Lazmart', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0007', user_id: 'USR-0008', position_id: 'POS-0012', unit_id: 'UNT-0006', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Koordinator Antar Jemput', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0008', user_id: 'USR-0009', position_id: 'POS-0003', unit_id: 'UNT-0001', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Petugas Security Shift', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0009', user_id: 'USR-0010', position_id: 'POS-0005', unit_id: 'UNT-0002', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Teknisi Sarana & Aset', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0010', user_id: 'USR-0011', position_id: 'POS-0007', unit_id: 'UNT-0003', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Driver Operasional', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0011', user_id: 'USR-0012', position_id: 'POS-0009', unit_id: 'UNT-0004', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'IT Support Sekolah', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0012', user_id: 'USR-0013', position_id: 'POS-0011', unit_id: 'UNT-0005', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Staf Operasional Lazmart', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { assignment_id: 'ASG-0013', user_id: 'USR-0014', position_id: 'POS-0013', unit_id: 'UNT-0006', assignment_type: 'Utama', is_primary: 'true', start_date: '2026-07-01', end_date: '', notes: 'Pendamping Rute Antar Jemput', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
      ];
      seedPayloads.push({ sheet: 'EMPLOYEE_ASSIGNMENTS', rows: assignments as unknown as Record<string, unknown>[] });
    }

    if ((currentData['PROCESS_STEPS'] ?? []).length === 0) {
      const steps: ProcessStepRecord[] = [
        { step_id: 'STP-0001', process_id: 'BP-0001', step_order: '1', node_type: 'START', label: 'Tamu Tiba di Gerbang Sekolah', description: 'Tamu atau kendaraan berhenti di pos gerbang utama.', role_responsible: 'Petugas Security Shift', input: 'Kehadiran tamu', output: 'Identifikasi awal', tools: 'Interkom & Pos Jaga', duration: '1 menit', decision: '', next_step_id: 'STP-0002', risk_control: 'Gerbang utama selalu terjaga', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { step_id: 'STP-0002', process_id: 'BP-0001', step_order: '2', node_type: 'ACTIVITY', label: 'Verifikasi Identitas & Tujuan', description: 'Mencatat identitas tamu, menukar kartu identitas dengan kartu tamu.', role_responsible: 'Petugas Security Shift', input: 'KTP / SIM Tamu', output: 'Catatan Buku Tamu & Visitor Card', tools: 'Buku Tamu Digital', duration: '3 menit', decision: '', next_step_id: 'STP-0003', risk_control: 'Wajib verifikasi janji temu', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { step_id: 'STP-0003', process_id: 'BP-0001', step_order: '3', node_type: 'DECISION', label: 'Apakah Janji Temu Terkonfirmasi?', description: 'Konfirmasi via telepon internal kepada staf/guru tujuan.', role_responsible: 'Petugas Security Shift', input: 'Nama pihak tujuan', output: 'Persetujuan masuk', tools: 'Telepon Internal', duration: '2 menit', decision: 'Ya -> Izinkan masuk; Tidak -> Tahan di lobi tunggu', next_step_id: 'STP-0004', risk_control: 'Cegah akses tidak sah ke area siswa', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { step_id: 'STP-0004', process_id: 'BP-0001', step_order: '4', node_type: 'END', label: 'Rekam Kepulangan & Pengembalian Kartu', description: 'Mencatat jam keluar tamu dan mengembalikan kartu identitas.', role_responsible: 'Petugas Security Shift', input: 'Visitor Card', output: 'Log kunjungan selesai', tools: 'Buku Tamu Digital', duration: '1 menit', decision: '', next_step_id: '', risk_control: 'Rekonsiliasi kartu tamu akhir shift', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
      ];
      seedPayloads.push({ sheet: 'PROCESS_STEPS', rows: steps as unknown as Record<string, unknown>[] });
    }

    if ((currentData['PROCESS_FLOWCHARTS'] ?? []).length === 0) {
      const flowNodes = [
        { id: 'n-1', type: 'flowNode', position: { x: 80, y: 120 }, data: { kind: 'START', label: 'Tamu Tiba di Gerbang', description: 'Tamu berhenti di pos jaga utama.', pic: 'Petugas Security Shift' } },
        { id: 'n-2', type: 'flowNode', position: { x: 310, y: 120 }, data: { kind: 'ACTIVITY', label: 'Catat & Tukar Kartu Tamu', description: 'Verifikasi KTP dan berikan Visitor Pass.', pic: 'Petugas Security Shift' } },
        { id: 'n-3', type: 'flowNode', position: { x: 560, y: 110 }, data: { kind: 'DECISION', label: 'Janji Terkonfirmasi?', description: 'Hubungi staf/guru penerima tamu.', pic: 'Petugas Security Shift' } },
        { id: 'n-4', type: 'flowNode', position: { x: 820, y: 120 }, data: { kind: 'END', label: 'Selesai & Log Keluar', description: 'Tamu keluar dan kartu dikembalikan.', pic: 'Petugas Security Shift' } },
      ];
      const flowEdges = [
        { id: 'e-1-2', source: 'n-1', target: 'n-2', animated: false },
        { id: 'e-2-3', source: 'n-2', target: 'n-3', animated: false },
        { id: 'e-3-4', source: 'n-3', target: 'n-4', label: 'Ya', animated: false },
      ];
      const flowcharts: ProcessFlowchartRecord[] = [
        {
          flowchart_id: 'FLW-0001',
          process_id: 'BP-0001',
          unit_id: 'UNT-0001',
          nodes_json: JSON.stringify(flowNodes),
          edges_json: JSON.stringify(flowEdges),
          viewport_json: JSON.stringify({ x: 0, y: 0, zoom: 1 }),
          version: '1.0',
          status: 'Aktif',
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
      ];
      seedPayloads.push({ sheet: 'PROCESS_FLOWCHARTS', rows: flowcharts as unknown as Record<string, unknown>[] });
    }

    if ((currentData['PROCESS_STAKEHOLDERS'] ?? []).length === 0) {
      const stakeholders: ProcessStakeholderRecord[] = [
        { stakeholder_id: 'STK-0001', process_id: 'BP-0001', unit_id: 'UNT-0001', stakeholder_name: 'Kepala Sekolah & Guru Piket', stakeholder_role: 'Penerima Konfirmasi Tamu', interaction_type: 'Internal', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { stakeholder_id: 'STK-0002', process_id: 'BP-0001', unit_id: 'UNT-0001', stakeholder_name: 'Orang Tua & Tamu Eksternal', stakeholder_role: 'Pengunjung Sekolah', interaction_type: 'Eksternal', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
      ];
      seedPayloads.push({ sheet: 'PROCESS_STAKEHOLDERS', rows: stakeholders as unknown as Record<string, unknown>[] });
    }

    // Seed baseline operational data for the 6 units so Phase 1/2 Dashboard displays real Google Sheets data
    if ((currentData['BUSINESS_PROCESSES'] ?? []).length === 0) {
      const bps: BusinessProcessRecord[] = [
        { process_id: 'BP-0001', process_code: 'BP-SEC-01', process_name: 'Kontrol Akses Tamu & Patroli Kampus', unit_id: 'UNT-0001', owner_user_id: 'USR-0003', position_id: 'POS-0002', jd_id: 'JD-0001', category: 'Core Operational Process', objective: 'Menjamin keamanan lingkungan sekolah 24 jam', scope: 'Gerbang utama, area kelas, parkir', input: 'Buku tamu, jadwal shift', output: 'Laporan patroli harian', frequency: 'Daily', stakeholders: 'Kepala Sekolah, Guru Piket, Tamu', tools_resources: 'Buku Tamu Digital, HT, CCTV', risk: 'Akses tidak sah', performance_indicator: 'Ketepatan Patroli Shift Security (KPI-0001)', status: 'Active', version: '1.0', approved_by: 'USR-0002', approved_at: now, history_json: '[]', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { process_id: 'BP-0002', process_code: 'BP-RES-01', process_name: 'Pemeliharaan Preventif Sarana Kelas', unit_id: 'UNT-0002', owner_user_id: 'USR-0004', position_id: 'POS-0004', jd_id: 'JD-0002', category: 'Core Operational Process', objective: 'Menjaga kelayakan fasilitas belajar mengajar', scope: 'Seluruh ruang kelas & fasilitas umum', input: 'Jadwal inspeksi mingguan', output: 'Checklist perawatan & tiket perbaikan', frequency: 'Weekly', stakeholders: 'Wali Kelas, Teknisi, Vendor AC', tools_resources: 'Checklist Inspeksi, Perkakas Teknisi', risk: 'Kerusakan AC/listrik menghambat KBM', performance_indicator: 'SLA Perbaikan <= 24 Jam (KPI-0002)', status: 'Active', version: '1.0', approved_by: 'USR-0002', approved_at: now, history_json: '[]', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { process_id: 'BP-0003', process_code: 'BP-DRV-01', process_name: 'Inspeksi Pra-Jalan & Penjadwalan Armada', unit_id: 'UNT-0003', owner_user_id: 'USR-0005', position_id: 'POS-0006', jd_id: '', category: 'Core Operational Process', objective: 'Memastikan kendaraan dinas siap dan aman beroperasi', scope: 'Semua kendaraan operasional', input: 'Permintaan perjalanan dinas', output: 'Log perjalanan & inspeksi kendaraan', frequency: 'Daily', stakeholders: 'Driver, Pimpinan Sekolah, Bengkel', tools_resources: 'Form Pra-Jalan, Jadwal Armada', risk: 'Keterlambatan & gangguan teknis armada', performance_indicator: 'Kesiapan Armada (KPI-0003)', status: 'Active', version: '1.0', approved_by: 'USR-0002', approved_at: now, history_json: '[]', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { process_id: 'BP-0004', process_code: 'BP-IT-01', process_name: 'Penanganan Tiket Helpdesk & Jaringan', unit_id: 'UNT-0004', owner_user_id: 'USR-0006', position_id: 'POS-0008', jd_id: 'JD-0004', category: 'Supporting Process', objective: 'Menjamin uptime Wi-Fi dan perangkat ajar >= 99%', scope: 'Jaringan kampus, proyektor, perangkat guru', input: 'Tiket gangguan TIK', output: 'Resolusi tiket & laporan SLA', frequency: 'Daily', stakeholders: 'Guru, Staf TU, ISP', tools_resources: 'Helpdesk Tracker, Router Monitor', risk: 'Gangguan jaringan saat ujian/KBM', performance_indicator: 'Uptime Jaringan >= 99% (KPI-0004)', status: 'Active', version: '1.0', approved_by: 'USR-0002', approved_at: now, history_json: '[]', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { process_id: 'BP-0005', process_code: 'BP-KLM-01', process_name: 'Inspeksi Higienitas Kantin & Stok Lazmart', unit_id: 'UNT-0005', owner_user_id: 'USR-0007', position_id: 'POS-0010', jd_id: '', category: 'Monitoring & Evaluation Process', objective: 'Menjamin keamanan pangan dan ketersediaan barang', scope: 'Area dapur kantin & rak Lazmart', input: 'Checklist sanitasi & stok harian', output: 'Laporan inspeksi & penjualan harian', frequency: 'Daily', stakeholders: 'Petugas Kantin, Supplier, Siswa', tools_resources: 'Checklist Sanitasi, POS Lazmart', risk: 'Kontaminasi makanan / stok kosong', performance_indicator: 'Skor Higienitas Kantin (KPI-0005)', status: 'Active', version: '1.0', approved_by: 'USR-0002', approved_at: now, history_json: '[]', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        { process_id: 'BP-0006', process_code: 'BP-AJS-01', process_name: 'Monitoring Rute & Absensi Antar Jemput', unit_id: 'UNT-0006', owner_user_id: 'USR-0008', position_id: 'POS-0012', jd_id: '', category: 'Core Operational Process', objective: 'Memastikan siswa tiba dan pulang tepat waktu dengan aman', scope: 'Seluruh rute shuttle siswa', input: 'Daftar penumpang siswa per rute', output: 'Rekap kehadiran naik-turun siswa', frequency: 'Daily', stakeholders: 'Orang Tua, Pendamping, Driver Shuttle', tools_resources: 'Absensi Shuttle, Grup Koordinasi', risk: 'Siswa tertinggal atau salah turun', performance_indicator: 'Ketepatan Penjemputan (KPI-0006)', status: 'Active', version: '1.0', approved_by: 'USR-0002', approved_at: now, history_json: '[]', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
      ];
      seedPayloads.push({ sheet: 'BUSINESS_PROCESSES', rows: bps as unknown as Record<string, unknown>[] });
    }

    if ((currentData['DOCUMENT_SETTINGS'] ?? []).length === 0) {
      const settings: DocumentSettingRecord[] = [
        {
          setting_id: 'SET-0001',
          setting_key: 'SOP_NUMBER_PREFIX',
          setting_value: 'SOP-LAZ-GA',
          description: 'Prefix penomoran dokumen SOP (contoh: SOP-LAZ-GA-SEC-001)',
          updated_at: now,
          updated_by: actorEmail,
        },
        {
          setting_id: 'SET-0002',
          setting_key: 'IK_NUMBER_PREFIX',
          setting_value: 'IK-LAZ-GA',
          description: 'Prefix penomoran Instruksi Kerja (contoh: IK-LAZ-GA-SEC-001)',
          updated_at: now,
          updated_by: actorEmail,
        },
        {
          setting_id: 'SET-0003',
          setting_key: 'DOC_NUMBER_PREFIX',
          setting_value: 'DOC-LAZ-GA',
          description: 'Prefix penomoran Document Center (contoh: DOC-LAZ-GA-RES-001)',
          updated_at: now,
          updated_by: actorEmail,
        },
        {
          setting_id: 'SET-0004',
          setting_key: 'ACTIVE_DOCUMENT_CATEGORIES',
          setting_value: JSON.stringify([...DOCUMENT_CATEGORIES]),
          description: 'Daftar kategori dokumen resmi di Document Center.',
          updated_at: now,
          updated_by: actorEmail,
        },
        {
          setting_id: 'SET-0005',
          setting_key: 'REVIEW_REMINDER_DAYS',
          setting_value: '30',
          description: 'Ambang batas hari pengingat dokumen mendekati jadwal review.',
          updated_at: now,
          updated_by: actorEmail,
        },
      ];
      seedPayloads.push({ sheet: 'DOCUMENT_SETTINGS', rows: settings as unknown as Record<string, unknown>[] });
    }

    if ((currentData['SOP_DOCUMENTS'] ?? []).length === 0) {
      const todayIso = now.slice(0, 10);
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);
      const reviewIso = nextYear.toISOString().slice(0, 10);
      const sampleSops: SopDocumentRecord[] = [
        {
          sop_id: 'SOP-0001',
          sop_code: 'SOP-LAZ-GA-SEC-001',
          document_number: 'SOP-LAZ-GA-SEC-001',
          process_id: 'BP-0001',
          unit_id: 'UNT-0001',
          position_id: 'POS-0002',
          jd_id: 'JD-0001',
          title: 'Contoh Draft SOP: Kontrol Akses Tamu & Kendaraan Sekolah',
          purpose: 'Contoh struktur SOP untuk menstandarkan pemeriksaan tamu, identifikasi, dan pencatatan keluar-masuk area Sekolah Lazuardi.',
          scope: 'Gerbang utama, pos satpam, dan area tamu sekolah (contoh awal berstatus Draft).',
          definitions: 'Tamu: setiap pihak eksternal non-siswa dan non-pegawai aktif yang memasuki area kampus.',
          references: 'Kebijakan Keamanan Kampus Sekolah Lazuardi & BP-SEC-01.',
          responsible_parties: 'Kepala Unit Security & Petugas Security Shift.',
          tools_documents: 'Buku Tamu Digital, Kartu Visitor Pass, Interkom, CCTV Gerbang.',
          procedure_summary: '1. Sambut & hentikan tamu di pos gerbang; 2. Verifikasi KTP/identitas; 3. Konfirmasi ke pihak tujuan; 4. Tukar identitas dengan Visitor Pass; 5. Rekam jam keluar.',
          service_time_standard: 'Maksimal 3 menit per tamu pada kondisi normal.',
          success_indicators: '100% tamu tercatat dan mengenakan Visitor Pass selama berada di area sekolah.',
          risk_control: 'Cegah akses tidak sah dengan verifikasi telepon internal sebelum pintu gerbang dibuka.',
          version: '1.0',
          created_date: todayIso,
          effective_date: '',
          review_date: reviewIso,
          drive_file_id: '',
          drive_url: '',
          status: 'Draft',
          reviewed_by: '',
          reviewed_at: '',
          approved_by: '',
          approved_at: '',
          published_by: '',
          published_at: '',
          review_notes: 'Contoh struktur SOP awal (Draft). Silakan sesuaikan dan ajukan review resmi.',
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
      ];
      seedPayloads.push({ sheet: 'SOP_DOCUMENTS', rows: sampleSops as unknown as Record<string, unknown>[] });

      if ((currentData['SOP_STEPS'] ?? []).length === 0) {
        const sampleSteps: SopStepRecord[] = [
          { step_id: 'SSTP-0001', sop_id: 'SOP-0001', step_number: '1', activity: 'Penerimaan & Sapaan di Pos Gerbang', responsible_role: 'Petugas Security Shift', description: 'Menyambut tamu dengan ramah dan menanyakan keperluan kunjungan.', document_used: 'Panduan Layanan Pos Jaga', output: 'Identifikasi tujuan tamu', time_standard: '30 detik', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
          { step_id: 'SSTP-0002', sop_id: 'SOP-0001', step_number: '2', activity: 'Verifikasi Identitas & Konfirmasi', responsible_role: 'Petugas Security Shift', description: 'Memeriksa KTP/SIM dan mengonfirmasi janji temu via telepon internal.', document_used: 'Buku Tamu Digital', output: 'Konfirmasi izin masuk', time_standard: '90 detik', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
          { step_id: 'SSTP-0003', sop_id: 'SOP-0001', step_number: '3', activity: 'Penukaran Kartu Tamu & Catat Keluar', responsible_role: 'Petugas Security Shift', description: 'Menyerahkan Visitor Pass dan mencatat jam keluar saat kartu identitas dikembalikan.', document_used: 'Visitor Pass & Log Keluar', output: 'Catatan kunjungan lengkap', time_standard: '60 detik', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        ];
        seedPayloads.push({ sheet: 'SOP_STEPS', rows: sampleSteps as unknown as Record<string, unknown>[] });
      }
    }

    if ((currentData['WORK_INSTRUCTIONS'] ?? []).length === 0) {
      const todayIso = now.slice(0, 10);
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);
      const reviewIso = nextYear.toISOString().slice(0, 10);
      const sampleWis: WorkInstructionRecord[] = [
        {
          wi_id: 'IK-0001',
          ik_number: 'IK-LAZ-GA-SEC-001',
          sop_id: 'SOP-0001',
          process_id: 'BP-0001',
          unit_id: 'UNT-0001',
          position_id: 'POS-0003',
          responsible_role: 'Petugas Security Shift',
          title: 'Contoh Draft IK: Registrasi Visitor Pass & Pengecekan Kendaraan Tamu',
          purpose: 'Memberikan panduan teknis langkah demi langkah bagi petugas gerbang dalam registrasi visitor pass.',
          scope: 'Pos Utama Gerbang Sekolah Lazuardi.',
          tools_materials: 'Perangkat Buku Tamu, Kartu Visitor Pass bernomor, Mirror Check kendaraan.',
          safety_warnings: 'Pastikan mesin kendaraan dalam posisi netral/rem tangan aktif saat pemeriksaan bagasi.',
          expected_result: 'Identitas tamu terdokumentasi akurat dan kendaraan terverifikasi aman.',
          reference: 'SOP-LAZ-GA-SEC-001',
          steps_summary: '1. Arahkan kendaraan ke jalur pemeriksaan; 2. Input data tamu; 3. Serahkan Visitor Pass bernomor.',
          version: '1.0',
          effective_date: todayIso,
          review_date: reviewIso,
          drive_file_id: '',
          drive_url: '',
          status: 'Draft',
          reviewed_by: '',
          reviewed_at: '',
          approved_by: '',
          approved_at: '',
          published_by: '',
          published_at: '',
          review_notes: 'Contoh struktur Instruksi Kerja awal (Draft).',
          created_at: now,
          created_by: actorEmail,
          updated_at: now,
          updated_by: actorEmail,
        },
      ];
      seedPayloads.push({ sheet: 'WORK_INSTRUCTIONS', rows: sampleWis as unknown as Record<string, unknown>[] });

      if ((currentData['WORK_INSTRUCTION_STEPS'] ?? []).length === 0) {
        const sampleWiSteps: WorkInstructionStepRecord[] = [
          { step_id: 'IKS-0001', wi_id: 'IK-0001', step_number: '1', title: 'Pengarahan Kendaraan Tamu', instruction: 'Berikan isyarat tangan kepada pengemudi agar berhenti di titik periksa pos depan.', warning_note: 'Pastikan petugas mengenakan rompi reflektif saat pagi/sore.', standard_time: '30 detik', image_drive_file_id: '', image_drive_url: '', expected_output: 'Kendaraan berhenti aman', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
          { step_id: 'IKS-0002', wi_id: 'IK-0001', step_number: '2', title: 'Input Registrasi & Tukar Kartu', instruction: 'Catat nama, instansi, tujuan, dan nomor Visitor Pass lalu simpan kartu identitas di laci terkunci.', warning_note: 'Jangan pernah mengambil foto dokumen pribadi ke ponsel pribadi.', standard_time: '90 detik', image_drive_file_id: '', image_drive_url: '', expected_output: 'Visitor Pass aktif dipakai tamu', status: 'Aktif', created_at: now, created_by: actorEmail, updated_at: now, updated_by: actorEmail },
        ];
        seedPayloads.push({ sheet: 'WORK_INSTRUCTION_STEPS', rows: sampleWiSteps as unknown as Record<string, unknown>[] });
      }
    }

    if ((currentData['CHECKLIST_TEMPLATES'] ?? []).length === 0) {
      const sampleTpl: ChecklistTemplateRecord[] = [
        {
          template_id: 'CHK-0001',
          title: 'Contoh Template Checklist: Patroli & Kontrol Akses Harian Security',
          unit_id: 'UNT-0001',
          sop_id: 'SOP-0001',
          frequency: 'Harian',
          assigned_user_id: 'USR-0009',
          scheduled_info: 'Setiap awal & akhir shift (07:00 & 17:00)',
          description: 'Contoh template checklist operasional yang terhubung dengan SOP-LAZ-GA-SEC-001.',
          is_active: 'true',
          created_by: actorEmail,
          created_at: now,
          updated_at: now,
        },
      ];
      seedPayloads.push({
        sheet: 'CHECKLIST_TEMPLATES',
        rows: sampleTpl as unknown as Record<string, unknown>[],
      });

      if ((currentData['CHECKLIST_ITEMS'] ?? []).length === 0) {
        const sampleChkItems: ChecklistItemRecord[] = [
          {
            item_id: 'CHKI-0001',
            template_id: 'CHK-0001',
            item_name: 'Kesiapan Pos Gerbang & Buku Tamu Digital',
            description: 'Pastikan perangkat buku tamu, kartu Visitor Pass, dan interkom aktif.',
            expected_standard: 'Semua perangkat menyala, nomor kartu lengkap 1-20.',
            answer_type: 'Sesuai',
            is_required: 'true',
            sequence_number: '1',
            created_at: now,
            updated_at: now,
          },
          {
            item_id: 'CHKI-0002',
            template_id: 'CHK-0001',
            item_name: 'Kondisi CCTV & Lampu Penerangan Perimeter',
            description: 'Periksa monitor CCTV gerbang utama dan area parkir.',
            expected_standard: 'Seluruh kamera menampilkan gambar jelas tanpa gangguan.',
            answer_type: 'Sesuai',
            is_required: 'true',
            sequence_number: '2',
            created_at: now,
            updated_at: now,
          },
          {
            item_id: 'CHKI-0003',
            template_id: 'CHK-0001',
            item_name: 'Jumlah Kartu Visitor Pass Tersedia',
            description: 'Hitung sisa kartu Visitor Pass aktif di laci pos utama.',
            expected_standard: 'Minimal 15 kartu tersedia saat awal shift.',
            answer_type: 'Angka atau Kuantitas',
            is_required: 'true',
            sequence_number: '3',
            created_at: now,
            updated_at: now,
          },
        ];
        seedPayloads.push({
          sheet: 'CHECKLIST_ITEMS',
          rows: sampleChkItems as unknown as Record<string, unknown>[],
        });
      }
    }

    if ((currentData['KPI_SCORING_CONFIG'] ?? []).length === 0) {
      seedPayloads.push({
        sheet: 'KPI_SCORING_CONFIG',
        rows: buildDefaultScoringConfigs(now, actorEmail) as unknown as Record<string, unknown>[],
      });
    }

    if ((currentData['KPI_INDICATORS'] ?? []).length === 0) {
      const defaultCatalog = buildDefaultKpiCatalogAndTemplates(now, actorEmail);
      seedPayloads.push({
        sheet: 'KPI_INDICATORS',
        rows: defaultCatalog.indicators as unknown as Record<string, unknown>[],
      });
      if ((currentData['KPI_TEMPLATES'] ?? []).length === 0) {
        seedPayloads.push({
          sheet: 'KPI_TEMPLATES',
          rows: defaultCatalog.templates as unknown as Record<string, unknown>[],
        });
      }
    }

    const seedValueData: Array<{ range: string; values: string[][] }> = [];

    for (const payload of seedPayloads) {
      const headers = actualHeaderMap.get(payload.sheet);
      if (!headers) continue;
      seededSheets.push(payload.sheet);
      seedValueData.push({
        range: `'${payload.sheet}'!A2`,
        values: payload.rows.map((obj) => headers.map((h) => sanitizeCellValue(obj[h]))),
      });
    }

    if (seedValueData.length > 0) {
      await googleFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: seedValueData,
        }),
      });
    }

    invalidateSpreadsheetCache(spreadsheetId);

    await writeAuditLog(accessToken, spreadsheetId, {
      actorUserId: 'USR-0001',
      actorEmail,
      actorRole: 'SUPER_ADMIN',
      action: 'INIT_DATABASE',
      entityType: 'SYSTEM',
      entityId: spreadsheetId,
      summary: `Inisialisasi database ${WORKSHEET_SCHEMAS.length} worksheet dan ${DRIVE_SUBFOLDERS.length} folder Drive beserta subfolder selesai`,
      details: { createdSheets, seededSheets, rootFolderId },
    });

    return {
      spreadsheetId,
      spreadsheetUrl,
      driveRootFolderId: rootFolderId,
      createdSheets,
      seededSheets,
    };
  });
}

const migratedSpreadsheets = new Set<string>();
const SCHEMA_MIGRATION_VERSION = 'v8_org_hierarchy_order';

export function buildDefaultScoringConfigs(now: string, actorEmail: string): KpiScoringConfigRecord[] {
  return [
    { config_id: 'KSC-0001', category_name: 'Excellent', minimum_score: '90', maximum_score: '100', description: 'Pencapaian melampaui standar dengan eksekusi sangat konsisten.', color_token: 'emerald', is_active: 'true', created_by: actorEmail, updated_at: now },
    { config_id: 'KSC-0002', category_name: 'Very Good', minimum_score: '80', maximum_score: '89.99', description: 'Pencapaian kuat di atas target standar operasional.', color_token: 'green', is_active: 'true', created_by: actorEmail, updated_at: now },
    { config_id: 'KSC-0003', category_name: 'Good', minimum_score: '70', maximum_score: '79.99', description: 'Pencapaian memenuhi standar minimal layanan Lazuardi.', color_token: 'amber', is_active: 'true', created_by: actorEmail, updated_at: now },
    { config_id: 'KSC-0004', category_name: 'Needs Improvement', minimum_score: '60', maximum_score: '69.99', description: 'Perlu pendampingan dan tindak lanjut perbaikan proses.', color_token: 'orange', is_active: 'true', created_by: actorEmail, updated_at: now },
    { config_id: 'KSC-0005', category_name: 'Poor', minimum_score: '0', maximum_score: '59.99', description: 'Di bawah standar operasional dan memerlukan intervensi segera.', color_token: 'red', is_active: 'true', created_by: actorEmail, updated_at: now },
  ];
}

export function buildDefaultKpiCatalogAndTemplates(
  now: string,
  actorEmail: string
): { indicators: KpiIndicatorRecord[]; templates: KpiTemplateRecord[] } {
  const specs: Array<{
    kpi_id: string;
    kpi_code: string;
    unit_id: string;
    position_id: string;
    jd_id: string;
    process_id: string;
    sop_id: string;
    indicator_name: string;
    kpi_description: string;
    category: string;
    measurement_unit: string;
    measurement_type: string;
    direction: string;
    formula: string;
    data_source: string;
    target_value: string;
    weight_pct: string;
    zero_actual_policy: string;
    template_name: string;
  }> = [
    // SECURITY
    { kpi_id: 'KPI-0001', kpi_code: 'KPI-SEC-001', unit_id: 'UNT-0001', position_id: 'POS-0003', jd_id: 'JD-0001', process_id: 'BP-0001', sop_id: 'SOP-0001', indicator_name: 'Kepatuhan pelaksanaan patroli', kpi_description: 'Persentase pelaksanaan patroli shift sesuai jadwal dan titik kontrol kampus.', category: 'Compliance Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Patroli Terlaksana & Terverifikasi / Patroli Terjadwal) × 100%', data_source: 'Work Assignments', target_value: '100', weight_pct: '25', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Security' },
    { kpi_id: 'KPI-0002', kpi_code: 'KPI-SEC-002', unit_id: 'UNT-0001', position_id: 'POS-0003', jd_id: 'JD-0001', process_id: 'BP-0001', sop_id: 'SOP-0001', indicator_name: 'Ketepatan pencatatan tamu', kpi_description: 'Persentase tamu yang tercatat lengkap dengan verifikasi identitas dan Visitor Pass.', category: 'Operational Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Log Tamu Lengkap / Total Kunjungan Tamu) × 100%', data_source: 'Work Logs', target_value: '100', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Security' },
    { kpi_id: 'KPI-0003', kpi_code: 'KPI-SEC-003', unit_id: 'UNT-0001', position_id: 'POS-0002', jd_id: 'JD-0001', process_id: 'BP-0001', sop_id: 'SOP-0001', indicator_name: 'Kecepatan penanganan kejadian', kpi_description: 'Rata-rata waktu respons awal terhadap laporan/insiden keamanan (menit).', category: 'Service Performance', measurement_unit: 'Menit', measurement_type: 'Duration', direction: 'Lower is Better', formula: 'Target Menit / Aktual Rata-rata Menit Respons × 100%', data_source: 'Work Orders', target_value: '5', weight_pct: '20', zero_actual_policy: 'allow_100', template_name: 'Template Rekomendasi Security' },
    { kpi_id: 'KPI-0004', kpi_code: 'KPI-SEC-004', unit_id: 'UNT-0001', position_id: 'POS-0003', jd_id: 'JD-0001', process_id: 'BP-0001', sop_id: 'SOP-0001', indicator_name: 'Kepatuhan checklist keamanan', kpi_description: 'Rata-rata skor kepatuhan checklist pengamanan pos dan perimeter terverifikasi.', category: 'Compliance Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: 'Rata-rata compliance_percentage Checklist Submissions terverifikasi', data_source: 'Checklist Submissions', target_value: '95', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Security' },
    { kpi_id: 'KPI-0005', kpi_code: 'KPI-SEC-005', unit_id: 'UNT-0001', position_id: 'POS-0002', jd_id: 'JD-0001', process_id: 'BP-0001', sop_id: 'SOP-0001', indicator_name: 'Kualitas layanan keamanan', kpi_description: 'Penilaian kualitas layanan dan keramahan pos keamanan (skala 1–5).', category: 'Service Performance', measurement_unit: 'Skor (1-5)', measurement_type: 'Rating', direction: 'Higher is Better', formula: '(Skor Rating Aktual / Target Skala 5) × 100%', data_source: 'Manual Input', target_value: '4.5', weight_pct: '15', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Security' },

    // RESOURCES
    { kpi_id: 'KPI-0006', kpi_code: 'KPI-RES-001', unit_id: 'UNT-0002', position_id: 'POS-0005', jd_id: 'JD-0002', process_id: 'BP-0002', sop_id: '', indicator_name: 'Akurasi stok barang', kpi_description: 'Persentase kesesuaian stok fisik terhadap catatan inventaris Resources.', category: 'Operational Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Item Sesuai Stock Opname / Total Item Diperiksa) × 100%', data_source: 'Checklist Submissions', target_value: '98', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Resources' },
    { kpi_id: 'KPI-0007', kpi_code: 'KPI-RES-002', unit_id: 'UNT-0002', position_id: 'POS-0005', jd_id: 'JD-0002', process_id: 'BP-0002', sop_id: '', indicator_name: 'Ketepatan pemenuhan permintaan', kpi_description: 'Persentase permintaan logistik, seragam, dan perbaikan sarana selesai tepat SLA.', category: 'Service Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Work Order Selesai & Terverifikasi / Total Work Order) × 100%', data_source: 'Work Orders', target_value: '95', weight_pct: '25', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Resources' },
    { kpi_id: 'KPI-0008', kpi_code: 'KPI-RES-003', unit_id: 'UNT-0002', position_id: 'POS-0004', jd_id: 'JD-0002', process_id: 'BP-0002', sop_id: '', indicator_name: 'Ketertiban administrasi barang', kpi_description: 'Kelengkapan berita acara serah terima dan log aset terverifikasi.', category: 'Compliance Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Penugasan Terverifikasi / Total Penugasan) × 100%', data_source: 'Work Verifications', target_value: '100', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Resources' },
    { kpi_id: 'KPI-0009', kpi_code: 'KPI-RES-004', unit_id: 'UNT-0002', position_id: 'POS-0005', jd_id: 'JD-0002', process_id: 'BP-0002', sop_id: '', indicator_name: 'Akurasi pencatatan pengeluaran', kpi_description: 'Persentase pencatatan log pemakaian material dan pengeluaran operasional yang valid.', category: 'Operational Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Log Terverifikasi / Total Log Pengeluaran) × 100%', data_source: 'Work Logs', target_value: '98', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Resources' },
    { kpi_id: 'KPI-0010', kpi_code: 'KPI-RES-005', unit_id: 'UNT-0002', position_id: 'POS-0004', jd_id: 'JD-0002', process_id: 'BP-0002', sop_id: '', indicator_name: 'Kualitas layanan Resources Room', kpi_description: 'Tingkat kepuasan guru dan unit terhadap dukungan logistik & fasilitas (skala 1–5).', category: 'Service Performance', measurement_unit: 'Skor (1-5)', measurement_type: 'Rating', direction: 'Higher is Better', formula: '(Rating Aktual / Target Rating) × 100%', data_source: 'Manual Input', target_value: '4.5', weight_pct: '15', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Resources' },

    // DRIVER & TRANSPORTATION
    { kpi_id: 'KPI-0011', kpi_code: 'KPI-DRV-001', unit_id: 'UNT-0003', position_id: 'POS-0006', jd_id: '', process_id: 'BP-0003', sop_id: '', indicator_name: 'Kesiapan kendaraan', kpi_description: 'Persentase armada operasional dalam kondisi layak pakai harian.', category: 'Operational Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Armada Layak / Total Armada Terjadwal) × 100%', data_source: 'Checklist Submissions', target_value: '100', weight_pct: '25', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Driver & Transportation' },
    { kpi_id: 'KPI-0012', kpi_code: 'KPI-DRV-002', unit_id: 'UNT-0003', position_id: 'POS-0007', jd_id: '', process_id: 'BP-0003', sop_id: '', indicator_name: 'Ketepatan pelaksanaan perjalanan', kpi_description: 'Persentase penugasan perjalanan dinas yang diselesaikan tepat waktu.', category: 'Service Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Perjalanan Selesai Terverifikasi / Total Penugasan) × 100%', data_source: 'Work Assignments', target_value: '95', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Driver & Transportation' },
    { kpi_id: 'KPI-0013', kpi_code: 'KPI-DRV-003', unit_id: 'UNT-0003', position_id: 'POS-0007', jd_id: '', process_id: 'BP-0003', sop_id: '', indicator_name: 'Kepatuhan checklist kendaraan', kpi_description: 'Kepatuhan pengisian checklist pra-jalan kendaraan sebelum berangkat.', category: 'Compliance Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: 'Rata-rata kepatuhan Checklist Submissions kendaraan', data_source: 'Checklist Submissions', target_value: '100', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Driver & Transportation' },
    { kpi_id: 'KPI-0014', kpi_code: 'KPI-DRV-004', unit_id: 'UNT-0003', position_id: 'POS-0007', jd_id: '', process_id: 'BP-0003', sop_id: '', indicator_name: 'Ketertiban laporan perjalanan', kpi_description: 'Jumlah laporan perjalanan dan BBM yang tercatat lengkap serta terverifikasi.', category: 'Compliance Performance', measurement_unit: 'Laporan', measurement_type: 'Quantity', direction: 'Higher is Better', formula: 'Jumlah Work Logs terverifikasi per periode', data_source: 'Work Logs', target_value: '20', weight_pct: '15', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Driver & Transportation' },
    { kpi_id: 'KPI-0015', kpi_code: 'KPI-DRV-005', unit_id: 'UNT-0003', position_id: 'POS-0006', jd_id: '', process_id: 'BP-0003', sop_id: '', indicator_name: 'Keselamatan operasional', kpi_description: 'Jumlah insiden keselamatan jalan selama periode pengukuran (nol insiden).', category: 'Compliance Performance', measurement_unit: 'Insiden', measurement_type: 'Numeric', direction: 'Lower is Better', formula: '0 insiden = 100%', data_source: 'Manual Input', target_value: '1', weight_pct: '20', zero_actual_policy: 'allow_100', template_name: 'Template Rekomendasi Driver & Transportation' },

    // INFORMATION TECHNOLOGY
    { kpi_id: 'KPI-0016', kpi_code: 'KPI-IT-001', unit_id: 'UNT-0004', position_id: 'POS-0009', jd_id: '', process_id: 'BP-0004', sop_id: '', indicator_name: 'Kecepatan respons tiket', kpi_description: 'Rata-rata waktu penyelesaian tiket helpdesk TIK (jam).', category: 'Service Performance', measurement_unit: 'Jam', measurement_type: 'Duration', direction: 'Lower is Better', formula: '(Target Jam / Aktual Rata-rata Jam) × 100%', data_source: 'Work Orders', target_value: '4', weight_pct: '20', zero_actual_policy: 'allow_100', template_name: 'Template Rekomendasi IT' },
    { kpi_id: 'KPI-0017', kpi_code: 'KPI-IT-002', unit_id: 'UNT-0004', position_id: 'POS-0009', jd_id: '', process_id: 'BP-0004', sop_id: '', indicator_name: 'Persentase penyelesaian tiket', kpi_description: 'Persentase tiket bantuan IT berstatus Verified atau Closed dari total tiket masuk.', category: 'Operational Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Tiket Selesai / Total Tiket) × 100%', data_source: 'Work Orders', target_value: '95', weight_pct: '25', zero_actual_policy: 'na', template_name: 'Template Rekomendasi IT' },
    { kpi_id: 'KPI-0018', kpi_code: 'KPI-IT-003', unit_id: 'UNT-0004', position_id: 'POS-0008', jd_id: '', process_id: 'BP-0004', sop_id: '', indicator_name: 'Ketersediaan layanan jaringan', kpi_description: 'Persentase uptime infrastruktur Wi-Fi dan server sekolah selama jam belajar.', category: 'Operational Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Jam Uptime / Total Jam Operasional) × 100%', data_source: 'Manual Input', target_value: '99', weight_pct: '25', zero_actual_policy: 'na', template_name: 'Template Rekomendasi IT' },
    { kpi_id: 'KPI-0019', kpi_code: 'KPI-IT-004', unit_id: 'UNT-0004', position_id: 'POS-0009', jd_id: '', process_id: 'BP-0004', sop_id: '', indicator_name: 'Kepatuhan preventive maintenance', kpi_description: 'Persentase pelaksanaan maintenance berkala perangkat ajar dan lab.', category: 'Compliance Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Maintenance Terverifikasi / Total Jadwal) × 100%', data_source: 'Work Assignments', target_value: '100', weight_pct: '15', zero_actual_policy: 'na', template_name: 'Template Rekomendasi IT' },
    { kpi_id: 'KPI-0020', kpi_code: 'KPI-IT-005', unit_id: 'UNT-0004', position_id: 'POS-0008', jd_id: '', process_id: 'BP-0004', sop_id: '', indicator_name: 'Kepuasan pengguna layanan IT', kpi_description: 'Skor kepuasan guru dan staf terhadap dukungan IT (skala 1–5).', category: 'Service Performance', measurement_unit: 'Skor (1-5)', measurement_type: 'Rating', direction: 'Higher is Better', formula: '(Rating Aktual / Target Rating) × 100%', data_source: 'Manual Input', target_value: '4.5', weight_pct: '15', zero_actual_policy: 'na', template_name: 'Template Rekomendasi IT' },

    // KANTIN & LAZMART
    { kpi_id: 'KPI-0021', kpi_code: 'KPI-KLM-001', unit_id: 'UNT-0005', position_id: 'POS-0010', jd_id: '', process_id: 'BP-0005', sop_id: '', indicator_name: 'Kepatuhan kebersihan', kpi_description: 'Skor kepatuhan checklist sanitasi dapur, penyajian, dan area kantin.', category: 'Compliance Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: 'Rata-rata compliance_percentage Checklist Kebersihan Kantin', data_source: 'Checklist Submissions', target_value: '95', weight_pct: '25', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Kantin & Lazmart' },
    { kpi_id: 'KPI-0022', kpi_code: 'KPI-KLM-002', unit_id: 'UNT-0005', position_id: 'POS-0011', jd_id: '', process_id: 'BP-0005', sop_id: '', indicator_name: 'Ketersediaan barang', kpi_description: 'Persentase ketersediaan stok barang kebutuhan utama Lazmart tanpa stock-out.', category: 'Operational Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Hari Stok Lengkap / Total Hari Operasional) × 100%', data_source: 'Manual Input', target_value: '95', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Kantin & Lazmart' },
    { kpi_id: 'KPI-0023', kpi_code: 'KPI-KLM-003', unit_id: 'UNT-0005', position_id: 'POS-0011', jd_id: '', process_id: 'BP-0005', sop_id: '', indicator_name: 'Ketertiban pencatatan transaksi', kpi_description: 'Kesesuaian pencatatan transaksi harian Lazmart dengan laporan kas.', category: 'Compliance Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Log Transaksi Terverifikasi / Total Hari) × 100%', data_source: 'Work Logs', target_value: '100', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Kantin & Lazmart' },
    { kpi_id: 'KPI-0024', kpi_code: 'KPI-KLM-004', unit_id: 'UNT-0005', position_id: 'POS-0010', jd_id: '', process_id: 'BP-0005', sop_id: '', indicator_name: 'Ketepatan laporan operasional', kpi_description: 'Persentase laporan operasional dan stok yang diselesaikan tepat waktu.', category: 'Operational Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Penugasan Laporan Selesai / Total Penugasan) × 100%', data_source: 'Work Assignments', target_value: '100', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Kantin & Lazmart' },
    { kpi_id: 'KPI-0025', kpi_code: 'KPI-KLM-005', unit_id: 'UNT-0005', position_id: 'POS-0011', jd_id: '', process_id: 'BP-0005', sop_id: '', indicator_name: 'Kualitas pelayanan', kpi_description: 'Penilaian kualitas layanan pelanggan Kantin & Lazmart (skala 1–5).', category: 'Service Performance', measurement_unit: 'Skor (1-5)', measurement_type: 'Rating', direction: 'Higher is Better', formula: '(Rating Aktual / Target Rating) × 100%', data_source: 'Manual Input', target_value: '4.5', weight_pct: '15', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Kantin & Lazmart' },

    // ANTAR JEMPUT SEKOLAH
    { kpi_id: 'KPI-0026', kpi_code: 'KPI-AJS-001', unit_id: 'UNT-0006', position_id: 'POS-0012', jd_id: '', process_id: 'BP-0006', sop_id: '', indicator_name: 'Ketepatan waktu layanan', kpi_description: 'Persentase kedatangan dan kepulangan armada antar jemput sesuai jadwal rute.', category: 'Service Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Rute Tepat Waktu / Total Perjalanan Rute) × 100%', data_source: 'Work Assignments', target_value: '95', weight_pct: '25', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Antar Jemput' },
    { kpi_id: 'KPI-0027', kpi_code: 'KPI-AJS-002', unit_id: 'UNT-0006', position_id: 'POS-0013', jd_id: '', process_id: 'BP-0006', sop_id: '', indicator_name: 'Kepatuhan prosedur keselamatan', kpi_description: 'Skor kepatuhan checklist keselamatan penumpang dan sabuk pengaman.', category: 'Compliance Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: 'Rata-rata compliance_percentage Checklist Keselamatan Shuttle', data_source: 'Checklist Submissions', target_value: '100', weight_pct: '25', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Antar Jemput' },
    { kpi_id: 'KPI-0028', kpi_code: 'KPI-AJS-003', unit_id: 'UNT-0006', position_id: 'POS-0013', jd_id: '', process_id: 'BP-0006', sop_id: '', indicator_name: 'Kelengkapan laporan perjalanan', kpi_description: 'Kelengkapan absensi naik-turun siswa dan laporan harian pendamping rute.', category: 'Operational Performance', measurement_unit: 'Laporan', measurement_type: 'Quantity', direction: 'Higher is Better', formula: 'Jumlah Work Logs harian terverifikasi per bulan', data_source: 'Work Logs', target_value: '20', weight_pct: '15', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Antar Jemput' },
    { kpi_id: 'KPI-0029', kpi_code: 'KPI-AJS-004', unit_id: 'UNT-0006', position_id: 'POS-0012', jd_id: '', process_id: 'BP-0006', sop_id: '', indicator_name: 'Penanganan keluhan', kpi_description: 'Persentase tiket/keluhan orang tua yang diselesaikan tuntas.', category: 'Improvement Performance', measurement_unit: '%', measurement_type: 'Percentage', direction: 'Higher is Better', formula: '(Keluhan Selesai / Total Keluhan) × 100%', data_source: 'Work Orders', target_value: '100', weight_pct: '15', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Antar Jemput' },
    { kpi_id: 'KPI-0030', kpi_code: 'KPI-AJS-005', unit_id: 'UNT-0006', position_id: 'POS-0012', jd_id: '', process_id: 'BP-0006', sop_id: '', indicator_name: 'Kualitas pelayanan kepada siswa dan orang tua', kpi_description: 'Survei kepuasan siswa dan orang tua terhadap layanan shuttle (skala 1–5).', category: 'Service Performance', measurement_unit: 'Skor (1-5)', measurement_type: 'Rating', direction: 'Higher is Better', formula: '(Rating Aktual / Target Rating) × 100%', data_source: 'Manual Input', target_value: '4.5', weight_pct: '20', zero_actual_policy: 'na', template_name: 'Template Rekomendasi Antar Jemput' },
  ];

  const indicators: KpiIndicatorRecord[] = specs.map((s) => ({
    kpi_id: s.kpi_id,
    kpi_code: s.kpi_code,
    indicator_name: s.indicator_name,
    kpi_description: s.kpi_description,
    definition: s.kpi_description,
    category: s.category,
    measurement_unit: s.measurement_unit,
    unit_measure: s.measurement_unit,
    measurement_type: s.measurement_type,
    formula: s.formula,
    data_source: s.data_source,
    direction: s.direction,
    target_value: s.target_value,
    weight_pct: s.weight_pct,
    frequency: 'Bulanan',
    measurement_method: s.formula,
    unit_id: s.unit_id,
    position_id: s.position_id,
    jd_id: s.jd_id,
    process_id: s.process_id,
    sop_id: s.sop_id,
    pic_user_id: '',
    max_cap_pct: '100',
    rating_scale_max: '5',
    zero_actual_policy: s.zero_actual_policy,
    status: 'Aktif',
    created_at: now,
    created_by: actorEmail,
    updated_at: now,
    updated_by: actorEmail,
  }));

  const templates: KpiTemplateRecord[] = specs.map((s, idx) => ({
    template_id: `KPT-${String(idx + 1).padStart(4, '0')}`,
    template_name: s.template_name,
    unit_id: s.unit_id,
    position_id: s.position_id,
    kpi_id: s.kpi_id,
    default_target: s.target_value,
    default_weight: s.weight_pct,
    measurement_period: 'Bulanan',
    description: `Rekomendasi awal (perlu persetujuan GA Manager): ${s.kpi_description}`,
    is_active: 'true',
    created_by: actorEmail,
    created_at: now,
    updated_at: now,
  }));

  return { indicators, templates };
}

export async function ensurePhase2Migration(
  accessToken: string,
  spreadsheetId: string,
  actorEmail: string
): Promise<void> {
  const cacheTag = `${spreadsheetId}:${SCHEMA_MIGRATION_VERSION}`;
  if (migratedSpreadsheets.has(cacheTag)) return;

  await withSheetLock(spreadsheetId, async () => {
    if (migratedSpreadsheets.has(cacheTag)) return;

    const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
    const existingTitles = new Set(meta.sheets.map((s) => s.properties.title));
    const missingSheets = WORKSHEET_SCHEMAS.filter((s) => !existingTitles.has(s.name));

    if (missingSheets.length > 0) {
      await googleFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          requests: missingSheets.map((s) => ({
            addSheet: {
              properties: { title: s.name, gridProperties: { frozenRowCount: 1 } },
            },
          })),
        }),
      });
    }

    const updatedMeta =
      missingSheets.length > 0 ? await getSpreadsheetMetadata(accessToken, spreadsheetId) : meta;
    const sheetIdByTitle = new Map(
      updatedMeta.sheets.map((s) => [s.properties.title, s.properties.sheetId])
    );

    const targetSheetNames = WORKSHEET_SCHEMAS.map((s) => s.name);
    const rawRanges = targetSheetNames
      .map((n) => `ranges=${encodeURIComponent(`'${n}'!A1:AZ2`)}`)
      .join('&');
    const rawRes = await googleFetch<{ valueRanges?: Array<{ values?: string[][] }> }>(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${rawRanges}`,
      accessToken
    );

    const headerUpdates: Array<{ range: string; values: string[][] }> = [];
    const formatRequests: Array<Record<string, unknown>> = [];
    const resolvedHeadersBySheet = new Map<string, string[]>();
    const hasDataRowsBySheet = new Map<string, boolean>();

    WORKSHEET_SCHEMAS.forEach((schema, idx) => {
      const existingRows = rawRes.valueRanges?.[idx]?.values ?? [];
      const currentRow1 = (existingRows[0] ?? []).map((c) => String(c ?? '').trim()).filter(Boolean);
      const hasRow2 = Boolean(existingRows[1] && existingRows[1].some((c) => String(c ?? '').trim() !== ''));
      hasDataRowsBySheet.set(schema.name, hasRow2);

      if (currentRow1.length === 0) {
        headerUpdates.push({ range: `'${schema.name}'!A1`, values: [schema.headers] });
        resolvedHeadersBySheet.set(schema.name, schema.headers);
        const sid = sheetIdByTitle.get(schema.name);
        if (sid !== undefined) {
          formatRequests.push({
            repeatCell: {
              range: {
                sheetId: sid,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: schema.headers.length,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.078, green: 0.325, blue: 0.176 },
                  textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          });
        }
      } else {
        const existingSet = new Set(currentRow1);
        const missing = schema.headers.filter((h) => !existingSet.has(h));
        const finalHeaders = missing.length > 0 ? [...currentRow1, ...missing] : currentRow1;
        resolvedHeadersBySheet.set(schema.name, finalHeaders);
        if (missing.length > 0) {
          headerUpdates.push({
            range: `'${schema.name}'!A1`,
            values: [finalHeaders],
          });
        }
      }
    });

    if (headerUpdates.length > 0) {
      await googleFetch(
        `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: headerUpdates }),
        }
      );
    }

    if (formatRequests.length > 0) {
      await googleFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ requests: formatRequests }),
      });
    }

    // Safely seed Phase 5 scoring tiers & template catalog when migrating existing spreadsheets
    const now = new Date().toISOString();
    const migrationSeeds: Array<{ range: string; values: string[][] }> = [];
    if (!hasDataRowsBySheet.get('KPI_SCORING_CONFIG')) {
      const headers = resolvedHeadersBySheet.get('KPI_SCORING_CONFIG') ?? [];
      const rows = buildDefaultScoringConfigs(now, actorEmail);
      if (headers.length > 0) {
        migrationSeeds.push({
          range: `'KPI_SCORING_CONFIG'!A2`,
          values: rows.map((r) => headers.map((h) => sanitizeCellValue((r as unknown as Record<string, unknown>)[h]))),
        });
      }
    }
    if (!hasDataRowsBySheet.get('KPI_INDICATORS')) {
      const indHeaders = resolvedHeadersBySheet.get('KPI_INDICATORS') ?? [];
      const tplHeaders = resolvedHeadersBySheet.get('KPI_TEMPLATES') ?? [];
      const { indicators, templates } = buildDefaultKpiCatalogAndTemplates(now, actorEmail);
      if (indHeaders.length > 0) {
        migrationSeeds.push({
          range: `'KPI_INDICATORS'!A2`,
          values: indicators.map((r) => indHeaders.map((h) => sanitizeCellValue((r as unknown as Record<string, unknown>)[h]))),
        });
      }
      if (!hasDataRowsBySheet.get('KPI_TEMPLATES') && tplHeaders.length > 0) {
        migrationSeeds.push({
          range: `'KPI_TEMPLATES'!A2`,
          values: templates.map((r) => tplHeaders.map((h) => sanitizeCellValue((r as unknown as Record<string, unknown>)[h]))),
        });
      }
    }

    if (migrationSeeds.length > 0) {
      await googleFetch(
        `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: migrationSeeds }),
        }
      );
    }

    if (missingSheets.length > 0 || headerUpdates.length > 0 || migrationSeeds.length > 0) {
      invalidateSpreadsheetCache(spreadsheetId);
      await writeAuditLog(accessToken, spreadsheetId, {
        actorUserId: 'SYSTEM',
        actorEmail,
        actorRole: 'SUPER_ADMIN',
        action: 'MIGRATE_PHASE5_SCHEMA',
        entityType: 'SYSTEM',
        entityId: spreadsheetId,
        summary: `Migrasi skema Phase 5 selesai (${missingSheets.length} sheet baru, ${headerUpdates.length} header diperbarui)`,
      }).catch(() => undefined);
    }

    migratedSpreadsheets.add(cacheTag);
  });
}

export const ensureSchemaMigration = ensurePhase2Migration;

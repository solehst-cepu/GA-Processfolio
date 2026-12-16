import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  ExternalLink,
  FolderOpen,
  Link2,
  Lock,
  RefreshCw,
  Shield,
} from 'lucide-react';
import {
  DRIVE_ROOT_FOLDER_NAME,
  DRIVE_SUBFOLDERS,
  GA_MANAGER_EMAIL,
  SPREADSHEET_TITLE,
  UNIT_DRIVE_SUBFOLDERS,
  WORK_EVIDENCE_ROOT_SUBFOLDER,
  WORKSHEET_SCHEMAS,
  type SessionInfo,
} from '../../shared/schema';
import { api, setClientSpreadsheetId } from '../lib/api';
import { ConfirmModal } from './ConfirmModal';

interface DatabaseSetupPanelProps {
  session: SessionInfo;
  onRefreshSession: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  isOnboardingMode?: boolean;
}

export const DatabaseSetupPanel: React.FC<DatabaseSetupPanelProps> = ({
  session,
  onRefreshSession,
  onToast,
  isOnboardingMode = false,
}) => {
  const [connectId, setConnectId] = useState(session.spreadsheetId || '');
  const [loadingInit, setLoadingInit] = useState(false);
  const [loadingConnect, setLoadingConnect] = useState(false);
  const [allowedDomain, setAllowedDomain] = useState(session.allowedDomain || 'lazuardi.sch.id');
  const [allowlistText, setAllowlistText] = useState(session.allowlistEmails.join(', '));
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    type: 'init' | 'policy';
    title: string;
    description: string;
  } | null>(null);

  useEffect(() => {
    setConnectId(session.spreadsheetId || '');
    setAllowedDomain(session.allowedDomain || 'lazuardi.sch.id');
    setAllowlistText(session.allowlistEmails.join(', '));
  }, [session.spreadsheetId, session.allowedDomain, session.allowlistEmails]);

  const handleInitialize = async () => {
    setLoadingInit(true);
    try {
      const res = await api.initializeDatabase(session.spreadsheetId || undefined);
      setClientSpreadsheetId(res.spreadsheetId);
      setConnectId(res.spreadsheetId);
      await onRefreshSession();
      onToast(
        `Database & Drive siap (${res.createdSheets.length} sheet dibuat, ${res.seededSheets.length} sheet diisi data awal).`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menginisialisasi database.', 'error');
    } finally {
      setLoadingInit(false);
      setConfirmAction(null);
    }
  };

  const handleConnectExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCanonicalLocked) {
      onToast(
        `Database utama sudah dikunci ke database GA Manager (${canonicalOwner}).`,
        'error'
      );
      return;
    }

    const cleaned = connectId.trim();
    if (!cleaned) {
      onToast('Masukkan Spreadsheet ID terlebih dahulu.', 'error');
      return;
    }
    // Extract ID if user pasted full Google Sheets URL
    const urlMatch = cleaned.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    const finalId = urlMatch ? urlMatch[1] : cleaned;

    setLoadingConnect(true);
    try {
      const res = await api.connectSpreadsheet(finalId);
      setClientSpreadsheetId(res.spreadsheetId);
      setConnectId(res.spreadsheetId);
      await onRefreshSession();
      onToast(`Terhubung ke spreadsheet "${res.title}" (${res.sheetCount} worksheet).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghubungkan spreadsheet.', 'error');
    } finally {
      setLoadingConnect(false);
    }
  };

  const handleSavePolicy = async () => {
    setSavingPolicy(true);
    try {
      const emails = allowlistText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await api.updateDomainPolicy(allowedDomain, emails);
      await onRefreshSession();
      onToast('Kebijakan domain & allowlist berhasil diperbarui.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui kebijakan.', 'error');
    } finally {
      setSavingPolicy(false);
      setConfirmAction(null);
    }
  };

  const canonicalOwner = session.canonicalDatabaseOwnerEmail || GA_MANAGER_EMAIL;
  const isGaManager = session.email.toLowerCase() === canonicalOwner.toLowerCase();
  const isCanonicalLocked = Boolean(session.isCanonicalDatabaseLocked && session.spreadsheetId);
  const canSyncOrInit = Boolean(
    session.spreadsheetId
      ? session.user?.role_code === 'SUPER_ADMIN' || session.canInitialize || isGaManager
      : isGaManager && session.canInitialize
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isOnboardingMode
                ? 'Inisialisasi Database Google Sheets & Google Drive'
                : 'Konfigurasi Database & Penyimpanan Drive'}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Sistem menggunakan satu spreadsheet utama{' '}
              <span className="font-mono text-xs font-medium text-slate-800">{SPREADSHEET_TITLE}</span>{' '}
              dengan {WORKSHEET_SCHEMAS.length} worksheet serta struktur folder{' '}
              <span className="font-mono text-xs font-medium text-slate-800">{DRIVE_ROOT_FOLDER_NAME}</span>{' '}
              di Google Drive. Inisialisasi bersifat aman dan tidak menghapus data yang sudah ada.
            </p>
          </div>
          {session.spreadsheetUrl && (
            <a
              href={session.spreadsheetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <span>Buka Spreadsheet</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>

        {(isCanonicalLocked || session.spreadsheetId) && (
          <div className="mt-5 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#14532D]" />
            <div>
              <p className="font-semibold text-[#14532D]">
                Database Terkunci ke Database Utama GA Manager ({canonicalOwner})
              </p>
              <p className="mt-0.5 leading-relaxed text-emerald-900">
                Seluruh akun dengan role <span className="font-mono font-semibold">SUPER_ADMIN</span>{' '}
                otomatis terhubung ke database tunggal ini saat login tanpa membuat atau berpindah
                ke database baru.
              </p>
            </div>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-5">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
              <Database className="h-4 w-4 text-[#14532D]" />
              <span>
                {session.spreadsheetId
                  ? '1. Verifikasi & Sinkronkan Database Aktif'
                  : '1. Inisialisasi Database Utama GA Manager'}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {session.spreadsheetId ? (
                <>
                  Memeriksa kelengkapan {WORKSHEET_SCHEMAS.length} worksheet pada spreadsheet utama{' '}
                  <span className="font-mono">{SPREADSHEET_TITLE}</span> milik{' '}
                  <span className="font-mono">{canonicalOwner}</span>, memastikan header terformat
                  rapi, serta menyinkronkan folder unit Drive tanpa membuat spreadsheet baru.
                </>
              ) : (
                <>
                  Pembuatan database baru <span className="font-mono">{SPREADSHEET_TITLE}</span> hanya
                  dilakukan satu kali oleh akun GA Manager (<span className="font-mono">{canonicalOwner}</span>).
                  {!isGaManager && (
                    <>
                      {' '}
                      Jika GA Manager sudah membuat database sebelumnya, hubungkan Spreadsheet ID-nya
                      pada panel di samping atau login terlebih dahulu menggunakan akun GA Manager.
                    </>
                  )}
                </>
              )}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!canSyncOrInit || loadingInit}
                onClick={() =>
                  setConfirmAction({
                    type: 'init',
                    title: session.spreadsheetId
                      ? `Sinkronkan ${WORKSHEET_SCHEMAS.length} Worksheet & Folder Drive?`
                      : 'Buat Database Utama GA Manager & Folder Drive?',
                    description: session.spreadsheetId
                      ? `Sistem akan memeriksa kelengkapan ${WORKSHEET_SCHEMAS.length} worksheet pada database utama (${canonicalOwner}), menambahkan kolom/header yang belum ada, serta menyinkronkan folder Drive tanpa menghapus data eksisting.`
                      : `Sistem akan membuat spreadsheet utama "${SPREADSHEET_TITLE}" dan folder "${DRIVE_ROOT_FOLDER_NAME}" pada Google Drive GA Manager (${canonicalOwner}) serta mengisi data awal.`,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-4 w-4 ${loadingInit ? 'animate-spin' : ''}`} />
                <span>
                  {session.spreadsheetId
                    ? 'Verifikasi & Sinkronkan Database'
                    : 'Inisialisasi Database & Drive Sekarang'}
                </span>
              </button>
            </div>
            {session.spreadsheetId && (
              <p className="mt-3 text-xs text-slate-600">
                ID Aktif:{' '}
                <span className="font-mono text-slate-900 break-all">{session.spreadsheetId}</span>
              </p>
            )}
          </div>

          <form onSubmit={handleConnectExisting} className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                <Link2 className="h-4 w-4 text-[#14532D]" />
                <span>2. Hubungkan ke Database GA Manager</span>
              </div>
              {isCanonicalLocked && (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-[#14532D]">
                  <Lock className="h-3 w-3" />
                  Terkunci
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {isCanonicalLocked
                ? `Koneksi database telah dikunci ke spreadsheet milik ${canonicalOwner}. Pergantian ke spreadsheet lain dinonaktifkan agar seluruh Super Admin selalu memakai database yang sama.`
                : `Tempelkan Spreadsheet ID atau URL lengkap Google Sheets utama yang dibuat oleh GA Manager (${canonicalOwner}).`}
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={connectId}
                onChange={(e) => setConnectId(e.target.value)}
                disabled={isCanonicalLocked}
                placeholder="Tempel Spreadsheet ID atau URL Google Sheets..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14532D] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              />
              <button
                type="submit"
                disabled={loadingConnect || isCanonicalLocked}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isCanonicalLocked ? 'Terkunci' : loadingConnect ? 'Menghubungkan...' : 'Hubungkan'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {session.user?.role_code === 'SUPER_ADMIN' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-[#14532D]" />
            <h3 className="text-base font-bold text-slate-900">Kebijakan Domain & Allowlist Admin</h3>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Hanya akun Google Workspace dari domain yang diizinkan atau email dalam daftar allowlist
            yang diperbolehkan mengakses backend API.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Domain Workspace Utama
              </label>
              <input
                type="text"
                value={allowedDomain}
                onChange={(e) => setAllowedDomain(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#14532D] focus:outline-none"
                placeholder="lazuardi.sch.id"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Email Allowlist Admin (pisahkan dengan koma)
              </label>
              <input
                type="text"
                value={allowlistText}
                onChange={(e) => setAllowlistText(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#14532D] focus:outline-none"
                placeholder="admin@lazuardi.sch.id"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={savingPolicy}
              onClick={() =>
                setConfirmAction({
                  type: 'policy',
                  title: 'Simpan Perubahan Kebijakan Domain?',
                  description: `Domain aktif akan ditetapkan ke @${allowedDomain} dan pengguna di luar domain/allowlist akan ditolak oleh server.`,
                })
              }
              className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Simpan Kebijakan Domain
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
          <h3 className="text-base font-bold text-slate-900">
            Arsitektur {WORKSHEET_SCHEMAS.length} Worksheet Database
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Seluruh worksheet terhubung menggunakan Primary ID dan Foreign ID dengan kolom audit
            otomatis (Phase 1 sampai Phase 4).
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">No</th>
                  <th className="py-2.5 pr-4">Nama Worksheet</th>
                  <th className="py-2.5 pr-4">Fase</th>
                  <th className="py-2.5">Keterangan & Relasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {WORKSHEET_SCHEMAS.map((ws, idx) => (
                  <tr key={ws.name} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-500 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-[#14532D]">
                      {ws.name}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600 whitespace-nowrap">
                      Phase {ws.phase}
                    </td>
                    <td className="py-2.5 text-xs text-slate-600">{ws.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-[#14532D]" />
            <h3 className="text-base font-bold text-slate-900">Struktur Folder Drive</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Folder root <span className="font-mono text-slate-700">{DRIVE_ROOT_FOLDER_NAME}/</span>
          </p>

          <ul className="mt-4 divide-y divide-slate-100">
            {DRIVE_SUBFOLDERS.map((folder) => (
              <li key={folder.key} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <p className="font-mono font-semibold text-slate-800">{folder.folderName}/</p>
                  <p className="text-slate-500">{folder.unitName}</p>
                </div>
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
              </li>
            ))}
          </ul>

          <div className="mt-4 border-t border-slate-200 pt-4">
            <p className="text-xs font-semibold text-slate-800">
              Subfolder Otomatis Tiap Unit:
            </p>
            <ul className="mt-2 space-y-1">
              {UNIT_DRIVE_SUBFOLDERS.map((sub) => (
                <li key={sub} className="font-mono text-[11px] text-slate-600">
                  └─ {sub}/
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs font-semibold text-slate-800">
              Folder Bukti Kerja Privat (Phase 4):
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#14532D]">
              {WORK_EVIDENCE_ROOT_SUBFOLDER}/&lt;UNIT_FOLDER&gt;/
            </p>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmAction !== null}
        title={confirmAction?.title || ''}
        description={confirmAction?.description || ''}
        loading={loadingInit || savingPolicy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction?.type === 'init') {
            void handleInitialize();
          } else if (confirmAction?.type === 'policy') {
            void handleSavePolicy();
          }
        }}
      />
    </div>
  );
};

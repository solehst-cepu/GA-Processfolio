import React from 'react';
import { ArrowLeft, ShieldCheck, Layers, FileSpreadsheet, FolderKanban } from 'lucide-react';
import lazuardiLogo from '../assets/images/lazuardi-logo.png';

interface LoginScreenProps {
  onLogin: () => void;
  onBackHome?: () => void;
  loading: boolean;
  errorMessage: string | null;
}

const GA_UNITS_PREVIEW = [
  'Security',
  'Resources',
  'Driver & Transportation',
  'Information Technology',
  'Kantin & Lazmart',
  'Antar Jemput Sekolah',
];

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLogin,
  onBackHome,
  loading,
  errorMessage,
}) => {
  return (
    <div className="min-h-screen bg-[#F4F6F5] flex flex-col justify-between">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <img
            src={lazuardiLogo}
            alt="Lazuardi Global Compassionate School"
            referrerPolicy="no-referrer"
            className="h-8 w-auto object-contain sm:h-9 shrink-0"
          />
          <div className="flex items-center gap-4 shrink-0">
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali ke Beranda</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-12">
        <div className="grid w-full grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#166534]">
              Plan · Do · Check · Act
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
              Sistem Manajemen Proses General Affairs Terintegrasi
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
              Satu pusat kendali operasional untuk menstandarkan struktur organisasi, Job
              Description, Business Process, SOP, bukti pelaksanaan kerja, KPI, dan tindak lanjut
              perbaikan berkelanjutan di Sekolah Lazuardi.
            </p>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <FileSpreadsheet className="h-5 w-5 text-[#14532D]" />
                <h2 className="mt-3 text-sm font-semibold text-slate-900">20 Worksheet Terstruktur</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Database utama tersimpan langsung di Google Sheets sekolah dengan jejak audit.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <FolderKanban className="h-5 w-5 text-[#14532D]" />
                <h2 className="mt-3 text-sm font-semibold text-slate-900">Arsip Google Drive</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Penyimpanan terpisah otomatis untuk dokumen dan evidence tiap unit kerja.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <ShieldCheck className="h-5 w-5 text-[#14532D]" />
                <h2 className="mt-3 text-sm font-semibold text-slate-900">Akses Berbasis Peran</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Otorisasi Super Admin, GA Manager, Unit Head, dan Staff diverifikasi di server.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <Layers className="h-4 w-4 text-slate-400" />
              <span>6 Unit Terintegrasi:</span>
              <span>{GA_UNITS_PREVIEW.join(' · ')}</span>
            </div>
          </div>

          <div className="flex flex-col justify-center lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-8">
              <h2 className="text-xl font-bold text-slate-900">Masuk ke Ruang Kerja</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Gunakan akun Google Workspace Sekolah Lazuardi (<span className="font-mono text-xs text-slate-800">@lazuardi.sch.id</span>) atau akun admin yang terdaftar.
              </p>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
                >
                  <p className="font-semibold">Akses Tidak Dapat Diproses</p>
                  <p className="mt-1 text-xs leading-relaxed whitespace-pre-line">{errorMessage}</p>
                </div>
              )}

              <div className="mt-6">
                <button
                  type="button"
                  onClick={onLogin}
                  disabled={loading}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-state" />
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {loading ? 'Menghubungkan akun...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>

              <div className="mt-6 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
                Aplikasi meminta izin Google Sheets dan Google Drive untuk membaca serta menyimpan
                data operasional secara langsung ke akun Google Workspace Sekolah Lazuardi.
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4 text-xs text-slate-500">
          <span>Lazuardi GA Processfolio · Integrated GA Management</span>
          <span>Google Sheets & Google Drive Workspace</span>
        </div>
      </footer>
    </div>
  );
};

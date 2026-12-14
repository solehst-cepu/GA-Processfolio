import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import codeGsRaw from '../../apps-script/Code.gs?raw';
import initDatabaseGsRaw from '../../apps-script/InitDatabase.gs?raw';
import initDriveGsRaw from '../../apps-script/InitDrive.gs?raw';
import apiDocsRaw from '../../docs/API_DOCS.md?raw';
import vercelGuideRaw from '../../docs/VERCEL_DEPLOYMENT.md?raw';
import testingChecklistRaw from '../../docs/TESTING_CHECKLIST.md?raw';

interface DeliverableItem {
  id: string;
  title: string;
  filename: string;
  summary: string;
  content: string;
}

const DELIVERABLES: DeliverableItem[] = [
  {
    id: 'code-gs',
    title: 'Google Apps Script Web App API',
    filename: 'Code.gs',
    summary: 'Endpoint API lengkap Phase 1–4 (Organisasi, JD, BP, Flowchart, SOP, IK, Document Center, Work Assignment, Work Order, Work Logs, Checklist, Evidence, Verification, Monitoring) dengan LockService & RBAC.',
    content: codeGsRaw,
  },
  {
    id: 'init-db',
    title: 'Skrip Inisialisasi 34 Worksheet',
    filename: 'InitDatabase.gs',
    summary: 'Membuat spreadsheet LAZUARDI_GA_PROCESSFOLIO_DATABASE dan memigrasi 34 worksheet Phase 1–4 secara non-destruktif.',
    content: initDatabaseGsRaw,
  },
  {
    id: 'init-drive',
    title: 'Skrip Inisialisasi Folder & Subfolder Drive',
    filename: 'InitDrive.gs',
    summary: 'Membuat folder root LAZUARDI_GA_PROCESSFOLIO, 7 folder unit kerja, 5 subfolder dokumen, serta WORK_EVIDENCE/<UNIT>/.',
    content: initDriveGsRaw,
  },
  {
    id: 'api-docs',
    title: 'Dokumentasi API Backend',
    filename: 'API_DOCS.md',
    summary: 'Referensi header autentikasi, pembatasan peran, dan seluruh endpoint Express & GAS (Phase 1–4).',
    content: apiDocsRaw,
  },
  {
    id: 'vercel-guide',
    title: 'Panduan Deployment Vercel & GAS',
    filename: 'VERCEL_DEPLOYMENT.md',
    summary: 'Langkah lengkap publish aplikasi React ke Vercel dan Apps Script Web App.',
    content: vercelGuideRaw,
  },
  {
    id: 'testing-checklist',
    title: 'Checklist Pengujian Phase 1–4',
    filename: 'TESTING_CHECKLIST.md',
    summary: 'Daftar verifikasi keamanan, RBAC, 34 worksheet, Drive WORK_EVIDENCE, SOP, IK, Document Center, Work Assignment, Work Order, Checklist, dan Monitoring.',
    content: testingChecklistRaw,
  },
];

export const DeliverablesView: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>(DELIVERABLES[0].id);
  const [copied, setCopied] = useState(false);

  const active = DELIVERABLES.find((d) => d.id === selectedId) || DELIVERABLES[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(active.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([active.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = active.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-900">
          Paket Deliverable Apps Script & Panduan Deployment
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Salin atau unduh langsung skrip Google Apps Script, inisialisasi 34 worksheet &amp; Drive
          subfolder, dokumentasi API, panduan Vercel, serta checklist pengujian Phase 1–4.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-4">
          {DELIVERABLES.map((item) => {
            const isSelected = item.id === active.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`w-full rounded-xl border p-4 text-left transition-colors ${
                  isSelected
                    ? 'border-[#14532D] bg-emerald-50/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <FileCode2
                    className={`h-4 w-4 shrink-0 ${
                      isSelected ? 'text-[#14532D]' : 'text-slate-400'
                    }`}
                  />
                  <span className="font-mono text-xs font-semibold text-[#14532D]">
                    {item.filename}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">{item.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.summary}</p>
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-xs font-semibold text-[#14532D]">{active.filename}</p>
              <h3 className="text-base font-bold text-slate-900">{active.title}</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Tersalin' : 'Salin Kode'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Unduh File</span>
              </button>
            </div>
          </div>

          <pre className="mt-4 max-h-[540px] overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
            <code>{active.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};

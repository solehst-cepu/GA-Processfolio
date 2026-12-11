import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FolderOpen,
  RefreshCw,
  ShieldCheck,
  Users,
  Workflow,
  Wrench,
} from 'lucide-react';
import {
  PUBLIC_SUMMARY_STORAGE_KEY,
  toPublicPortalSummary,
  type DashboardPayload,
  type SessionInfo,
  type UnitRecord,
} from '../../shared/schema';
import { api } from '../lib/api';

interface DashboardViewProps {
  session: SessionInfo;
  onNavigate: (
    tab:
      | 'dashboard'
      | 'users'
      | 'units'
      | 'setup'
      | 'audit'
      | 'deliverables'
      | 'sops'
      | 'work_instructions'
      | 'document_center'
      | 'document_control'
  ) => void;
}

const ROLE_TITLES: Record<string, string> = {
  SUPER_ADMIN: 'Dashboard Eksekutif & Sistem GA',
  GA_MANAGER: 'Dashboard Monitoring GA Manager',
  UNIT_HEAD: 'Dashboard Operasional Unit Head',
  STAFF: 'Dashboard Kerja Staf GA',
};

function getWorkStatusTone(status: string): string {
  switch (status) {
    case 'Verified':
    case 'Completed':
    case 'Approved':
      return 'text-emerald-700 font-semibold';
    case 'Submitted':
    case 'Under Review':
    case 'In Progress':
      return 'text-amber-700 font-semibold';
    case 'Pending':
    case 'Rejected':
    case 'Not Started':
      return 'text-red-700 font-semibold';
    default:
      return 'text-slate-700 font-medium';
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({ session, onNavigate }) => {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);

  const role = session.user?.role_code || 'STAFF';
  const isCrossUnit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, unitsRes] = await Promise.all([
        api.getDashboard(isCrossUnit && selectedUnitId ? selectedUnitId : undefined),
        api.getUnits(),
      ]);
      setData(dash);
      setUnits(unitsRes.units.filter((u) => u.status !== 'Archived'));
      if (isCrossUnit && !selectedUnitId) {
        try {
          window.localStorage.setItem(
            PUBLIC_SUMMARY_STORAGE_KEY,
            JSON.stringify(toPublicPortalSummary(dash, 'live'))
          );
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data dashboard.');
    } finally {
      setLoading(false);
    }
  }, [isCrossUnit, selectedUnitId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 text-red-700 shrink-0" />
          <div>
            <h3 className="text-base font-semibold text-slate-900">Gagal Memuat Dashboard</h3>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Coba Lagi</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const m = data.metrics;
  const maxTrendValue = Math.max(
    120,
    ...data.monthly_kpi_trend.map((t) => Math.max(t.target, t.actual))
  );

  return (
    <div className="space-y-6">
      {/* Toolbar header */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 [text-wrap:balance]">
            {ROLE_TITLES[role] || 'Dashboard GA Processfolio'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {session.unit ? `${session.unit.unit_name} (${session.unit.unit_code})` : 'Seluruh Unit GA'}
            {' · '}
            {session.position ? session.position.position_name : role}
            {' · '}
            Siklus PDCA Aktif
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isCrossUnit && (
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              aria-label="Filter unit kerja"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#14532D] focus:outline-none"
            >
              <option value="">Semua 6 Unit GA</option>
              {units.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.unit_code} — {u.unit_name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      {isCrossUnit ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Unit & Karyawan</span>
              <Building2 className="h-4 w-4 text-[#14532D]" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {m.total_units} <span className="text-sm font-normal text-slate-500">Unit</span>
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {m.total_employees} personel aktif terdaftar
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Business Process</span>
              <Workflow className="h-4 w-4 text-[#14532D]" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {m.total_processes}
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              Kelengkapan dok {m.doc_completeness_pct}%
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>SOP Aktif & Approval</span>
              <FileCheck2 className="h-4 w-4 text-[#14532D]" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {m.sop_approved_pct}%
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {m.total_active_sops} SOP aktif · {m.pending_approvals} menunggu
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Rata-rata KPI</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
              {m.avg_kpi_pct}%
            </p>
            <p className="mt-1 text-xs text-slate-600">Target standar 100%</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Kendala & PDCA</span>
              <ClipboardCheck className="h-4 w-4 text-amber-700" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {m.overdue_tasks + m.open_improvements}
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {m.overdue_tasks} tugas tertunda · {m.open_improvements} perbaikan
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>{role === 'UNIT_HEAD' ? 'Personel Unit' : 'Unit Kerja'}</span>
              <Users className="h-4 w-4 text-[#14532D]" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {role === 'UNIT_HEAD' ? m.total_employees : session.unit?.unit_code || '-'}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {session.unit?.unit_name || 'Unit General Affairs'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Proses & SOP Unit</span>
              <FileCheck2 className="h-4 w-4 text-[#14532D]" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {m.total_processes} <span className="text-sm font-normal text-slate-500">Proses</span>
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {m.total_active_sops} SOP aktif ({m.sop_approved_pct}% disetujui)
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Capaian KPI Unit</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
              {m.avg_kpi_pct}%
            </p>
            <p className="mt-1 text-xs text-slate-600">Realisasi periode berjalan</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>{role === 'UNIT_HEAD' ? 'Perlu Verifikasi & Open' : 'Status Pekerjaan'}</span>
              <ClipboardCheck className="h-4 w-4 text-amber-700" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {m.overdue_tasks}
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {m.open_improvements} tindak lanjut PDCA aktif
            </p>
          </div>
        </div>
      )}

      {/* Phase 3 Document & SOP Governance Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Tata Kelola SOP, Instruksi Kerja &amp; Document Center
            </h3>
            <p className="text-xs text-slate-500">
              Ringkasan siklus dokumen operasional terintegrasi dari SOP_DOCUMENTS, WORK_INSTRUCTIONS, dan DOCUMENTS
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onNavigate('sops')}
              className="text-[#14532D] hover:underline"
            >
              Buka SOP →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('work_instructions')}
              className="text-[#14532D] hover:underline"
            >
              Instruksi Kerja →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('document_center')}
              className="text-[#14532D] hover:underline"
            >
              Document Center →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('document_control')}
              className="text-[#14532D] hover:underline"
            >
              Document Control →
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          <button
            type="button"
            onClick={() => onNavigate('sops')}
            className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3 text-left transition-colors hover:border-[#14532D]"
          >
            <span className="text-[11px] font-medium text-slate-500">Total SOP</span>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
              {m.total_sops}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sops')}
            className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3 text-left transition-colors hover:border-[#14532D]"
          >
            <span className="text-[11px] font-medium text-slate-500">SOP Published</span>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
              {m.sops_published}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sops')}
            className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3 text-left transition-colors hover:border-[#14532D]"
          >
            <span className="text-[11px] font-medium text-slate-500">SOP Draft</span>
            <p className="mt-1 font-mono text-xl font-bold text-slate-700 tabular-nums">
              {m.sops_draft}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('document_control')}
            className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3 text-left transition-colors hover:border-[#14532D]"
          >
            <span className="text-[11px] font-medium text-slate-500">SOP Menunggu</span>
            <p className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
              {m.sops_pending_approval}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('work_instructions')}
            className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3 text-left transition-colors hover:border-[#14532D]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-500">Instruksi Kerja</span>
              <Wrench className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
              {m.total_work_instructions}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('document_center')}
            className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3 text-left transition-colors hover:border-[#14532D]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-500">Total Dokumen</span>
              <FolderOpen className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
              {m.total_documents}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('document_control')}
            className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3 text-left transition-colors hover:border-[#14532D]"
          >
            <span className="text-[11px] font-medium text-slate-500">Mendekati Review</span>
            <p className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
              {m.docs_due_review}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('document_control')}
            className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3 text-left transition-colors hover:border-[#14532D]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-500">Terlambat Review</span>
              <ShieldCheck className="h-3.5 w-3.5 text-red-500" />
            </div>
            <p
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                m.docs_overdue_review > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {m.docs_overdue_review}
            </p>
          </button>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Tren Pencapaian KPI Bulanan</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Perbandingan realisasi skor KPI terhadap target standar (100%) dari worksheet KPI_REALIZATIONS
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">Batas Max: 120%</span>
          </div>

          {data.monthly_kpi_trend.length === 0 ? (
            <div className="mt-8 rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              Belum ada data realisasi KPI bulanan untuk ditampilkan.
            </div>
          ) : (
            <div className="mt-6">
              <div className="relative h-56 w-full">
                <svg viewBox="0 0 600 200" className="h-full w-full overflow-visible">
                  {[0, 30, 60, 90, 120].map((tick) => {
                    const y = 170 - (tick / maxTrendValue) * 145;
                    return (
                      <g key={tick}>
                        <line
                          x1="44"
                          y1={y}
                          x2="584"
                          y2={y}
                          stroke={tick === 100 ? '#14532D' : '#E2E8F0'}
                          strokeDasharray={tick === 100 ? '4 4' : undefined}
                          strokeWidth="1"
                        />
                        <text
                          x="36"
                          y={y + 4}
                          textAnchor="end"
                          className="fill-slate-400 font-mono text-[10px]"
                        >
                          {tick}%
                        </text>
                      </g>
                    );
                  })}

                  {data.monthly_kpi_trend.map((pt, idx) => {
                    const count = data.monthly_kpi_trend.length;
                    const slotW = 520 / Math.max(1, count);
                    const barW = Math.min(44, slotW * 0.48);
                    const x = 56 + idx * slotW + (slotW - barW) / 2;
                    const barH = (pt.actual / maxTrendValue) * 145;
                    const y = 170 - barH;
                    const isHovered = hoveredMonth === idx;

                    return (
                      <g
                        key={pt.month}
                        onMouseEnter={() => setHoveredMonth(idx)}
                        onMouseLeave={() => setHoveredMonth(null)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={Math.max(2, barH)}
                          rx="4"
                          fill={isHovered ? '#166534' : '#14532D'}
                        />
                        <text
                          x={x + barW / 2}
                          y={y - 6}
                          textAnchor="middle"
                          className="fill-slate-800 font-mono text-[11px] font-semibold"
                        >
                          {pt.actual}%
                        </text>
                        <text
                          x={x + barW / 2}
                          y="190"
                          textAnchor="middle"
                          className="fill-slate-500 font-mono text-[11px]"
                        >
                          {pt.month}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
          <h3 className="text-base font-bold text-slate-900">Status Pelaksanaan Kerja</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Distribusi Work Logs aktif berdasarkan status verifikasi
          </p>

          <div className="mt-5 space-y-3.5">
            {data.work_status_distribution.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada catatan work log.</p>
            ) : (
              data.work_status_distribution.map((item) => {
                const total = data.work_status_distribution.reduce((s, d) => s + d.count, 0) || 1;
                const pct = Math.round((item.count / total) * 100);
                return (
                  <div key={item.status}>
                    <div className="flex items-center justify-between text-xs">
                      <span className={getWorkStatusTone(item.status)}>{item.status}</span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#14532D]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => onNavigate('units')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline"
            >
              <span>Kelola Struktur Unit & Jabatan</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Unit Breakdown Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isCrossUnit ? 'Rekapitulasi 6 Unit General Affairs' : 'Ringkasan Kesiapan Unit'}
            </h3>
            <p className="text-xs text-slate-500">
              Data langsung dari worksheet UNITS, USERS, POSITIONS, BUSINESS_PROCESSES, SOP_DOCUMENTS, WORK_INSTRUCTIONS, DOCUMENTS, dan KPI_REALIZATIONS
            </p>
          </div>
          {isCrossUnit && (
            <button
              type="button"
              onClick={() => onNavigate('users')}
              className="text-xs font-semibold text-[#14532D] hover:underline whitespace-nowrap shrink-0"
            >
              Kelola Pengguna & Role →
            </button>
          )}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 pr-4">Unit</th>
                <th className="py-3 pr-4">Unit Head</th>
                <th className="py-3 pr-4 text-right">Personel</th>
                <th className="py-3 pr-4 text-right">Proses</th>
                <th className="py-3 pr-4 text-right">SOP Pub/Total</th>
                <th className="py-3 pr-4 text-right">IK</th>
                <th className="py-3 pr-4 text-right">Dokumen</th>
                <th className="py-3 pr-4 text-right">KPI Avg</th>
                <th className="py-3 text-right">Work Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.unit_breakdown.map((u) => (
                <tr key={u.unit_id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-slate-900">{u.unit_name}</p>
                    <p className="font-mono text-xs text-slate-500">
                      {u.unit_code} · {u.unit_id}
                    </p>
                  </td>
                  <td className="py-3 pr-4 text-slate-700">{u.head_name}</td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-800 tabular-nums">
                    {u.staff_count}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-800 tabular-nums">
                    {u.process_count}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-800 tabular-nums">
                    {u.sop_published_count}/{u.sop_count}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-800 tabular-nums">
                    {u.wi_count}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-800 tabular-nums">
                    {u.doc_count}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono font-semibold text-[#14532D] tabular-nums">
                    {u.kpi_avg_pct}%
                  </td>
                  <td className="py-3 text-right font-mono text-slate-800 tabular-nums">
                    {u.work_open_count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Work Logs & Audit Trail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-base font-bold text-slate-900">Aktivitas Pekerjaan Terkini</h3>
          <p className="mt-0.5 text-xs text-slate-500">Catatan terbaru dari WORK_LOGS</p>

          <div className="mt-4 divide-y divide-slate-100">
            {data.recent_work_logs.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Belum ada catatan kerja.</p>
            ) : (
              data.recent_work_logs.map((w) => (
                <div key={w.work_log_id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{w.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {w.unit_name} · {w.staff_name} · <span className="font-mono">{w.work_date}</span>
                      </p>
                    </div>
                    <span className={`text-xs whitespace-nowrap shrink-0 ${getWorkStatusTone(w.status)}`}>
                      {w.status}
                    </span>
                  </div>
                  {w.result_summary && (
                    <p className="mt-1.5 text-xs text-slate-600">{w.result_summary}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Jejak Audit Terbaru</h3>
              <p className="mt-0.5 text-xs text-slate-500">Aktivitas sistem tercatat di AUDIT_LOGS</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="text-xs font-semibold text-[#14532D] hover:underline whitespace-nowrap shrink-0"
            >
              Lihat Semua →
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {data.recent_audit_logs.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Belum ada log audit.</p>
            ) : (
              data.recent_audit_logs.map((log) => (
                <div key={log.log_id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#14532D]">
                      {log.action}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {new Date(log.timestamp).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-700">{log.summary}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {log.actor_email} · {log.actor_role}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

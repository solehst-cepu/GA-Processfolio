import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
} from 'lucide-react';
import type {
  PositionRecord,
  SessionInfo,
  UnitRecord,
  UserRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import {
  exportCsvFile,
  exportExcelWorkbook,
  printStructuredDocument,
} from '../lib/printExport';

interface PerformanceReportsViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const REPORT_TYPES = [
  { id: 'unit_kpi', label: '1. Laporan KPI Unit' },
  { id: 'individual_kpi', label: '2. Laporan KPI Individu' },
  { id: 'target_achieved', label: '3. Laporan Pencapaian Target (>= 90)' },
  { id: 'target_missed', label: '4. Laporan KPI Tidak Tercapai (< 90)' },
  { id: 'period_comparison', label: '5. Laporan Perbandingan Antarperiode' },
  { id: 'semester_eval', label: '6. Laporan Evaluasi Kinerja Semester' },
  { id: 'annual_eval', label: '7. Laporan Evaluasi Kinerja Tahunan' },
];

export const PerformanceReportsView: React.FC<PerformanceReportsViewProps> = ({
  session,
  onToast,
}) => {
  const role = session.user?.role_code || 'STAFF';
  const isCrossUnit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const [reportType, setReportType] = useState(
    role === 'STAFF' ? 'individual_kpi' : 'unit_kpi'
  );
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [comparePeriod, setComparePeriod] = useState('');
  const [filterUnit, setFilterUnit] = useState(isCrossUnit ? '' : session.user?.unit_id || '');
  const [filterPos, setFilterPos] = useState('');
  const [filterUser, setFilterUser] = useState('');
  const [includeTest, setIncludeTest] = useState(false);

  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportData, setReportData] = useState<Awaited<
    ReturnType<typeof api.getPerformanceReports>
  > | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, unitRes, posRes, userRes] = await Promise.all([
        api.getPerformanceReports({
          report_type: reportType,
          period,
          compare_period: comparePeriod || undefined,
          unit_id: isCrossUnit ? filterUnit || undefined : undefined,
          position_id: filterPos || undefined,
          user_id: role !== 'STAFF' ? filterUser || undefined : undefined,
          include_test: includeTest,
        }),
        api.getUnits(),
        api.getPositions(),
        api.getUsers(),
      ]);
      setReportData(repRes);
      setUnits(unitRes.units.filter((u) => u.status !== 'Archived'));
      setPositions(posRes.positions.filter((p) => p.status !== 'Archived'));
      setUsers(userRes.users.filter((u) => u.status === 'Aktif'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghasilkan laporan kinerja.', 'error');
    } finally {
      setLoading(false);
    }
  }, [
    comparePeriod,
    filterPos,
    filterUnit,
    filterUser,
    includeTest,
    isCrossUnit,
    onToast,
    period,
    reportType,
    role,
  ]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const activeReportLabel =
    REPORT_TYPES.find((r) => r.id === reportType)?.label || 'Laporan Kinerja KPI';

  const exportHeaders = [
    'Level',
    'Unit GA',
    'Pegawai',
    'Jabatan',
    'Kode KPI',
    'Indikator KPI',
    'Periode',
    'Target',
    'Realisasi',
    'Pencapaian %',
    'Skor KPI',
    'Bobot',
    'Skor Tertimbang',
    'Total Skor Paket',
    'Kategori',
    'Verifikasi',
    'Catatan Reviewer',
    'Rekomendasi',
    ...(comparePeriod ? [`Skor ${comparePeriod}`, 'Delta'] : []),
  ];

  const exportRows = (reportData?.rows || []).map((r) => [
    r.level,
    r.unit_name,
    r.person_name,
    r.position_name,
    r.kpi_code,
    r.kpi_name,
    r.period,
    r.target,
    r.actual,
    r.achievement_pct,
    r.kpi_score,
    r.weight,
    r.weighted_score,
    r.package_total_score,
    r.performance_category,
    r.verification_status,
    r.reviewer_notes,
    r.recommendation,
    ...(comparePeriod ? [r.compare_score || '-', r.delta_score || '-'] : []),
  ]);

  const handleExportExcel = () => {
    if (!reportData || exportRows.length === 0) {
      onToast('Tidak ada data laporan untuk diekspor.', 'error');
      return;
    }
    exportExcelWorkbook({
      filename: `LAZUARDI_GA_${reportType}_${period}.xls`,
      sheetName: 'Laporan KPI',
      title: `LAZUARDI GA PROCESSFOLIO — ${activeReportLabel}`,
      subtitle: 'One System. One Standard. Better Service.',
      meta: [
        { label: 'Jenis Laporan', value: activeReportLabel },
        { label: 'Periode', value: period },
        { label: 'Periode Pembanding', value: comparePeriod || '-' },
        { label: 'Dicetak Oleh', value: session.user?.full_name || session.email },
      ],
      headers: exportHeaders,
      rows: exportRows,
    });
    onToast('Laporan Excel (.xls) berhasil diunduh.');
  };

  const handleExportCsv = () => {
    if (!reportData || exportRows.length === 0) {
      onToast('Tidak ada data laporan untuk diekspor.', 'error');
      return;
    }
    exportCsvFile({
      filename: `LAZUARDI_GA_${reportType}_${period}.csv`,
      headers: exportHeaders,
      rows: exportRows,
    });
    onToast('Laporan CSV berhasil diunduh.');
  };

  const handlePrintPdf = () => {
    if (!reportData) return;
    printStructuredDocument({
      docType: 'PERFORMANCE REPORT',
      docCode: `KPI-${period}`,
      title: activeReportLabel,
      subtitle: 'Sekolah Lazuardi — General Affairs Processfolio',
      meta: [
        { label: 'Periode Utama', value: period },
        { label: 'Pembanding', value: comparePeriod || '-' },
        { label: 'Total Baris Indikator', value: String(reportData.rows.length) },
        { label: 'Penyusun', value: session.user?.full_name || session.email },
      ],
      sections: [
        {
          title: 'Ringkasan Skor Paket Kinerja',
          table: {
            headers: [
              'Level',
              'Unit / Pegawai',
              'Periode',
              'Skor Akhir',
              'Kategori',
              'Tercapai',
              'Belum',
              'N/A',
              'Rekomendasi',
            ],
            rows: reportData.packageSummaries.map((s) => [
              s.level,
              `${s.person_name} (${s.unit_name})`,
              s.period,
              String(s.total_score),
              s.performance_category,
              String(s.achieved_count),
              String(s.not_achieved_count),
              String(s.not_applicable_count),
              s.recommendation,
            ]),
          },
        },
        {
          title: 'Rincian Indikator & Capaian KPI',
          table: {
            headers: exportHeaders,
            rows: exportRows.map((row) => row.map((c) => String(c))),
          },
        },
      ],
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Performance Reports & Ekspor</h2>
          <p className="mt-1 text-xs text-slate-500">
            Laporan kinerja periodik terstandar (Unit, Individu, Target Tercapai/Tidak Tercapai, Antarperiode, Semesteran, Tahunan).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadReport()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Ekspor Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak / PDF</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs sm:grid-cols-2 lg:grid-cols-6">
        <select
          value={reportType}
          onChange={(e) => {
            const next = e.target.value;
            setReportType(next);
            const y = new Date().getFullYear();
            if (next === 'semester_eval' && !period.includes('-S')) setPeriod(`${y}-S1`);
            else if (next === 'annual_eval' && period.length !== 4) setPeriod(`${y}`);
          }}
          className="rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-900 lg:col-span-2"
        >
          {REPORT_TYPES.filter(
            (r) => role !== 'STAFF' || ['individual_kpi', 'target_achieved', 'target_missed'].includes(r.id)
          ).map((r) => (
            <option key={r.id} value={r.id}>{r.label}</option>
          ))}
        </select>

        <input
          type="text"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          placeholder="Periode (2026-12 / 2026-S1 / 2026)"
          className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
        />

        <input
          type="text"
          value={comparePeriod}
          onChange={(e) => setComparePeriod(e.target.value)}
          placeholder="Bandingkan (opsional, mis. 2026-11)"
          className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
        />

        {isCrossUnit && (
          <select
            value={filterUnit}
            onChange={(e) => setFilterUnit(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
          >
            <option value="">Semua Unit GA</option>
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>{u.unit_name}</option>
            ))}
          </select>
        )}

        {role !== 'STAFF' && (
          <select
            value={filterUser}
            onChange={(e) => setFilterUser(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
          >
            <option value="">Semua Pegawai</option>
            {users
              .filter((u) => !filterUnit || u.unit_id === filterUnit)
              .map((u) => (
                <option key={u.user_id} value={u.user_id}>{u.full_name}</option>
              ))}
          </select>
        )}

        <select
          value={filterPos}
          onChange={(e) => setFilterPos(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
        >
          <option value="">Semua Jabatan</option>
          {positions
            .filter((p) => !filterUnit || p.unit_id === filterUnit)
            .map((p) => (
              <option key={p.position_id} value={p.position_id}>{p.position_name}</option>
            ))}
        </select>

        {isCrossUnit && (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={includeTest}
              onChange={(e) => setIncludeTest(e.target.checked)}
            />
            <span>Data Uji (TEST)</span>
          </label>
        )}
      </div>

      {/* Package Summaries */}
      {reportData && reportData.packageSummaries.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {reportData.packageSummaries.map((s, idx) => (
            <div key={`${s.level}-${s.unit_id}-${s.user_id}-${idx}`} className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-[#14532D]">{s.level} KPI</div>
                  <div className="font-bold text-slate-900">{s.person_name}</div>
                  <div className="text-[11px] text-slate-500">{s.unit_name}</div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-bold tabular-nums text-[#14532D]">{s.total_score}</div>
                  <div className="text-[11px] font-semibold text-slate-700">{s.performance_category}</div>
                </div>
              </div>
              {s.compare_score !== null && (
                <div className="mt-2 border-t border-slate-100 pt-2 text-[11px] tabular-nums text-slate-600">
                  Pembanding ({comparePeriod}): <strong>{s.compare_score}</strong> · Delta:{' '}
                  <strong className={(s.delta_total || 0) >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                    {(s.delta_total || 0) >= 0 ? `+${s.delta_total}` : s.delta_total}
                  </strong>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Detailed Report Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 text-xs">
          <div className="inline-flex items-center gap-2 font-bold text-slate-900">
            <FileText className="h-4 w-4 text-[#14532D]" />
            <span>{activeReportLabel} ({reportData?.rows.length || 0} Baris)</span>
          </div>
          <span className="text-[11px] text-slate-500">Periode: {period}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Unit / Pegawai</th>
                <th className="px-3 py-2.5">Indikator KPI</th>
                <th className="px-3 py-2.5 text-right">Target</th>
                <th className="px-3 py-2.5 text-right">Realisasi</th>
                <th className="px-3 py-2.5 text-right">Skor KPI</th>
                <th className="px-3 py-2.5 text-right">Bobot / Tertimbang</th>
                <th className="px-3 py-2.5 text-right">Skor Paket</th>
                <th className="px-3 py-2.5">Kategori & Verifikasi</th>
                {comparePeriod && <th className="px-3 py-2.5 text-right">Pembanding / Delta</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!reportData || reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={comparePeriod ? 9 : 8} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada data KPI yang sesuai kriteria laporan.
                  </td>
                </tr>
              ) : (
                reportData.rows.map((r) => (
                  <tr key={r.row_id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 align-top">
                      <div className="font-semibold text-slate-900">{r.person_name}</div>
                      <div className="text-[11px] text-slate-500">{r.unit_name}</div>
                      {r.position_name !== '-' && (
                        <div className="text-[11px] text-slate-400">{r.position_name}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <div className="font-mono text-[11px] text-[#14532D]">{r.kpi_code}</div>
                      <div className="font-semibold text-slate-900">{r.kpi_name}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right align-top tabular-nums">{r.target}</td>
                    <td className="px-3 py-2.5 text-right align-top font-semibold tabular-nums">{r.actual}</td>
                    <td className="px-3 py-2.5 text-right align-top font-bold tabular-nums">{r.kpi_score}</td>
                    <td className="px-3 py-2.5 text-right align-top tabular-nums">
                      {r.weight} / <strong>{r.weighted_score}</strong>
                    </td>
                    <td className="px-3 py-2.5 text-right align-top font-bold tabular-nums text-[#14532D]">
                      {r.package_total_score}
                    </td>
                    <td className="px-3 py-2.5 align-top text-[11px]">
                      <div className="font-semibold text-slate-800">{r.performance_category}</div>
                      <div className="text-slate-500">{r.verification_status}</div>
                    </td>
                    {comparePeriod && (
                      <td className="px-3 py-2.5 text-right align-top tabular-nums text-[11px]">
                        <div>{r.compare_score || '-'}</div>
                        <div className="font-bold text-slate-700">{r.delta_score || '-'}</div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

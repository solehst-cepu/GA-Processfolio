import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  PauseCircle,
  Search,
} from 'lucide-react';
import { WEEKLY_REPORTS_SM1, type GaWeeklyReport } from '../data/weeklyReportsSm1';

type ViewMode = 'week' | 'semester';
type SectionTab = 'all' | 'activities' | 'issues' | 'budget' | 'next';
type TrendMetric = 'budget' | 'completed';
type StatusFilter = 'ALL' | 'Selesai' | 'Proses' | 'Review' | 'Pending';

const formatIdr = (value: number | null | undefined): string => {
  if (value === null || value === undefined || Number.isNaN(value)) return '-';
  const sign = value < 0 ? '-' : '';
  return `${sign}Rp ${Math.abs(value).toLocaleString('id-ID')}`;
};

const formatCompactIdr = (value: number): string => {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)} M`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} Jt`;
  if (value >= 1_000) return `${Math.round(value / 1_000)} Rb`;
  return String(value);
};

const renderTextWithLinks = (text: string) => {
  const urlPattern = /(https?:\/\/[^\s)]+)/g;
  const parts = text.split(urlPattern);
  return parts.map((part, idx) => {
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-[#14532D] underline underline-offset-2 hover:text-[#166534]"
        >
          <span>{part}</span>
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

const StatusLabel: React.FC<{ status: string }> = ({ status }) => {
  const normalized = status.trim().toLowerCase();
  if (normalized === 'selesai') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Selesai</span>
      </span>
    );
  }
  if (normalized === 'review') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Review</span>
      </span>
    );
  }
  if (normalized === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 whitespace-nowrap">
        <PauseCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Pending</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status || 'Proses'}</span>
    </span>
  );
};

const escapeCsv = (val: string | number | null | undefined): string => {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

export const GaReportingLandingSection: React.FC = () => {
  const reports = WEEKLY_REPORTS_SM1;
  const [selectedId, setSelectedId] = useState<string>(reports[reports.length - 1]?.id ?? 'w-20');
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [sectionTab, setSectionTab] = useState<SectionTab>('all');
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('budget');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const selectedIndex = useMemo(
    () => Math.max(0, reports.findIndex((r) => r.id === selectedId)),
    [reports, selectedId]
  );
  const selectedReport: GaWeeklyReport = reports[selectedIndex] ?? reports[0];

  const semesterTotals = useMemo(() => {
    let totalActivities = 0;
    let completedCount = 0;
    let inProgressCount = 0;
    let reviewCount = 0;
    let pendingCount = 0;
    let totalBudgetItems = 0;
    let totalRealization = 0;
    let totalNextPlans = 0;
    let totalIssues = 0;

    for (const r of reports) {
      totalActivities += r.kegiatan.length;
      for (const a of r.kegiatan) {
        const st = a.status.toLowerCase();
        if (st === 'selesai') completedCount += 1;
        else if (st === 'review') reviewCount += 1;
        else if (st === 'pending') pendingCount += 1;
        else inProgressCount += 1;
      }
      totalBudgetItems += r.anggaran.length;
      totalRealization += r.computedRealizationTotal;
      totalNextPlans += r.rencanaMingguDepan.length;
      totalIssues += r.kendala.length;
    }

    const completionRate =
      totalActivities > 0 ? Math.round((completedCount / totalActivities) * 100) : 0;

    return {
      totalPeriods: reports.length,
      totalActivities,
      completedCount,
      inProgressCount,
      reviewCount,
      pendingCount,
      completionRate,
      totalBudgetItems,
      totalRealization,
      totalNextPlans,
      totalIssues,
    };
  }, [reports]);

  const maxTrendValue = useMemo(() => {
    if (trendMetric === 'budget') {
      return Math.max(1, ...reports.map((r) => r.computedRealizationTotal));
    }
    return Math.max(
      1,
      ...reports.map((r) => r.kegiatan.filter((k) => k.status.toLowerCase() === 'selesai').length)
    );
  }, [reports, trendMetric]);

  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return selectedReport.kegiatan.filter((item) => {
      const statusMatch =
        statusFilter === 'ALL' || item.status.toLowerCase() === statusFilter.toLowerCase();
      if (!statusMatch) return false;
      if (!q) return true;
      return (
        item.program.toLowerCase().includes(q) ||
        item.catatan.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q)
      );
    });
  }, [selectedReport, searchQuery, statusFilter]);

  const filteredBudget = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return selectedReport.anggaran;
    return selectedReport.anggaran.filter(
      (b) =>
        b.uraian.toLowerCase().includes(q) ||
        b.anggaranText.toLowerCase().includes(q) ||
        b.realisasiText.toLowerCase().includes(q)
    );
  }, [selectedReport, searchQuery]);

  const filteredNextPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return selectedReport.rencanaMingguDepan;
    return selectedReport.rencanaMingguDepan.filter(
      (n) =>
        n.rencana.toLowerCase().includes(q) ||
        n.pic.toLowerCase().includes(q) ||
        n.keterangan.toLowerCase().includes(q)
    );
  }, [selectedReport, searchQuery]);

  const weekStatusBreakdown = useMemo(() => {
    let selesai = 0;
    let proses = 0;
    let review = 0;
    let pending = 0;
    for (const a of selectedReport.kegiatan) {
      const st = a.status.toLowerCase();
      if (st === 'selesai') selesai += 1;
      else if (st === 'review') review += 1;
      else if (st === 'pending') pending += 1;
      else proses += 1;
    }
    return { selesai, proses, review, pending };
  }, [selectedReport]);

  const handleExportCsv = () => {
    const rows: string[][] = [];
    if (viewMode === 'semester') {
      rows.push([
        'Periode',
        'Rentang Tanggal',
        'Tanggal Laporan',
        'Jumlah Kegiatan',
        'Selesai',
        'Proses',
        'Review',
        'Pending',
        'Pos Anggaran',
        'Total Realisasi Pos (Rp)',
        'Catatan Total Dokumen',
        'Rencana Minggu Depan',
      ]);
      for (const r of reports) {
        const s = r.kegiatan.filter((a) => a.status.toLowerCase() === 'selesai').length;
        const p = r.kegiatan.filter((a) => a.status.toLowerCase() === 'proses').length;
        const rv = r.kegiatan.filter((a) => a.status.toLowerCase() === 'review').length;
        const pd = r.kegiatan.filter((a) => a.status.toLowerCase() === 'pending').length;
        rows.push([
          r.weekTitle,
          r.dateRange,
          r.tanggalLaporan,
          String(r.kegiatan.length),
          String(s),
          String(p),
          String(rv),
          String(pd),
          String(r.anggaran.length),
          String(r.computedRealizationTotal),
          r.reportedBudgetTotalText || '-',
          String(r.rencanaMingguDepan.length),
        ]);
      }
    } else {
      rows.push(['Bagian', 'No', 'Uraian / Program', 'Kolom 1', 'Kolom 2', 'Status / Nilai', 'Catatan / PIC']);
      for (const a of selectedReport.kegiatan) {
        rows.push(['C. Kegiatan', a.no, a.program, a.targetMulai, a.targetSelesai, a.status, a.catatan]);
      }
      for (const b of selectedReport.anggaran) {
        rows.push([
          'E. Anggaran',
          b.no,
          b.uraian,
          b.anggaranText,
          b.sisaText,
          b.realisasiText,
          b.realisasiNum !== null ? String(b.realisasiNum) : '',
        ]);
      }
      for (const n of selectedReport.rencanaMingguDepan) {
        rows.push(['F. Rencana Depan', n.no, n.rencana, n.targetSelesai, '', n.pic, n.keterangan]);
      }
    }

    const csv = '\uFEFF' + rows.map((r) => r.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      viewMode === 'semester'
        ? 'reporting-ga-ta26-27-smt1-ringkasan.csv'
        : `reporting-ga-${selectedReport.id}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleOpenWeekDetail = (id: string) => {
    setSelectedId(id);
    setViewMode('week');
    setStatusFilter('ALL');
  };

  const hasBudgetDiscrepancy =
    selectedReport.reportedBudgetTotalNum !== null &&
    selectedReport.reportedBudgetTotalNum !== selectedReport.computedRealizationTotal;

  return (
    <section id="reporting-ga" className="border-b border-slate-200 bg-white py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#14532D]">
              Departmental Weekly Reporting · TA 26/27 Semester 1
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
              Reporting General Affairs (Minggu ke-1 s.d. ke-20)
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Rekapitulasi resmi laporan mingguan Departemen General Affairs periode 13 Juli – 5
              Desember 2026 mencakup capaian program kerja, kendala operasional, realisasi
              anggaran, dan rencana minggu berikutnya.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#14532D] hover:text-[#14532D] whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
              <span>{viewMode === 'semester' ? 'Export Ringkasan CSV' : 'Export Minggu CSV'}</span>
            </button>
            <a
              href="/assets/aistudio/27_-_SMT_1_9d84c2f0"
              download="Weekly-Report-GA-TA26-27-SMT1.txt"
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Unduh Dokumen Sumber</span>
            </a>
          </div>
        </div>

        {/* Semester Summary Strip (Single-level 4-column container) */}
        <div className="mt-8 grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-[#F4F6F5] sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Periode Terdokumentasi</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {semesterTotals.totalPeriods} Laporan
            </p>
            <p className="mt-1 text-xs text-slate-600">Minggu ke-1-2 s.d. Minggu ke-20</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Entri Program Mingguan</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {semesterTotals.totalActivities.toLocaleString('id-ID')}
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {semesterTotals.completedCount} Selesai · {semesterTotals.inProgressCount} Proses ·{' '}
              {semesterTotals.reviewCount + semesterTotals.pendingCount} Review/Pending
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Akumulasi Pos Realisasi (19 Periode)</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-[#14532D] font-mono tabular-nums">
              {formatIdr(semesterTotals.totalRealization)}
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              Dari {semesterTotals.totalBudgetItems} baris realisasi tercatat
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Rencana Kerja & Kendala</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {semesterTotals.totalNextPlans} Rencana
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {semesterTotals.totalIssues} catatan kendala & tindak lanjut
            </p>
          </div>
        </div>

        {/* Interactive Weekly Trend Chart + Mode Toggle */}
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Grafik & Navigasi Periode Mingguan (M1-2 s.d. M20)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Klik batang periode di bawah untuk membuka laporan mingguan terkait.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setTrendMetric('budget')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    trendMetric === 'budget'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Realisasi Anggaran
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMetric('completed')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    trendMetric === 'completed'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Kegiatan Selesai
                </button>
              </div>

              <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('week')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'week'
                      ? 'bg-[#14532D] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Detail Minggu
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('semester')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'semester'
                      ? 'bg-[#14532D] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ringkasan 19 Minggu
                </button>
              </div>
            </div>
          </div>

          {/* 19-week Bar Chart */}
          <div className="mt-5 overflow-x-auto pb-2">
            <div className="grid min-w-[680px] grid-cols-[repeat(19,minmax(0,1fr))] items-end gap-1.5 sm:gap-2">
              {reports.map((rep) => {
                const completedCnt = rep.kegiatan.filter(
                  (k) => k.status.toLowerCase() === 'selesai'
                ).length;
                const val =
                  trendMetric === 'budget' ? rep.computedRealizationTotal : completedCnt;
                const pct = Math.max(6, Math.round((val / maxTrendValue) * 100));
                const isSelected = rep.id === selectedReport.id && viewMode === 'week';

                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => handleOpenWeekDetail(rep.id)}
                    title={`${rep.weekTitle} (${rep.dateRange}): ${
                      trendMetric === 'budget'
                        ? formatIdr(rep.computedRealizationTotal)
                        : `${completedCnt} Selesai`
                    }`}
                    className="group flex flex-col items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-[#14532D]"
                  >
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 group-hover:text-slate-900">
                      {trendMetric === 'budget'
                        ? formatCompactIdr(rep.computedRealizationTotal)
                        : completedCnt}
                    </span>
                    <div className="flex h-28 w-full items-end justify-center rounded-md bg-slate-100/80 px-1 pt-1">
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t-sm transition-colors ${
                          isSelected
                            ? 'bg-[#14532D]'
                            : 'bg-emerald-700/35 group-hover:bg-emerald-700/65'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[11px] font-mono tabular-nums whitespace-nowrap ${
                        isSelected
                          ? 'font-bold text-[#14532D]'
                          : 'font-medium text-slate-600 group-hover:text-slate-900'
                      }`}
                    >
                      {rep.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Main Content: Either Full Semester Summary Table or Selected Week Full Report */}
        {viewMode === 'semester' ? (
          <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#F4F6F5] px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Rekapitulasi 19 Periode Weekly Report TA 26/27 Semester 1
                </h3>
                <p className="text-xs text-slate-600">
                  Klik &ldquo;Buka Detail&rdquo; pada periode mana saja untuk membaca laporan
                  lengkap bagian A–G.
                </p>
              </div>
              <span className="text-xs font-medium text-slate-600 tabular-nums">
                19 dari 19 periode ditampilkan
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">Periode</th>
                    <th className="px-4 py-3 whitespace-nowrap">Rentang Tanggal</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Program</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Selesai</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Proses / Lainnya</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Pos Anggaran</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Realisasi Pos</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Rencana Depan</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reports.map((rep) => {
                    const done = rep.kegiatan.filter(
                      (k) => k.status.toLowerCase() === 'selesai'
                    ).length;
                    const active = rep.kegiatan.length - done;
                    return (
                      <tr key={rep.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                          {rep.weekTitle}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {rep.dateRange}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                          {rep.kegiatan.length}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {done}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                          {active}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                          {rep.anggaran.length}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatIdr(rep.computedRealizationTotal)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                          {rep.rencanaMingguDepan.length}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenWeekDetail(rep.id)}
                            className="text-xs font-semibold text-[#14532D] hover:underline"
                          >
                            Buka Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {/* Report Header & Week Switcher Bar */}
            <div className="border-b border-slate-200 bg-[#F4F6F5] px-5 py-4 sm:px-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-[#14532D]">
                      {selectedReport.departemen}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Laporan {selectedReport.index} dari {reports.length}</span>
                    {selectedReport.tanggalLaporan && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Tanggal Laporan: {selectedReport.tanggalLaporan}</span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
                    {selectedReport.weekTitle} — {selectedReport.dateRange}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Disusun oleh: {selectedReport.dibuatOleh} · Disetujui oleh:{' '}
                    {selectedReport.disetujuiOleh}
                  </p>
                </div>

                {/* Prev / Dropdown / Next Week Switcher */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={selectedIndex === 0}
                    onClick={() => handleOpenWeekDetail(reports[selectedIndex - 1].id)}
                    aria-label="Minggu sebelumnya"
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#14532D] hover:text-[#14532D] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Sebelumnya</span>
                  </button>

                  <select
                    value={selectedReport.id}
                    onChange={(e) => handleOpenWeekDetail(e.target.value)}
                    aria-label="Pilih periode minggu"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#14532D] focus:outline-none"
                  >
                    {reports.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.weekTitle} ({r.dateRange})
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={selectedIndex === reports.length - 1}
                    onClick={() => handleOpenWeekDetail(reports[selectedIndex + 1].id)}
                    aria-label="Minggu berikutnya"
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#14532D] hover:text-[#14532D] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    <span className="hidden sm:inline">Berikutnya</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Section B: Ringkasan Eksekutif & Capaian Utama */}
            <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <p className="text-xs font-semibold text-[#14532D]">B. Ringkasan Eksekutif</p>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">
                    {selectedReport.ringkasanEksekutif}
                  </p>
                  {selectedReport.capaianUtama.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs font-semibold text-slate-700">Capaian Utama Minggu Ini</p>
                      <ul className="mt-2 space-y-1.5">
                        {selectedReport.capaianUtama.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-sm leading-relaxed text-slate-700"
                          >
                            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#14532D] shrink-0" />
                            <span>{renderTextWithLinks(item)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Week Metrics Summary Panel */}
                <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-[#F4F6F5]/70 sm:grid-cols-4 sm:divide-y-0 sm:divide-x lg:col-span-5 lg:grid-cols-2 lg:divide-y lg:divide-x">
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Program Minggu Ini</p>
                    <p className="mt-1 font-display text-xl font-bold text-slate-900 font-mono tabular-nums">
                      {selectedReport.kegiatan.length}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                      {weekStatusBreakdown.selesai} Selesai · {weekStatusBreakdown.proses} Proses
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Review / Pending</p>
                    <p className="mt-1 font-display text-xl font-bold text-slate-900 font-mono tabular-nums">
                      {weekStatusBreakdown.review + weekStatusBreakdown.pending}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                      {weekStatusBreakdown.review} Review · {weekStatusBreakdown.pending} Pending
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Realisasi Pos Anggaran</p>
                    <p className="mt-1 font-display text-lg font-bold text-[#14532D] font-mono tabular-nums">
                      {formatIdr(selectedReport.computedRealizationTotal)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                      {selectedReport.anggaran.length} pos pengeluaran
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Agenda Minggu Depan</p>
                    <p className="mt-1 font-display text-xl font-bold text-slate-900 font-mono tabular-nums">
                      {selectedReport.rencanaMingguDepan.length}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                      {selectedReport.kendala.length} kendala tercatat
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Section Sub-tabs & Search Toolbar */}
            <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                {(
                  [
                    { id: 'all', label: 'Semua Bagian (C–G)' },
                    { id: 'activities', label: `Kegiatan (${selectedReport.kegiatan.length})` },
                    { id: 'issues', label: `Kendala (${selectedReport.kendala.length})` },
                    { id: 'budget', label: `Anggaran (${selectedReport.anggaran.length})` },
                    { id: 'next', label: `Rencana (${selectedReport.rencanaMingguDepan.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSectionTab(t.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      sectionTab === t.id
                        ? 'bg-white text-[#14532D] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(sectionTab === 'all' || sectionTab === 'activities') && (
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                    aria-label="Filter status kegiatan"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="ALL">Semua Status</option>
                    <option value="Selesai">Selesai</option>
                    <option value="Proses">Proses</option>
                    <option value="Review">Review</option>
                    <option value="Pending">Pending</option>
                  </select>
                )}

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari program, pos biaya, PIC..."
                    className="h-9 w-56 rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#14532D] focus:outline-none sm:w-64"
                  />
                </div>
              </div>
            </div>

            {/* Section C: Rekapitulasi Kegiatan */}
            {(sectionTab === 'all' || sectionTab === 'activities') && (
              <div className="border-b border-slate-200 px-5 py-6 sm:px-6">
                <div className="flex items-center justify-between gap-4">
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    C. Rekapitulasi Kegiatan Minggu Ini
                  </h4>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {filteredActivities.length} dari {selectedReport.kegiatan.length} item
                  </span>
                </div>

                {filteredActivities.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      Tidak ada kegiatan yang cocok dengan filter saat ini.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setStatusFilter('ALL');
                      }}
                      className="mt-2 text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      Reset Filter Kegiatan
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="w-12 px-3 py-2.5 text-center">No</th>
                          <th className="px-3 py-2.5">Kegiatan / Program</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Target Mulai</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Target Selesai</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Status</th>
                          <th className="px-3 py-2.5">Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredActivities.map((item, idx) => (
                          <tr key={`${item.no}-${idx}`} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2.5 text-center font-mono text-xs tabular-nums text-slate-500">
                              {item.no}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-slate-900">
                              {renderTextWithLinks(item.program)}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                              {item.targetMulai || '-'}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                              {item.targetSelesai || '-'}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <StatusLabel status={item.status} />
                            </td>
                            <td className="px-3 py-2.5 text-xs leading-relaxed text-slate-600">
                              {item.catatan ? renderTextWithLinks(item.catatan) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Section D: Kendala & Tindak Lanjut */}
            {(sectionTab === 'all' || sectionTab === 'issues') && (
              <div className="border-b border-slate-200 px-5 py-6 sm:px-6">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  D. Kendala & Tindak Lanjut
                </h4>
                {selectedReport.kendala.length === 0 && selectedReport.tindakLanjut.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">
                    Tidak ada kendala operasional baru yang dicatat pada periode ini.
                  </p>
                ) : (
                  <div className="mt-4 grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 md:grid-cols-2 md:divide-y-0 md:divide-x">
                    <div className="p-4 sm:p-5">
                      <p className="text-xs font-semibold text-slate-700">Kendala yang Dihadapi</p>
                      {selectedReport.kendala.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">Tidak ada kendala tercatat.</p>
                      ) : (
                        <ul className="mt-2.5 space-y-2">
                          {selectedReport.kendala.map((k, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-600 shrink-0" />
                              <span>{k}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="p-4 sm:p-5">
                      <p className="text-xs font-semibold text-slate-700">Tindak Lanjut</p>
                      {selectedReport.tindakLanjut.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">Belum ada tindak lanjut tertulis.</p>
                      ) : (
                        <ul className="mt-2.5 space-y-2">
                          {selectedReport.tindakLanjut.map((t, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#14532D] shrink-0" />
                              <span>{t}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Section E: Realisasi Anggaran Minggu Ini */}
            {(sectionTab === 'all' || sectionTab === 'budget') && (
              <div className="border-b border-slate-200 px-5 py-6 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    E. Realisasi Anggaran Minggu Ini
                  </h4>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#14532D]">
                    Total Item: {formatIdr(selectedReport.computedRealizationTotal)}
                  </span>
                </div>

                {filteredBudget.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">
                    Tidak ada pos anggaran yang cocok dengan pencarian Anda.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="w-12 px-3 py-2.5 text-center">No</th>
                          <th className="px-3 py-2.5">Uraian Pengeluaran</th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">Anggaran (Rp)</th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">Realisasi (Rp)</th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">
                            Sisa / Selisih (Rp)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredBudget.map((b, idx) => (
                          <tr key={`${b.no}-${idx}`} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2.5 text-center font-mono text-xs tabular-nums text-slate-500">
                              {b.no}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-slate-900">{b.uraian}</td>
                            <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                              {b.anggaranNum !== null ? formatIdr(b.anggaranNum) : b.anggaranText}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                              {b.realisasiNum !== null
                                ? formatIdr(b.realisasiNum)
                                : b.realisasiText}
                            </td>
                            <td
                              className={`px-3 py-2.5 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                                b.sisaNum !== null && b.sisaNum < 0
                                  ? 'font-semibold text-rose-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {b.sisaNum !== null ? formatIdr(b.sisaNum) : b.sisaText}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t border-slate-300 bg-slate-50 font-semibold">
                        <tr>
                          <td colSpan={3} className="px-3 py-3 text-right text-xs text-slate-700">
                            Total Realisasi Pos Tercatat
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-sm font-bold tabular-nums text-[#14532D] whitespace-nowrap">
                            {formatIdr(selectedReport.computedRealizationTotal)}
                          </td>
                          <td className="px-3 py-3 text-right text-xs text-slate-500 whitespace-nowrap">
                            {selectedReport.anggaran.length} pos
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}

                {(selectedReport.budgetCatatan || hasBudgetDiscrepancy) && (
                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    {selectedReport.budgetCatatan && (
                      <p>
                        <span className="font-semibold text-slate-700">Catatan Dokumen:</span>{' '}
                        {selectedReport.budgetCatatan}
                      </p>
                    )}
                    {hasBudgetDiscrepancy && (
                      <p className="text-amber-700">
                        Catatan rekonsiliasi: baris ringkasan dokumen mencantumkan{' '}
                        <span className="font-mono font-semibold tabular-nums">
                          {formatIdr(selectedReport.reportedBudgetTotalNum)}
                        </span>
                        , sedangkan jumlah baris rincian tabel sebesar{' '}
                        <span className="font-mono font-semibold tabular-nums">
                          {formatIdr(selectedReport.computedRealizationTotal)}
                        </span>
                        .
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Section F: Rencana Kegiatan Minggu Depan */}
            {(sectionTab === 'all' || sectionTab === 'next') && (
              <div className="px-5 py-6 sm:px-6">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    F. {selectedReport.rencanaTitle || 'Rencana Kegiatan Minggu Depan'}
                  </h4>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {filteredNextPlans.length} agenda
                  </span>
                </div>

                {filteredNextPlans.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">
                    Tidak ada agenda minggu depan yang cocok dengan filter pencarian.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="w-12 px-3 py-2.5 text-center">No</th>
                          <th className="px-3 py-2.5">Rencana Kegiatan</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Target Selesai</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">PIC</th>
                          <th className="px-3 py-2.5">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredNextPlans.map((plan, idx) => (
                          <tr key={`${plan.no}-${idx}`} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2.5 text-center font-mono text-xs tabular-nums text-slate-500">
                              {plan.no}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-slate-900">
                              {renderTextWithLinks(plan.rencana)}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                              {plan.targetSelesai || '-'}
                            </td>
                            <td className="px-3 py-2.5 text-xs font-semibold text-[#14532D] whitespace-nowrap">
                              {plan.pic || '-'}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-600">
                              {plan.keterangan || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Section G: Penutup */}
            {selectedReport.penutup && (
              <div className="border-t border-slate-200 bg-[#F4F6F5]/70 px-5 py-4 sm:px-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <FileText className="mt-0.5 h-4 w-4 text-[#14532D] shrink-0" aria-hidden="true" />
                    <p className="max-w-4xl text-xs leading-relaxed text-slate-600">
                      <span className="font-semibold text-slate-800">G. Penutup: </span>
                      {selectedReport.penutup}
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
                    {selectedReport.dibuatOleh}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

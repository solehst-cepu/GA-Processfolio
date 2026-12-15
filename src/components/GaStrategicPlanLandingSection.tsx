import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CircleDashed,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Search,
  Target,
  Wallet,
} from 'lucide-react';
import {
  GA_SLA_TARGETS,
  STATUS_MONITORING_LEGEND,
  STRATEGIC_PLAN_GOALS,
  type MonitoringStatusCode,
  type StrategicGoalGroup,
  type StrategicPlanProgram,
} from '../data/strategicPlan2026_2027';

interface GaStrategicPlanLandingSectionProps {
  embeddedInPortal?: boolean;
}

type PlanTab = 'programs' | 'budget' | 'sla' | 'legend';
type GoalFilter = 'ALL' | 'G1' | 'G2' | 'G3' | 'G4' | 'G5';
type StatusFilter = 'ALL' | 'BERJALAN' | 'BELUM DIMULAI';

const formatIdr = (amount: number): string => `Rp ${amount.toLocaleString('id-ID')}`;

const escapeCsv = (val: string | number | null | undefined): string => {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

const getLinkLabel = (url: string): string => {
  if (url.includes('docs.google.com/spreadsheets')) return 'Buka Dokumen SLA (Google Sheet)';
  if (url.includes('survey-ga')) return 'Buka Survey GA';
  if (url.includes('manajemen-kendaraan')) return 'Buka Portal Manajemen Kendaraan';
  if (url.includes('lazdesk.site')) return 'Buka Aplikasi LazDesk';
  return url;
};

const renderArtifactContent = (text: string) => {
  if (!text.trim()) return <span className="text-slate-400">-</span>;

  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const urls = text.match(urlRegex) ?? [];
  const plainNote = text
    .replace(urlRegex, '')
    .replace(/Link Aplikasi\s*;/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/^[;.,\s]+|[;.,\s]+$/g, '')
    .trim();

  return (
    <div className="space-y-1.5">
      {plainNote && <p className="text-xs leading-relaxed text-slate-600">{plainNote}</p>}
      {urls.length > 0 && (
        <div className="flex flex-col gap-1">
          {urls.map((rawUrl, i) => {
            const cleanUrl = rawUrl.replace(/[.,;]+$/, '');
            return (
              <a
                key={`${cleanUrl}-${i}`}
                href={cleanUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
              >
                <span>{getLinkLabel(cleanUrl)}</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
};

const PlanStatusIndicator: React.FC<{ status: MonitoringStatusCode }> = ({ status }) => {
  if (status === 'BERJALAN') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Berjalan</span>
      </span>
    );
  }
  if (status === 'TERLAKSANA') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Terlaksana</span>
      </span>
    );
  }
  if (status === 'PERLU EVALUASI' || status === 'TERTUNDA') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{status === 'PERLU EVALUASI' ? 'Perlu Evaluasi' : 'Tertunda'}</span>
      </span>
    );
  }
  if (status === 'TIDAK TERLAKSANA') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 whitespace-nowrap">
        <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Tidak Terlaksana</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 whitespace-nowrap">
      <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Belum Dimulai</span>
    </span>
  );
};

export const GaStrategicPlanLandingSection: React.FC<GaStrategicPlanLandingSectionProps> = ({
  embeddedInPortal = false,
}) => {
  const [activeTab, setActiveTab] = useState<PlanTab>('programs');
  const [goalFilter, setGoalFilter] = useState<GoalFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [picFilter, setPicFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const allPrograms = useMemo(
    () => STRATEGIC_PLAN_GOALS.flatMap((g) => g.programs),
    []
  );

  const uniquePics = useMemo(() => {
    const set = new Set<string>();
    for (const p of allPrograms) {
      for (const pic of p.pics) set.add(pic);
    }
    return Array.from(set);
  }, [allPrograms]);

  const summary = useMemo(() => {
    const totalPrograms = allPrograms.length;
    const runningCount = allPrograms.filter((p) => p.status === 'BERJALAN').length;
    const notStartedCount = allPrograms.filter((p) => p.status === 'BELUM DIMULAI').length;
    const totalBudget = allPrograms.reduce((acc, p) => acc + p.totalBudgetNum, 0);
    const activePct = totalPrograms > 0 ? Math.round((runningCount / totalPrograms) * 100) : 0;
    return {
      totalGoals: STRATEGIC_PLAN_GOALS.length,
      totalPrograms,
      runningCount,
      notStartedCount,
      totalBudget,
      activePct,
    };
  }, [allPrograms]);

  const allBudgetRows = useMemo(() => {
    const rows: Array<{
      id: string;
      soCode: string;
      paCode: string;
      programActivity: string;
      uraian: string;
      timeline: string;
      amountNum: number;
      note: string;
      status: MonitoringStatusCode;
    }> = [];
    for (const p of allPrograms) {
      for (const b of p.budgetBreakdown) {
        rows.push({
          id: b.id,
          soCode: p.soCode,
          paCode: p.paCode,
          programActivity: p.programActivity,
          uraian: b.uraian,
          timeline: b.timeline,
          amountNum: b.amountNum,
          note: b.note,
          status: b.status,
        });
      }
    }
    return rows;
  }, [allPrograms]);

  const filteredGoals = useMemo<StrategicGoalGroup[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return STRATEGIC_PLAN_GOALS.filter((g) => goalFilter === 'ALL' || g.code === goalFilter)
      .map((g) => {
        const programs = g.programs.filter((p) => {
          if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
          if (picFilter !== 'ALL' && !p.pics.includes(picFilter)) return false;
          if (!q) return true;
          const haystack = [
            p.goalCode,
            p.soCode,
            p.strategicObjective,
            p.paCode,
            p.programActivity,
            p.kpi,
            p.picRaw,
            p.timeline,
            p.uraianKegiatan,
            p.noteArtefak,
            ...p.budgetBreakdown.map((b) => b.uraian),
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        });
        return { ...g, programs };
      })
      .filter((g) => g.programs.length > 0);
  }, [goalFilter, statusFilter, picFilter, searchQuery]);

  const filteredCount = useMemo(
    () => filteredGoals.reduce((acc, g) => acc + g.programs.length, 0),
    [filteredGoals]
  );

  const handleExportCsv = () => {
    const rows: string[][] = [
      [
        'Goal',
        'SO',
        'Strategic Objectives',
        'PA',
        'Programs and Activities',
        'KPI',
        'PIC',
        'Timeline',
        'Uraian Kegiatan & Indikator',
        'Total Estimated Budget (Rp)',
        'Note / Artefak',
        'Status',
      ],
    ];

    const exportList: StrategicPlanProgram[] = filteredGoals.flatMap((g) => g.programs);
    for (const p of exportList) {
      rows.push([
        p.goalCode,
        p.soCode,
        p.strategicObjective,
        p.paCode,
        p.programActivity,
        p.kpi,
        p.picRaw,
        p.timeline,
        p.uraianKegiatan,
        p.totalBudgetNum > 0 ? String(p.totalBudgetNum) : '',
        p.noteArtefak,
        p.status,
      ]);
    }

    const csv = '\uFEFF' + rows.map((r) => r.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'strategic-plan-implementasi-ga-2026-2027.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const innerContent = (
    <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'}>
      {/* Header */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
            Roadmap, KPI Operasional &amp; SLA Layanan · TA 2026/2027
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
            Strategic Plan &amp; Implementasi General Affairs TA 2026/2027
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Peta implementasi 5 Strategic Goals (G1–G5), 26 program prioritas beserta KPI, PIC,
            linimasa, estimasi anggaran sarpras/IT, format status monitoring, dan target SLA
            layanan General Affairs Sekolah Lazuardi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#14532D] hover:text-[#14532D] whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
            <span>Export Filter CSV</span>
          </button>
          <a
            href="/assets/aistudio/2027_28fff2c3"
            download="Strategic-Plan-Implementasi-GA-2026-2027.csv"
            className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#166534] whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Unduh Data Asli (.csv)</span>
          </a>
        </div>
      </div>

      {/* 4-Column Executive Summary Strip */}
      <div className="mt-8 grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-[#F4F6F5] sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Strategic Goals &amp; Program</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {summary.totalGoals} Goal · {summary.totalPrograms} Program
          </p>
          <p className="mt-1 text-xs text-slate-600">G1 s.d. G5 · SO &amp; PA Terintegrasi</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Progres Pelaksanaan</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
            {summary.runningCount}/{summary.totalPrograms}{' '}
            <span className="text-sm font-semibold text-emerald-700">({summary.activePct}%)</span>
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {summary.runningCount} Berjalan · {summary.notStartedCount} Belum Dimulai
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Estimasi Anggaran Sarpras &amp; IT</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatIdr(summary.totalBudget)}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {allBudgetRows.length} pos anggaran pada Goal 4 (RAPB 2026–2027)
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Standar Respons Layanan (SLA)</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {GA_SLA_TARGETS.length} Kategori
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Respons awal maks 1x24 jam &amp; H-7 event sekolah
          </p>
        </div>
      </div>

      {/* 5 Strategic Goal Selector Cards */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {STRATEGIC_PLAN_GOALS.map((goal) => {
          const running = goal.programs.filter((p) => p.status === 'BERJALAN').length;
          const total = goal.programs.length;
          const pct = Math.round((running / Math.max(1, total)) * 100);
          const isSelected = goalFilter === goal.code && activeTab === 'programs';
          const goalBudget = goal.programs.reduce((acc, p) => acc + p.totalBudgetNum, 0);

          return (
            <button
              key={goal.code}
              type="button"
              onClick={() => {
                setActiveTab('programs');
                setGoalFilter((prev) => (prev === goal.code ? 'ALL' : goal.code));
              }}
              className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                isSelected
                  ? 'border-[#14532D] bg-emerald-50/40'
                  : 'border-slate-200 bg-white hover:border-[#14532D]/50 hover:bg-slate-50/50'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#14532D]">{goal.code}</span>
                  <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                    {running}/{total} ({pct}%)
                  </span>
                </div>
                <p className="mt-2 text-xs font-semibold leading-snug text-slate-900">
                  {goal.shortTitle}
                </p>
              </div>

              <div className="mt-3">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    style={{ width: `${pct}%` }}
                    className="h-full rounded-full bg-[#14532D]"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                  {goalBudget > 0 ? formatIdr(goalBudget) : `${running} berjalan · ${total - running} belum`}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Content Container */}
      <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Top Sub-tabs + Filter Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-[#F4F6F5] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(
              [
                { id: 'programs', label: `Matriks Implementasi (${allPrograms.length})` },
                { id: 'budget', label: `Estimasi Anggaran (${allBudgetRows.length})` },
                { id: 'sla', label: `Target SLA Layanan (${GA_SLA_TARGETS.length})` },
                { id: 'legend', label: `Format Status (${STATUS_MONITORING_LEGEND.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === t.id
                    ? 'bg-[#14532D] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'programs' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={goalFilter}
                onChange={(e) => setGoalFilter(e.target.value as GoalFilter)}
                aria-label="Filter Strategic Goal"
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
              >
                <option value="ALL">Semua Goal (G1–G5)</option>
                {STRATEGIC_PLAN_GOALS.map((g) => (
                  <option key={g.code} value={g.code}>
                    {g.code} · {g.shortTitle}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                aria-label="Filter Status Monitoring"
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
              >
                <option value="ALL">Semua Status ({allPrograms.length})</option>
                <option value="BERJALAN">Berjalan ({summary.runningCount})</option>
                <option value="BELUM DIMULAI">Belum Dimulai ({summary.notStartedCount})</option>
              </select>

              <select
                value={picFilter}
                onChange={(e) => setPicFilter(e.target.value)}
                aria-label="Filter PIC"
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
              >
                <option value="ALL">Semua PIC</option>
                {uniquePics.map((pic) => (
                  <option key={pic} value={pic}>
                    {pic}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari SO, PA, KPI, atau unit..."
                  className="h-9 w-52 rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#14532D] focus:outline-none sm:w-56"
                />
              </div>
            </div>
          )}
        </div>

        {/* TAB 1: Programs & Implementation (G1-G5) */}
        {activeTab === 'programs' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 text-xs text-slate-600">
              <span className="tabular-nums">
                Menampilkan <strong className="text-slate-900">{filteredCount}</strong> dari{' '}
                {summary.totalPrograms} program strategis
              </span>
              {(goalFilter !== 'ALL' ||
                statusFilter !== 'ALL' ||
                picFilter !== 'ALL' ||
                searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setGoalFilter('ALL');
                    setStatusFilter('ALL');
                    setPicFilter('ALL');
                    setSearchQuery('');
                  }}
                  className="font-semibold text-[#14532D] hover:underline"
                >
                  Reset Semua Filter
                </button>
              )}
            </div>

            {filteredGoals.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Target className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  Tidak ada program strategis yang cocok dengan filter Anda.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setGoalFilter('ALL');
                    setStatusFilter('ALL');
                    setPicFilter('ALL');
                    setSearchQuery('');
                  }}
                  className="mt-2 text-xs font-semibold text-[#14532D] hover:underline"
                >
                  Tampilkan Semua 26 Program
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {filteredGoals.map((goal) => {
                  const runningInGoal = goal.programs.filter((p) => p.status === 'BERJALAN').length;
                  return (
                    <div key={goal.code}>
                      {/* Goal Banner */}
                      <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/90 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="font-display text-base font-bold text-[#14532D]">
                            {goal.title}
                          </h3>
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                          {runningInGoal}/{goal.programs.length} Berjalan
                        </span>
                      </div>

                      {/* Programs Table */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-500">
                            <tr>
                              <th className="w-24 px-4 py-3 whitespace-nowrap">Kode</th>
                              <th className="min-w-[230px] px-4 py-3">
                                Strategic Objectives &amp; Program
                              </th>
                              <th className="min-w-[210px] px-4 py-3">
                                KPI &amp; Indikator Kegiatan
                              </th>
                              <th className="min-w-[160px] px-4 py-3">PIC &amp; Timeline</th>
                              <th className="min-w-[180px] px-4 py-3">Anggaran &amp; Artefak</th>
                              <th className="w-32 px-4 py-3 whitespace-nowrap">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {goal.programs.map((p) => (
                              <tr key={p.id} className="align-top hover:bg-slate-50/70">
                                <td className="px-4 py-4 font-mono text-xs font-semibold text-[#14532D] whitespace-nowrap">
                                  <div>{p.soCode}</div>
                                  <div className="mt-0.5 text-slate-500 font-normal">{p.paCode}</div>
                                </td>
                                <td className="px-4 py-4">
                                  <p className="font-semibold text-slate-900 leading-snug">
                                    {p.programActivity}
                                  </p>
                                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                                    {p.strategicObjective}
                                  </p>
                                </td>
                                <td className="px-4 py-4">
                                  <p className="text-xs font-semibold text-slate-800">{p.kpi}</p>
                                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                                    {p.uraianKegiatan}
                                  </p>
                                </td>
                                <td className="px-4 py-4">
                                  <p className="text-xs font-medium text-slate-900">{p.picRaw}</p>
                                  <p className="mt-1 text-xs text-slate-500">{p.timeline}</p>
                                </td>
                                <td className="px-4 py-4">
                                  {p.totalBudgetNum > 0 && (
                                    <div className="mb-2 rounded-lg border border-slate-200 bg-[#F4F6F5] p-2.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                          <Wallet className="h-3 w-3 text-[#14532D]" />
                                          Total Estimasi
                                        </span>
                                        <span className="font-mono text-xs font-bold text-[#14532D] tabular-nums whitespace-nowrap">
                                          {formatIdr(p.totalBudgetNum)}
                                        </span>
                                      </div>
                                      <ul className="mt-1.5 space-y-1 border-t border-slate-200 pt-1.5 text-[11px] text-slate-600">
                                        {p.budgetBreakdown.map((item) => (
                                          <li
                                            key={item.id}
                                            className="flex items-start justify-between gap-2"
                                          >
                                            <span className="leading-snug">{item.uraian}</span>
                                            <span className="font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap shrink-0">
                                              {formatIdr(item.amountNum)}
                                            </span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  {renderArtifactContent(p.noteArtefak)}
                                </td>
                                <td className="px-4 py-4 whitespace-nowrap">
                                  <PlanStatusIndicator status={p.status} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Estimated Budget Breakdown (G4) */}
        {activeTab === 'budget' && (
          <div>
            <div className="flex flex-col gap-2 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Rincian Estimasi Anggaran Pengembangan &amp; Maintenance (Goal 4 · RAPB 2026–2027)
                </h3>
                <p className="text-xs text-slate-600">
                  Seluruh pos anggaran fasilitas, IT, Lazmart, Resource, dan Security yang tercantum
                  dalam rencana strategis TA 2026/2027.
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-[#14532D] tabular-nums whitespace-nowrap">
                Total: {formatIdr(summary.totalBudget)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-5 py-3 whitespace-nowrap">Kode</th>
                    <th className="px-5 py-3">Pos Kegiatan &amp; Sarpras</th>
                    <th className="px-5 py-3 whitespace-nowrap">Timeline</th>
                    <th className="px-5 py-3 whitespace-nowrap">Sumber / Catatan</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">Estimasi (Rp)</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">Porsi</th>
                    <th className="px-5 py-3 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {allBudgetRows.map((row) => {
                    const share = Math.round((row.amountNum / Math.max(1, summary.totalBudget)) * 100);
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#14532D] whitespace-nowrap">
                          G4 · {row.soCode} / {row.paCode}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900">{row.uraian}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{row.programActivity}</p>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">{row.timeline}</td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">
                          {row.note || '-'}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatIdr(row.amountNum)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {share}%
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <PlanStatusIndicator status={row.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t border-slate-300 bg-slate-50 font-semibold">
                  <tr>
                    <td colSpan={4} className="px-5 py-3.5 text-right text-xs text-slate-700">
                      Total Estimasi Anggaran Strategic Plan TA 2026/2027
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-base font-bold text-[#14532D] tabular-nums whitespace-nowrap">
                      {formatIdr(summary.totalBudget)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                      100%
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: Target SLA Layanan GA */}
        {activeTab === 'sla' && (
          <div>
            <div className="flex flex-col gap-2 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Target Service Level Agreement (SLA) Layanan General Affairs
                </h3>
                <p className="text-xs text-slate-600">
                  Standar waktu respons awal dan target penyelesaian berdasarkan kategori layanan
                  operasional sekolah.
                </p>
              </div>
              <a
                href="https://docs.google.com/spreadsheets/d/15KnE3ONEx2X1lKRYv_kA3XnAJ6opDf6vIFoiE0O-iAY/edit?usp=sharing"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline whitespace-nowrap shrink-0"
              >
                <span>Buka Dokumen SLA Resmi</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="w-16 px-5 py-3 text-center">No</th>
                    <th className="px-5 py-3">Jenis Layanan</th>
                    <th className="px-5 py-3 whitespace-nowrap">Target Respons Awal</th>
                    <th className="px-5 py-3 whitespace-nowrap">Target Penyelesaian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {GA_SLA_TARGETS.map((sla) => (
                    <tr key={sla.no} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4 text-center font-mono text-xs font-semibold text-slate-400 tabular-nums">
                        {sla.no}
                      </td>
                      <td className="px-5 py-4 font-semibold text-slate-900">
                        {sla.jenisLayanan}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs font-semibold text-[#14532D] whitespace-nowrap">
                        {sla.targetResponsAwal}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-700">
                        {sla.targetPenyelesaian}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: Format Status Monitoring Legend */}
        {activeTab === 'legend' && (
          <div>
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                Format Status Monitoring Program Strategic Plan
              </h3>
              <p className="text-xs text-slate-600">
                Definisi resmi status pemantauan yang digunakan di seluruh matriks program kerja
                General Affairs.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-5 py-3 whitespace-nowrap">Status</th>
                    <th className="px-5 py-3">Makna Status Monitoring</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">
                      Jumlah Saat Ini (TA 26/27)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {STATUS_MONITORING_LEGEND.map((item) => {
                    const count = allPrograms.filter((p) => p.status === item.code).length;
                    return (
                      <tr key={item.code} className="hover:bg-slate-50/70">
                        <td className="px-5 py-4 whitespace-nowrap">
                          <PlanStatusIndicator status={item.code} />
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-700">{item.meaning}</td>
                        <td className="px-5 py-4 text-right font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {count}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (embeddedInPortal) {
    return innerContent;
  }

  return (
    <section id="strategic-plan" className="border-b border-slate-200 bg-white py-16 lg:py-20">
      {innerContent}
    </section>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  KPI_CATEGORIES,
  type IndividualPerformanceDashboardPayload,
  type PositionRecord,
  type SessionInfo,
  type UnitPerformanceDashboardPayload,
  type UnitRecord,
  type UserRecord,
} from '../../shared/schema';
import { api } from '../lib/api';

interface PerformanceDashboardViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

function bandStyle(score: number | null | undefined, isNa = false) {
  if (isNa || score === null || score === undefined) {
    return {
      label: 'Belum Dinilai / N/A',
      badge: 'bg-slate-100 text-slate-600',
      bar: 'bg-slate-300',
    };
  }
  if (score >= 90) {
    return {
      label: 'Target Tercapai',
      badge: 'bg-emerald-50 text-emerald-700',
      bar: 'bg-[#14532D]',
    };
  }
  if (score >= 70) {
    return {
      label: 'Perlu Perhatian',
      badge: 'bg-amber-50 text-amber-800',
      bar: 'bg-amber-500',
    };
  }
  return {
    label: 'Belum Memenuhi Target',
    badge: 'bg-red-50 text-red-700',
    bar: 'bg-red-500',
  };
}

export const PerformanceDashboardView: React.FC<PerformanceDashboardViewProps> = ({
  session,
  onToast,
}) => {
  const role = session.user?.role_code || 'STAFF';
  const isCrossUnit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const [activeTab, setActiveTab] = useState<'unit' | 'individual'>(
    role === 'STAFF' ? 'individual' : 'unit'
  );
  const [periodMode, setPeriodMode] = useState<'month' | 'quarter' | 'semester' | 'year' | 'all'>('month');
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [filterUnit, setFilterUnit] = useState(isCrossUnit ? '' : session.user?.unit_id || '');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterUser, setFilterUser] = useState('');
  const [filterPosition, setFilterPosition] = useState('');
  const [includeTest, setIncludeTest] = useState(false);

  const [unitDash, setUnitDash] = useState<UnitPerformanceDashboardPayload | null>(null);
  const [indDash, setIndDash] = useState<IndividualPerformanceDashboardPayload | null>(null);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [unitRes, userRes, posRes] = await Promise.all([
        api.getUnits(),
        api.getUsers(),
        api.getPositions(),
      ]);
      setUnits(unitRes.units.filter((u) => u.status !== 'Archived'));
      setUsers(userRes.users.filter((u) => u.status === 'Aktif'));
      setPositions(posRes.positions.filter((p) => p.status !== 'Archived'));

      if (role !== 'STAFF') {
        const uDash = await api.getUnitPerformanceDashboard({
          period,
          period_mode: periodMode,
          unit_id: isCrossUnit ? filterUnit || undefined : undefined,
          category: filterCategory || undefined,
          include_test: includeTest,
        });
        setUnitDash(uDash);
      }

      const iDash = await api.getIndividualPerformanceDashboard({
        period,
        unit_id: isCrossUnit ? filterUnit || undefined : undefined,
        user_id: role !== 'STAFF' ? filterUser || undefined : undefined,
        position_id: filterPosition || undefined,
        include_test: includeTest,
      });
      setIndDash(iDash);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat Performance Dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [
    filterCategory,
    filterPosition,
    filterUnit,
    filterUser,
    includeTest,
    isCrossUnit,
    onToast,
    period,
    periodMode,
    role,
  ]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleModeChange = (nextMode: 'month' | 'quarter' | 'semester' | 'year' | 'all') => {
    setPeriodMode(nextMode);
    const year = new Date().getFullYear();
    if (nextMode === 'month') setPeriod(new Date().toISOString().slice(0, 7));
    else if (nextMode === 'quarter') setPeriod(`${year}-Q1`);
    else if (nextMode === 'semester') setPeriod(`${year}-S1`);
    else if (nextMode === 'year') setPeriod(`${year}`);
    else setPeriod('all');
  };

  const overall = unitDash?.overall;
  const charts = unitDash?.charts;
  const maxTrendScore = 100;
  const totalCatCount = Math.max(
    1,
    charts?.category_distribution.reduce((s, c) => s + c.count, 0) || 1
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Performance Dashboard</h2>
          <p className="mt-1 text-xs text-slate-500">
            Pemantauan kinerja Unit GA dan Individu berbasis realisasi KPI terverifikasi dan integrasi operasional Phase 4.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {role !== 'STAFF' && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('unit')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition ${
                  activeTab === 'unit' ? 'bg-[#14532D] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Unit Performance</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('individual')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition ${
                  activeTab === 'individual' ? 'bg-[#14532D] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Individual Performance</span>
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Perbarui</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs sm:grid-cols-2 lg:grid-cols-6">
        <select
          value={periodMode}
          onChange={(e) => handleModeChange(e.target.value as 'month' | 'quarter' | 'semester' | 'year' | 'all')}
          className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
        >
          <option value="month">Bulanan</option>
          <option value="quarter">Kuartalan</option>
          <option value="semester">Semesteran</option>
          <option value="year">Tahunan</option>
          <option value="all">Semua Periode</option>
        </select>

        {periodMode === 'month' ? (
          <input
            type="month"
            value={period.length === 7 ? period : ''}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
          />
        ) : (
          <input
            type="text"
            value={period}
            disabled={periodMode === 'all'}
            onChange={(e) => setPeriod(e.target.value)}
            placeholder="2026-Q1 / 2026-S1 / 2026"
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900 disabled:bg-slate-50"
          />
        )}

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

        {activeTab === 'unit' ? (
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
          >
            <option value="">Semua Kategori KPI</option>
            {KPI_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        ) : (
          <>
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
              value={filterPosition}
              onChange={(e) => setFilterPosition(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
            >
              <option value="">Semua Jabatan</option>
              {positions
                .filter((p) => !filterUnit || p.unit_id === filterUnit)
                .map((p) => (
                  <option key={p.position_id} value={p.position_id}>{p.position_name}</option>
                ))}
            </select>
          </>
        )}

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

      {/* UNIT PERFORMANCE TAB */}
      {activeTab === 'unit' && unitDash && overall && charts && (
        <>
          {/* Summary KPI Metric Cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Unit Performance Score</span>
                <Award className="h-4 w-4 text-[#14532D]" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {overall.avg_unit_score}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Dari {overall.total_units} Unit GA
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Target Achievement</span>
                <TrendingUp className="h-4 w-4 text-emerald-700" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-[#14532D]">
                {overall.target_achievement_pct}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Rata-rata capaian indikator
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>KPI Tercapai vs Tidak</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {overall.achieved_kpis} / {overall.not_achieved_kpis}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                N/A: {overall.na_kpis} dari {overall.total_kpis} KPI
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Operational Compliance</span>
                <ClipboardCheck className="h-4 w-4 text-emerald-700" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {overall.operational_compliance_pct !== null ? `${overall.operational_compliance_pct}%` : 'Belum Ada'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Checklist terverifikasi Phase 4
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Work Completion Rate</span>
                <CheckCircle2 className="h-4 w-4 text-[#14532D]" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {overall.work_completion_pct !== null ? `${overall.work_completion_pct}%` : 'Belum Ada'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Penugasan kerja Phase 4
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Service & Improvement</span>
                <UserCheck className="h-4 w-4 text-emerald-700" />
              </div>
              <div className="mt-2 text-lg font-bold tabular-nums text-slate-900">
                {overall.service_performance_score ?? '-'} / {overall.improvement_performance_score ?? '-'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Skor Service / Improvement
              </div>
            </div>
          </div>

          {/* 6 Unit Scorecards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {unitDash.unit_cards.map((u) => {
              const band = bandStyle(u.total_score, u.kpi_count === 0);
              return (
                <div key={u.unit_id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] font-semibold text-slate-400">{u.unit_code}</div>
                      <h3 className="text-sm font-bold text-slate-900">{u.unit_name}</h3>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold tabular-nums text-[#14532D]">{u.total_score}</div>
                      <div className="text-[11px] font-semibold text-slate-600">{u.performance_category}</div>
                    </div>
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${band.bar}`}
                      style={{ width: `${Math.min(100, Math.max(0, u.total_score))}%` }}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className={`rounded px-2 py-0.5 font-semibold ${band.badge}`}>{band.label}</span>
                    <span className="tabular-nums text-slate-600">
                      Tercapai {u.achieved_count}/{u.kpi_count} · Bobot {u.total_weight}%
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                    <div>Checklist: {u.operational_compliance_pct !== null ? `${u.operational_compliance_pct}%` : '-'}</div>
                    <div>Work Rate: {u.work_completion_pct !== null ? `${u.work_completion_pct}%` : '-'}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 6 Charts Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Chart 1: Bar Chart Perbandingan Skor Antar Unit */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900">1. Perbandingan Skor Kinerja Antar Unit GA</h3>
              <p className="text-[11px] text-slate-500">Skor tertimbang terverifikasi (skala 0–100)</p>
              <div className="mt-4 space-y-3">
                {charts.unit_comparison.map((u) => {
                  const b = bandStyle(u.score, u.category === 'Belum Ada Data');
                  return (
                    <div key={u.unit_id} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-800">{u.unit_name}</span>
                        <span className="font-bold tabular-nums text-slate-900">
                          {u.score} ({u.category})
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${b.bar}`}
                          style={{ width: `${Math.min(100, Math.max(2, u.score))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart 2: Line Chart Tren Kinerja Bulanan */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900">2. Tren Kinerja Bulanan vs Target</h3>
              <p className="text-[11px] text-slate-500">Pergerakan rata-rata skor KPI per bulan</p>
              {charts.monthly_trend.length === 0 ? (
                <div className="mt-8 py-10 text-center text-xs text-slate-400">
                  Belum ada data tren bulanan terverifikasi.
                </div>
              ) : (
                <div className="mt-4">
                  <svg viewBox="0 0 420 170" className="h-44 w-full overflow-visible">
                    <line x1="35" y1="20" x2="405" y2="20" stroke="#94a3b8" strokeDasharray="4 4" strokeWidth="1" />
                    <text x="2" y="24" fontSize="10" fill="#64748b">100</text>
                    <line x1="35" y1="80" x2="405" y2="80" stroke="#e2e8f0" strokeWidth="1" />
                    <text x="6" y="84" fontSize="10" fill="#64748b">50</text>
                    <line x1="35" y1="140" x2="405" y2="140" stroke="#cbd5e1" strokeWidth="1" />
                    <text x="12" y="144" fontSize="10" fill="#64748b">0</text>
                    {charts.monthly_trend.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#14532D"
                        strokeWidth="2.5"
                        points={charts.monthly_trend
                          .map((pt, i) => {
                            const x = 45 + (i * 340) / Math.max(1, charts.monthly_trend.length - 1);
                            const y = 140 - (Math.min(100, pt.score) / maxTrendScore) * 120;
                            return `${x},${y}`;
                          })
                          .join(' ')}
                      />
                    )}
                    {charts.monthly_trend.map((pt, i) => {
                      const x =
                        charts.monthly_trend.length === 1
                          ? 215
                          : 45 + (i * 340) / Math.max(1, charts.monthly_trend.length - 1);
                      const y = 140 - (Math.min(100, pt.score) / maxTrendScore) * 120;
                      return (
                        <g key={pt.period}>
                          <circle cx={x} cy={y} r="4.5" fill="#14532D" stroke="#ffffff" strokeWidth="1.5" />
                          <text x={x} y={y - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill="#14532D">
                            {pt.score}
                          </text>
                          <text x={x} y="158" textAnchor="middle" fontSize="9.5" fill="#475569">
                            {pt.period}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}
            </div>

            {/* Chart 3: Perbandingan Target vs Realisasi per Indikator */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900">3. Perbandingan Target vs Realisasi</h3>
              <p className="text-[11px] text-slate-500">Indikator unit aktif beserta status capaian</p>
              <div className="mt-4 max-h-64 space-y-2.5 overflow-y-auto pr-1 text-xs">
                {charts.target_vs_actual.length === 0 ? (
                  <div className="py-8 text-center text-slate-400">Belum ada indikator unit disetujui.</div>
                ) : (
                  charts.target_vs_actual.slice(0, 10).map((item, idx) => {
                    const b = bandStyle(item.kpi_score, item.status_band === 'na');
                    return (
                      <div key={`${item.kpi_code}-${idx}`} className="rounded-lg border border-slate-100 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-slate-800">
                            [{item.unit_code}] {item.kpi_name}
                          </span>
                          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${b.badge}`}>
                            {b.label}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums text-slate-500">
                          <span>Target: {item.target} · Aktual: {item.status_band === 'na' ? 'N/A' : item.actual}</span>
                          <span className="font-bold text-slate-800">
                            Skor: {item.kpi_score !== null ? `${item.kpi_score}%` : 'N/A'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Chart 4 & 5: Top 5 KPI & Underperforming KPI */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-bold text-slate-900">4. Top KPI Terbaik</h3>
                <div className="mt-3 space-y-2 text-xs">
                  {charts.top_kpis.length === 0 ? (
                    <div className="py-6 text-center text-slate-400">Belum ada data.</div>
                  ) : (
                    charts.top_kpis.map((k, idx) => (
                      <div key={`${k.kpi_code}-${idx}`} className="flex items-center justify-between rounded-lg bg-emerald-50/60 px-3 py-2">
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-semibold text-slate-900">{k.kpi_name}</div>
                          <div className="text-[11px] text-slate-500">{k.unit_name}</div>
                        </div>
                        <div className="shrink-0 font-bold tabular-nums text-[#14532D]">{k.kpi_score}%</div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-bold text-slate-900">5. KPI Perlu Perhatian (&lt; 80%)</h3>
                <div className="mt-3 space-y-2 text-xs">
                  {charts.underperforming_kpis.length === 0 ? (
                    <div className="py-6 text-center text-emerald-700">Semua KPI dinilai berada &ge; 80%.</div>
                  ) : (
                    charts.underperforming_kpis.map((k, idx) => (
                      <div key={`${k.kpi_code}-${idx}`} className="flex items-center justify-between rounded-lg bg-amber-50/70 px-3 py-2">
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-semibold text-slate-900">{k.kpi_name}</div>
                          <div className="text-[11px] text-slate-500">
                            Target {k.target} · Aktual {k.actual}
                          </div>
                        </div>
                        <div className="shrink-0 font-bold tabular-nums text-amber-800">{k.kpi_score}%</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Chart 6: Distribusi Kategori Kinerja */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">6. Distribusi Kategori Penilaian Kinerja Unit</h3>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {charts.category_distribution.map((cat) => (
                <div key={cat.category_name} className="rounded-lg border border-slate-200 p-3">
                  <div className="text-xs font-semibold text-slate-700">{cat.category_name}</div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-xl font-bold tabular-nums text-slate-900">{cat.count}</span>
                    <span className="text-[11px] tabular-nums text-slate-500">
                      {Math.round((cat.count / totalCatCount) * 100)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* INDIVIDUAL PERFORMANCE TAB */}
      {activeTab === 'individual' && indDash && (
        <div className="space-y-5">
          {indDash.profiles.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Belum ada penetapan KPI Individu yang disetujui untuk filter yang dipilih.
            </div>
          ) : (
            indDash.profiles.map((prof) => {
              const band = bandStyle(prof.total_score, prof.indicator_count === 0);
              return (
                <div key={prof.user_id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{prof.full_name}</h3>
                      <div className="mt-0.5 text-xs text-slate-600">
                        {prof.unit_name} · {prof.position_name} · Periode {prof.period}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="text-right">
                        <div className="text-[11px] text-slate-500">Total Skor Akhir</div>
                        <div className="text-2xl font-bold tabular-nums text-[#14532D]">{prof.total_score}</div>
                      </div>
                      <div className="space-y-1 text-right">
                        <span className={`inline-block rounded px-2.5 py-0.5 text-xs font-bold ${band.badge}`}>
                          {prof.performance_category}
                        </span>
                        <div className="text-[11px] text-slate-500">Status Review: {prof.review_status}</div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">KPI Tercapai (&ge;90)</div>
                      <div className="mt-1 font-bold tabular-nums text-emerald-700">{prof.achieved_count} Indikator</div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Belum Tercapai</div>
                      <div className="mt-1 font-bold tabular-nums text-amber-800">{prof.not_achieved_count} Indikator</div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Tidak Berlaku (N/A)</div>
                      <div className="mt-1 font-bold tabular-nums text-slate-700">{prof.not_applicable_count} Indikator</div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Total Bobot Paket</div>
                      <div className={`mt-1 font-bold tabular-nums ${prof.weight_valid ? 'text-[#14532D]' : 'text-amber-700'}`}>
                        {prof.total_weight}% {prof.weight_valid ? '(Valid)' : '(Harus 100%)'}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
                        <tr>
                          <th className="px-3 py-2.5">Indikator KPI</th>
                          <th className="px-3 py-2.5 text-right">Target</th>
                          <th className="px-3 py-2.5 text-right">Realisasi</th>
                          <th className="px-3 py-2.5 text-right">Skor KPI</th>
                          <th className="px-3 py-2.5 text-right">Bobot / Efektif</th>
                          <th className="px-3 py-2.5 text-right">Skor Tertimbang</th>
                          <th className="px-3 py-2.5">Verifikasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {prof.items.map((item) => (
                          <tr key={item.kpi_assignment_id}>
                            <td className="px-3 py-2.5">
                              <div className="font-mono text-[11px] text-[#14532D]">{item.kpi_code}</div>
                              <div className="font-semibold text-slate-900">{item.kpi_name}</div>
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums">
                              {item.target} {item.measurement_unit}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                              {item.is_na ? 'N/A' : `${item.actual_value} ${item.measurement_unit}`}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                              {item.is_na ? 'N/A' : `${item.kpi_score}%`}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                              {item.weight}% / {item.effective_weight}%
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold tabular-nums text-[#14532D]">
                              {item.weighted_score}
                            </td>
                            <td className="px-3 py-2.5 text-[11px]">{item.verification_status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

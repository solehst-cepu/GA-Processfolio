import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import {
  WORK_ASSIGNMENT_STATUSES,
  WORK_CATEGORIES,
  WORK_PRIORITIES,
  type SessionInfo,
  type UnitRecord,
  type UserRecord,
  type WorkMonitoringDashboardPayload,
} from '../../shared/schema';
import { api } from '../lib/api';

interface WorkMonitoringViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  onOpenWorkAssignment?: (workId: string) => void;
}

export const WorkMonitoringView: React.FC<WorkMonitoringViewProps> = ({
  session,
  onToast,
  onOpenWorkAssignment,
}) => {
  const role = session.user?.role_code || 'STAFF';
  const isCrossUnit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const [period, setPeriod] = useState('all');
  const [unitId, setUnitId] = useState('');
  const [userId, setUserId] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState('');

  const [payload, setPayload] = useState<WorkMonitoringDashboardPayload | null>(null);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadMonitoring = useCallback(async () => {
    setLoading(true);
    try {
      const [monRes, unitRes, userRes] = await Promise.all([
        api.getWorkMonitoringDashboard({
          period,
          unit_id: isCrossUnit ? unitId : undefined,
          user_id: role !== 'STAFF' ? userId : undefined,
          work_category: category,
          priority,
          status,
        }),
        api.getUnits(),
        api.getUsers(),
      ]);
      setPayload(monRes);
      setUnits(unitRes.units.filter((u) => u.status !== 'Archived'));
      setUsers(userRes.users.filter((u) => u.status === 'Aktif'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat data monitoring kerja.', 'error');
    } finally {
      setLoading(false);
    }
  }, [category, isCrossUnit, onToast, period, priority, role, status, unitId, userId]);

  useEffect(() => {
    void loadMonitoring();
  }, [loadMonitoring]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);

  const resetFilters = () => {
    setPeriod('all');
    setUnitId('');
    setUserId('');
    setCategory('');
    setPriority('');
    setStatus('');
  };

  if (loading && !payload) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
      </div>
    );
  }

  const k = payload?.kpis;
  const c = payload?.charts;
  const maxUnitTotal = Math.max(1, ...(c?.by_unit.map((u) => u.total) || [1]));
  const maxPeriodCount = Math.max(1, ...(c?.completed_by_period.map((p) => p.count) || [1]));
  const maxOverdueUnit = Math.max(1, ...(c?.overdue_by_unit.map((u) => u.count) || [1]));
  const maxWoCat = Math.max(1, ...(c?.work_orders_by_category.map((x) => x.count) || [1]));
  const totalStatusCount = Math.max(
    1,
    ...(c?.by_status.reduce((sum, s) => sum + s.count, 0) ? [c.by_status.reduce((sum, s) => sum + s.count, 0)] : [1])
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Work Monitoring Dashboard</h2>
          <p className="mt-1 text-xs text-slate-500">
            Pemantauan real-time pelaksanaan penugasan, Work Order, Work Logs, dan kepatuhan checklist seluruh unit GA.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[40px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Reset Filter
          </button>
          <button
            type="button"
            onClick={() => void loadMonitoring()}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* 6 Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          aria-label="Filter periode"
          className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800"
        >
          <option value="all">Semua Periode</option>
          <option value="today">Hari Ini</option>
          <option value="week">7 Hari Terakhir</option>
          <option value="month">Bulan Ini</option>
        </select>

        {isCrossUnit ? (
          <select
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            aria-label="Filter unit"
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800"
          >
            <option value="">Semua Unit GA</option>
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.unit_code} — {u.unit_name}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex min-h-[42px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-600">
            {session.unit?.unit_name || 'Unit Saya'}
          </div>
        )}

        {role !== 'STAFF' ? (
          <select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            aria-label="Filter petugas"
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800"
          >
            <option value="">Semua Petugas</option>
            {users
              .filter((u) => isCrossUnit || u.unit_id === session.unit?.unit_id)
              .map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.full_name}
                </option>
              ))}
          </select>
        ) : (
          <div className="flex min-h-[42px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-600">
            Petugas: {session.user?.full_name}
          </div>
        )}

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter jenis pekerjaan"
          className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800"
        >
          <option value="">Semua Jenis Pekerjaan</option>
          {WORK_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          aria-label="Filter prioritas"
          className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800"
        >
          <option value="">Semua Prioritas</option>
          {WORK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter status"
          className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800"
        >
          <option value="">Semua Status</option>
          {WORK_ASSIGNMENT_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* KPI Summary Cards */}
      {k && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Penugasan Aktif</span>
              <ClipboardCheck className="h-4 w-4 text-[#14532D]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {k.total_assignments}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Belum mulai: {k.not_started} · Proses: {k.in_progress}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Selesai &amp; Verifikasi</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
              {k.completed}{' '}
              <span className="text-sm font-semibold text-slate-500">({k.completion_pct}%)</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Menunggu verifikasi: {k.awaiting_verification}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Melewati Deadline &amp; Pending</span>
              <AlertTriangle className="h-4 w-4 text-red-600" />
            </div>
            <p
              className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
                k.overdue > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {k.overdue}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Pending/Ditolak: {k.pending} · WO Terbuka: {k.open_work_orders}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Work Logs &amp; Kepatuhan</span>
              <FileText className="h-4 w-4 text-[#14532D]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {k.avg_checklist_compliance_pct !== null
                ? `${k.avg_checklist_compliance_pct}%`
                : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Work Log: {k.total_work_logs} · Work Order: {k.total_work_orders}
            </p>
          </div>
        </div>
      )}

      {/* 6 Charts */}
      {c && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* 1. Pekerjaan per Status */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">1. Distribusi Pekerjaan per Status</h3>
            <div className="mt-4 space-y-2.5">
              {c.by_status.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">Belum ada data penugasan.</p>
              ) : (
                c.by_status.map((item) => {
                  const pct = Math.round((item.count / totalStatusCount) * 100);
                  return (
                    <div key={item.status}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{item.status}</span>
                        <span className="font-mono text-slate-600 tabular-nums">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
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
          </div>

          {/* 2. Pekerjaan per Unit */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">
              2. Pekerjaan per Unit (Total vs Selesai)
            </h3>
            <div className="mt-4 space-y-3">
              {c.by_unit.map((u) => {
                const totalW = Math.round((u.total / maxUnitTotal) * 100);
                const compW = u.total > 0 ? Math.round((u.completed / u.total) * totalW) : 0;
                return (
                  <div key={u.unit_id}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {u.unit_code} — {u.unit_name}
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {u.completed}/{u.total} selesai
                      </span>
                    </div>
                    <div className="mt-1 relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-emerald-200"
                        style={{ width: `${totalW}%` }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-[#14532D]"
                        style={{ width: `${compW}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Pekerjaan Selesai per Periode */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">3. Pekerjaan Selesai per Periode</h3>
            {c.completed_by_period.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                Belum ada pekerjaan berstatus Completed pada periode ini.
              </p>
            ) : (
              <div className="mt-5 flex h-44 items-end gap-3 border-b border-slate-200 pb-2">
                {c.completed_by_period.map((pt) => {
                  const hPct = Math.max(8, Math.round((pt.count / maxPeriodCount) * 100));
                  return (
                    <div key={pt.period} className="flex flex-1 flex-col items-center gap-1">
                      <span className="font-mono text-xs font-semibold text-[#14532D]">{pt.count}</span>
                      <div className="flex h-28 w-full items-end justify-center">
                        <div
                          className="w-full max-w-[40px] rounded-t-md bg-[#14532D]"
                          style={{ height: `${hPct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">{pt.period}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. Pekerjaan Terlambat per Unit */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">4. Pekerjaan Melewati Deadline per Unit</h3>
            <div className="mt-4 space-y-3">
              {c.overdue_by_unit.map((u) => {
                const wPct = u.count > 0 ? Math.round((u.count / maxOverdueUnit) * 100) : 0;
                return (
                  <div key={u.unit_code}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {u.unit_code} — {u.unit_name}
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          u.count > 0 ? 'text-red-700' : 'text-slate-500'
                        }`}
                      >
                        {u.count}
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-red-600"
                        style={{ width: `${wPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5. Kepatuhan Checklist per Unit */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">5. Kepatuhan Checklist per Unit</h3>
            <div className="mt-4 space-y-3">
              {c.checklist_compliance_by_unit.map((u) => (
                <div key={u.unit_code}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">
                      {u.unit_code} — {u.unit_name}
                    </span>
                    <span className="font-mono font-semibold text-[#14532D] tabular-nums">
                      {u.compliance_pct !== null ? `${u.compliance_pct}%` : 'N/A'} ({u.submissions})
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-600"
                      style={{ width: `${u.compliance_pct ?? 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 6. Work Order per Kategori */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-[#14532D]" />
              <h3 className="text-sm font-bold text-slate-900">6. Work Order per Kategori Masalah</h3>
            </div>
            <div className="mt-4 space-y-3">
              {c.work_orders_by_category.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">Belum ada Work Order.</p>
              ) : (
                c.work_orders_by_category.map((item) => {
                  const wPct = Math.round((item.count / maxWoCat) * 100);
                  return (
                    <div key={item.category}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{item.category}</span>
                        <span className="font-mono font-semibold text-slate-700 tabular-nums">
                          {item.count}
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-amber-600"
                          style={{ width: `${wPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Overdue Assignments Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-red-600" />
          <h3 className="text-sm font-bold text-slate-900">
            Daftar Pekerjaan Melewati Deadline ({payload?.overdue_works.length || 0})
          </h3>
        </div>
        {!payload?.overdue_works.length ? (
          <p className="mt-4 text-xs text-slate-500">
            Tidak ada penugasan yang melewati batas waktu saat ini.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4">Nomor &amp; Judul</th>
                  <th className="py-2 pr-4">Unit</th>
                  <th className="py-2 pr-4">Penanggung Jawab</th>
                  <th className="py-2 pr-4">Deadline</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payload.overdue_works.map((w) => (
                  <tr key={w.work_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4">
                      <p className="font-mono font-semibold text-[#14532D]">{w.work_number}</p>
                      <p className="font-medium text-slate-900">{w.title}</p>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">
                      {unitMap.get(w.unit_id)?.unit_name || w.unit_id}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">
                      {userMap.get(w.responsible_user_id)?.full_name || w.responsible_user_id}
                    </td>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-red-700">
                      {w.due_date}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">{w.status}</td>
                    <td className="py-2.5 text-right">
                      {onOpenWorkAssignment && (
                        <button
                          type="button"
                          onClick={() => onOpenWorkAssignment(w.work_id)}
                          className="font-semibold text-[#14532D] hover:underline"
                        >
                          Tinjau →
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

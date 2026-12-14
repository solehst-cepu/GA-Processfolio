import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Edit3,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  KPI_DIRECTIONS,
  KPI_PERIOD_FREQUENCIES,
  type JobDescriptionRecord,
  type KpiAssignmentRecord,
  type KpiIndicatorRecord,
  type PositionRecord,
  type SessionInfo,
  type UnitRecord,
  type UserRecord,
} from '../../shared/schema';
import { api } from '../lib/api';

interface KpiAssignmentsViewProps {
  level: 'UNIT' | 'INDIVIDUAL';
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const KpiAssignmentsView: React.FC<KpiAssignmentsViewProps> = ({
  level,
  session,
  onToast,
}) => {
  const role = session.user?.role_code || 'STAFF';
  const isManagerOrAdmin = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';
  const canPropose = role !== 'STAFF';

  const [assignments, setAssignments] = useState<
    Array<KpiAssignmentRecord & { indicator: KpiIndicatorRecord | null }>
  >([]);
  const [weightTotals, setWeightTotals] = useState<
    Record<string, { totalWeight: number; valid: boolean; count: number }>
  >({});
  const [indicators, setIndicators] = useState<KpiIndicatorRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [jds, setJds] = useState<JobDescriptionRecord[]>([]);

  const [filterUnit, setFilterUnit] = useState(
    isManagerOrAdmin ? '' : session.user?.unit_id || ''
  );
  const [filterUser, setFilterUser] = useState('');
  const [filterPeriod, setFilterPeriod] = useState('Bulanan');
  const [includeTest, setIncludeTest] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KpiAssignmentRecord | null>(null);
  const [formState, setFormState] = useState({
    kpi_id: '',
    unit_id: session.user?.unit_id || '',
    user_id: '',
    position_id: '',
    job_description_id: '',
    target: '90',
    weight: '20',
    measurement_period: 'Bulanan',
    direction: 'Higher is Better',
    max_cap_pct: '100',
    minimum_standard: '',
    maximum_standard: '',
    effective_date: new Date().toISOString().slice(0, 10),
    expiry_date: '',
    approve_now: true,
    is_test_data: false,
  });

  // Revise Modal
  const [reviseTarget, setReviseTarget] = useState<KpiAssignmentRecord | null>(null);
  const [reviseForm, setReviseForm] = useState({
    target: '',
    weight: '',
    revision_notes: '',
  });

  // Copy Template Modal
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copyForm, setCopyForm] = useState({
    unit_id: session.user?.unit_id || '',
    user_id: '',
    position_id: '',
    measurement_period: 'Bulanan',
    is_test_data: false,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [asgRes, masterRes, unitRes, userRes, posRes, jdRes] = await Promise.all([
        api.getKpiAssignments({
          level,
          unit_id: isManagerOrAdmin ? filterUnit : undefined,
          user_id: level === 'INDIVIDUAL' && filterUser ? filterUser : undefined,
          period: filterPeriod || undefined,
          include_test: includeTest,
        }),
        api.getKpiMasterData({ status: 'Aktif' }),
        api.getUnits(),
        api.getUsers(),
        api.getPositions(),
        api.getJobDescriptions(),
      ]);
      setAssignments(asgRes.assignments);
      setWeightTotals(asgRes.weightTotals);
      setIndicators(masterRes.indicators.filter((i) => i.status === 'Aktif'));
      setUnits(unitRes.units.filter((u) => u.status !== 'Archived'));
      setUsers(userRes.users.filter((u) => u.status === 'Aktif'));
      setPositions(posRes.positions.filter((p) => p.status !== 'Archived'));
      setJds(jdRes.jobDescriptions.filter((j) => j.status !== 'Archived'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat penetapan KPI.', 'error');
    } finally {
      setLoading(false);
    }
  }, [filterPeriod, filterUnit, filterUser, includeTest, isManagerOrAdmin, level, onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);
  const posMap = useMemo(() => new Map(positions.map((p) => [p.position_id, p])), [positions]);

  const packageEntries = useMemo(() => {
    return Object.entries(weightTotals).map(([key, meta]) => {
      const [pkgLevel, uId, usrId, mPeriod] = key.split('|');
      return {
        key,
        level: pkgLevel,
        unit_id: uId,
        unit_name: unitMap.get(uId)?.unit_name || uId,
        user_id: usrId,
        user_name: usrId ? userMap.get(usrId)?.full_name || usrId : '',
        period: mPeriod,
        ...meta,
      };
    });
  }, [unitMap, userMap, weightTotals]);

  const openCreateModal = () => {
    const defaultUnit = filterUnit || units[0]?.unit_id || session.user?.unit_id || '';
    const unitInds = indicators.filter((i) => !defaultUnit || i.unit_id === defaultUnit);
    const firstInd = unitInds[0] || indicators[0];
    setEditing(null);
    setFormState({
      kpi_id: firstInd?.kpi_id || '',
      unit_id: defaultUnit,
      user_id: level === 'INDIVIDUAL' ? filterUser || users.find((u) => u.unit_id === defaultUnit)?.user_id || '' : '',
      position_id: firstInd?.position_id || '',
      job_description_id: firstInd?.jd_id || '',
      target: firstInd?.target_value || '90',
      weight: firstInd?.weight_pct || '20',
      measurement_period: filterPeriod || 'Bulanan',
      direction: firstInd?.direction || 'Higher is Better',
      max_cap_pct: firstInd?.max_cap_pct || '100',
      minimum_standard: '',
      maximum_standard: '',
      effective_date: new Date().toISOString().slice(0, 10),
      expiry_date: '',
      approve_now: isManagerOrAdmin,
      is_test_data: includeTest,
    });
    setModalOpen(true);
  };

  const openEditModal = (asg: KpiAssignmentRecord) => {
    setEditing(asg);
    setFormState({
      kpi_id: asg.kpi_id,
      unit_id: asg.unit_id,
      user_id: asg.user_id,
      position_id: asg.position_id,
      job_description_id: asg.job_description_id,
      target: asg.target,
      weight: asg.weight,
      measurement_period: asg.measurement_period,
      direction: asg.direction,
      max_cap_pct: asg.max_cap_pct || '100',
      minimum_standard: asg.minimum_standard,
      maximum_standard: asg.maximum_standard,
      effective_date: asg.effective_date,
      expiry_date: asg.expiry_date,
      approve_now: false,
      is_test_data: asg.is_test_data === 'true',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.updateKpiAssignment(editing.kpi_assignment_id, formState);
        onToast('Penetapan KPI berhasil diperbarui.');
      } else {
        await api.createKpiAssignment({
          ...formState,
          assignment_level: level,
        });
        onToast(
          isManagerOrAdmin && formState.approve_now
            ? 'Target & bobot KPI ditetapkan dan disetujui.'
            : 'Usulan target KPI dikirim untuk persetujuan GA Manager.'
        );
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan penetapan KPI.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (asg: KpiAssignmentRecord) => {
    try {
      await api.approveKpiAssignment(asg.kpi_assignment_id, 'Disetujui oleh GA Manager');
      onToast('Penetapan KPI berhasil disetujui dan dikunci.');
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyetujui penetapan KPI.', 'error');
    }
  };

  const handleSubmitRevise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviseTarget) return;
    setSaving(true);
    try {
      await api.reviseKpiAssignment(reviseTarget.kpi_assignment_id, reviseForm);
      onToast('Permintaan revisi target & bobot KPI berhasil diajukan.');
      setReviseTarget(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengajukan revisi KPI.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyTemplates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.copyKpiTemplatesToAssignment({
        ...copyForm,
        assignment_level: level,
      });
      onToast(res.notice || `${res.createdCount} indikator disalin dengan status Pending Approval.`);
      setCopyModalOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyalin template KPI.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {level === 'UNIT' ? 'Unit KPI — Penetapan Target & Bobot Unit' : 'Individual KPI — Penetapan KPI Pegawai'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {level === 'UNIT'
              ? 'Tetapkan indikator, target, dan bobot kinerja tingkat Unit GA. Total bobot paket unit wajib 100%.'
              : 'Tetapkan KPI individu per staf dan jabatan terhubung ke Job Description. Total bobot paket individu wajib 100%.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
          {canPropose && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCopyForm({
                    unit_id: filterUnit || units[0]?.unit_id || session.user?.unit_id || '',
                    user_id: level === 'INDIVIDUAL' ? filterUser : '',
                    position_id: '',
                    measurement_period: filterPeriod || 'Bulanan',
                    is_test_data: includeTest,
                  });
                  setCopyModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-emerald-100"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Salin dari Template</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isManagerOrAdmin ? 'Tetapkan KPI' : 'Usulkan KPI'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
        {isManagerOrAdmin && (
          <select
            value={filterUnit}
            onChange={(e) => setFilterUnit(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900 focus:border-[#14532D] focus:outline-none"
          >
            <option value="">Semua Unit GA</option>
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>{u.unit_name}</option>
            ))}
          </select>
        )}
        {level === 'INDIVIDUAL' && role !== 'STAFF' && (
          <select
            value={filterUser}
            onChange={(e) => setFilterUser(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900 focus:border-[#14532D] focus:outline-none"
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
          value={filterPeriod}
          onChange={(e) => setFilterPeriod(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900 focus:border-[#14532D] focus:outline-none"
        >
          <option value="">Semua Frekuensi Periode</option>
          {KPI_PERIOD_FREQUENCIES.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>

        {isManagerOrAdmin && (
          <label className="ml-auto inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={includeTest}
              onChange={(e) => setIncludeTest(e.target.checked)}
              className="rounded border-slate-300 text-[#14532D]"
            />
            <span>Mode Data Uji (TEST)</span>
          </label>
        )}
      </div>

      {/* Weight Validator Summary Cards */}
      {packageEntries.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {packageEntries.map((pkg) => (
            <div
              key={pkg.key}
              className={`rounded-xl border p-4 ${
                pkg.valid ? 'border-emerald-200 bg-emerald-50/50' : 'border-amber-200 bg-amber-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {pkg.user_name ? `${pkg.user_name} (${pkg.unit_name})` : pkg.unit_name}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    Periode {pkg.period} · {pkg.count} Indikator
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                    pkg.valid ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {pkg.valid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                  {pkg.totalWeight}% / 100%
                </span>
              </div>
              {!pkg.valid && (
                <p className="mt-2 text-[11px] text-amber-800">
                  Total bobot paket belum mencapai 100%. Penilaian kinerja tidak dapat difinalisasi sebelum total bobot tepat 100%.
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Assignments Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Unit / Pegawai</th>
                <th className="px-4 py-3">Indikator KPI</th>
                <th className="px-4 py-3 text-right">Target & Arah</th>
                <th className="px-4 py-3 text-right">Bobot & Cap</th>
                <th className="px-4 py-3">Periode Berlaku</th>
                <th className="px-4 py-3">Persetujuan</th>
                {canPropose && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={canPropose ? 7 : 6} className="px-4 py-8 text-center text-slate-500">
                    Belum ada penetapan {level === 'UNIT' ? 'KPI Unit' : 'KPI Individu'}. Gunakan tombol "Salin dari Template" atau "Tetapkan KPI".
                  </td>
                </tr>
              ) : (
                assignments.map((asg) => {
                  const uName = unitMap.get(asg.unit_id)?.unit_name || asg.unit_id;
                  const usrName = asg.user_id ? userMap.get(asg.user_id)?.full_name || asg.user_id : '';
                  const posName = asg.position_id ? posMap.get(asg.position_id)?.position_name || '' : '';
                  const isApproved = asg.approval_status === 'Approved';
                  return (
                    <tr key={asg.kpi_assignment_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-slate-900">{usrName || uName}</div>
                        {usrName && <div className="text-[11px] text-slate-500">{uName}</div>}
                        {posName && <div className="text-[11px] text-slate-400">{posName}</div>}
                        {asg.is_test_data === 'true' && (
                          <span className="mt-1 inline-block rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-800">
                            DATA UJI (TEST)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono text-[11px] font-semibold text-[#14532D]">
                          {asg.indicator?.kpi_code || asg.kpi_id}
                        </div>
                        <div className="font-semibold text-slate-900">
                          {asg.indicator?.indicator_name || asg.kpi_id}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {asg.indicator?.category} · {asg.indicator?.data_source}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right align-top tabular-nums">
                        <div className="font-bold text-slate-900">
                          {asg.target} {asg.indicator?.measurement_unit || ''}
                        </div>
                        <div className="text-[11px] text-slate-500">{asg.direction}</div>
                      </td>
                      <td className="px-4 py-3 text-right align-top tabular-nums">
                        <div className="font-bold text-[#14532D]">{asg.weight}%</div>
                        <div className="text-[11px] text-slate-500">Cap: {asg.max_cap_pct || 100}%</div>
                      </td>
                      <td className="px-4 py-3 align-top text-[11px] text-slate-600">
                        <div className="font-medium text-slate-800">{asg.measurement_period}</div>
                        <div>Mulai: {asg.effective_date || '-'}</div>
                        {asg.expiry_date && <div>Sampai: {asg.expiry_date}</div>}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            isApproved
                              ? 'bg-emerald-50 text-emerald-700'
                              : asg.approval_status === 'Revision Requested'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {isApproved && <Lock className="h-3 w-3" />}
                          {asg.approval_status}
                        </span>
                        {asg.revision_notes && (
                          <div className="mt-1 max-w-[180px] text-[11px] text-slate-500">
                            Catatan: {asg.revision_notes}
                          </div>
                        )}
                      </td>
                      {canPropose && (
                        <td className="px-4 py-3 text-right align-top">
                          <div className="inline-flex items-center gap-1.5">
                            {!isApproved && (
                              <button
                                type="button"
                                onClick={() => openEditModal(asg)}
                                className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                title="Edit Target & Bobot"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {isManagerOrAdmin && !isApproved && (
                              <button
                                type="button"
                                onClick={() => void handleApprove(asg)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#14532D] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#166534]"
                              >
                                <ShieldCheck className="h-3 w-3" />
                                <span>Setujui</span>
                              </button>
                            )}
                            {isApproved && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReviseTarget(asg);
                                  setReviseForm({
                                    target: asg.target,
                                    weight: asg.weight,
                                    revision_notes: '',
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                                title="Ajukan Revisi Target/Bobot Terkunci"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Revisi</span>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Create / Edit Assignment */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Ubah Penetapan KPI' : level === 'UNIT' ? 'Tetapkan KPI Unit Baru' : 'Tetapkan KPI Individu Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
              {!editing && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Unit GA *</label>
                      <select
                        required
                        disabled={!isManagerOrAdmin}
                        value={formState.unit_id}
                        onChange={(e) => setFormState({ ...formState, unit_id: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 disabled:bg-slate-50"
                      >
                        {units.map((u) => (
                          <option key={u.unit_id} value={u.unit_id}>{u.unit_name}</option>
                        ))}
                      </select>
                    </div>
                    {level === 'INDIVIDUAL' && (
                      <div>
                        <label className="mb-1 block font-semibold text-slate-700">Pegawai *</label>
                        <select
                          required
                          value={formState.user_id}
                          onChange={(e) => {
                            const usr = users.find((u) => u.user_id === e.target.value);
                            setFormState({
                              ...formState,
                              user_id: e.target.value,
                              position_id: usr?.position_id || formState.position_id,
                            });
                          }}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2"
                        >
                          <option value="">Pilih Pegawai...</option>
                          {users
                            .filter((u) => !formState.unit_id || u.unit_id === formState.unit_id)
                            .map((u) => (
                              <option key={u.user_id} value={u.user_id}>{u.full_name}</option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Indikator KPI Master *</label>
                    <select
                      required
                      value={formState.kpi_id}
                      onChange={(e) => {
                        const ind = indicators.find((i) => i.kpi_id === e.target.value);
                        setFormState({
                          ...formState,
                          kpi_id: e.target.value,
                          target: ind?.target_value || formState.target,
                          weight: ind?.weight_pct || formState.weight,
                          direction: ind?.direction || formState.direction,
                          max_cap_pct: ind?.max_cap_pct || formState.max_cap_pct,
                          job_description_id: ind?.jd_id || formState.job_description_id,
                        });
                      }}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <option value="">Pilih Indikator...</option>
                      {indicators.map((i) => (
                        <option key={i.kpi_id} value={i.kpi_id}>
                          [{i.kpi_code}] {i.indicator_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Target *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={formState.target}
                    onChange={(e) => setFormState({ ...formState, target: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Bobot (%) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="100"
                    required
                    value={formState.weight}
                    onChange={(e) => setFormState({ ...formState, weight: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Periode</label>
                  <select
                    disabled={Boolean(editing)}
                    value={formState.measurement_period}
                    onChange={(e) => setFormState({ ...formState, measurement_period: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 disabled:bg-slate-50"
                  >
                    {KPI_PERIOD_FREQUENCIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Arah Penilaian</label>
                  <select
                    value={formState.direction}
                    onChange={(e) => setFormState({ ...formState, direction: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  >
                    {KPI_DIRECTIONS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Batas Skor Maks (%)</label>
                  <input
                    type="number"
                    min="50"
                    max="200"
                    disabled={!isManagerOrAdmin}
                    value={formState.max_cap_pct}
                    onChange={(e) => setFormState({ ...formState, max_cap_pct: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Tanggal Berlaku</label>
                  <input
                    type="date"
                    value={formState.effective_date}
                    onChange={(e) => setFormState({ ...formState, effective_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Tanggal Berakhir</label>
                  <input
                    type="date"
                    value={formState.expiry_date}
                    onChange={(e) => setFormState({ ...formState, expiry_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Job Description Terkait</label>
                <select
                  value={formState.job_description_id}
                  onChange={(e) => setFormState({ ...formState, job_description_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                >
                  <option value="">-- Opsional --</option>
                  {jds
                    .filter((j) => !formState.unit_id || j.unit_id === formState.unit_id)
                    .map((j) => (
                      <option key={j.jd_id} value={j.jd_id}>{j.title}</option>
                    ))}
                </select>
              </div>

              {!editing && isManagerOrAdmin && (
                <div className="flex flex-wrap gap-4 rounded-lg bg-slate-50 p-3">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={formState.approve_now}
                      onChange={(e) => setFormState({ ...formState, approve_now: e.target.checked })}
                    />
                    <span>Setujui Langsung (Approved)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold text-purple-800">
                    <input
                      type="checkbox"
                      checked={formState.is_test_data}
                      onChange={(e) => setFormState({ ...formState, is_test_data: e.target.checked })}
                    />
                    <span>Tandai Data Uji (TEST)</span>
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#14532D] px-4 py-2 font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Salin dari Template */}
      {copyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Salin Paket KPI dari Template</h3>
              <button
                type="button"
                onClick={() => setCopyModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCopyTemplates} className="mt-4 space-y-3 text-xs">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                Seluruh indikator yang disalin akan berstatus <strong>Pending Approval</strong> dan wajib disetujui GA Manager sebelum digunakan pada penilaian resmi.
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Unit GA *</label>
                <select
                  required
                  disabled={!isManagerOrAdmin}
                  value={copyForm.unit_id}
                  onChange={(e) => setCopyForm({ ...copyForm, unit_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                >
                  {units.map((u) => (
                    <option key={u.unit_id} value={u.unit_id}>{u.unit_name}</option>
                  ))}
                </select>
              </div>
              {level === 'INDIVIDUAL' && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Pegawai *</label>
                  <select
                    required
                    value={copyForm.user_id}
                    onChange={(e) => {
                      const usr = users.find((u) => u.user_id === e.target.value);
                      setCopyForm({
                        ...copyForm,
                        user_id: e.target.value,
                        position_id: usr?.position_id || '',
                      });
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <option value="">Pilih Pegawai...</option>
                    {users
                      .filter((u) => !copyForm.unit_id || u.unit_id === copyForm.unit_id)
                      .map((u) => (
                        <option key={u.user_id} value={u.user_id}>{u.full_name}</option>
                      ))}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Frekuensi Periode</label>
                <select
                  value={copyForm.measurement_period}
                  onChange={(e) => setCopyForm({ ...copyForm, measurement_period: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                >
                  {KPI_PERIOD_FREQUENCIES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCopyModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#14532D] px-4 py-2 font-semibold text-white hover:bg-[#166534]"
                >
                  {saving ? 'Menyalin...' : 'Salin Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ajukan Revisi */}
      {reviseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Ajukan Revisi Target & Bobot KPI</h3>
              <button
                type="button"
                onClick={() => setReviseTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitRevise} className="mt-4 space-y-3 text-xs">
              <p className="text-slate-600">
                Mengajukan revisi akan membuka kunci sementara dan memerlukan persetujuan ulang GA Manager.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Target Baru *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={reviseForm.target}
                    onChange={(e) => setReviseForm({ ...reviseForm, target: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Bobot Baru (%) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="100"
                    required
                    value={reviseForm.weight}
                    onChange={(e) => setReviseForm({ ...reviseForm, weight: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Alasan Revisi *</label>
                <textarea
                  rows={3}
                  required
                  value={reviseForm.revision_notes}
                  onChange={(e) => setReviseForm({ ...reviseForm, revision_notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviseTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-700"
                >
                  {saving ? 'Mengajukan...' : 'Ajukan Revisi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

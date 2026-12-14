import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileUp,
  Lock,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  KpiAssignmentRecord,
  KpiIndicatorRecord,
  KpiRealizationRecord,
  PositionRecord,
  SessionInfo,
  UnitRecord,
  UserRecord,
} from '../../shared/schema';
import { api } from '../lib/api';

interface KpiRealizationsViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const KpiRealizationsView: React.FC<KpiRealizationsViewProps> = ({ session, onToast }) => {
  const role = session.user?.role_code || 'STAFF';
  const myUserId = session.user?.user_id || '';
  const isManagerOrAdmin = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const [realizations, setRealizations] = useState<
    Array<
      KpiRealizationRecord & {
        assignment: KpiAssignmentRecord | null;
        indicator: KpiIndicatorRecord | null;
      }
    >
  >([]);
  const [assignments, setAssignments] = useState<
    Array<KpiAssignmentRecord & { indicator: KpiIndicatorRecord | null }>
  >([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);

  const [filterPeriod, setFilterPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [filterUnit, setFilterUnit] = useState(isManagerOrAdmin ? '' : session.user?.unit_id || '');
  const [filterLevel, setFilterLevel] = useState<'' | 'UNIT' | 'INDIVIDUAL'>('');
  const [filterUser, setFilterUser] = useState('');
  const [filterPosition, setFilterPosition] = useState('');
  const [includeTest, setIncludeTest] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pullingAuto, setPullingAuto] = useState(false);

  // Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReal, setEditingReal] = useState<KpiRealizationRecord | null>(null);
  const [formState, setFormState] = useState({
    kpi_assignment_id: '',
    period: new Date().toISOString().slice(0, 7),
    actual_value: '',
    is_na: false,
    excluded_reason: '',
    evidence_reference: '',
    notes: '',
    data_source: 'Manual Input',
    submit_now: false,
  });
  const [autoPreview, setAutoPreview] = useState<{
    formula_note: string;
    kpi_score: number | null;
    achievement_percentage: number | null;
    weighted_score: number;
    matched_ids: string[];
    summary_note: string;
  } | null>(null);

  // Detail & Verify & Evidence Modal
  const [detailReal, setDetailReal] = useState<
    (KpiRealizationRecord & {
      assignment: KpiAssignmentRecord | null;
      indicator: KpiIndicatorRecord | null;
    }) | null
  >(null);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [realRes, asgRes, unitRes, userRes, posRes] = await Promise.all([
        api.getKpiRealizations({
          period: filterPeriod || undefined,
          unit_id: isManagerOrAdmin ? filterUnit || undefined : undefined,
          user_id: filterUser || undefined,
          position_id: filterPosition || undefined,
          assignment_level: filterLevel || undefined,
          include_test: includeTest,
        }),
        api.getKpiAssignments({
          unit_id: isManagerOrAdmin ? filterUnit || undefined : undefined,
          include_test: includeTest,
        }),
        api.getUnits(),
        api.getUsers(),
        api.getPositions(),
      ]);
      setRealizations(realRes.realizations);
      setAssignments(
        asgRes.assignments.filter((a) => a.approval_status === 'Approved' || a.is_test_data === 'true')
      );
      setUnits(unitRes.units.filter((u) => u.status !== 'Archived'));
      setUsers(userRes.users.filter((u) => u.status === 'Aktif'));
      setPositions(posRes.positions.filter((p) => p.status !== 'Archived'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat realisasi KPI.', 'error');
    } finally {
      setLoading(false);
    }
  }, [
    filterLevel,
    filterPeriod,
    filterPosition,
    filterUnit,
    filterUser,
    includeTest,
    isManagerOrAdmin,
    onToast,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);

  const openCreateModal = () => {
    const first = assignments[0];
    setEditingReal(null);
    setAutoPreview(null);
    setFormState({
      kpi_assignment_id: first?.kpi_assignment_id || '',
      period: filterPeriod || new Date().toISOString().slice(0, 7),
      actual_value: '',
      is_na: false,
      excluded_reason: '',
      evidence_reference: '',
      notes: '',
      data_source: first?.indicator?.data_source || 'Manual Input',
      submit_now: false,
    });
    setModalOpen(true);
  };

  const openEditModal = (r: KpiRealizationRecord) => {
    setEditingReal(r);
    setAutoPreview(null);
    setFormState({
      kpi_assignment_id: r.kpi_assignment_id,
      period: r.period || r.period_month,
      actual_value: r.actual_value === 'N/A' ? '' : r.actual_value,
      is_na: r.is_na === 'true',
      excluded_reason: r.excluded_reason,
      evidence_reference: r.evidence_reference,
      notes: r.notes,
      data_source: r.data_source || 'Manual Input',
      submit_now: false,
    });
    setModalOpen(true);
  };

  const handlePullPhase4 = async () => {
    if (!formState.kpi_assignment_id || !formState.period) {
      onToast('Pilih penetapan KPI dan periode terlebih dahulu.', 'error');
      return;
    }
    setPullingAuto(true);
    try {
      const res = await api.calculatePhase4KpiRealization(
        formState.kpi_assignment_id,
        formState.period
      );
      setFormState((prev) => ({
        ...prev,
        actual_value: res.autoResult.actual_value === 'N/A' ? '' : res.autoResult.actual_value,
        is_na: res.autoResult.actual_value === 'N/A',
        excluded_reason:
          res.autoResult.actual_value === 'N/A' ? res.autoResult.summary_note : prev.excluded_reason,
        data_source: res.autoResult.data_source,
        evidence_reference: res.autoResult.evidence_reference || prev.evidence_reference,
        notes: prev.notes || res.autoResult.summary_note,
      }));
      setAutoPreview({
        formula_note: res.calculation.formula_note,
        kpi_score: res.calculation.kpi_score,
        achievement_percentage: res.calculation.achievement_percentage,
        weighted_score: res.calculation.weighted_score,
        matched_ids: res.autoResult.matched_ids,
        summary_note: res.autoResult.summary_note,
      });
      onToast('Data realisasi berhasil ditarik dari modul operasional Phase 4.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menarik data otomatis Phase 4.', 'error');
    } finally {
      setPullingAuto(false);
    }
  };

  const handleSaveRealization = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingReal) {
        await api.updateKpiRealization(editingReal.realization_id, formState);
        onToast('Realisasi KPI berhasil diperbarui.');
      } else {
        await api.createKpiRealization(formState);
        onToast(
          formState.submit_now
            ? 'Realisasi KPI dicatat dan diajukan untuk verifikasi.'
            : 'Realisasi KPI berhasil disimpan sebagai Draft.'
        );
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan realisasi KPI.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForVerify = async (realId: string) => {
    try {
      await api.submitKpiRealization(realId);
      onToast('Realisasi KPI berhasil diajukan untuk verifikasi.');
      setDetailReal(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal submit realisasi KPI.', 'error');
    }
  };

  const handleVerify = async (realId: string, decision: 'Verified' | 'Revision Required') => {
    try {
      await api.verifyKpiRealization(realId, decision, verifyNotes);
      onToast(
        decision === 'Verified'
          ? 'Realisasi KPI telah diverifikasi.'
          : 'Realisasi KPI dikembalikan untuk perbaikan.'
      );
      setDetailReal(null);
      setVerifyNotes('');
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memverifikasi realisasi KPI.', 'error');
    }
  };

  const handleUploadEvidence = async (realId: string, file: File) => {
    setUploadingFile(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadKpiRealizationEvidence(realId, {
        file_name: file.name,
        mime_type: file.type,
        file_base64: base64,
        description: `Bukti KPI Realization ${realId}`,
      });
      onToast('Bukti dukung berhasil diunggah ke Google Drive.');
      if (detailReal && detailReal.realization_id === realId) {
        setDetailReal({ ...detailReal, ...res.realization });
      }
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunggah bukti Drive.', 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const handlePreviewEvidence = async (evidenceId: string, title: string) => {
    try {
      const { blob } = await api.fetchEvidenceFileBlob(evidenceId, 'preview');
      const url = URL.createObjectURL(blob);
      setPreviewBlobUrl(url);
      setPreviewTitle(title);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuka pratinjau bukti.', 'error');
    }
  };

  const selectedAsg = assignments.find((a) => a.kpi_assignment_id === formState.kpi_assignment_id);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">KPI Realization & Verifikasi Capaian</h2>
          <p className="mt-1 text-xs text-slate-500">
            Pencatatan realisasi KPI berbasis penarikan otomatis modul operasional Phase 4 maupun input manual terverifikasi.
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
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Catat Realisasi KPI</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs sm:grid-cols-2 lg:grid-cols-6">
        <input
          type="month"
          value={filterPeriod.length === 7 ? filterPeriod : ''}
          onChange={(e) => setFilterPeriod(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
        />
        <select
          value={filterLevel}
          onChange={(e) => setFilterLevel(e.target.value as '' | 'UNIT' | 'INDIVIDUAL')}
          className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
        >
          <option value="">Semua Level KPI</option>
          <option value="UNIT">KPI Unit</option>
          <option value="INDIVIDUAL">KPI Individu</option>
        </select>
        {isManagerOrAdmin && (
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
        {isManagerOrAdmin && (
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

      {/* Realizations Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Periode & Unit/Pegawai</th>
                <th className="px-4 py-3">Indikator KPI</th>
                <th className="px-4 py-3 text-right">Target</th>
                <th className="px-4 py-3 text-right">Realisasi</th>
                <th className="px-4 py-3 text-right">Skor KPI & Tertimbang</th>
                <th className="px-4 py-3">Sumber & Verifikasi</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {realizations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Belum ada catatan realisasi KPI untuk filter ini.
                  </td>
                </tr>
              ) : (
                realizations.map((r) => {
                  const uName = unitMap.get(r.unit_id)?.unit_name || r.unit_id;
                  const usrName = r.user_id ? userMap.get(r.user_id)?.full_name || r.user_id : 'Tingkat Unit';
                  const scoreVal = parseFloat(r.kpi_score || r.achievement_pct);
                  const isNa = r.is_na === 'true' || r.kpi_score === 'N/A';
                  const canEdit = ['Draft', 'Revision Required'].includes(r.verification_status);
                  const bandLabel = isNa
                    ? 'Belum Dinilai / N/A'
                    : scoreVal >= 90
                      ? 'Target Tercapai'
                      : scoreVal >= 70
                        ? 'Perlu Perhatian'
                        : 'Belum Memenuhi Target';
                  const bandClass = isNa
                    ? 'bg-slate-100 text-slate-600'
                    : scoreVal >= 90
                      ? 'bg-emerald-50 text-emerald-700'
                      : scoreVal >= 70
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-red-50 text-red-700';

                  return (
                    <tr key={r.realization_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        <div className="font-bold text-slate-900">{r.period || r.period_month}</div>
                        <div className="text-slate-800">{usrName}</div>
                        <div className="text-[11px] text-slate-500">{uName}</div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono text-[11px] font-semibold text-[#14532D]">
                          {r.indicator?.kpi_code || r.kpi_id}
                        </div>
                        <div className="font-semibold text-slate-900">
                          {r.indicator?.indicator_name || r.kpi_id}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Bobot: {r.assignment?.weight || '0'}% · {r.assignment?.direction || r.indicator?.direction}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right align-top tabular-nums font-semibold text-slate-700">
                        {r.target_snapshot} {r.indicator?.measurement_unit || ''}
                      </td>
                      <td className="px-4 py-3 text-right align-top tabular-nums font-bold text-slate-900">
                        {isNa ? 'N/A' : `${r.actual_value} ${r.indicator?.measurement_unit || ''}`}
                      </td>
                      <td className="px-4 py-3 text-right align-top tabular-nums">
                        <div className="font-bold text-slate-900">
                          {isNa ? 'N/A' : `${r.kpi_score}%`}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Tertimbang: {r.weighted_score}
                        </div>
                        <span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${bandClass}`}>
                          {bandLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="text-[11px] font-medium text-slate-700">{r.data_source}</div>
                        <span
                          className={`mt-1 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                            r.verification_status === 'Verified'
                              ? 'bg-emerald-50 text-emerald-700'
                              : r.verification_status === 'Submitted'
                                ? 'bg-blue-50 text-blue-700'
                                : r.verification_status === 'Revision Required'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {!canEdit && <Lock className="h-3 w-3" />}
                          {r.verification_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailReal(r);
                              setVerifyNotes('');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Detail</span>
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(r)}
                                className="rounded-md border border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSubmitForVerify(r.realization_id)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#14532D] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#166534]"
                              >
                                <Send className="h-3 w-3" />
                                <span>Submit</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Input Realisasi */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingReal ? 'Edit Realisasi KPI' : 'Catat Realisasi KPI'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRealization} className="mt-4 space-y-3 text-xs">
              {!editingReal && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Paket Target KPI (Approved) *</label>
                  <select
                    required
                    value={formState.kpi_assignment_id}
                    onChange={(e) => {
                      const next = assignments.find((a) => a.kpi_assignment_id === e.target.value);
                      setFormState({
                        ...formState,
                        kpi_assignment_id: e.target.value,
                        data_source: next?.indicator?.data_source || 'Manual Input',
                      });
                      setAutoPreview(null);
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <option value="">Pilih Target KPI...</option>
                    {assignments.map((a) => (
                      <option key={a.kpi_assignment_id} value={a.kpi_assignment_id}>
                        [{a.assignment_level}] {a.indicator?.kpi_code} - {a.indicator?.indicator_name} (
                        {a.user_id ? userMap.get(a.user_id)?.full_name : unitMap.get(a.unit_id)?.unit_name})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Periode (YYYY-MM / YYYY-Q1) *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingReal)}
                    value={formState.period}
                    onChange={(e) => setFormState({ ...formState, period: e.target.value })}
                    placeholder="2026-12"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 disabled:bg-slate-50"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={pullingAuto || !formState.kpi_assignment_id}
                    onClick={() => void handlePullPhase4()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 font-semibold text-[#14532D] hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{pullingAuto ? 'Menarik Data Phase 4...' : 'Tarik Data Otomatis Phase 4'}</span>
                  </button>
                </div>
              </div>

              {selectedAsg && (
                <div className="rounded-lg bg-slate-50 p-3 text-[11px] text-slate-700">
                  <div>
                    <strong>Target:</strong> {selectedAsg.target} {selectedAsg.indicator?.measurement_unit || ''} ·{' '}
                    <strong>Bobot:</strong> {selectedAsg.weight}% ·{' '}
                    <strong>Arah:</strong> {selectedAsg.direction}
                  </div>
                  <div>
                    <strong>Rumus:</strong> {selectedAsg.indicator?.formula || 'Otomatis di server'}
                  </div>
                </div>
              )}

              {autoPreview && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[11px] text-emerald-950">
                  <div className="font-bold">Pratinjau Perhitungan Phase 4:</div>
                  <div className="mt-1">{autoPreview.summary_note}</div>
                  <div className="mt-1">
                    Skor KPI: <strong>{autoPreview.kpi_score ?? 'N/A'}%</strong> · Skor Tertimbang:{' '}
                    <strong>{autoPreview.weighted_score}</strong> ({autoPreview.formula_note})
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={formState.is_na}
                  onChange={(e) => setFormState({ ...formState, is_na: e.target.checked })}
                />
                <span>Tandai Tidak Berlaku / Tidak Ada Kejadian pada Periode Ini (N/A)</span>
              </label>

              {formState.is_na ? (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Alasan N/A (Wajib) *</label>
                  <input
                    type="text"
                    required
                    value={formState.excluded_reason}
                    onChange={(e) => setFormState({ ...formState, excluded_reason: e.target.value })}
                    placeholder="Mis. Tidak ada insiden keamanan atau kegiatan pada periode ini"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nilai Realisasi Aktual ({selectedAsg?.indicator?.measurement_type === 'Boolean' ? 'Sesuai / Tidak Sesuai' : 'Angka'}) *
                  </label>
                  {selectedAsg?.indicator?.measurement_type === 'Boolean' ? (
                    <select
                      required
                      value={formState.actual_value}
                      onChange={(e) => setFormState({ ...formState, actual_value: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <option value="">Pilih Capaian...</option>
                      <option value="Sesuai">Sesuai (100%)</option>
                      <option value="Tidak Sesuai">Tidak Sesuai (0%)</option>
                    </select>
                  ) : (
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={formState.actual_value}
                      onChange={(e) => setFormState({ ...formState, actual_value: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums"
                    />
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Referensi Bukti / Sumber Data {formState.data_source === 'Manual Input' && !formState.is_na ? '*' : ''}
                </label>
                <input
                  type="text"
                  value={formState.evidence_reference}
                  onChange={(e) => setFormState({ ...formState, evidence_reference: e.target.value })}
                  placeholder="No. dokumen / tautan laporan / ringkasan bukti dukung"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Catatan Pelaksanaan</label>
                <textarea
                  rows={2}
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>

              {!editingReal && (
                <label className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={formState.submit_now}
                    onChange={(e) => setFormState({ ...formState, submit_now: e.target.checked })}
                  />
                  <span>Langsung Ajukan (Submit) untuk Verifikasi</span>
                </label>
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
                  className="rounded-lg bg-[#14532D] px-4 py-2 font-semibold text-white hover:bg-[#166534]"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Realisasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail, Drive Evidence & Verifikasi Modal */}
      {detailReal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Detail Realisasi KPI ({detailReal.realization_id})
                </h3>
                <p className="text-xs text-slate-500">
                  {detailReal.indicator?.kpi_code} · {detailReal.indicator?.indicator_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailReal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-slate-500">Target</div>
                  <div className="font-bold tabular-nums text-slate-900">{detailReal.target_snapshot}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Realisasi</div>
                  <div className="font-bold tabular-nums text-slate-900">{detailReal.actual_value}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Skor KPI</div>
                  <div className="font-bold tabular-nums text-[#14532D]">{detailReal.kpi_score}%</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Skor Tertimbang</div>
                  <div className="font-bold tabular-nums text-slate-900">{detailReal.weighted_score}</div>
                </div>
              </div>

              <div className="space-y-1.5 rounded-lg border border-slate-200 p-3">
                <div><strong>Sumber Data:</strong> {detailReal.data_source}</div>
                <div><strong>Referensi Bukti:</strong> {detailReal.evidence_reference || '-'}</div>
                <div><strong>Catatan:</strong> {detailReal.notes || '-'}</div>
                {detailReal.excluded_reason && (
                  <div><strong>Alasan N/A:</strong> {detailReal.excluded_reason}</div>
                )}
              </div>

              {/* Evidence Upload & Preview */}
              <div className="rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">Bukti Dukung Google Drive</div>
                    <div className="text-[11px] text-slate-500">
                      Unggah PDF/JPG/PNG (maks. 4 MB) ke folder KPI & Performance unit.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {detailReal.evidence_id && (
                      <button
                        type="button"
                        onClick={() =>
                          void handlePreviewEvidence(detailReal.evidence_id, `Bukti ${detailReal.realization_id}`)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-[#14532D]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Pratinjau Bukti ({detailReal.evidence_id})</span>
                      </button>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50">
                      <FileUp className="h-3.5 w-3.5" />
                      <span>{uploadingFile ? 'Mengunggah...' : 'Unggah Bukti'}</span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        disabled={uploadingFile}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadEvidence(detailReal.realization_id, f);
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Verification Section */}
              {role !== 'STAFF' && ['Submitted', 'Revision Required', 'Draft'].includes(detailReal.verification_status) && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="font-bold text-slate-900">Verifikasi Realisasi KPI</div>
                  {(detailReal.submitted_by === myUserId || detailReal.user_id === myUserId) && role !== 'SUPER_ADMIN' ? (
                    <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      <span>Anda adalah pengirim atau pemilik KPI ini sehingga tidak dapat memverifikasi realisasi Anda sendiri.</span>
                    </div>
                  ) : (
                    <>
                      <textarea
                        rows={2}
                        value={verifyNotes}
                        onChange={(e) => setVerifyNotes(e.target.value)}
                        placeholder="Catatan verifikasi atau alasan perbaikan..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2"
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void handleVerify(detailReal.realization_id, 'Revision Required')}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          Kembalikan untuk Perbaikan
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerify(detailReal.realization_id, 'Verified')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 font-semibold text-white hover:bg-[#166534]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Verifikasi (Verified)</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* In-App Private Evidence Preview Modal */}
      {previewBlobUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex h-[85vh] w-full max-w-4xl flex-col rounded-xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="text-sm font-bold text-slate-900">{previewTitle}</div>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewBlobUrl);
                  setPreviewBlobUrl(null);
                }}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <iframe
              src={previewBlobUrl}
              title={previewTitle}
              className="mt-3 h-full w-full rounded-lg border border-slate-200"
            />
          </div>
        </div>
      )}
    </div>
  );
};

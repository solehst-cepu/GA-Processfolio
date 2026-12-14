import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lock,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  KpiAssignmentRecord,
  KpiIndicatorRecord,
  KpiPackageSummaryPayload,
  KpiRealizationRecord,
  KpiReviewRecord,
  SessionInfo,
  UnitRecord,
  UserRecord,
} from '../../shared/schema';
import { api } from '../lib/api';

interface PerformanceReviewViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type ReviewPackage = KpiPackageSummaryPayload & {
  review_status: string;
  reviews: KpiReviewRecord[];
  items: Array<{
    assignment: KpiAssignmentRecord;
    indicator: KpiIndicatorRecord | null;
    realization: KpiRealizationRecord | null;
  }>;
};

export const PerformanceReviewView: React.FC<PerformanceReviewViewProps> = ({
  session,
  onToast,
}) => {
  const role = session.user?.role_code || 'STAFF';
  const isManagerOrAdmin = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [filterUnit, setFilterUnit] = useState(isManagerOrAdmin ? '' : session.user?.unit_id || '');
  const [includeTest, setIncludeTest] = useState(false);

  const [packages, setPackages] = useState<ReviewPackage[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [selectedPkg, setSelectedPkg] = useState<ReviewPackage | null>(null);
  const [reviewForm, setReviewForm] = useState({
    comments: '',
    strengths: '',
    improvement_areas: '',
    recommendation: '',
  });
  const [reopenReason, setReopenReason] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const [revRes, unitRes, userRes] = await Promise.all([
        api.getPerformanceReviews({
          period,
          unit_id: isManagerOrAdmin ? filterUnit || undefined : undefined,
          include_test: includeTest,
        }),
        api.getUnits(),
        api.getUsers(),
      ]);
      setPackages(revRes.packages);
      setUnits(unitRes.units.filter((u) => u.status !== 'Archived'));
      setUsers(userRes.users.filter((u) => u.status === 'Aktif'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat antrean Performance Review.', 'error');
    } finally {
      setLoading(false);
    }
  }, [filterUnit, includeTest, isManagerOrAdmin, onToast, period]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);

  const openPackage = (pkg: ReviewPackage) => {
    setSelectedPkg(pkg);
    setReviewForm({
      comments: '',
      strengths: '',
      improvement_areas: '',
      recommendation: '',
    });
    setReopenReason('');
  };

  const handleSubmitPackage = async (pkg: ReviewPackage) => {
    setSaving(true);
    try {
      await api.submitPerformanceReview({
        assignment_level: pkg.assignment_level,
        unit_id: pkg.unit_id,
        user_id: pkg.user_id,
        period: pkg.period,
        comments: reviewForm.comments,
        include_test: includeTest,
      });
      onToast('Paket kinerja berhasil diajukan untuk Review.');
      setSelectedPkg(null);
      await loadQueue();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengajukan paket kinerja.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUnitHeadDecision = async (decision: 'Under Review' | 'Revision Required') => {
    if (!selectedPkg) return;
    setSaving(true);
    try {
      await api.submitUnitHeadPerformanceReview({
        assignment_level: selectedPkg.assignment_level,
        unit_id: selectedPkg.unit_id,
        user_id: selectedPkg.user_id,
        period: selectedPkg.period,
        decision,
        ...reviewForm,
        include_test: includeTest,
      });
      onToast(
        decision === 'Under Review'
          ? 'Review Unit Head disimpan dan diteruskan ke GA Manager.'
          : 'Penilaian dikembalikan untuk perbaikan.'
      );
      setSelectedPkg(null);
      await loadQueue();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses review Unit Head.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleFinalize = async (decision: 'Finalized' | 'Revision Required') => {
    if (!selectedPkg) return;
    setSaving(true);
    try {
      await api.finalizePerformanceReview({
        assignment_level: selectedPkg.assignment_level,
        unit_id: selectedPkg.unit_id,
        user_id: selectedPkg.user_id,
        period: selectedPkg.period,
        decision,
        ...reviewForm,
        include_test: includeTest,
      });
      onToast(
        decision === 'Finalized'
          ? 'Penilaian kinerja telah disahkan (Finalized).'
          : 'Penilaian dikembalikan untuk revisi.'
      );
      setSelectedPkg(null);
      await loadQueue();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memfinalisasi penilaian kinerja.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReopen = async () => {
    if (!selectedPkg?.summary_record?.summary_id) return;
    setSaving(true);
    try {
      await api.reopenFinalizedPerformance(selectedPkg.summary_record.summary_id, reopenReason);
      onToast('Penilaian Finalized dibuka kembali untuk koreksi dengan jejak audit.');
      setSelectedPkg(null);
      await loadQueue();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuka koreksi hasil Finalized.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Performance Review & Persetujuan Hasil KPI</h2>
          <p className="mt-1 text-xs text-slate-500">
            Alur evaluasi kinerja berjenjang: Ajukan → Review Unit Head → Finalisasi & Penguncian oleh GA Manager.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadQueue()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
        <input
          type="month"
          value={period.length === 7 ? period : ''}
          onChange={(e) => setPeriod(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
        />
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
        {isManagerOrAdmin && (
          <label className="ml-auto inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={includeTest}
              onChange={(e) => setIncludeTest(e.target.checked)}
            />
            <span>Data Uji (TEST)</span>
          </label>
        )}
      </div>

      {/* Queue Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Level & Subjek Penilaian</th>
                <th className="px-4 py-3 text-right">Bobot Paket</th>
                <th className="px-4 py-3 text-right">Skor Akhir</th>
                <th className="px-4 py-3">Kategori Kinerja</th>
                <th className="px-4 py-3">Status Review</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {packages.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Belum ada paket KPI yang siap direview untuk periode ini.
                  </td>
                </tr>
              ) : (
                packages.map((pkg) => {
                  const uName = unitMap.get(pkg.unit_id)?.unit_name || pkg.unit_id;
                  const usrName = pkg.user_id ? userMap.get(pkg.user_id)?.full_name || pkg.user_id : 'Tingkat Unit';
                  const isFinalized = pkg.review_status === 'Finalized';
                  return (
                    <tr key={`${pkg.assignment_level}|${pkg.unit_id}|${pkg.user_id}`} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="text-[11px] font-semibold text-[#14532D]">{pkg.assignment_level} KPI</div>
                        <div className="font-bold text-slate-900">{usrName}</div>
                        <div className="text-[11px] text-slate-500">{uName} · Periode {pkg.period}</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span className={`font-bold ${pkg.weight_valid ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {pkg.total_assigned_weight}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-slate-900">
                        {pkg.total_score}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {pkg.performance_category}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${
                            isFinalized
                              ? 'bg-emerald-50 text-emerald-700'
                              : pkg.review_status === 'Under Review' || pkg.review_status === 'Submitted'
                                ? 'bg-blue-50 text-blue-700'
                                : pkg.review_status === 'Revision Required'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {isFinalized && <Lock className="h-3 w-3" />}
                          {pkg.review_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openPackage(pkg)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#14532D] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#166534]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Evaluasi / Review</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Drawer / Modal */}
      {selectedPkg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Evaluasi Kinerja {selectedPkg.assignment_level === 'UNIT' ? 'Unit' : 'Individu'} —{' '}
                  {selectedPkg.user_id
                    ? userMap.get(selectedPkg.user_id)?.full_name || selectedPkg.user_id
                    : unitMap.get(selectedPkg.unit_id)?.unit_name || selectedPkg.unit_id}
                </h3>
                <p className="text-xs text-slate-500">
                  Periode {selectedPkg.period} · Status: {selectedPkg.review_status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPkg(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!selectedPkg.weight_valid && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{selectedPkg.weight_warning}</span>
              </div>
            )}

            {/* Package KPI Summary */}
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-xs sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-slate-500">Total Skor Akhir</div>
                <div className="text-xl font-bold tabular-nums text-[#14532D]">{selectedPkg.total_score}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Kategori Penilaian</div>
                <div className="font-bold text-slate-900">{selectedPkg.performance_category}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Tercapai / Belum / N/A</div>
                <div className="font-bold tabular-nums text-slate-900">
                  {selectedPkg.achieved_count} / {selectedPkg.not_achieved_count} / {selectedPkg.not_applicable_count}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Bobot Efektif Aktif</div>
                <div className="font-bold tabular-nums text-slate-900">{selectedPkg.active_weight_sum}%</div>
              </div>
            </div>

            {/* Indicators Breakdown */}
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Indikator</th>
                    <th className="px-3 py-2 text-right">Target</th>
                    <th className="px-3 py-2 text-right">Realisasi</th>
                    <th className="px-3 py-2 text-right">Skor KPI</th>
                    <th className="px-3 py-2 text-right">Bobot / Efektif</th>
                    <th className="px-3 py-2">Verifikasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedPkg.items.map((item) => {
                    const norm = selectedPkg.normalization_notes.find(
                      (n) => n.kpi_assignment_id === item.assignment.kpi_assignment_id
                    );
                    return (
                      <tr key={item.assignment.kpi_assignment_id}>
                        <td className="px-3 py-2">
                          <div className="font-mono text-[11px] text-[#14532D]">
                            {item.indicator?.kpi_code || item.assignment.kpi_id}
                          </div>
                          <div className="font-semibold text-slate-900">
                            {item.indicator?.indicator_name || item.assignment.kpi_id}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{item.assignment.target}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {item.realization?.actual_value || '-'}
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums">
                          {item.realization?.kpi_score || '-'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {item.assignment.weight}% / {norm?.effective_weight ?? item.assignment.weight}%
                        </td>
                        <td className="px-3 py-2">
                          {item.realization?.verification_status || 'Belum Diisi'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Review History */}
            {selectedPkg.reviews.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900">Riwayat Review & Catatan Evaluasi</div>
                {selectedPkg.reviews.map((rv) => (
                  <div key={rv.review_id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-800">
                      <span>{rv.review_stage} ({rv.review_status})</span>
                      <span className="text-[11px] text-slate-500">{rv.reviewed_at.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    {rv.comments && <div className="mt-1 text-slate-700">Komentar: {rv.comments}</div>}
                    {rv.strengths && <div className="mt-0.5 text-emerald-800">Kekuatan: {rv.strengths}</div>}
                    {rv.improvement_areas && <div className="mt-0.5 text-amber-800">Area Perbaikan: {rv.improvement_areas}</div>}
                    {rv.recommendation && <div className="mt-0.5 text-slate-700">Rekomendasi: {rv.recommendation}</div>}
                  </div>
                ))}
              </div>
            )}

            {/* Action Form */}
            {selectedPkg.review_status !== 'Finalized' ? (
              <div className="space-y-3 rounded-lg border border-slate-200 p-4 text-xs">
                <div className="font-bold text-slate-900">Form Evaluasi Kinerja</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Komentar Evaluasi</label>
                    <textarea
                      rows={2}
                      value={reviewForm.comments}
                      onChange={(e) => setReviewForm({ ...reviewForm, comments: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Kekuatan (Strengths)</label>
                    <textarea
                      rows={2}
                      value={reviewForm.strengths}
                      onChange={(e) => setReviewForm({ ...reviewForm, strengths: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Area Perbaikan (Improvement Areas)</label>
                    <textarea
                      rows={2}
                      value={reviewForm.improvement_areas}
                      onChange={(e) => setReviewForm({ ...reviewForm, improvement_areas: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Rekomendasi Tindak Lanjut</label>
                    <textarea
                      rows={2}
                      value={reviewForm.recommendation}
                      onChange={(e) => setReviewForm({ ...reviewForm, recommendation: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSubmitPackage(selectedPkg)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Ajukan Review</span>
                  </button>

                  {role === 'UNIT_HEAD' && (
                    <>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleUnitHeadDecision('Revision Required')}
                        className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 font-semibold text-amber-900"
                      >
                        Kembalikan Revisi
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleUnitHeadDecision('Under Review')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 font-semibold text-white hover:bg-[#166534]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Teruskan ke GA Manager</span>
                      </button>
                    </>
                  )}

                  {isManagerOrAdmin && (
                    <>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleFinalize('Revision Required')}
                        className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 font-semibold text-amber-900"
                      >
                        Kembalikan Revisi
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleFinalize('Finalized')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 font-semibold text-white hover:bg-[#166534]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Sahkan & Finalisasi</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              isManagerOrAdmin && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs space-y-3">
                  <div className="flex items-center gap-2 font-bold text-amber-900">
                    <Lock className="h-4 w-4" />
                    <span>Penilaian Sudah Finalized & Terkunci</span>
                  </div>
                  <p className="text-amber-800">
                    Jika terdapat koreksi mendesak, GA Manager / Super Admin dapat membuka kembali dengan alasan wajib untuk Audit Trail.
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={reopenReason}
                      onChange={(e) => setReopenReason(e.target.value)}
                      placeholder="Tuliskan alasan resmi pembukaan koreksi..."
                      className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-2"
                    />
                    <button
                      type="button"
                      disabled={saving || !reopenReason.trim()}
                      onClick={() => void handleReopen()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-4 py-2 font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Buka Koreksi Finalized</span>
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};

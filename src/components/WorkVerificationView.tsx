import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  History,
  RotateCcw,
  ShieldCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import type {
  ChecklistSubmissionRecord,
  EvidenceRecord,
  SessionInfo,
  UnitRecord,
  UserRecord,
  WorkAssignmentMemberRecord,
  WorkAssignmentRecord,
  WorkLogRecord,
  WorkOrderRecord,
  WorkStatusHistoryRecord,
  WorkVerificationRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { EvidencePreviewModal, EvidenceThumbnail } from './EvidenceAttachments';

interface WorkVerificationViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  onOpenWorkAssignment?: (workId: string) => void;
  onOpenWorkOrder?: (workOrderId: string) => void;
  onOpenChecklistSubmission?: (submissionId: string) => void;
}

interface AssignmentDetailState {
  assignment: WorkAssignmentRecord;
  members: WorkAssignmentMemberRecord[];
  workLogs: WorkLogRecord[];
  checklistSubmissions: ChecklistSubmissionRecord[];
  evidences: EvidenceRecord[];
  verifications: WorkVerificationRecord[];
  history: WorkStatusHistoryRecord[];
}

export const WorkVerificationView: React.FC<WorkVerificationViewProps> = ({
  session,
  onToast,
  onOpenWorkAssignment,
  onOpenWorkOrder,
  onOpenChecklistSubmission,
}) => {
  const role = session.user?.role_code || 'STAFF';
  const myId = session.user?.user_id || '';
  const isSupervisor = role === 'SUPER_ADMIN' || role === 'GA_MANAGER' || role === 'UNIT_HEAD';

  const [pendingAssignments, setPendingAssignments] = useState<WorkAssignmentRecord[]>([]);
  const [pendingChecklists, setPendingChecklists] = useState<ChecklistSubmissionRecord[]>([]);
  const [pendingWorkOrders, setPendingWorkOrders] = useState<WorkOrderRecord[]>([]);
  const [recentVerifications, setRecentVerifications] = useState<WorkVerificationRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedWorkId, setSelectedWorkId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AssignmentDetailState | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [verNotes, setVerNotes] = useState('');
  const [verCorrection, setVerCorrection] = useState('');
  const [submittingVer, setSubmittingVer] = useState(false);

  const [previewEvidence, setPreviewEvidence] = useState<EvidenceRecord | null>(null);

  const loadPending = useCallback(async () => {
    setLoading(true);
    try {
      const [pendRes, unitRes, userRes] = await Promise.all([
        api.getPendingVerifications(),
        api.getUnits(),
        api.getUsers(),
      ]);
      setPendingAssignments(pendRes.pendingAssignments);
      setPendingChecklists(pendRes.pendingChecklists);
      setPendingWorkOrders(pendRes.pendingWorkOrders);
      setRecentVerifications(pendRes.recentVerifications);
      setUnits(unitRes.units);
      setUsers(userRes.users);

      if (pendRes.pendingAssignments.length > 0) {
        setSelectedWorkId((prev) => prev || pendRes.pendingAssignments[0].work_id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat antrean verifikasi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadPending();
  }, [loadPending]);

  useEffect(() => {
    if (!selectedWorkId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    api
      .getWorkAssignmentDetail(selectedWorkId)
      .then((res) => {
        if (!active) return;
        setDetail({
          assignment: res.assignment,
          members: res.members,
          workLogs: res.workLogs,
          checklistSubmissions: res.checklistSubmissions,
          evidences: res.evidences,
          verifications: res.verifications,
          history: res.history,
        });
      })
      .catch((err) => {
        if (active) {
          onToast(err instanceof Error ? err.message : 'Gagal memuat detail verifikasi.', 'error');
        }
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [onToast, selectedWorkId]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);

  const handleAssignmentDecision = async (mode: 'Approved' | 'Correction' | 'Rejected') => {
    if (!detail) return;
    const workId = detail.assignment.work_id;
    if ((mode === 'Correction' || mode === 'Rejected') && !verNotes.trim() && !verCorrection.trim()) {
      onToast('Catatan atau instruksi perbaikan wajib diisi.', 'error');
      return;
    }

    setSubmittingVer(true);
    try {
      if (mode === 'Approved') {
        await api.verifyWorkAssignment(workId, verNotes.trim());
        onToast('Pekerjaan diverifikasi dan berstatus Completed.');
      } else if (mode === 'Correction') {
        await api.requestWorkCorrection(
          workId,
          verCorrection.trim() || verNotes.trim(),
          verNotes.trim()
        );
        onToast('Permintaan perbaikan dikirim ke pelaksana.');
      } else {
        await api.rejectWorkAssignment(workId, verNotes.trim(), verCorrection.trim());
        onToast('Pekerjaan ditolak dan dicatat dalam riwayat verifikasi.');
      }
      setVerNotes('');
      setVerCorrection('');
      setSelectedWorkId(null);
      await loadPending();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses keputusan verifikasi.', 'error');
    } finally {
      setSubmittingVer(false);
    }
  };

  const handleQuickChecklistVerify = async (sub: ChecklistSubmissionRecord) => {
    try {
      await api.verifyChecklistSubmission(sub.submission_id, 'Approved', 'Diverifikasi via panel supervisor');
      onToast(`Checklist ${sub.submission_id} telah diverifikasi.`);
      await loadPending();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memverifikasi checklist.', 'error');
    }
  };

  const handleQuickWorkOrderVerify = async (wo: WorkOrderRecord) => {
    try {
      await api.closeWorkOrder(wo.work_order_id, {
        status: 'Verified',
        follow_up_notes: 'Diverifikasi melalui panel Work Verification.',
      });
      onToast(`Work Order ${wo.ticket_number} telah diverifikasi.`);
      await loadPending();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memverifikasi Work Order.', 'error');
    }
  };

  if (!isSupervisor) {
    return (
      <div className="rounded-xl border border-amber-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900">Akses Terbatas</h2>
        <p className="mt-1 text-sm text-slate-600">
          Verifikasi hasil pekerjaan hanya dapat dilakukan oleh Unit Head, GA Manager, atau Super Admin.
        </p>
      </div>
    );
  }

  const isSelfResponsible =
    detail && detail.assignment.responsible_user_id === myId && role !== 'SUPER_ADMIN';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Work Verification &amp; Review</h2>
          <p className="mt-1 text-xs text-slate-500">
            Tinjau bukti kerja, catatan work log, dan kepatuhan checklist sebelum menyetujui penyelesaian pekerjaan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700">
          <span>Tugas Menunggu: {pendingAssignments.length}</span>
          <span>Checklist: {pendingChecklists.length}</span>
          <span>Work Order: {pendingWorkOrders.length}</span>
        </div>
      </div>

      {/* Main Split Workspace for Work Assignments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <ShieldCheck className="h-4 w-4 text-[#14532D]" />
              <h3 className="text-sm font-bold text-slate-900">
                Antrean Verifikasi Work Assignment ({pendingAssignments.length})
              </h3>
            </div>

            {loading ? (
              <div className="mt-3 space-y-2">
                {[1, 2].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : pendingAssignments.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Tidak ada Work Assignment yang sedang menunggu verifikasi.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {pendingAssignments.map((w) => {
                  const active = selectedWorkId === w.work_id;
                  const unit = unitMap.get(w.unit_id);
                  const pic = userMap.get(w.responsible_user_id);
                  return (
                    <button
                      key={w.work_id}
                      type="button"
                      onClick={() => setSelectedWorkId(w.work_id)}
                      className={`w-full rounded-lg border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-[#14532D] bg-emerald-50/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#14532D]">
                          {w.work_number}
                        </span>
                        <span className="text-[11px] font-semibold text-amber-700">{w.status}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{w.title}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {unit?.unit_name || w.unit_id} · PIC: {pic?.full_name || w.responsible_user_id}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        Deadline: {w.due_date || '-'}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Checklists */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <ClipboardCheck className="h-4 w-4 text-[#14532D]" />
              <h3 className="text-sm font-bold text-slate-900">
                Checklist Menunggu Verifikasi ({pendingChecklists.length})
              </h3>
            </div>
            {pendingChecklists.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500">Semua checklist sudah diverifikasi.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {pendingChecklists.map((sub) => {
                  const unit = unitMap.get(sub.unit_id);
                  const staff = userMap.get(sub.user_id);
                  const canVerifySub = sub.user_id !== myId || role === 'SUPER_ADMIN';
                  return (
                    <div key={sub.submission_id} className="py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-semibold text-[#14532D]">
                            {sub.submission_id} · {sub.compliance_percentage}
                            {sub.compliance_percentage !== 'N/A' ? '%' : ''}
                          </p>
                          <p className="text-xs text-slate-700">
                            {unit?.unit_name || sub.unit_id} · {staff?.full_name || sub.user_id}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Sesuai: {sub.compliant_count} · Temuan: {sub.non_compliant_count}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {onOpenChecklistSubmission && (
                            <button
                              type="button"
                              onClick={() => onOpenChecklistSubmission(sub.submission_id)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Detail
                            </button>
                          )}
                          {canVerifySub && (
                            <button
                              type="button"
                              onClick={() => void handleQuickChecklistVerify(sub)}
                              className="rounded-lg bg-[#14532D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                            >
                              Verifikasi
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Work Orders */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Wrench className="h-4 w-4 text-[#14532D]" />
              <h3 className="text-sm font-bold text-slate-900">
                Work Order Selesai Dikerjakan ({pendingWorkOrders.length})
              </h3>
            </div>
            {pendingWorkOrders.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500">Tidak ada Work Order berstatus Submitted.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {pendingWorkOrders.map((wo) => (
                  <div key={wo.work_order_id} className="py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-[#14532D]">
                          {wo.ticket_number}
                        </p>
                        <p className="truncate text-xs font-medium text-slate-900">
                          {wo.issue_category} — {wo.location}
                        </p>
                        {wo.resolution_notes && (
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                            {wo.resolution_notes}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        {onOpenWorkOrder && (
                          <button
                            type="button"
                            onClick={() => onOpenWorkOrder(wo.work_order_id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Detail
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleQuickWorkOrderVerify(wo)}
                          className="rounded-lg bg-[#14532D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                        >
                          Verifikasi
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Selected Assignment Full Inspection & Verification Form */}
        <div className="lg:col-span-7">
          {!selectedWorkId ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Pilih penugasan pekerjaan di sebelah kiri untuk meninjau bukti dan melakukan verifikasi.
            </div>
          ) : loadingDetail || !detail ? (
            <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
          ) : (
            <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-mono text-xs font-semibold text-[#14532D]">
                    {detail.assignment.work_number} · {detail.assignment.work_id}
                  </p>
                  <h3 className="mt-0.5 text-lg font-bold text-slate-900">
                    {detail.assignment.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {unitMap.get(detail.assignment.unit_id)?.unit_name || detail.assignment.unit_id}
                    {' · '}
                    PIC: {userMap.get(detail.assignment.responsible_user_id)?.full_name || '-'}
                    {' · '}
                    Deadline: <span className="font-mono">{detail.assignment.due_date || '-'}</span>
                  </p>
                </div>
                {onOpenWorkAssignment && (
                  <button
                    type="button"
                    onClick={() => onOpenWorkAssignment(detail.assignment.work_id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Buka Penugasan</span>
                  </button>
                )}
              </div>

              {detail.assignment.description && (
                <div className="rounded-lg bg-[#F4F6F5] p-3.5 text-xs leading-relaxed text-slate-700">
                  <p className="font-semibold text-slate-900">Deskripsi &amp; Target Hasil:</p>
                  <p className="mt-1">{detail.assignment.description}</p>
                  {detail.assignment.target_result && (
                    <p className="mt-1.5 text-slate-600">Target: {detail.assignment.target_result}</p>
                  )}
                </div>
              )}

              {/* Evidence Inspection */}
              <div>
                <h4 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
                  Bukti Pekerjaan ({detail.evidences.length})
                </h4>
                {detail.evidences.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-dashed border-amber-200 bg-amber-50/40 p-3 text-xs text-amber-800">
                    Belum ada file bukti terlampir pada penugasan ini.
                  </p>
                ) : (
                  <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {detail.evidences.map((ev) => (
                      <div
                        key={ev.evidence_id}
                        className="flex items-start gap-3 rounded-lg border border-slate-200 p-3"
                      >
                        <EvidenceThumbnail evidence={ev} className="h-16 w-20 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {ev.file_name}
                          </p>
                          <p className="text-[11px] text-slate-500">{ev.evidence_type}</p>
                          <button
                            type="button"
                            onClick={() => setPreviewEvidence(ev)}
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Pratinjau Bukti</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Work Logs */}
              <div>
                <h4 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
                  Work Logs Pelaksanaan ({detail.workLogs.length})
                </h4>
                {detail.workLogs.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Belum ada work log yang ditautkan.</p>
                ) : (
                  <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {detail.workLogs.map((l) => (
                      <div key={l.work_log_id} className="p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{l.title}</span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {l.work_date} · {l.start_time}-{l.end_time} ({l.duration_minutes} mnt)
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">{l.activity_description}</p>
                        {(l.result || l.result_summary) && (
                          <p className="mt-1 text-emerald-800">
                            Hasil: {l.result || l.result_summary}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Verification Decision Box */}
              <div className="rounded-xl border border-slate-200 bg-[#F4F6F5] p-4">
                <h4 className="text-sm font-bold text-slate-900">Keputusan Verifikasi Atasan</h4>
                {isSelfResponsible ? (
                  <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>
                      Anda adalah Penanggung Jawab pekerjaan ini sehingga tidak dapat memverifikasi
                      hasil pekerjaan sendiri. Minta GA Manager atau atasan lain melakukan verifikasi.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Catatan Verifikasi
                      </label>
                      <textarea
                        rows={2}
                        value={verNotes}
                        onChange={(e) => setVerNotes(e.target.value)}
                        placeholder="Catatan hasil tinjauan (wajib diisi bila menolak atau meminta perbaikan)..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Instruksi Perbaikan (opsional / bila revisi)
                      </label>
                      <input
                        type="text"
                        value={verCorrection}
                        onChange={(e) => setVerCorrection(e.target.value)}
                        placeholder="Contoh: Lampirkan foto panel listrik setelah ditutup kembali..."
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={submittingVer}
                        onClick={() => void handleAssignmentDecision('Approved')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Setujui &amp; Selesai (Completed)</span>
                      </button>
                      <button
                        type="button"
                        disabled={submittingVer}
                        onClick={() => void handleAssignmentDecision('Correction')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>Minta Perbaikan</span>
                      </button>
                      <button
                        type="button"
                        disabled={submittingVer}
                        onClick={() => void handleAssignmentDecision('Rejected')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>Tolak (Rejected)</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Verifications Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#14532D]" />
          <h3 className="text-sm font-bold text-slate-900">Riwayat Keputusan Verifikasi Terbaru</h3>
        </div>
        {recentVerifications.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">Belum ada riwayat verifikasi pekerjaan.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4">Verifikasi</th>
                  <th className="py-2 pr-4">Work ID</th>
                  <th className="py-2 pr-4">Verifikator</th>
                  <th className="py-2 pr-4">Keputusan</th>
                  <th className="py-2 pr-4">Catatan / Perbaikan</th>
                  <th className="py-2">Tanggal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentVerifications.map((v) => (
                  <tr key={v.verification_id}>
                    <td className="py-2 pr-4 font-mono font-semibold text-[#14532D]">
                      {v.verification_id}
                    </td>
                    <td className="py-2 pr-4 font-mono text-slate-700">{v.work_id}</td>
                    <td className="py-2 pr-4 text-slate-700">
                      {userMap.get(v.verifier_id)?.full_name || v.verifier_id}
                    </td>
                    <td
                      className={`py-2 pr-4 font-semibold ${
                        v.result === 'Approved'
                          ? 'text-emerald-700'
                          : v.result === 'Rejected'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {v.result}
                    </td>
                    <td className="py-2 pr-4 text-slate-600">
                      {v.required_correction || v.notes || '-'}
                    </td>
                    <td className="py-2 font-mono text-slate-400">
                      {(v.verification_date || v.created_at).slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <EvidencePreviewModal
        evidence={previewEvidence}
        onClose={() => setPreviewEvidence(null)}
        onToast={onToast}
      />
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Eye,
  PauseCircle,
  Play,
  Plus,
  Search,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import {
  WORK_ORDER_ISSUE_CATEGORIES,
  WORK_ORDER_STATUSES,
  WORK_PRIORITIES,
  type EvidenceRecord,
  type SessionInfo,
  type UnitRecord,
  type UserRecord,
  type WorkLogRecord,
  type WorkOrderRecord,
  type WorkStatusHistoryRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { EvidenceAttachments, fileToBase64 } from './EvidenceAttachments';

interface WorkOrdersViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  initialWorkOrderId?: string | null;
}

function getWoStatusClass(status: string): string {
  switch (status) {
    case 'Verified':
    case 'Closed':
      return 'text-emerald-700 font-semibold';
    case 'Submitted':
    case 'In Progress':
    case 'Assigned':
      return 'text-amber-700 font-semibold';
    case 'Pending':
      return 'text-red-700 font-semibold';
    default:
      return 'text-slate-700 font-semibold';
  }
}

export const WorkOrdersView: React.FC<WorkOrdersViewProps> = ({
  session,
  onToast,
  initialWorkOrderId,
}) => {
  const role = session.user?.role_code || 'STAFF';
  const myId = session.user?.user_id || '';
  const isSupervisor = role === 'SUPER_ADMIN' || role === 'GA_MANAGER' || role === 'UNIT_HEAD';

  const [orders, setOrders] = useState<WorkOrderRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterUnit, setFilterUnit] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    unit_id: session.unit?.unit_id || '',
    location: '',
    issue_category: WORK_ORDER_ISSUE_CATEGORIES[0] as string,
    priority: 'Normal',
    target_date: '',
    description: '',
  });
  const [initialPhotoFile, setInitialPhotoFile] = useState<File | null>(null);

  // Detail modal
  const [detail, setDetail] = useState<{
    workOrder: WorkOrderRecord;
    evidences: EvidenceRecord[];
    workLogs: WorkLogRecord[];
    history: WorkStatusHistoryRecord[];
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Workflow sub-modals
  const [assignModal, setAssignModal] = useState<{
    order: WorkOrderRecord;
    assigned_user_id: string;
    priority: string;
    target_date: string;
    follow_up_notes: string;
  } | null>(null);

  const [pendingModal, setPendingModal] = useState<{
    order: WorkOrderRecord;
    pending_reason: string;
    follow_up_notes: string;
  } | null>(null);

  const [resolveModal, setResolveModal] = useState<{
    order: WorkOrderRecord;
    resolution_notes: string;
    afterFile: File | null;
  } | null>(null);

  const [closeModal, setCloseModal] = useState<{
    order: WorkOrderRecord;
    status: 'Verified' | 'Closed';
    follow_up_notes: string;
  } | null>(null);

  const [processingAction, setProcessingAction] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [woRes, orgRes] = await Promise.all([
        api.getWorkOrders(),
        api.getOrganizationStructure(),
      ]);
      setOrders(woRes.workOrders);
      setUnits(orgRes.units.filter((u) => u.status !== 'Archived'));
      setUsers(orgRes.users.filter((u) => u.status === 'Aktif'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat Work Order.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openDetail = useCallback(
    async (workOrderId: string) => {
      setLoadingDetail(true);
      try {
        const res = await api.getWorkOrderDetail(workOrderId);
        setDetail(res);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal memuat detail Work Order.', 'error');
      } finally {
        setLoadingDetail(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    if (initialWorkOrderId) {
      void openDetail(initialWorkOrderId);
    }
  }, [initialWorkOrderId, openDetail]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filterUnit && o.unit_id !== filterUnit) return false;
      if (filterStatus && o.status !== filterStatus) return false;
      if (q) {
        const match =
          o.ticket_number.toLowerCase().includes(q) ||
          o.location.toLowerCase().includes(q) ||
          o.issue_category.toLowerCase().includes(q) ||
          o.description.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [filterStatus, filterUnit, orders, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const createdRes = await api.createWorkOrder(createForm);
      const wo = createdRes.workOrder;
      if (initialPhotoFile) {
        const base64 = await fileToBase64(initialPhotoFile);
        const evRes = await api.uploadEvidence({
          unit_id: wo.unit_id,
          work_order_id: wo.work_order_id,
          evidence_type: 'Foto Sebelum Pekerjaan',
          description: `Foto kondisi awal ${wo.ticket_number}`,
          file_name: initialPhotoFile.name,
          mime_type: initialPhotoFile.type,
          file_base64: base64,
        });
        await api.updateWorkOrder(wo.work_order_id, {
          initial_evidence_id: evRes.evidence.evidence_id,
        });
      }
      onToast(`Work Order ${wo.ticket_number} berhasil dibuat.`);
      setCreateOpen(false);
      setInitialPhotoFile(null);
      setCreateForm({
        unit_id: session.unit?.unit_id || units[0]?.unit_id || '',
        location: '',
        issue_category: WORK_ORDER_ISSUE_CATEGORIES[0],
        priority: 'Normal',
        target_date: '',
        description: '',
      });
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat Work Order.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleAssignSubmit = async () => {
    if (!assignModal) return;
    setProcessingAction(true);
    try {
      await api.assignWorkOrder(assignModal.order.work_order_id, {
        assigned_user_id: assignModal.assigned_user_id,
        priority: assignModal.priority,
        target_date: assignModal.target_date,
        follow_up_notes: assignModal.follow_up_notes,
      });
      onToast(`Work Order ${assignModal.order.ticket_number} ditugaskan.`);
      const id = assignModal.order.work_order_id;
      setAssignModal(null);
      await loadData();
      if (detail?.workOrder.work_order_id === id) await openDetail(id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menugaskan Work Order.', 'error');
    } finally {
      setProcessingAction(false);
    }
  };

  const handleStartProgress = async (o: WorkOrderRecord) => {
    try {
      await api.updateWorkOrder(o.work_order_id, { status: 'In Progress' });
      onToast(`Work Order ${o.ticket_number} sedang dikerjakan (In Progress).`);
      await loadData();
      if (detail?.workOrder.work_order_id === o.work_order_id) await openDetail(o.work_order_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memulai Work Order.', 'error');
    }
  };

  const handlePendingSubmit = async () => {
    if (!pendingModal) return;
    setProcessingAction(true);
    try {
      await api.updateWorkOrder(pendingModal.order.work_order_id, {
        status: 'Pending',
        pending_reason: pendingModal.pending_reason,
        follow_up_notes: pendingModal.follow_up_notes,
      });
      onToast(`Work Order ${pendingModal.order.ticket_number} ditandai Pending.`);
      const id = pendingModal.order.work_order_id;
      setPendingModal(null);
      await loadData();
      if (detail?.workOrder.work_order_id === id) await openDetail(id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menandai Pending.', 'error');
    } finally {
      setProcessingAction(false);
    }
  };

  const handleResolveSubmit = async () => {
    if (!resolveModal) return;
    setProcessingAction(true);
    try {
      let after_evidence_id = resolveModal.order.after_evidence_id;
      if (resolveModal.afterFile) {
        const base64 = await fileToBase64(resolveModal.afterFile);
        const evRes = await api.uploadEvidence({
          unit_id: resolveModal.order.unit_id,
          work_order_id: resolveModal.order.work_order_id,
          evidence_type: 'Foto Setelah Pekerjaan',
          description: `Foto penyelesaian ${resolveModal.order.ticket_number}`,
          file_name: resolveModal.afterFile.name,
          mime_type: resolveModal.afterFile.type,
          file_base64: base64,
        });
        after_evidence_id = evRes.evidence.evidence_id;
      }
      await api.resolveWorkOrder(resolveModal.order.work_order_id, {
        resolution_notes: resolveModal.resolution_notes,
        after_evidence_id,
      });
      onToast(`Penyelesaian ${resolveModal.order.ticket_number} dikirim untuk verifikasi.`);
      const id = resolveModal.order.work_order_id;
      setResolveModal(null);
      await loadData();
      if (detail?.workOrder.work_order_id === id) await openDetail(id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim penyelesaian.', 'error');
    } finally {
      setProcessingAction(false);
    }
  };

  const handleCloseSubmit = async () => {
    if (!closeModal) return;
    setProcessingAction(true);
    try {
      await api.closeWorkOrder(closeModal.order.work_order_id, {
        status: closeModal.status,
        follow_up_notes: closeModal.follow_up_notes,
      });
      onToast(`Work Order ${closeModal.order.ticket_number} -> ${closeModal.status}.`);
      const id = closeModal.order.work_order_id;
      setCloseModal(null);
      await loadData();
      if (detail?.workOrder.work_order_id === id) await openDetail(id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memverifikasi Work Order.', 'error');
    } finally {
      setProcessingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Work Order (Permintaan & Tiket Pekerjaan)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Pelaporan kerusakan, perbaikan AC/listrik, kendaraan, gangguan IT, logistik, dan
              tindak lanjut hasil checklist dengan bukti sebelum &amp; sesudah.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreateForm((p) => ({
                ...p,
                unit_id: p.unit_id || units[0]?.unit_id || '',
              }));
              setCreateOpen(true);
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Buat Work Order</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor tiket, lokasi, atau masalah..."
              className="min-h-[40px] w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
            />
          </div>
          <select
            value={filterUnit}
            onChange={(e) => setFilterUnit(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700"
          >
            <option value="">Semua Unit Tujuan</option>
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.unit_code} · {u.unit_name}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700"
          >
            <option value="">Semua Status</option>
            {WORK_ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Belum ada tiket Work Order yang tercatat.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((o) => {
            const unit = unitMap.get(o.unit_id);
            const reporter = userMap.get(o.reporter_id);
            const assignee = userMap.get(o.assigned_user_id);
            const canActUnit =
              role === 'SUPER_ADMIN' ||
              role === 'GA_MANAGER' ||
              (role === 'UNIT_HEAD' && o.unit_id === session.unit?.unit_id);
            const isAssignee = o.assigned_user_id === myId;

            return (
              <div
                key={o.work_order_id}
                className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span className="font-mono font-bold text-[#14532D]">{o.ticket_number}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-medium text-slate-700">{unit?.unit_name || o.unit_id}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600">{o.issue_category}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-semibold text-slate-700">{o.priority}</span>
                      <span className="text-slate-300">·</span>
                      <span className={getWoStatusClass(o.status)}>{o.status}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {o.location} — <span className="font-normal text-slate-700">{o.description}</span>
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>Pelapor: {reporter?.full_name || o.reporter_id}</span>
                      <span>
                        Pelaksana: {assignee?.full_name || (o.assigned_user_id || 'Belum ditugaskan')}
                      </span>
                      <span className="font-mono">Tgl Lapor: {o.report_date}</span>
                      {o.target_date && <span className="font-mono">Target: {o.target_date}</span>}
                    </div>
                    {o.status === 'Pending' && o.pending_reason && (
                      <p className="text-xs font-medium text-red-700">
                        Alasan Pending: {o.pending_reason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canActUnit && ['Reported', 'Reviewed', 'Pending'].includes(o.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          const unitUsers = users.filter((u) => u.unit_id === o.unit_id);
                          setAssignModal({
                            order: o,
                            assigned_user_id: o.assigned_user_id || unitUsers[0]?.user_id || '',
                            priority: o.priority || 'Normal',
                            target_date: o.target_date || new Date().toISOString().slice(0, 10),
                            follow_up_notes: o.follow_up_notes || '',
                          });
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                      >
                        <UserCheck className="h-4 w-4" />
                        <span>Tugaskan</span>
                      </button>
                    )}

                    {(isAssignee || canActUnit) && ['Assigned', 'Pending'].includes(o.status) && (
                      <button
                        type="button"
                        onClick={() => void handleStartProgress(o)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                      >
                        <Play className="h-4 w-4" />
                        <span>Kerjakan</span>
                      </button>
                    )}

                    {(isAssignee || canActUnit) && ['Assigned', 'In Progress'].includes(o.status) && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingModal({
                              order: o,
                              pending_reason: o.pending_reason || '',
                              follow_up_notes: o.follow_up_notes || '',
                            })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"
                        >
                          <PauseCircle className="h-4 w-4" />
                          <span>Pending</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setResolveModal({
                              order: o,
                              resolution_notes: o.resolution_notes || '',
                              afterFile: null,
                            })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#166534] px-3.5 py-2 text-xs font-semibold text-white"
                        >
                          <Send className="h-4 w-4" />
                          <span>Selesaikan</span>
                        </button>
                      </>
                    )}

                    {canActUnit && o.status === 'Submitted' && (o.assigned_user_id !== myId || role === 'SUPER_ADMIN') && (
                      <button
                        type="button"
                        onClick={() =>
                          setCloseModal({
                            order: o,
                            status: 'Closed',
                            follow_up_notes: o.follow_up_notes || '',
                          })
                        }
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Verifikasi &amp; Tutup</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void openDetail(o.work_order_id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Detail</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Work Order Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="text-base font-bold text-slate-900">Laporkan / Buat Work Order Baru</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit Tujuan *</label>
                  <select
                    required
                    value={createForm.unit_id}
                    onChange={(e) => setCreateForm({ ...createForm, unit_id: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>
                        {u.unit_code} · {u.unit_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Kategori Masalah *</label>
                  <select
                    required
                    value={createForm.issue_category}
                    onChange={(e) => setCreateForm({ ...createForm, issue_category: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    {WORK_ORDER_ISSUE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Lokasi / Unit Aset *</label>
                  <input
                    type="text"
                    required
                    value={createForm.location}
                    onChange={(e) => setCreateForm({ ...createForm, location: e.target.value })}
                    placeholder="Contoh: Ruang Kelas 4B / Bus Sekolah 02"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Prioritas</label>
                  <select
                    value={createForm.priority}
                    onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    {WORK_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Deskripsi Masalah / Kebutuhan *</label>
                <textarea
                  rows={3}
                  required
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  placeholder="Jelaskan kondisi kendala yang ditemukan di lapangan..."
                  className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Foto Kondisi Awal (opsional, max 4 MB)
                </label>
                <label className="mt-1.5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-[#F4F6F5] px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200">
                  <Camera className="h-4 w-4 text-[#14532D]" />
                  <span>{initialPhotoFile ? initialPhotoFile.name : 'Ambil Foto / Pilih Gambar'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,application/pdf"
                    capture="environment"
                    onChange={(e) => setInitialPhotoFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[44px] rounded-lg bg-[#14532D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                >
                  {creating ? 'Mengirim...' : 'Kirim Work Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {(detail || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
            {loadingDetail || !detail ? (
              <div className="p-10 text-center text-sm text-slate-500">Memuat detail Work Order...</div>
            ) : (
              <>
                <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
                  <div>
                    <p className="font-mono text-xs font-bold text-[#14532D]">
                      {detail.workOrder.ticket_number} ·{' '}
                      <span className={getWoStatusClass(detail.workOrder.status)}>
                        {detail.workOrder.status}
                      </span>
                    </p>
                    <h3 className="mt-1 text-base font-bold text-slate-900">
                      {detail.workOrder.issue_category} — {detail.workOrder.location}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                  <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-4 text-xs space-y-1.5">
                    <p>
                      <span className="font-semibold">Deskripsi:</span> {detail.workOrder.description}
                    </p>
                    {detail.workOrder.follow_up_notes && (
                      <p>
                        <span className="font-semibold">Catatan Tindak Lanjut:</span>{' '}
                        {detail.workOrder.follow_up_notes}
                      </p>
                    )}
                    {detail.workOrder.pending_reason && (
                      <p className="text-red-700 font-semibold">
                        Alasan Pending: {detail.workOrder.pending_reason}
                      </p>
                    )}
                    {detail.workOrder.resolution_notes && (
                      <p className="text-emerald-800 font-semibold">
                        Catatan Penyelesaian: {detail.workOrder.resolution_notes}
                      </p>
                    )}
                  </div>

                  <div>
                    <h4 className="mb-2 text-xs font-bold text-slate-900">
                      Bukti Sebelum &amp; Sesudah Pekerjaan
                    </h4>
                    <EvidenceAttachments
                      unitId={detail.workOrder.unit_id}
                      workOrderId={detail.workOrder.work_order_id}
                      evidences={detail.evidences}
                      canUpload={!['Closed', 'Verified'].includes(detail.workOrder.status)}
                      canDelete={isSupervisor}
                      onUploaded={(ev) =>
                        setDetail((prev) =>
                          prev ? { ...prev, evidences: [ev, ...prev.evidences] } : prev
                        )
                      }
                      onDeleted={(id) =>
                        setDetail((prev) =>
                          prev
                            ? { ...prev, evidences: prev.evidences.filter((e) => e.evidence_id !== id) }
                            : prev
                        )
                      }
                      onToast={onToast}
                    />
                  </div>

                  <div>
                    <h4 className="mb-2 text-xs font-bold text-slate-900">Riwayat Perubahan Status</h4>
                    <div className="space-y-2">
                      {detail.history.map((h) => (
                        <div key={h.history_id} className="flex justify-between rounded-lg border border-slate-200 p-3 text-xs">
                          <div>
                            <p className="font-semibold text-slate-800">
                              {h.previous_status} → {h.new_status}
                            </p>
                            <p className="text-slate-600">{h.change_notes}</p>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500">
                            {h.changed_at.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Assign Modal */}
      {assignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Tugaskan {assignModal.order.ticket_number}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Petugas Pelaksana *</label>
              <select
                value={assignModal.assigned_user_id}
                onChange={(e) => setAssignModal({ ...assignModal, assigned_user_id: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">-- Pilih Petugas --</option>
                {users
                  .filter((u) => u.unit_id === assignModal.order.unit_id)
                  .map((u) => (
                    <option key={u.user_id} value={u.user_id}>
                      {u.full_name} ({u.role_code})
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Prioritas</label>
                <select
                  value={assignModal.priority}
                  onChange={(e) => setAssignModal({ ...assignModal, priority: e.target.value })}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                >
                  {WORK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Target Selesai</label>
                <input
                  type="date"
                  value={assignModal.target_date}
                  onChange={(e) => setAssignModal({ ...assignModal, target_date: e.target.value })}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Arahan / Catatan</label>
              <textarea
                rows={2}
                value={assignModal.follow_up_notes}
                onChange={(e) => setAssignModal({ ...assignModal, follow_up_notes: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssignModal(null)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processingAction || !assignModal.assigned_user_id}
                onClick={() => void handleAssignSubmit()}
                className="min-h-[40px] rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {processingAction ? 'Menyimpan...' : 'Tugaskan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pending Modal */}
      {pendingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Tandai Pending · {pendingModal.order.ticket_number}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Alasan Pending *</label>
              <textarea
                rows={2}
                value={pendingModal.pending_reason}
                onChange={(e) => setPendingModal({ ...pendingModal, pending_reason: e.target.value })}
                placeholder="Contoh: Menunggu suku cadang dari vendor..."
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Rencana Tindak Lanjut</label>
              <textarea
                rows={2}
                value={pendingModal.follow_up_notes}
                onChange={(e) => setPendingModal({ ...pendingModal, follow_up_notes: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingModal(null)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processingAction || !pendingModal.pending_reason.trim()}
                onClick={() => void handlePendingSubmit()}
                className="min-h-[40px] rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                Simpan Status Pending
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resolve Modal */}
      {resolveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Selesaikan {resolveModal.order.ticket_number}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Catatan Tindakan &amp; Hasil Penyelesaian *
              </label>
              <textarea
                rows={3}
                value={resolveModal.resolution_notes}
                onChange={(e) => setResolveModal({ ...resolveModal, resolution_notes: e.target.value })}
                placeholder="Jelaskan perbaikan/layanan yang telah diselesaikan..."
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Foto Setelah Pekerjaan (opsional)
              </label>
              <label className="mt-1.5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-[#F4F6F5] px-4 py-2 text-xs font-semibold text-slate-700">
                <Camera className="h-4 w-4 text-[#14532D]" />
                <span>{resolveModal.afterFile ? resolveModal.afterFile.name : 'Ambil Foto Hasil'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  capture="environment"
                  onChange={(e) =>
                    setResolveModal({ ...resolveModal, afterFile: e.target.files?.[0] || null })
                  }
                  className="hidden"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResolveModal(null)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processingAction || !resolveModal.resolution_notes.trim()}
                onClick={() => void handleResolveSubmit()}
                className="min-h-[40px] rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {processingAction ? 'Mengirim...' : 'Kirim Penyelesaian'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close / Verify Modal */}
      {closeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Verifikasi &amp; Tutup {closeModal.order.ticket_number}
            </h3>
            <p className="text-xs text-slate-600">
              Hasil pelaksana: {closeModal.order.resolution_notes}
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Status Akhir</label>
              <select
                value={closeModal.status}
                onChange={(e) =>
                  setCloseModal({ ...closeModal, status: e.target.value as 'Verified' | 'Closed' })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="Closed">Closed (Selesai &amp; Ditutup)</option>
                <option value="Verified">Verified (Terverifikasi)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Catatan Verifikator</label>
              <textarea
                rows={2}
                value={closeModal.follow_up_notes}
                onChange={(e) => setCloseModal({ ...closeModal, follow_up_notes: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCloseModal(null)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processingAction}
                onClick={() => void handleCloseSubmit()}
                className="min-h-[40px] rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white"
              >
                {processingAction ? 'Memproses...' : 'Konfirmasi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

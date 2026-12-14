import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Camera,
  Download,
  Eye,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ALLOWED_EVIDENCE_EXTENSIONS,
  EVIDENCE_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  type EvidenceRecord,
  type SessionInfo,
  type UnitRecord,
  type UserRecord,
  type WorkAssignmentRecord,
  type WorkLogRecord,
  type WorkOrderRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { ConfirmModal } from './ConfirmModal';
import {
  EvidencePreviewModal,
  EvidenceThumbnail,
  fileToBase64,
  formatFileSize,
} from './EvidenceAttachments';

interface EvidenceManagementViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const EvidenceManagementView: React.FC<EvidenceManagementViewProps> = ({
  session,
  onToast,
}) => {
  const role = session.user?.role_code || 'STAFF';
  const myId = session.user?.user_id || '';
  const isCrossUnit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';
  const canManageUnit = (unitId: string) =>
    isCrossUnit || (role === 'UNIT_HEAD' && unitId === session.unit?.unit_id);

  const [evidences, setEvidences] = useState<EvidenceRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [assignments, setAssignments] = useState<WorkAssignmentRecord[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrderRecord[]>([]);
  const [workLogs, setWorkLogs] = useState<WorkLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterUnit, setFilterUnit] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('Aktif');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [upUnitId, setUpUnitId] = useState(session.unit?.unit_id || '');
  const [upType, setUpType] = useState<string>(EVIDENCE_TYPES[2]);
  const [upWorkId, setUpWorkId] = useState('');
  const [upWorkOrderId, setUpWorkOrderId] = useState('');
  const [upWorkLogId, setUpWorkLogId] = useState('');
  const [upDescription, setUpDescription] = useState('');
  const [upFile, setUpFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [previewItem, setPreviewItem] = useState<EvidenceRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EvidenceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [evRes, unitRes, userRes, workRes, woRes, logRes] = await Promise.all([
        api.getEvidences(),
        api.getUnits(),
        api.getUsers(),
        api.getWorkAssignments(),
        api.getWorkOrders(),
        api.getWorkLogs(),
      ]);
      setEvidences(evRes.evidences);
      const activeUnits = unitRes.units.filter((u) => u.status !== 'Archived');
      setUnits(activeUnits);
      setUsers(userRes.users);
      setAssignments(workRes.assignments);
      setWorkOrders(woRes.workOrders);
      setWorkLogs(logRes.workLogs);
      if (activeUnits.length > 0) {
        setUpUnitId((prev) => prev || session.unit?.unit_id || activeUnits[0].unit_id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat daftar bukti pekerjaan.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast, session.unit?.unit_id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);
  const workMap = useMemo(() => new Map(assignments.map((w) => [w.work_id, w])), [assignments]);
  const woMap = useMemo(() => new Map(workOrders.map((o) => [o.work_order_id, o])), [workOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evidences.filter((ev) => {
      if (filterUnit && ev.unit_id !== filterUnit) return false;
      if (filterType && ev.evidence_type !== filterType) return false;
      if (filterStatus && ev.status !== filterStatus) return false;
      if (q) {
        const hay = `${ev.evidence_id} ${ev.file_name} ${ev.description} ${ev.evidence_type} ${ev.work_id} ${ev.work_order_id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evidences, filterStatus, filterType, filterUnit, search]);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upUnitId) {
      onToast('Unit kerja wajib dipilih.', 'error');
      return;
    }
    if (!upFile) {
      onToast('Pilih atau ambil foto/PDF bukti pekerjaan terlebih dahulu.', 'error');
      return;
    }
    const ext = upFile.name.split('.').pop()?.toLowerCase() || '';
    if (!(ALLOWED_EVIDENCE_EXTENSIONS as readonly string[]).includes(ext)) {
      onToast('Format tidak didukung. Gunakan JPG, JPEG, PNG, atau PDF.', 'error');
      return;
    }
    if (upFile.size > MAX_UPLOAD_SIZE_BYTES) {
      onToast('Ukuran berkas maksimal 4 MB.', 'error');
      return;
    }

    setUploading(true);
    try {
      const file_base64 = await fileToBase64(upFile);
      await api.uploadEvidence({
        unit_id: upUnitId,
        work_id: upWorkId || undefined,
        work_order_id: upWorkOrderId || undefined,
        work_log_id: upWorkLogId || undefined,
        evidence_type: upType,
        description: upDescription,
        file_name: upFile.name,
        mime_type: upFile.type,
        file_base64,
      });
      onToast('Bukti pekerjaan berhasil diunggah secara privat ke Google Drive.');
      setUploadOpen(false);
      setUpWorkId('');
      setUpWorkOrderId('');
      setUpWorkLogId('');
      setUpDescription('');
      setUpFile(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunggah bukti pekerjaan.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (ev: EvidenceRecord) => {
    try {
      const { blob } = await api.fetchEvidenceFileBlob(ev.evidence_id, 'download');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = ev.file_name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunduh file bukti.', 'error');
    }
  };

  const handleArchive = async (ev: EvidenceRecord) => {
    setArchivingId(ev.evidence_id);
    try {
      await api.archiveEvidence(ev.evidence_id);
      onToast(`Bukti "${ev.file_name}" diarsipkan.`);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengarsipkan bukti.', 'error');
    } finally {
      setArchivingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteEvidence(deleteTarget.evidence_id);
      onToast('Bukti pekerjaan berhasil dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus bukti.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Evidence Management</h2>
          <p className="mt-1 text-xs text-slate-500">
            Arsip bukti foto dan dokumen hasil pelaksanaan kerja yang tersimpan privat di folder{' '}
            <span className="font-mono text-slate-700">WORK_EVIDENCE/</span> Google Drive.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'grid' ? 'bg-white text-[#14532D] shadow-sm' : 'text-slate-600'
              }`}
            >
              Galeri
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'table' ? 'bg-white text-[#14532D] shadow-sm' : 'text-slate-600'
              }`}
            >
              Tabel
            </button>
          </div>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Unggah Bukti</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama berkas, ID, keterangan..."
            className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
          />
        </div>
        {isCrossUnit ? (
          <select
            value={filterUnit}
            onChange={(e) => setFilterUnit(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#14532D] focus:outline-none"
          >
            <option value="">Semua Unit GA</option>
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.unit_code} — {u.unit_name}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600">
            Unit: {session.unit?.unit_name || '-'}
          </div>
        )}
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#14532D] focus:outline-none"
        >
          <option value="">Semua Jenis Bukti</option>
          {EVIDENCE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#14532D] focus:outline-none"
        >
          <option value="">Semua Status</option>
          <option value="Aktif">Aktif</option>
          <option value="Archived">Diarsipkan</option>
        </select>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Belum ada bukti pekerjaan yang sesuai dengan filter.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((ev) => {
            const unit = unitMap.get(ev.unit_id);
            const uploader = userMap.get(ev.uploaded_by);
            const linkedWork = ev.work_id ? workMap.get(ev.work_id) : undefined;
            const linkedWo = ev.work_order_id ? woMap.get(ev.work_order_id) : undefined;
            const canModify = ev.uploaded_by === myId || canManageUnit(ev.unit_id);
            return (
              <div
                key={ev.evidence_id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-start gap-3">
                  <EvidenceThumbnail evidence={ev} className="h-20 w-24 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#14532D]">
                        {ev.evidence_id}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          ev.status === 'Archived' ? 'text-slate-500' : 'text-emerald-700'
                        }`}
                      >
                        {ev.status}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                      {ev.file_name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {ev.evidence_type} · {formatFileSize(ev.file_size)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {unit?.unit_name || ev.unit_id} · {uploader?.full_name || ev.uploaded_by}
                    </p>
                  </div>
                </div>

                {(linkedWork || linkedWo || ev.work_log_id || ev.checklist_submission_id || ev.description) && (
                  <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                    {ev.description && <p className="line-clamp-2">{ev.description}</p>}
                    <p className="font-mono text-[11px] text-slate-500">
                      {linkedWork && `Tugas: ${linkedWork.work_number} `}
                      {linkedWo && `WO: ${linkedWo.ticket_number} `}
                      {ev.work_log_id && `Log: ${ev.work_log_id} `}
                      {ev.checklist_submission_id && `Checklist: ${ev.checklist_submission_id}`}
                    </p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <span className="font-mono text-[11px] text-slate-400">
                    {(ev.uploaded_at || ev.created_at).slice(0, 10)}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(ev)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Lihat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownload(ev)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Unduh</span>
                    </button>
                    {canModify && ev.status !== 'Archived' && (
                      <button
                        type="button"
                        disabled={archivingId === ev.evidence_id}
                        onClick={() => void handleArchive(ev)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        title="Arsipkan bukti"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canModify && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ev)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                        title="Hapus bukti"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="px-4 py-3">ID &amp; Berkas</th>
                  <th className="px-4 py-3">Unit GA</th>
                  <th className="px-4 py-3">Jenis Bukti</th>
                  <th className="px-4 py-3">Referensi Kerja</th>
                  <th className="px-4 py-3">Diunggah</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((ev) => {
                  const unit = unitMap.get(ev.unit_id);
                  const uploader = userMap.get(ev.uploaded_by);
                  const canModify = ev.uploaded_by === myId || canManageUnit(ev.unit_id);
                  return (
                    <tr key={ev.evidence_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-[#14532D]">
                          {ev.evidence_id}
                        </p>
                        <p className="text-sm font-medium text-slate-900">{ev.file_name}</p>
                        <p className="text-[11px] text-slate-500">{formatFileSize(ev.file_size)}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {unit?.unit_name || ev.unit_id}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">{ev.evidence_type}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {ev.work_id || ev.work_order_id || ev.work_log_id || ev.checklist_submission_id || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p>{uploader?.full_name || ev.uploaded_by}</p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {(ev.uploaded_at || ev.created_at).slice(0, 10)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(ev)}
                            className="text-xs font-semibold text-[#14532D] hover:underline"
                          >
                            Lihat
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownload(ev)}
                            className="text-xs font-semibold text-slate-700 hover:underline"
                          >
                            Unduh
                          </button>
                          {canModify && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(ev)}
                              className="text-xs font-semibold text-red-700 hover:underline"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Unggah Bukti Pekerjaan</h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit GA *</label>
                  <select
                    value={upUnitId}
                    onChange={(e) => setUpUnitId(e.target.value)}
                    disabled={!isCrossUnit}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 disabled:bg-slate-100"
                  >
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>
                        {u.unit_code} — {u.unit_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Jenis Bukti *</label>
                  <select
                    value={upType}
                    onChange={(e) => setUpType(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  >
                    {EVIDENCE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Tautkan ke Work Assignment (opsional)
                </label>
                <select
                  value={upWorkId}
                  onChange={(e) => setUpWorkId(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  <option value="">— Tidak ditautkan —</option>
                  {assignments
                    .filter((w) => !upUnitId || w.unit_id === upUnitId)
                    .map((w) => (
                      <option key={w.work_id} value={w.work_id}>
                        {w.work_number} — {w.title}
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tautkan Work Order (opsional)
                  </label>
                  <select
                    value={upWorkOrderId}
                    onChange={(e) => setUpWorkOrderId(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  >
                    <option value="">— Tidak ada —</option>
                    {workOrders
                      .filter((o) => !upUnitId || o.unit_id === upUnitId)
                      .map((o) => (
                        <option key={o.work_order_id} value={o.work_order_id}>
                          {o.ticket_number} — {o.location}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tautkan Work Log (opsional)
                  </label>
                  <select
                    value={upWorkLogId}
                    onChange={(e) => setUpWorkLogId(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  >
                    <option value="">— Tidak ada —</option>
                    {workLogs
                      .filter((l) => !upUnitId || l.unit_id === upUnitId)
                      .slice(0, 40)
                      .map((l) => (
                        <option key={l.work_log_id} value={l.work_log_id}>
                          {l.work_date} — {l.title}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Keterangan</label>
                <textarea
                  rows={2}
                  value={upDescription}
                  onChange={(e) => setUpDescription(e.target.value)}
                  placeholder="Catatan singkat isi foto atau dokumen bukti..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-4">
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]">
                    <Camera className="h-4 w-4" />
                    <span>Ambil Foto Kamera</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      capture="environment"
                      onChange={(e) => setUpFile(e.target.files?.[0] ?? null)}
                      className="hidden"
                    />
                  </label>
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <Upload className="h-4 w-4" />
                    <span>Pilih JPG / PNG / PDF</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                      onChange={(e) => setUpFile(e.target.files?.[0] ?? null)}
                      className="hidden"
                    />
                  </label>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  {upFile
                    ? `Terpilih: ${upFile.name} (${formatFileSize(upFile.size)})`
                    : 'Format JPG, PNG, atau PDF maksimal 4 MB. Tersimpan privat di Drive.'}
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="min-h-[44px] rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                >
                  {uploading ? 'Mengunggah...' : 'Simpan Bukti'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <EvidencePreviewModal
        evidence={previewItem}
        onClose={() => setPreviewItem(null)}
        onToast={onToast}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title="Hapus Bukti Pekerjaan?"
        description={`Berkas "${deleteTarget?.file_name || ''}" akan dipindahkan ke sampah Google Drive dan ditandai terhapus di spreadsheet.`}
        confirmLabel="Hapus Bukti"
        tone="danger"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
};

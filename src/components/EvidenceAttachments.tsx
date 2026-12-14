import React, { useEffect, useState } from 'react';
import { Camera, Download, Eye, FileText, Trash2, Upload, X } from 'lucide-react';
import {
  ALLOWED_EVIDENCE_EXTENSIONS,
  EVIDENCE_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  type EvidenceRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { ConfirmModal } from './ConfirmModal';

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });
}

export function formatFileSize(bytesStr: string | number): string {
  const bytes = typeof bytesStr === 'number' ? bytesStr : parseInt(String(bytesStr || '0'), 10) || 0;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const EvidenceThumbnail: React.FC<{
  evidence: EvidenceRecord;
  className?: string;
}> = ({ evidence, className = 'h-20 w-24' }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const isImage = (evidence.mime_type || '').startsWith('image/');

  useEffect(() => {
    if (!isImage || !evidence.evidence_id) return;
    let active = true;
    let objUrl: string | null = null;
    api
      .fetchEvidenceFileBlob(evidence.evidence_id, 'preview')
      .then(({ blob }) => {
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setThumbUrl(objUrl);
      })
      .catch(() => {
        if (active) setThumbUrl(null);
      });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [evidence.evidence_id, isImage]);

  if (!isImage) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 ${className}`}
      >
        <FileText className="h-6 w-6 text-[#14532D]" />
        <span className="mt-1 text-[10px] font-mono uppercase">PDF</span>
      </div>
    );
  }

  if (!thumbUrl) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-[10px] text-slate-400 ${className}`}
      >
        Memuat...
      </div>
    );
  }

  return (
    <img
      src={thumbUrl}
      alt={evidence.file_name}
      className={`rounded-lg border border-slate-200 object-cover ${className}`}
    />
  );
};

interface EvidencePreviewModalProps {
  evidence: EvidenceRecord | null;
  onClose: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const EvidencePreviewModal: React.FC<EvidencePreviewModalProps> = ({
  evidence,
  onClose,
  onToast,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [contentType, setContentType] = useState<string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!evidence) {
      setPreviewUrl(null);
      return;
    }
    let active = true;
    let objUrl: string | null = null;
    setLoading(true);
    api
      .fetchEvidenceFileBlob(evidence.evidence_id, 'preview')
      .then(({ blob, contentType: ct }) => {
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setPreviewUrl(objUrl);
        setContentType(ct || evidence.mime_type);
      })
      .catch((err) => {
        if (active) {
          onToast(err instanceof Error ? err.message : 'Gagal memuat pratinjau bukti.', 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [evidence, onToast]);

  if (!evidence) return null;

  const isPdf = (contentType || evidence.mime_type || '').includes('pdf');

  const handleDownload = async () => {
    try {
      const { blob } = await api.fetchEvidenceFileBlob(evidence.evidence_id, 'download');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = evidence.file_name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunduh file bukti.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold text-[#14532D]">{evidence.evidence_id}</p>
            <h3 className="truncate text-sm font-bold text-slate-900">{evidence.file_name}</h3>
            <p className="text-xs text-slate-500">
              {evidence.evidence_type} · {formatFileSize(evidence.file_size)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Tutup pratinjau"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-50 p-4">
          {loading ? (
            <div className="flex h-72 items-center justify-center text-sm text-slate-500">
              Mengambil berkas privat dari Google Drive...
            </div>
          ) : previewUrl ? (
            isPdf ? (
              <iframe
                src={previewUrl}
                title={evidence.file_name}
                className="h-[65vh] w-full rounded-lg border border-slate-200 bg-white"
              />
            ) : (
              <div className="flex justify-center">
                <img
                  src={previewUrl}
                  alt={evidence.file_name}
                  className="max-h-[68vh] rounded-lg border border-slate-200 object-contain"
                />
              </div>
            )
          ) : (
            <div className="flex h-52 items-center justify-center text-sm text-slate-500">
              Pratinjau tidak tersedia. Gunakan tombol Unduh.
            </div>
          )}
          {evidence.description && (
            <p className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Keterangan:</span> {evidence.description}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

interface EvidenceAttachmentsProps {
  unitId: string;
  workId?: string;
  workOrderId?: string;
  workLogId?: string;
  checklistSubmissionId?: string;
  evidences: EvidenceRecord[];
  canUpload?: boolean;
  canDelete?: boolean;
  defaultEvidenceType?: string;
  onUploaded: (ev: EvidenceRecord) => void;
  onDeleted?: (evidenceId: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const EvidenceAttachments: React.FC<EvidenceAttachmentsProps> = ({
  unitId,
  workId,
  workOrderId,
  workLogId,
  checklistSubmissionId,
  evidences,
  canUpload = true,
  canDelete = false,
  defaultEvidenceType = 'Foto Setelah Pekerjaan',
  onUploaded,
  onDeleted,
  onToast,
}) => {
  const [evidenceType, setEvidenceType] = useState<string>(defaultEvidenceType);
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [previewItem, setPreviewItem] = useState<EvidenceRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EvidenceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!(ALLOWED_EVIDENCE_EXTENSIONS as readonly string[]).includes(ext)) {
      onToast('Format tidak didukung. Gunakan JPG, JPEG, PNG, atau PDF.', 'error');
      return;
    }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      onToast('Ukuran berkas maksimal 4 MB.', 'error');
      return;
    }
    setUploading(true);
    try {
      const base64 = await fileToBase64(file);
      const res = await api.uploadEvidence({
        unit_id: unitId,
        work_id: workId,
        work_order_id: workOrderId,
        work_log_id: workLogId,
        checklist_submission_id: checklistSubmissionId,
        evidence_type: evidenceType,
        description,
        file_name: file.name,
        mime_type: file.type,
        file_base64: base64,
      });
      setDescription('');
      onUploaded(res.evidence);
      onToast(`Bukti "${res.evidence.file_name}" tersimpan ke Google Drive.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunggah bukti.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteEvidence(deleteTarget.evidence_id);
      onDeleted?.(deleteTarget.evidence_id);
      onToast('Bukti pekerjaan dihapus.');
      setDeleteTarget(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus bukti.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {canUpload && (
        <div className="rounded-xl border border-slate-200 bg-[#F4F6F5] p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Jenis Bukti</label>
              <select
                value={evidenceType}
                onChange={(e) => setEvidenceType(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
              >
                {EVIDENCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Keterangan Bukti (opsional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Kondisi panel setelah perbaikan..."
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2.5">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]">
              <Camera className="h-4 w-4" />
              <span>{uploading ? 'Mengunggah...' : 'Ambil Foto Kamera'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png"
                capture="environment"
                disabled={uploading}
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  e.target.value = '';
                  void handleFileSelected(f);
                }}
                className="hidden"
              />
            </label>

            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Upload className="h-4 w-4" />
              <span>{uploading ? 'Mengunggah...' : 'Pilih JPG / PNG / PDF'}</span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                disabled={uploading}
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  e.target.value = '';
                  void handleFileSelected(f);
                }}
                className="hidden"
              />
            </label>
            <span className="self-center text-[11px] text-slate-500">Maksimal 4 MB · Privat di Drive</span>
          </div>
        </div>
      )}

      {evidences.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
          Belum ada bukti foto atau dokumen yang dilampirkan.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {evidences.map((ev) => (
            <div
              key={ev.evidence_id}
              className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3"
            >
              <EvidenceThumbnail evidence={ev} className="h-16 w-20 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900">{ev.file_name}</p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  {ev.evidence_type} · {formatFileSize(ev.file_size)}
                </p>
                {ev.description && (
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{ev.description}</p>
                )}
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewItem(ev)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Lihat</span>
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(ev)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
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
        description={`Berkas "${deleteTarget?.file_name || ''}" akan dipindahkan ke sampah Google Drive dan dihapus dari daftar bukti aktif.`}
        confirmLabel="Hapus Bukti"
        tone="danger"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
};

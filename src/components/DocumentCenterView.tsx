import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FilePlus2,
  FolderArchive,
  History,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  DOCUMENT_CATEGORIES,
  MAX_UPLOAD_SIZE_BYTES,
  type BusinessProcessRecord,
  type DocumentApprovalRecord,
  type DocumentRecord,
  type DocumentRevisionRecord,
  type SessionInfo,
  type SopDocumentRecord,
  type UnitRecord,
  type WorkInstructionRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { ConfirmModal } from './ConfirmModal';

interface DocumentCenterViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

function formatFileSize(bytesStr: string): string {
  const bytes = parseInt(bytesStr || '0', 10);
  if (!Number.isFinite(bytes) || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

function isPreviewableMime(mime: string, fileName: string): 'pdf' | 'image' | null {
  const m = (mime || '').toLowerCase();
  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
  if (m === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (m === 'image/jpeg' || m === 'image/png' || ['jpg', 'jpeg', 'png'].includes(ext)) return 'image';
  return null;
}

export const DocumentCenterView: React.FC<DocumentCenterViewProps> = ({ session, onToast }) => {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [categories, setCategories] = useState<string[]>([...DOCUMENT_CATEGORIES]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [processes, setProcesses] = useState<BusinessProcessRecord[]>([]);
  const [sops, setSops] = useState<SopDocumentRecord[]>([]);
  const [wis, setWis] = useState<WorkInstructionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'all' | 'recent' | 'due_review' | 'archived'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    title: '',
    document_number: '',
    category: 'Dokumen Pendukung',
    unit_id: '',
    process_id: '',
    sop_id: '',
    wi_id: '',
    description: '',
    tags: '',
    effective_date: new Date().toISOString().slice(0, 10),
    review_date: '',
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Edit metadata modal
  const [editingDoc, setEditingDoc] = useState<DocumentRecord | null>(null);
  const [metaForm, setMetaForm] = useState({
    title: '',
    category: '',
    description: '',
    tags: '',
    process_id: '',
    sop_id: '',
    wi_id: '',
    effective_date: '',
    review_date: '',
  });
  const [savingMeta, setSavingMeta] = useState(false);

  // Revise (replace file) modal
  const [revisingDoc, setRevisingDoc] = useState<DocumentRecord | null>(null);
  const [reviseFile, setReviseFile] = useState<File | null>(null);
  const [reviseBump, setReviseBump] = useState<'minor' | 'major'>('minor');
  const [reviseSummary, setReviseSummary] = useState('');
  const [reviseReason, setReviseReason] = useState('');
  const [revising, setRevising] = useState(false);

  // Detail & Revision History modal
  const [detailData, setDetailData] = useState<{
    document: DocumentRecord;
    revisions: DocumentRevisionRecord[];
    approvals: DocumentApprovalRecord[];
  } | null>(null);

  // Authenticated In-app Preview Modal
  const [previewState, setPreviewState] = useState<{
    doc: DocumentRecord;
    blobUrl: string | null;
    kind: 'pdf' | 'image' | 'other';
    loading: boolean;
  } | null>(null);

  const [confirmArchiveDoc, setConfirmArchiveDoc] = useState<DocumentRecord | null>(null);
  const [archiving, setArchiving] = useState(false);

  const role = session.user?.role_code || 'STAFF';
  const isCrossUnit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';
  const canManageUnitDocs = (unitId: string) =>
    isCrossUnit || (role === 'UNIT_HEAD' && unitId === session.unit?.unit_id);
  const canUpload = isCrossUnit || role === 'UNIT_HEAD';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [docsRes, catRes, orgRes, sopRes, wiRes] = await Promise.all([
        api.getDocuments(),
        api.getDocumentCategories(),
        api.getOrganizationStructure(),
        api.getSops(),
        api.getWorkInstructions(),
      ]);
      setDocuments(docsRes.documents);
      if (catRes.categories.length > 0) setCategories(catRes.categories);
      setUnits(orgRes.units.filter((u) => u.status !== 'Archived'));
      setProcesses(orgRes.businessProcesses.filter((p) => p.status !== 'Archived'));
      setSops(sopRes.sops);
      setWis(wiRes.workInstructions);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat Document Center.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (previewState?.blobUrl) URL.revokeObjectURL(previewState.blobUrl);
    };
  }, [previewState]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayMs = new Date(new Date().toISOString().slice(0, 10)).getTime();
    const soonMs = todayMs + 30 * 86_400_000;

    let list = documents.filter((d) => {
      if (viewMode === 'archived') {
        if (d.status !== 'Archived') return false;
      } else {
        if (d.status === 'Archived') return false;
      }
      if (viewMode === 'due_review') {
        if (!d.review_date) return false;
        const rMs = new Date(d.review_date.slice(0, 10)).getTime();
        if (Number.isNaN(rMs) || rMs > soonMs) return false;
      }
      if (unitFilter !== 'ALL' && d.unit_id !== unitFilter) return false;
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
      if (q) {
        const hay = `${d.document_number} ${d.title} ${d.description} ${d.tags} ${d.file_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) =>
      (b.uploaded_at || b.updated_at).localeCompare(a.uploaded_at || a.updated_at)
    );
    if (viewMode === 'recent') {
      list = list.slice(0, 15);
    }
    return list;
  }, [documents, viewMode, unitFilter, categoryFilter, searchQuery]);

  const handleOpenUpload = () => {
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    setSelectedFile(null);
    setUploadForm({
      title: '',
      document_number: '',
      category: categories[0] || 'Dokumen Pendukung',
      unit_id: isCrossUnit ? units[0]?.unit_id || '' : session.unit?.unit_id || '',
      process_id: '',
      sop_id: '',
      wi_id: '',
      description: '',
      tags: '',
      effective_date: new Date().toISOString().slice(0, 10),
      review_date: nextYear.toISOString().slice(0, 10),
    });
    setUploadOpen(true);
  };

  const validatePickedFile = (file: File | null): file is File => {
    if (!file) return false;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_UPLOAD_EXTENSIONS.includes(ext as (typeof ALLOWED_UPLOAD_EXTENSIONS)[number])) {
      onToast(
        'Format file tidak diizinkan. Gunakan PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, JPG, atau PNG.',
        'error'
      );
      return false;
    }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      onToast('Ukuran file melebihi batas maksimal 4 MB.', 'error');
      return false;
    }
    return true;
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatePickedFile(selectedFile)) {
      if (!selectedFile) onToast('Pilih file dokumen terlebih dahulu.', 'error');
      return;
    }
    if (!uploadForm.title.trim() || !uploadForm.unit_id) {
      onToast('Judul dokumen dan Unit GA wajib diisi.', 'error');
      return;
    }

    setUploading(true);
    try {
      const base64 = await readFileBase64(selectedFile);
      const res = await api.uploadDocument({
        ...uploadForm,
        file_name: selectedFile.name,
        mime_type: selectedFile.type || 'application/octet-stream',
        file_base64: base64,
      });
      onToast(`Dokumen ${res.document.document_number} berhasil diunggah ke Google Drive.`);
      setUploadOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunggah dokumen.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: DocumentRecord) => {
    try {
      const { blob } = await api.fetchDocumentBlob(doc.doc_id, 'download');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.file_name || `${doc.document_number}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunduh dokumen.', 'error');
    }
  };

  const handlePreview = async (doc: DocumentRecord) => {
    const kind = isPreviewableMime(doc.mime_type, doc.file_name);
    if (!kind) {
      setPreviewState({ doc, blobUrl: null, kind: 'other', loading: false });
      return;
    }
    setPreviewState({ doc, blobUrl: null, kind, loading: true });
    try {
      const { blob } = await api.fetchDocumentBlob(doc.doc_id, 'preview');
      const url = URL.createObjectURL(blob);
      setPreviewState({ doc, blobUrl: url, kind, loading: false });
    } catch (err) {
      setPreviewState(null);
      onToast(err instanceof Error ? err.message : 'Gagal menampilkan preview dokumen.', 'error');
    }
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    setSavingMeta(true);
    try {
      await api.updateDocumentMetadata(editingDoc.doc_id, metaForm);
      onToast(`Metadata ${editingDoc.document_number} diperbarui.`);
      setEditingDoc(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui metadata.', 'error');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleReviseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisingDoc || !validatePickedFile(reviseFile)) {
      if (!reviseFile) onToast('Pilih file revisi baru terlebih dahulu.', 'error');
      return;
    }
    setRevising(true);
    try {
      const base64 = await readFileBase64(reviseFile);
      const res = await api.reviseDocument(revisingDoc.doc_id, {
        file_name: reviseFile.name,
        mime_type: reviseFile.type || 'application/octet-stream',
        file_base64: base64,
        bump_mode: reviseBump,
        change_summary: reviseSummary.trim(),
        reason: reviseReason.trim(),
      });
      onToast(`Dokumen ${res.document.document_number} diperbarui ke v${res.document.version}.`);
      setRevisingDoc(null);
      setReviseFile(null);
      setReviseSummary('');
      setReviseReason('');
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunggah revisi dokumen.', 'error');
    } finally {
      setRevising(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!confirmArchiveDoc) return;
    setArchiving(true);
    try {
      await api.archiveDocument(confirmArchiveDoc.doc_id);
      onToast(`Dokumen ${confirmArchiveDoc.document_number} dipindahkan ke arsip Drive.`);
      setConfirmArchiveDoc(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengarsipkan dokumen.', 'error');
    } finally {
      setArchiving(false);
    }
  };

  const handleOpenHistory = async (docId: string) => {
    try {
      const res = await api.getDocumentDetail(docId);
      setDetailData(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat riwayat dokumen.', 'error');
    }
  };

  const stats = useMemo(() => {
    const active = documents.filter((d) => d.status !== 'Archived');
    const todayMs = new Date(new Date().toISOString().slice(0, 10)).getTime();
    const soonMs = todayMs + 30 * 86_400_000;
    const due = active.filter((d) => {
      if (!d.review_date) return false;
      const ms = new Date(d.review_date.slice(0, 10)).getTime();
      return !Number.isNaN(ms) && ms <= soonMs;
    }).length;
    return {
      activeCount: active.length,
      dueCount: due,
      archivedCount: documents.filter((d) => d.status === 'Archived').length,
    };
  }, [documents]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Document Center</h2>
            <p className="mt-1 text-xs text-slate-600">
              Pusat arsip file operasional GA di Google Drive terkelompok per Unit dan Kategori
              (SOP, Instruksi Kerja, Formulir, Checklist, Kebijakan, Pedoman, Manual).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="https://drive.google.com/drive/folders/1x9koGWDAgD49Bp9bAr9p4udgiCWHQJVr?usp=sharing"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-[#14532D] hover:text-[#14532D] whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-4 w-4 text-[#14532D]" />
              <span>Folder Kerja TA 2026–2027</span>
            </a>
            {canUpload && (
              <button
                type="button"
                onClick={handleOpenUpload}
                className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4" />
                <span>Unggah Dokumen ke Drive</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: `Semua Dokumen (${stats.activeCount})` },
              { id: 'recent', label: 'Dokumen Terbaru' },
              { id: 'due_review', label: `Mendekati / Lewat Review (${stats.dueCount})` },
              { id: 'archived', label: `Arsip (${stats.archivedCount})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setViewMode(t.id as typeof viewMode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === t.id
                    ? 'bg-[#14532D] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor dokumen, judul, tag, atau nama file..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm"
            />
          </div>
          {isCrossUnit && (
            <div className="md:col-span-3">
              <select
                value={unitFilter}
                onChange={(e) => setUnitFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="ALL">Semua Unit GA</option>
                {units.map((u) => (
                  <option key={u.unit_id} value={u.unit_id}>
                    {u.unit_code} — {u.unit_name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className={isCrossUnit ? 'md:col-span-4' : 'md:col-span-7'}>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ALL">Semua Kategori Dokumen</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Document Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center">
            <FolderArchive className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              Belum ada dokumen pada tampilan ini
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Unggah file PDF, Word, Excel, PowerPoint, atau gambar langsung ke folder unit di
              Google Drive.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-3">No. Dokumen</th>
                  <th className="py-3 pr-3">Judul & Berkas</th>
                  <th className="py-3 pr-3">Kategori</th>
                  <th className="py-3 pr-3">Unit GA</th>
                  <th className="py-3 pr-3">Versi</th>
                  <th className="py-3 pr-3">Review Berikutnya</th>
                  <th className="py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDocuments.map((doc) => {
                  const unit = unitMap.get(doc.unit_id);
                  return (
                    <tr key={doc.doc_id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-[#14532D] whitespace-nowrap">
                        {doc.document_number}
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900">{doc.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {doc.file_name} · {formatFileSize(doc.file_size)}
                          {doc.tags ? ` · ${doc.tags}` : ''}
                        </p>
                      </td>
                      <td className="py-3 pr-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {doc.category}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-700 whitespace-nowrap">
                        {unit ? `${unit.unit_code} · ${unit.unit_name}` : doc.unit_id}
                      </td>
                      <td className="py-3 pr-3 font-mono text-xs tabular-nums">v{doc.version}</td>
                      <td className="py-3 pr-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {doc.review_date || '-'}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handlePreview(doc)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Preview Dokumen"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownload(doc)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Unduh Dokumen"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleOpenHistory(doc.doc_id)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Riwayat Versi"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                          {canManageUnitDocs(doc.unit_id) && doc.status !== 'Archived' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingDoc(doc);
                                  setMetaForm({
                                    title: doc.title,
                                    category: doc.category,
                                    description: doc.description,
                                    tags: doc.tags,
                                    process_id: doc.process_id,
                                    sop_id: doc.sop_id,
                                    wi_id: doc.wi_id,
                                    effective_date: doc.effective_date,
                                    review_date: doc.review_date,
                                  });
                                }}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                title="Edit Metadata"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRevisingDoc(doc);
                                  setReviseFile(null);
                                  setReviseBump('minor');
                                  setReviseSummary('');
                                  setReviseReason('');
                                }}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                title="Unggah Revisi File Baru"
                              >
                                <FilePlus2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmArchiveDoc(doc)}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                title="Arsipkan"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upload Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Unggah Dokumen ke Google Drive
                </h3>
                <p className="text-xs text-slate-500">
                  Format didukung: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, JPG, PNG (maks 4 MB).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleUploadSubmit(e)} className="mt-4 space-y-4">
              <div className="rounded-lg border border-dashed border-slate-300 bg-[#F8FAF9] p-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Pilih Berkas Dokumen *
                </label>
                <input
                  type="file"
                  required
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    if (validatePickedFile(f)) {
                      setSelectedFile(f);
                      if (!uploadForm.title) {
                        setUploadForm((prev) => ({
                          ...prev,
                          title: f.name.replace(/\.[^.]+$/, ''),
                        }));
                      }
                    } else {
                      e.target.value = '';
                      setSelectedFile(null);
                    }
                  }}
                  className="mt-2 block w-full text-xs text-slate-700"
                />
                {selectedFile && (
                  <p className="mt-1.5 text-xs font-medium text-[#14532D]">
                    Siap diunggah: {selectedFile.name} ({formatFileSize(String(selectedFile.size))})
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Judul Dokumen *
                  </label>
                  <input
                    type="text"
                    required
                    value={uploadForm.title}
                    onChange={(e) => setUploadForm((f) => ({ ...f, title: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit GA *</label>
                  <select
                    required
                    disabled={!isCrossUnit}
                    value={uploadForm.unit_id}
                    onChange={(e) => setUploadForm((f) => ({ ...f, unit_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  >
                    <option value="">Pilih Unit...</option>
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>
                        {u.unit_code} — {u.unit_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Kategori Dokumen *
                  </label>
                  <select
                    value={uploadForm.category}
                    onChange={(e) => setUploadForm((f) => ({ ...f, category: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Relasi Business Process
                  </label>
                  <select
                    value={uploadForm.process_id}
                    onChange={(e) => setUploadForm((f) => ({ ...f, process_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">-- Opsional --</option>
                    {processes.map((bp) => (
                      <option key={bp.process_id} value={bp.process_id}>
                        {bp.process_code} — {bp.process_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Relasi SOP</label>
                  <select
                    value={uploadForm.sop_id}
                    onChange={(e) => setUploadForm((f) => ({ ...f, sop_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">-- Opsional --</option>
                    {sops.map((s) => (
                      <option key={s.sop_id} value={s.sop_id}>
                        {s.document_number} — {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Relasi Instruksi Kerja
                  </label>
                  <select
                    value={uploadForm.wi_id}
                    onChange={(e) => setUploadForm((f) => ({ ...f, wi_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">-- Opsional --</option>
                    {wis.map((w) => (
                      <option key={w.wi_id} value={w.wi_id}>
                        {w.ik_number} — {w.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Tag Pencarian</label>
                  <input
                    type="text"
                    value={uploadForm.tags}
                    onChange={(e) => setUploadForm((f) => ({ ...f, tags: e.target.value }))}
                    placeholder="Contoh: patroli, tamu, gerbang"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Deskripsi</label>
                  <textarea
                    rows={2}
                    value={uploadForm.description}
                    onChange={(e) => setUploadForm((f) => ({ ...f, description: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tanggal Berlaku
                  </label>
                  <input
                    type="date"
                    value={uploadForm.effective_date}
                    onChange={(e) =>
                      setUploadForm((f) => ({ ...f, effective_date: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Review Berikutnya
                  </label>
                  <input
                    type="date"
                    value={uploadForm.review_date}
                    onChange={(e) => setUploadForm((f) => ({ ...f, review_date: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-lg bg-[#14532D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  {uploading ? 'Mengunggah ke Drive...' : 'Unggah Dokumen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleSaveMetadata(e)}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">
              Edit Metadata ({editingDoc.document_number})
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Judul Dokumen</label>
              <input
                type="text"
                required
                value={metaForm.title}
                onChange={(e) => setMetaForm((f) => ({ ...f, title: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Kategori</label>
                <select
                  value={metaForm.category}
                  onChange={(e) => setMetaForm((f) => ({ ...f, category: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tag</label>
                <input
                  type="text"
                  value={metaForm.tags}
                  onChange={(e) => setMetaForm((f) => ({ ...f, tags: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tanggal Berlaku</label>
                <input
                  type="date"
                  value={metaForm.effective_date}
                  onChange={(e) => setMetaForm((f) => ({ ...f, effective_date: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Review Berikutnya
                </label>
                <input
                  type="date"
                  value={metaForm.review_date}
                  onChange={(e) => setMetaForm((f) => ({ ...f, review_date: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Deskripsi</label>
              <textarea
                rows={2}
                value={metaForm.description}
                onChange={(e) => setMetaForm((f) => ({ ...f, description: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingMeta}
                className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white"
              >
                {savingMeta ? 'Menyimpan...' : 'Simpan Metadata'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Revise File Modal */}
      {revisingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleReviseSubmit(e)}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Unggah Revisi File ({revisingDoc.document_number})
              </h3>
              <p className="text-xs text-slate-500">
                Versi lama (v{revisingDoc.version}) tetap tersimpan di riwayat revisi Google Drive.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Pilih File Versi Baru *
              </label>
              <input
                type="file"
                required
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (validatePickedFile(f)) setReviseFile(f);
                  else {
                    e.target.value = '';
                    setReviseFile(null);
                  }
                }}
                className="mt-1 block w-full text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Kenaikan Versi</label>
              <select
                value={reviseBump}
                onChange={(e) => setReviseBump(e.target.value as 'minor' | 'major')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="minor">Minor (mis. 1.0 → 1.1)</option>
                <option value="major">Mayor (mis. 1.1 → 2.0)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Alasan Revisi *</label>
              <input
                type="text"
                required
                value={reviseReason}
                onChange={(e) => setReviseReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Ringkasan Perubahan *
              </label>
              <textarea
                rows={2}
                required
                value={reviseSummary}
                onChange={(e) => setReviseSummary(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevisingDoc(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={revising}
                className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white"
              >
                {revising ? 'Mengunggah...' : 'Simpan Revisi Baru'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview Modal */}
      {previewState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <p className="text-sm font-bold text-slate-900">{previewState.doc.title}</p>
                <p className="font-mono text-xs text-slate-500">
                  {previewState.doc.document_number} · {previewState.doc.file_name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {previewState.doc.drive_url &&
                  /^https:\/\/(drive|docs)\.google\.com\//i.test(previewState.doc.drive_url) && (
                    <a
                      href={previewState.doc.drive_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <span>Buka di Drive</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                <button
                  type="button"
                  onClick={() => void handleDownload(previewState.doc)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewState(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              {previewState.loading ? (
                <div className="flex h-72 items-center justify-center text-sm text-slate-600">
                  Memuat preview aman dari Google Drive...
                </div>
              ) : previewState.kind === 'pdf' && previewState.blobUrl ? (
                <iframe
                  src={previewState.blobUrl}
                  title={previewState.doc.title}
                  className="h-[72vh] w-full rounded-lg border border-slate-200 bg-white"
                />
              ) : previewState.kind === 'image' && previewState.blobUrl ? (
                <div className="flex justify-center">
                  <img
                    src={previewState.blobUrl}
                    alt={previewState.doc.title}
                    className="max-h-[72vh] rounded-lg border border-slate-200 bg-white object-contain"
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-white p-8 text-center">
                  <Clock className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    Preview langsung tidak tersedia untuk format Office ({previewState.doc.file_name})
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Gunakan tombol Unduh di kanan atas untuk membuka berkas secara lokal, atau buka
                    langsung melalui Google Drive.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* History Modal */}
      {detailData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{detailData.document.title}</h3>
                <p className="font-mono text-xs text-slate-500">
                  {detailData.document.document_number} · v{detailData.document.version}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailData(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <p className="text-xs font-bold text-slate-800">
                Riwayat Versi ({detailData.revisions.length})
              </p>
              {detailData.revisions.map((rev) => (
                <div key={rev.revision_id} className="rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#14532D]">v{rev.version}</span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {new Date(rev.created_at).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <p className="mt-1 font-medium text-slate-800">{rev.change_summary}</p>
                  <p className="mt-0.5 text-slate-500">
                    {rev.reason} · {rev.requested_by}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmArchiveDoc !== null}
        title="Arsipkan Dokumen ke Folder ARCHIVED?"
        description={
          confirmArchiveDoc
            ? `Dokumen "${confirmArchiveDoc.title}" (${confirmArchiveDoc.document_number}) akan dipindahkan ke subfolder ARCHIVED di Google Drive.`
            : ''
        }
        loading={archiving}
        onCancel={() => setConfirmArchiveDoc(null)}
        onConfirm={() => void handleConfirmArchive()}
      />
    </div>
  );
};

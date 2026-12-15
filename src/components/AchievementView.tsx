import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Award,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GraduationCap,
  Link2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_SEMESTERS,
  ALLOWED_EVIDENCE_EXTENSIONS,
  CURRENT_ACHIEVEMENT_SEMESTER,
  MAX_UPLOAD_SIZE_BYTES,
  type AchievementRecord,
  type SessionInfo,
  type UnitRecord,
  type UserRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { ConfirmModal } from './ConfirmModal';
import { fileToBase64, formatFileSize } from './EvidenceAttachments';

interface AchievementViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const AchievementDriveThumb: React.FC<{ item: AchievementRecord }> = ({ item }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const isImage = (item.mime_type || '').startsWith('image/');

  useEffect(() => {
    if (!isImage || !item.drive_file_id) return;
    let active = true;
    let objUrl: string | null = null;
    api
      .fetchAchievementFileBlob(item.achievement_id, 'preview')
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
  }, [item.achievement_id, item.drive_file_id, isImage]);

  if (!isImage) {
    return (
      <div className="flex h-36 w-full flex-col items-center justify-center rounded-lg border border-slate-200 bg-[#F4F6F5] text-slate-600">
        {item.category === 'Surat Penghargaan' ? (
          <Award className="h-8 w-8 text-[#14532D]" aria-hidden="true" />
        ) : (
          <GraduationCap className="h-8 w-8 text-[#14532D]" aria-hidden="true" />
        )}
        <span className="mt-2 font-mono text-[11px] font-semibold text-slate-500 uppercase">
          {item.upload_method === 'EXTERNAL_URL' ? 'Tautan Sertifikat Digital' : 'Dokumen PDF'}
        </span>
      </div>
    );
  }

  if (!thumbUrl) {
    return (
      <div className="flex h-36 w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-xs text-slate-400">
        Memuat pratinjau...
      </div>
    );
  }

  return (
    <img
      src={thumbUrl}
      alt={item.title}
      referrerPolicy="no-referrer"
      className="h-36 w-full rounded-lg border border-slate-200 object-cover"
    />
  );
};

export const AchievementView: React.FC<AchievementViewProps> = ({ session, onToast }) => {
  const role = session.user?.role_code || 'STAFF';
  const myId = session.user?.user_id || '';
  const isCrossUnit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const canManageRecord = (item: AchievementRecord) =>
    isCrossUnit ||
    (role === 'UNIT_HEAD' && item.unit_id === session.unit?.unit_id) ||
    item.uploaded_by === myId;

  const [items, setItems] = useState<AchievementRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterSemester, setFilterSemester] = useState<string>(CURRENT_ACHIEVEMENT_SEMESTER);
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterUnit, setFilterUnit] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMethod, setUploadMethod] = useState<'UPLOAD_FILE_DRIVE' | 'EXTERNAL_URL'>(
    'UPLOAD_FILE_DRIVE'
  );
  const [category, setCategory] = useState<string>(ACHIEVEMENT_CATEGORIES[1]);
  const [title, setTitle] = useState('');
  const [issuer, setIssuer] = useState('');
  const [recipientName, setRecipientName] = useState(session.user?.full_name || '');
  const [recipientUserId, setRecipientUserId] = useState(myId);
  const [unitId, setUnitId] = useState(session.unit?.unit_id || '');
  const [semester, setSemester] = useState<string>(CURRENT_ACHIEVEMENT_SEMESTER);
  const [issuedDate, setIssuedDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [certNumber, setCertNumber] = useState('');
  const [description, setDescription] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Preview & delete modal state
  const [previewItem, setPreviewItem] = useState<AchievementRecord | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AchievementRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [achRes, unitRes, userRes] = await Promise.all([
        api.getAchievements(),
        api.getUnits(),
        api.getUsers(),
      ]);
      setItems(achRes.achievements);
      const activeUnits = unitRes.units.filter((u) => u.status !== 'Archived');
      setUnits(activeUnits);
      setUsers(userRes.users.filter((u) => u.status === 'Aktif'));
      if (activeUnits.length > 0) {
        setUnitId((prev) => prev || session.unit?.unit_id || activeUnits[0].unit_id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat daftar achievement.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast, session.unit?.unit_id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!previewItem || !previewItem.drive_file_id) {
      setPreviewBlobUrl(null);
      return;
    }
    let active = true;
    let objUrl: string | null = null;
    setLoadingPreview(true);
    api
      .fetchAchievementFileBlob(previewItem.achievement_id, 'preview')
      .then(({ blob }) => {
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setPreviewBlobUrl(objUrl);
      })
      .catch(() => {
        if (active) setPreviewBlobUrl(null);
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [previewItem]);

  const activeItems = useMemo(() => items.filter((i) => i.status === 'Aktif'), [items]);

  const thisSemesterStats = useMemo(() => {
    const semItems = activeItems.filter((i) => i.semester === CURRENT_ACHIEVEMENT_SEMESTER);
    const awards = semItems.filter((i) => i.category === 'Surat Penghargaan').length;
    const trainings = semItems.filter((i) => i.category === 'Sertifikat Training').length;
    return {
      totalThisSemester: semItems.length,
      awards,
      trainings,
      totalAll: activeItems.length,
    };
  }, [activeItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeItems.filter((item) => {
      if (filterSemester !== 'ALL' && item.semester !== filterSemester) return false;
      if (filterCategory !== 'ALL' && item.category !== filterCategory) return false;
      if (filterUnit && item.unit_id !== filterUnit) return false;
      if (q) {
        const hay =
          `${item.title} ${item.issuer} ${item.recipient_name} ${item.certificate_number} ${item.unit_name} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeItems, filterCategory, filterSemester, filterUnit, search]);

  const resetForm = () => {
    setTitle('');
    setIssuer('');
    setRecipientName(session.user?.full_name || '');
    setRecipientUserId(myId);
    setCertNumber('');
    setExpiryDate('');
    setDescription('');
    setExternalUrl('');
    setSelectedFile(null);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !issuer.trim() || !recipientName.trim()) {
      onToast('Judul, lembaga penerbit, dan nama penerima wajib diisi.', 'error');
      return;
    }

    if (uploadMethod === 'UPLOAD_FILE_DRIVE') {
      if (!selectedFile) {
        onToast('Pilih berkas sertifikat (PDF, JPG, atau PNG) terlebih dahulu.', 'error');
        return;
      }
      const ext = selectedFile.name.split('.').pop()?.toLowerCase() || '';
      if (!(ALLOWED_EVIDENCE_EXTENSIONS as readonly string[]).includes(ext)) {
        onToast('Format tidak didukung. Gunakan PDF, JPG, JPEG, atau PNG.', 'error');
        return;
      }
      if (selectedFile.size > MAX_UPLOAD_SIZE_BYTES) {
        onToast('Ukuran berkas sertifikat maksimal 4 MB.', 'error');
        return;
      }
    } else if (!/^https?:\/\//i.test(externalUrl.trim())) {
      onToast('Masukkan tautan sertifikat yang valid (diawali https:// atau http://).', 'error');
      return;
    }

    setUploading(true);
    try {
      const matchedUnit = units.find((u) => u.unit_id === unitId);
      const file_base64 =
        uploadMethod === 'UPLOAD_FILE_DRIVE' && selectedFile
          ? await fileToBase64(selectedFile)
          : undefined;

      await api.uploadAchievement({
        category,
        title: title.trim(),
        issuer: issuer.trim(),
        recipient_name: recipientName.trim(),
        recipient_user_id: recipientUserId,
        unit_id: unitId,
        unit_name: matchedUnit?.unit_name || session.unit?.unit_name || 'General Affairs',
        semester,
        issued_date: issuedDate,
        expiry_date: expiryDate,
        certificate_number: certNumber.trim(),
        description: description.trim(),
        upload_method: uploadMethod,
        file_name: selectedFile?.name,
        mime_type: selectedFile?.type,
        file_base64,
        drive_url: uploadMethod === 'EXTERNAL_URL' ? externalUrl.trim() : undefined,
      });

      onToast('Sertifikat / surat penghargaan berhasil disimpan ke Google Sheets & Drive.');
      setUploadOpen(false);
      resetForm();
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunggah sertifikat.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (item: AchievementRecord) => {
    if (!item.drive_file_id) return;
    try {
      const { blob } = await api.fetchAchievementFileBlob(item.achievement_id, 'download');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.file_name || `${item.achievement_id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunduh berkas sertifikat.', 'error');
    }
  };

  const handleArchive = async (item: AchievementRecord) => {
    try {
      await api.archiveAchievement(item.achievement_id);
      onToast(`"${item.title}" berhasil diarsipkan.`);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengarsipkan sertifikat.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteAchievement(deleteTarget.achievement_id);
      onToast('Sertifikat berhasil dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus sertifikat.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Achievement — Surat Penghargaan & Sertifikat Training
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Dokumentasi sertifikat pelatihan dan surat penghargaan personel maupun unit GA yang
            diperoleh pada semester aktif ({CURRENT_ACHIEVEMENT_SEMESTER}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                viewMode === 'grid' ? 'bg-white text-[#14532D] shadow-xs' : 'text-slate-600'
              }`}
            >
              Galeri
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                viewMode === 'table' ? 'bg-white text-[#14532D] shadow-xs' : 'text-slate-600'
              }`}
            >
              Tabel
            </button>
          </div>

          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Upload Sertifikat</span>
          </button>
        </div>
      </div>

      {/* Semester KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:divide-y-0 sm:divide-x lg:grid-cols-4">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Capaian Semester Ini</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#14532D] font-mono tabular-nums">
            {thisSemesterStats.totalThisSemester}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">{CURRENT_ACHIEVEMENT_SEMESTER}</p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Surat Penghargaan</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {thisSemesterStats.awards}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">Apresiasi kinerja semester ini</p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Sertifikat Training</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {thisSemesterStats.trainings}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">Pelatihan & kompetensi semester ini</p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Total Arsip Aktif</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {thisSemesterStats.totalAll}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">Tersinkron ke Google Drive</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {['ALL', ...ACHIEVEMENT_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  filterCategory === cat
                    ? 'bg-white text-[#14532D] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'ALL' ? 'Semua Kategori' : cat}
              </button>
            ))}
          </div>

          <select
            value={filterSemester}
            onChange={(e) => setFilterSemester(e.target.value)}
            aria-label="Filter semester"
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
          >
            <option value={CURRENT_ACHIEVEMENT_SEMESTER}>
              Semester Ini ({CURRENT_ACHIEVEMENT_SEMESTER})
            </option>
            <option value="ALL">Semua Semester</option>
            {ACHIEVEMENT_SEMESTERS.filter((s) => s !== CURRENT_ACHIEVEMENT_SEMESTER).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={filterUnit}
            onChange={(e) => setFilterUnit(e.target.value)}
            aria-label="Filter unit kerja"
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
          >
            <option value="">Semua Unit GA</option>
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.unit_name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari sertifikat, penerima, penerbit..."
            className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#14532D] focus:outline-none lg:w-64"
          />
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Memuat arsip sertifikat & surat penghargaan...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <Award className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
          <h3 className="mt-3 font-display text-base font-bold text-slate-900">
            Belum Ada Sertifikat Terunggah pada Filter Ini
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-600">
            Unggah surat penghargaan atau sertifikat training yang telah diperoleh pada{' '}
            {filterSemester === 'ALL' ? 'periode aktif' : filterSemester} menggunakan berkas
            PDF/Gambar ke Google Drive atau tautan sertifikat digital.
          </p>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload Sertifikat Sekarang</span>
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <article
              key={item.achievement_id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
            >
              <div>
                <AchievementDriveThumb item={item} />

                <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <span className="font-semibold text-[#14532D]">{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.unit_name || 'General Affairs'}</span>
                </div>

                <h3 className="mt-1.5 font-display text-base font-bold text-slate-900">
                  {item.title}
                </h3>

                <p className="mt-1 text-xs font-medium text-slate-700">
                  Penerima: <span className="font-semibold text-slate-900">{item.recipient_name}</span>
                </p>
                <p className="mt-0.5 text-xs text-slate-600">Penerbit: {item.issuer}</p>

                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums text-slate-500">
                  <span>Terbit: {item.issued_date || '-'}</span>
                  {item.certificate_number && <span>No: {item.certificate_number}</span>}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-2">
                  {item.drive_file_id ? (
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pratinjau</span>
                    </button>
                  ) : (
                    <a
                      href={item.drive_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Buka Tautan</span>
                    </a>
                  )}
                  {item.drive_file_id && (
                    <button
                      type="button"
                      onClick={() => void handleDownload(item)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Unduh</span>
                    </button>
                  )}
                </div>

                {canManageRecord(item) && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleArchive(item)}
                      title="Arsipkan"
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      title="Hapus"
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Judul Sertifikat / Penghargaan</th>
                  <th className="px-4 py-3">Penerima</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Penerbit</th>
                  <th className="px-4 py-3 whitespace-nowrap">Tanggal Terbit</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((item) => (
                  <tr key={item.achievement_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs font-semibold text-[#14532D] whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <p>{item.title}</p>
                      {item.certificate_number && (
                        <p className="font-mono text-[11px] text-slate-500">
                          No: {item.certificate_number}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-800">{item.recipient_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{item.unit_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{item.issuer}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {item.issued_date}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {item.drive_file_id ? (
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            className="text-xs font-semibold text-[#14532D] hover:underline"
                          >
                            Pratinjau
                          </button>
                        ) : (
                          <a
                            href={item.drive_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-[#14532D] hover:underline"
                          >
                            Buka
                          </a>
                        )}
                        {canManageRecord(item) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="text-xs font-medium text-rose-700 hover:underline"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-ach-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 id="upload-ach-title" className="font-display text-lg font-bold text-slate-900">
                  Upload Sertifikat / Surat Penghargaan
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Pilih metode pengunggahan: berkas PDF/Gambar langsung ke Google Drive atau tautan
                  sertifikat digital.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Tutup modal upload"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="mt-5 space-y-4">
              {/* Metode Upload Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Metode Upload Sertifikat
                </label>
                <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setUploadMethod('UPLOAD_FILE_DRIVE')}
                    className={`flex items-center gap-2.5 rounded-lg border p-3 text-left text-xs transition-colors ${
                      uploadMethod === 'UPLOAD_FILE_DRIVE'
                        ? 'border-[#14532D] bg-emerald-50/60 text-[#14532D]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Unggah Berkas ke Google Drive</p>
                      <p className="text-[11px] text-slate-500">PDF, JPG, atau PNG (maks. 4 MB)</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMethod('EXTERNAL_URL')}
                    className={`flex items-center gap-2.5 rounded-lg border p-3 text-left text-xs transition-colors ${
                      uploadMethod === 'EXTERNAL_URL'
                        ? 'border-[#14532D] bg-emerald-50/60 text-[#14532D]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Tautan Sertifikat Digital / Drive</p>
                      <p className="text-[11px] text-slate-500">Link e-certificate / folder resmi</p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Kategori</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  >
                    {ACHIEVEMENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Semester</label>
                  <select
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  >
                    {ACHIEVEMENT_SEMESTERS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Judul Surat Penghargaan / Pelatihan
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Sertifikat Pelatihan K3 Gedung & Tanggap Darurat"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Lembaga / Pemberi
                  </label>
                  <input
                    type="text"
                    required
                    value={issuer}
                    onChange={(e) => setIssuer(e.target.value)}
                    placeholder="Contoh: BNSP / Manajemen Sekolah Lazuardi"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama Penerima / Personel
                  </label>
                  <input
                    type="text"
                    required
                    list="achievement-users-list"
                    value={recipientName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRecipientName(val);
                      const matched = users.find((u) => u.full_name === val);
                      setRecipientUserId(matched?.user_id || '');
                    }}
                    placeholder="Nama staf atau nama unit"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                  <datalist id="achievement-users-list">
                    {users.map((u) => (
                      <option key={u.user_id} value={u.full_name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit GA</label>
                  <select
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    disabled={!isCrossUnit}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none disabled:bg-slate-100"
                  >
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>
                        {u.unit_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tanggal Terbit
                  </label>
                  <input
                    type="date"
                    required
                    value={issuedDate}
                    onChange={(e) => setIssuedDate(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nomor Sertifikat (Opsional)
                  </label>
                  <input
                    type="text"
                    value={certNumber}
                    onChange={(e) => setCertNumber(e.target.value)}
                    placeholder="No. Sertifikat / SK"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>

              {uploadMethod === 'UPLOAD_FILE_DRIVE' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Berkas Sertifikat (PDF, JPG, PNG — maks. 4 MB)
                  </label>
                  <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-[#F4F6F5] px-4 py-5 text-center transition-colors hover:border-[#14532D]">
                    <Upload className="h-6 w-6 text-[#14532D]" aria-hidden="true" />
                    <span className="mt-2 text-xs font-semibold text-slate-800">
                      {selectedFile
                        ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                        : 'Klik untuk memilih berkas sertifikat'}
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-500">
                      Akan diarsipkan otomatis ke folder Google Drive unit
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="sr-only"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    URL Sertifikat Digital / Tautan Google Drive
                  </label>
                  <input
                    type="url"
                    required
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Catatan / Kompetensi (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ringkasan materi pelatihan atau alasan penghargaan..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-lg bg-[#14532D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                >
                  {uploading ? 'Mengunggah...' : 'Simpan Sertifikat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-semibold text-[#14532D]">
                  {previewItem.category} · {previewItem.semester}
                </p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-slate-900">
                  {previewItem.title}
                </h3>
                <p className="text-xs text-slate-600">
                  {previewItem.recipient_name} · {previewItem.issuer} ({previewItem.issued_date})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Tutup pratinjau"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              {loadingPreview ? (
                <div className="flex h-64 items-center justify-center rounded-lg bg-slate-50 text-xs text-slate-500">
                  Mengambil berkas dari Google Drive...
                </div>
              ) : previewBlobUrl ? (
                (previewItem.mime_type || '').startsWith('image/') ? (
                  <img
                    src={previewBlobUrl}
                    alt={previewItem.title}
                    className="mx-auto max-h-[60vh] rounded-lg border border-slate-200 object-contain"
                  />
                ) : (
                  <iframe
                    src={previewBlobUrl}
                    title={previewItem.title}
                    className="h-[60vh] w-full rounded-lg border border-slate-200"
                  />
                )
              ) : (
                <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-10 text-center">
                  <FileText className="h-10 w-10 text-[#14532D]" />
                  <p className="mt-2 text-xs text-slate-600">
                    Pratinjau langsung tidak tersedia; silakan unduh atau buka di Google Drive.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              {previewItem.drive_file_id && (
                <button
                  type="button"
                  onClick={() => void handleDownload(previewItem)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  <Download className="h-4 w-4" />
                  <span>Unduh Sertifikat</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Sertifikat / Penghargaan"
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.title || ''}"? Berkas di Google Drive juga akan dipindahkan ke tempat sampah.`}
        confirmLabel="Hapus Permanen"
        tone="danger"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
};

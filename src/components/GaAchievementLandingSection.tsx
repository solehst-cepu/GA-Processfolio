import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CloudUpload,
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
  type PublicAchievementItem,
} from '../../shared/schema';
import { api } from '../lib/api';
import { fileToBase64, formatFileSize } from './EvidenceAttachments';

const LOCAL_ACHIEVEMENTS_KEY = 'lazuardi_ga_achievements_public_v1';
const MAX_LOCAL_DATA_URL_BYTES = 1.5 * 1024 * 1024; // 1.5 MB safe localStorage preview budget

const UNIT_OPTIONS = [
  { id: 'UNIT-SEC', name: 'Security' },
  { id: 'UNIT-RES', name: 'Resources' },
  { id: 'UNIT-DRV', name: 'Driver & Transportation' },
  { id: 'UNIT-IT', name: 'Information Technology' },
  { id: 'UNIT-KLM', name: 'Kantin & Lazmart' },
  { id: 'UNIT-AJS', name: 'Antar Jemput Sekolah' },
  { id: 'GENERAL', name: 'General Affairs (Departemen)' },
];

function readLocalAchievements(): PublicAchievementItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_ACHIEVEMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PublicAchievementItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalAchievements(items: PublicAchievementItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_ACHIEVEMENTS_KEY, JSON.stringify(items));
  } catch {
    throw new Error(
      'Penyimpanan browser penuh. Gunakan berkas lebih kecil atau masuk ke Portal untuk menyimpan ke Google Drive.'
    );
  }
}

interface GaAchievementLandingSectionProps {
  onNavigateLogin: () => void;
}

export const GaAchievementLandingSection: React.FC<GaAchievementLandingSectionProps> = ({
  onNavigateLogin,
}) => {
  const [serverItems, setServerItems] = useState<PublicAchievementItem[]>([]);
  const [localItems, setLocalItems] = useState<PublicAchievementItem[]>(() => readLocalAchievements());
  const [loading, setLoading] = useState(true);

  const [filterSemester, setFilterSemester] = useState<string>(CURRENT_ACHIEVEMENT_SEMESTER);
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterUnit, setFilterUnit] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMethod, setUploadMethod] = useState<'LOCAL_FILE' | 'EXTERNAL_URL'>('LOCAL_FILE');
  const [category, setCategory] = useState<string>(ACHIEVEMENT_CATEGORIES[1]);
  const [title, setTitle] = useState('');
  const [issuer, setIssuer] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [unitName, setUnitName] = useState(UNIT_OPTIONS[0].name);
  const [semester, setSemester] = useState<string>(CURRENT_ACHIEVEMENT_SEMESTER);
  const [issuedDate, setIssuedDate] = useState(new Date().toISOString().slice(0, 10));
  const [certNumber, setCertNumber] = useState('');
  const [description, setDescription] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Preview modal
  const [previewItem, setPreviewItem] = useState<PublicAchievementItem | null>(null);

  useEffect(() => {
    let mounted = true;
    api
      .getPublicAchievements()
      .then((res) => {
        if (mounted && Array.isArray(res.items)) {
          setServerItems(res.items);
        }
      })
      .catch(() => {
        // Keep silent fallback to local items when offline
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const allItems = useMemo(() => {
    const merged = new Map<string, PublicAchievementItem>();
    for (const item of serverItems) {
      merged.set(item.achievement_id, item);
    }
    for (const item of localItems) {
      if (!merged.has(item.achievement_id)) {
        merged.set(item.achievement_id, item);
      }
    }
    return Array.from(merged.values()).sort((a, b) =>
      (b.issued_date || b.created_at).localeCompare(a.issued_date || a.created_at)
    );
  }, [localItems, serverItems]);

  const semesterStats = useMemo(() => {
    const semItems = allItems.filter((i) => i.semester === CURRENT_ACHIEVEMENT_SEMESTER);
    return {
      totalThisSemester: semItems.length,
      awardsCount: semItems.filter((i) => i.category === 'Surat Penghargaan').length,
      trainingsCount: semItems.filter((i) => i.category === 'Sertifikat Training').length,
      totalAll: allItems.length,
    };
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (filterSemester !== 'ALL' && item.semester !== filterSemester) return false;
      if (filterCategory !== 'ALL' && item.category !== filterCategory) return false;
      if (filterUnit && item.unit_name !== filterUnit) return false;
      if (q) {
        const hay =
          `${item.title} ${item.issuer} ${item.recipient_name} ${item.unit_name} ${item.certificate_number} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, filterCategory, filterSemester, filterUnit, searchQuery]);

  const openUploadModal = (method: 'LOCAL_FILE' | 'EXTERNAL_URL') => {
    setUploadMethod(method);
    setFormError(null);
    setUploadOpen(true);
  };

  const resetForm = () => {
    setTitle('');
    setIssuer('');
    setRecipientName('');
    setCertNumber('');
    setDescription('');
    setExternalUrl('');
    setSelectedFile(null);
    setFormError(null);
  };

  const handleSaveCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim() || !issuer.trim() || !recipientName.trim()) {
      setFormError('Judul sertifikat/penghargaan, penerbit, dan nama penerima wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      let fileName = '';
      let mimeType = '';
      let fileSize = '0';
      let driveUrl = '';
      let previewDataUrl: string | undefined;

      if (uploadMethod === 'LOCAL_FILE') {
        if (!selectedFile) {
          setFormError('Pilih berkas sertifikat (PDF, JPG, atau PNG) terlebih dahulu.');
          setSaving(false);
          return;
        }
        const ext = selectedFile.name.split('.').pop()?.toLowerCase() || '';
        if (!(ALLOWED_EVIDENCE_EXTENSIONS as readonly string[]).includes(ext)) {
          setFormError('Format berkas tidak didukung. Gunakan PDF, JPG, JPEG, atau PNG.');
          setSaving(false);
          return;
        }
        if (selectedFile.size > MAX_UPLOAD_SIZE_BYTES) {
          setFormError('Ukuran berkas maksimal 4 MB.');
          setSaving(false);
          return;
        }
        fileName = selectedFile.name;
        mimeType = selectedFile.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg');
        fileSize = String(selectedFile.size);
        if (selectedFile.size <= MAX_LOCAL_DATA_URL_BYTES) {
          previewDataUrl = await fileToBase64(selectedFile);
        }
      } else {
        const cleanUrl = externalUrl.trim();
        if (!/^https?:\/\//i.test(cleanUrl)) {
          setFormError('Masukkan tautan sertifikat yang valid (diawali https:// atau http://).');
          setSaving(false);
          return;
        }
        driveUrl = cleanUrl;
        fileName = 'Tautan Sertifikat Digital';
        mimeType = 'text/uri-list';
      }

      const matchedUnit = UNIT_OPTIONS.find((u) => u.name === unitName);
      const now = new Date().toISOString();
      const newItem: PublicAchievementItem = {
        achievement_id: `ACH-LOC-${Date.now()}`,
        category,
        title: title.trim(),
        issuer: issuer.trim(),
        recipient_name: recipientName.trim(),
        unit_id: matchedUnit?.id || 'GENERAL',
        unit_name: unitName,
        semester,
        issued_date: issuedDate,
        expiry_date: '',
        certificate_number: certNumber.trim(),
        upload_method: uploadMethod === 'LOCAL_FILE' ? 'LOCAL_BROWSER' : 'EXTERNAL_URL',
        file_name: fileName,
        mime_type: mimeType,
        file_size: fileSize,
        drive_url: driveUrl,
        preview_data_url: previewDataUrl,
        description: description.trim(),
        created_at: now,
        storage_scope: 'local_browser',
      };

      const nextLocal = [newItem, ...localItems];
      writeLocalAchievements(nextLocal);
      setLocalItems(nextLocal);
      setFilterSemester(semester);
      setUploadOpen(false);
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan sertifikat.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLocal = (id: string) => {
    const next = localItems.filter((i) => i.achievement_id !== id);
    writeLocalAchievements(next);
    setLocalItems(next);
  };

  return (
    <section id="achievement" className="border-b border-slate-200 bg-[#F4F6F5] py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#14532D]">
              Achievement &amp; Kompetensi SDM · {CURRENT_ACHIEVEMENT_SEMESTER}
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
              Achievement — Surat Penghargaan &amp; Sertifikat Training
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Etalase sertifikat pelatihan dan surat penghargaan yang telah dicapai Departemen
              General Affairs pada semester ini, dilengkapi metode pengunggahan dokumen sertifikat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openUploadModal('LOCAL_FILE')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Upload Sertifikat</span>
            </button>
            <button
              type="button"
              onClick={onNavigateLogin}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[#14532D] hover:text-[#14532D] whitespace-nowrap shrink-0"
            >
              <CloudUpload className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
              <span>Sinkron Google Drive (Portal)</span>
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="mt-8 grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:divide-y-0 sm:divide-x lg:grid-cols-4">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Capaian Semester Ini</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-[#14532D] font-mono tabular-nums">
              {semesterStats.totalThisSemester}
            </p>
            <p className="mt-1 text-xs text-slate-600">{CURRENT_ACHIEVEMENT_SEMESTER}</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Surat Penghargaan</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {semesterStats.awardsCount}
            </p>
            <p className="mt-1 text-xs text-slate-600">Penghargaan kinerja &amp; layanan</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Sertifikat Training</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {semesterStats.trainingsCount}
            </p>
            <p className="mt-1 text-xs text-slate-600">Sertifikasi &amp; pelatihan unit</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Terarsip</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {semesterStats.totalAll}
            </p>
            <p className="mt-1 text-xs text-slate-600">Seluruh periode terdokumentasi</p>
          </div>
        </div>

        {/* Metode Upload Sertifikat */}
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
          <div className="border-b border-slate-200 pb-4">
            <h3 className="font-display text-base font-bold text-slate-900">
              Metode Upload Sertifikat &amp; Surat Penghargaan
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Pilih metode yang sesuai untuk menambahkan sertifikat pelatihan maupun surat
              penghargaan ke daftar capaian semester ini.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-3 lg:divide-y-0 lg:divide-x">
            <div className="pb-5 lg:pr-6 lg:pb-0">
              <p className="font-mono text-xs font-bold text-[#14532D]">01. Unggah Berkas Langsung</p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">
                File PDF, JPG, atau PNG
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Unggah file sertifikat dari perangkat Anda untuk ditampilkan pada etalase semester
                ini lengkap dengan pratinjau dokumen.
              </p>
              <button
                type="button"
                onClick={() => openUploadModal('LOCAL_FILE')}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Berkas Sertifikat</span>
              </button>
            </div>

            <div className="py-5 lg:px-6 lg:py-0">
              <p className="font-mono text-xs font-bold text-[#14532D]">02. Tautan Sertifikat Digital</p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">
                Link Google Drive / E-Certificate
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Simpan tautan resmi sertifikat digital dari lembaga penyelenggara atau Google Drive
                bersama nomor sertifikat dan tanggal terbit.
              </p>
              <button
                type="button"
                onClick={() => openUploadModal('EXTERNAL_URL')}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Input Tautan Sertifikat</span>
              </button>
            </div>

            <div className="pt-5 lg:pt-0 lg:pl-6">
              <p className="font-mono text-xs font-bold text-[#14532D]">
                03. Arsip Permanen Portal GA
              </p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">
                Google Drive &amp; Google Sheets
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Masuk dengan akun Google Workspace @lazuardi.sch.id untuk menyimpan sertifikat
                langsung ke folder unit di Google Drive dan sinkron otomatis ke halaman ini.
              </p>
              <button
                type="button"
                onClick={onNavigateLogin}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline"
              >
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Masuk ke Portal GA →</span>
              </button>
            </div>
          </div>
        </div>

        {/* Certificate Filter & Showcase */}
        <div className="mt-8 rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-200/70 p-1">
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
                aria-label="Filter semester sertifikat"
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
                aria-label="Filter unit GA"
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
              >
                <option value="">Semua Unit</option>
                {UNIT_OPTIONS.map((u) => (
                  <option key={u.id} value={u.name}>
                    {u.name}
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
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari sertifikat, penerima, penerbit..."
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#14532D] focus:outline-none lg:w-64"
              />
            </div>
          </div>

          <div className="p-5 sm:p-6">
            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Memuat daftar sertifikat semester ini...
              </p>
            ) : filteredItems.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-[#F4F6F5] px-6 py-12 text-center">
                <Award className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
                <h4 className="mt-3 font-display text-base font-bold text-slate-900">
                  Belum Ada Sertifikat Ditampilkan untuk{' '}
                  {filterSemester === 'ALL' ? 'Filter Ini' : filterSemester}
                </h4>
                <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-slate-600">
                  Unggah surat penghargaan atau sertifikat training yang telah diterima pada semester
                  ini melalui tombol di bawah, atau masuk ke Portal untuk menyinkronkan arsip dari
                  Google Drive &amp; Google Sheets.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openUploadModal('LOCAL_FILE')}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>Upload Sertifikat Pertama</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNavigateLogin}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:border-[#14532D]"
                  >
                    <span>Login Portal GA</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredItems.map((item) => {
                  const isImagePreview =
                    Boolean(item.preview_data_url) && (item.mime_type || '').startsWith('image/');
                  return (
                    <article
                      key={item.achievement_id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
                    >
                      <div>
                        {isImagePreview ? (
                          <img
                            src={item.preview_data_url}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="h-40 w-full rounded-lg border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-40 w-full flex-col items-center justify-center rounded-lg border border-slate-200 bg-[#F4F6F5] px-4 text-center">
                            {item.category === 'Surat Penghargaan' ? (
                              <Award className="h-9 w-9 text-[#14532D]" aria-hidden="true" />
                            ) : (
                              <GraduationCap className="h-9 w-9 text-[#14532D]" aria-hidden="true" />
                            )}
                            <p className="mt-2 line-clamp-1 font-mono text-[11px] font-semibold text-slate-600">
                              {item.file_name || item.category}
                            </p>
                          </div>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-semibold text-[#14532D]">{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.unit_name}</span>
                        </div>

                        <h4 className="mt-1.5 font-display text-base font-bold text-slate-900">
                          {item.title}
                        </h4>

                        <p className="mt-1 text-xs text-slate-700">
                          Penerima:{' '}
                          <span className="font-semibold text-slate-900">{item.recipient_name}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">Penerbit: {item.issuer}</p>

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums text-slate-500">
                          <span>Terbit: {item.issued_date || '-'}</span>
                          {item.certificate_number && <span>No: {item.certificate_number}</span>}
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <div className="flex items-center gap-3">
                          {item.preview_data_url ? (
                            <button
                              type="button"
                              onClick={() => setPreviewItem(item)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Lihat Sertifikat</span>
                            </button>
                          ) : item.drive_url ? (
                            <a
                              href={item.drive_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Buka Dokumen</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPreviewItem(item)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Detail</span>
                            </button>
                          )}
                        </div>

                        {item.storage_scope === 'local_browser' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteLocal(item.achievement_id)}
                            title="Hapus dari daftar browser"
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upload Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="landing-ach-upload-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3
                  id="landing-ach-upload-title"
                  className="font-display text-lg font-bold text-slate-900"
                >
                  Upload Sertifikat &amp; Surat Penghargaan
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Data akan langsung tampil pada daftar sertifikat semester ini (tersimpan lokal di
                  perangkat). Untuk sinkronisasi permanen ke Google Drive sekolah, gunakan Portal
                  Google Workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Tutup modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCertificate} className="mt-5 space-y-4">
              {formError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </p>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Metode Pengunggahan
                </label>
                <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setUploadMethod('LOCAL_FILE')}
                    className={`flex items-center gap-2.5 rounded-lg border p-3 text-left text-xs transition-colors ${
                      uploadMethod === 'LOCAL_FILE'
                        ? 'border-[#14532D] bg-emerald-50/60 text-[#14532D]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Unggah File Sertifikat</p>
                      <p className="text-[11px] text-slate-500">PDF, JPG, atau PNG</p>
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
                      <p className="font-semibold">Tautan Google Drive / URL</p>
                      <p className="text-[11px] text-slate-500">Link e-certificate digital</p>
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
                  Judul Surat Penghargaan / Sertifikat Training
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Sertifikat Pelatihan K3 & Pengamanan Lingkungan Sekolah"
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
                    placeholder="Contoh: Manajemen Sekolah Lazuardi / BNSP"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama Penerima
                  </label>
                  <input
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Nama staf atau unit penerima"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit GA</label>
                  <select
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}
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
                    No. Sertifikat (Opsional)
                  </label>
                  <input
                    type="text"
                    value={certNumber}
                    onChange={(e) => setCertNumber(e.target.value)}
                    placeholder="Nomor SK / Sertifikat"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>

              {uploadMethod === 'LOCAL_FILE' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Pilih Berkas Sertifikat (PDF, JPG, PNG)
                  </label>
                  <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-[#F4F6F5] px-4 py-5 text-center transition-colors hover:border-[#14532D]">
                    <Upload className="h-6 w-6 text-[#14532D]" aria-hidden="true" />
                    <span className="mt-2 text-xs font-semibold text-slate-800">
                      {selectedFile
                        ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                        : 'Klik untuk memilih file sertifikat'}
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-500">
                      Pratinjau langsung mendukung file hingga 1.5 MB (atau via Portal Google Drive
                      hingga 4 MB)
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
                    URL Sertifikat / Tautan Google Drive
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
                  Keterangan Tambahan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Deskripsi pelatihan atau pencapaian..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setUploadOpen(false);
                    onNavigateLogin();
                  }}
                  className="text-xs font-semibold text-[#14532D] hover:underline"
                >
                  Simpan Permanen ke Google Drive (Login Portal) →
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUploadOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-[#14532D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                  >
                    {saving ? 'Menyimpan...' : 'Tampilkan Sertifikat'}
                  </button>
                </div>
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
                  {previewItem.recipient_name} ({previewItem.unit_name}) · {previewItem.issuer}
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
              {previewItem.preview_data_url ? (
                (previewItem.mime_type || '').startsWith('image/') ? (
                  <img
                    src={previewItem.preview_data_url}
                    alt={previewItem.title}
                    className="mx-auto max-h-[60vh] rounded-lg border border-slate-200 object-contain"
                  />
                ) : (
                  <iframe
                    src={previewItem.preview_data_url}
                    title={previewItem.title}
                    className="h-[60vh] w-full rounded-lg border border-slate-200"
                  />
                )
              ) : (
                <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-6 text-sm text-slate-700">
                  <p>
                    <span className="font-semibold">Nomor Sertifikat:</span>{' '}
                    {previewItem.certificate_number || '-'}
                  </p>
                  <p className="mt-1">
                    <span className="font-semibold">Tanggal Terbit:</span>{' '}
                    {previewItem.issued_date || '-'}
                  </p>
                  {previewItem.description && (
                    <p className="mt-2 text-xs text-slate-600">{previewItem.description}</p>
                  )}
                </div>
              )}
            </div>

            {previewItem.preview_data_url && (
              <div className="mt-4 flex justify-end">
                <a
                  href={previewItem.preview_data_url}
                  download={previewItem.file_name || `${previewItem.achievement_id}.pdf`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Unduh Sertifikat</span>
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

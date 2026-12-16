import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  Globe,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  STAFF_PORTFOLIO_PLATFORMS,
  STAFF_PORTFOLIO_UNITS,
  type PublicStaffPortfolioItem,
} from '../../shared/schema';
import {
  GA_STAFF_ROSTER_2026_2027,
  getStaffInitials,
  mergeStaffRosterWithPortfolios,
  type MergedStaffPortfolioCard,
} from '../data/staffPortfolioRoster';
import { api } from '../lib/api';

const LOCAL_STAFF_PORTFOLIOS_KEY = 'lazuardi_ga_staff_portfolios_v1';

function readLocalPortfolios(): PublicStaffPortfolioItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STAFF_PORTFOLIOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PublicStaffPortfolioItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalPortfolios(items: PublicStaffPortfolioItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STAFF_PORTFOLIOS_KEY, JSON.stringify(items));
  } catch {
    // Ignore localStorage quota edge cases
  }
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatHostname(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

interface StaffPortfolioLandingSectionProps {
  onNavigateLogin: () => void;
}

export const StaffPortfolioLandingSection: React.FC<StaffPortfolioLandingSectionProps> = ({
  onNavigateLogin,
}) => {
  const [serverItems, setServerItems] = useState<PublicStaffPortfolioItem[]>([]);
  const [localItems, setLocalItems] = useState<PublicStaffPortfolioItem[]>(() =>
    readLocalPortfolios()
  );
  const [loading, setLoading] = useState(true);

  const [selectedUnit, setSelectedUnit] = useState<string>('ALL');
  const [linkStatusFilter, setLinkStatusFilter] = useState<'ALL' | 'LINKED' | 'UNLINKED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Upload Link Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [staffSelectionMode, setStaffSelectionMode] = useState<string>(
    GA_STAFF_ROSTER_2026_2027[0].staff_key
  );
  const [customStaffName, setCustomStaffName] = useState('');
  const [unitName, setUnitName] = useState<string>(STAFF_PORTFOLIO_UNITS[0]);
  const [positionTitle, setPositionTitle] = useState('');
  const [portfolioTitle, setPortfolioTitle] = useState('');
  const [platform, setPlatform] = useState<string>(STAFF_PORTFOLIO_PLATFORMS[0]);
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [bio, setBio] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    api
      .getPublicStaffPortfolios()
      .then((res) => {
        if (mounted && Array.isArray(res.items)) {
          setServerItems(res.items);
        }
      })
      .catch(() => {
        // Keep local fallback when offline
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const mergedUploadItems = useMemo(() => {
    const byKey = new Map<string, PublicStaffPortfolioItem>();
    for (const item of localItems) {
      byKey.set(item.staff_key || item.portfolio_id, item);
    }
    for (const item of serverItems) {
      const existing = byKey.get(item.staff_key || item.portfolio_id);
      if (
        !existing ||
        item.storage_scope === 'sheets_synced' ||
        (item.updated_at || '') >= (existing.updated_at || '')
      ) {
        byKey.set(item.staff_key || item.portfolio_id, item);
      }
    }
    return Array.from(byKey.values());
  }, [localItems, serverItems]);

  const allStaffCards = useMemo(
    () => mergeStaffRosterWithPortfolios(mergedUploadItems),
    [mergedUploadItems]
  );

  const stats = useMemo(() => {
    const totalStaff = allStaffCards.length;
    const linkedCount = allStaffCards.filter((c) => Boolean(c.portfolio?.portfolio_url)).length;
    const unlinkedCount = totalStaff - linkedCount;
    const coveragePct = totalStaff > 0 ? Math.round((linkedCount / totalStaff) * 100) : 0;
    const unitSet = new Set(allStaffCards.map((c) => c.unit_name));
    return {
      totalStaff,
      linkedCount,
      unlinkedCount,
      coveragePct,
      unitCount: unitSet.size,
    };
  }, [allStaffCards]);

  const visibleCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStaffCards.filter((card) => {
      if (selectedUnit !== 'ALL' && card.unit_name !== selectedUnit) return false;
      const hasLink = Boolean(card.portfolio?.portfolio_url);
      if (linkStatusFilter === 'LINKED' && !hasLink) return false;
      if (linkStatusFilter === 'UNLINKED' && hasLink) return false;
      if (q) {
        const hay = `${card.staff_name} ${card.unit_name} ${card.position_title} ${
          card.portfolio?.portfolio_title || ''
        } ${card.portfolio?.platform || ''} ${card.portfolio?.portfolio_url || ''} ${
          card.portfolio?.bio || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allStaffCards, linkStatusFilter, searchQuery, selectedUnit]);

  const applyRosterSelection = (key: string, cardOverride?: MergedStaffPortfolioCard) => {
    setStaffSelectionMode(key);
    setFormError(null);

    if (key === '__CUSTOM__') {
      setCustomStaffName('');
      setUnitName('SECURITY');
      setPositionTitle('Staff General Affairs');
      setPortfolioTitle('');
      setPlatform(STAFF_PORTFOLIO_PLATFORMS[0]);
      setPortfolioUrl('');
      setBio('');
      return;
    }

    const existingCard = cardOverride || allStaffCards.find((c) => c.staff_key === key);
    if (existingCard) {
      setCustomStaffName(existingCard.staff_name);
      setUnitName(existingCard.unit_name);
      setPositionTitle(existingCard.position_title);
      setPortfolioTitle(
        existingCard.portfolio?.portfolio_title || `Portofolio Kerja — ${existingCard.staff_name}`
      );
      setPlatform(existingCard.portfolio?.platform || STAFF_PORTFOLIO_PLATFORMS[0]);
      setPortfolioUrl(existingCard.portfolio?.portfolio_url || '');
      setBio(existingCard.portfolio?.bio || '');
    }
  };

  const openModalForNew = () => {
    const firstUnlinked =
      allStaffCards.find((c) => !c.portfolio?.portfolio_url) || allStaffCards[0];
    if (firstUnlinked) {
      applyRosterSelection(firstUnlinked.staff_key, firstUnlinked);
    } else {
      applyRosterSelection('__CUSTOM__');
    }
    setModalOpen(true);
  };

  const openModalForStaff = (card: MergedStaffPortfolioCard) => {
    if (card.isCustomStaff) {
      setStaffSelectionMode('__CUSTOM__');
      setCustomStaffName(card.staff_name);
      setUnitName(card.unit_name);
      setPositionTitle(card.position_title);
      setPortfolioTitle(card.portfolio?.portfolio_title || `Portofolio Kerja — ${card.staff_name}`);
      setPlatform(card.portfolio?.platform || STAFF_PORTFOLIO_PLATFORMS[0]);
      setPortfolioUrl(card.portfolio?.portfolio_url || '');
      setBio(card.portfolio?.bio || '');
      setFormError(null);
    } else {
      applyRosterSelection(card.staff_key, card);
    }
    setModalOpen(true);
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessNotice(null);

    const isCustom = staffSelectionMode === '__CUSTOM__';
    const rosterMatch = isCustom
      ? null
      : GA_STAFF_ROSTER_2026_2027.find((s) => s.staff_key === staffSelectionMode);

    const resolvedName = (isCustom ? customStaffName : rosterMatch?.staff_name || customStaffName).trim();
    const resolvedKey = isCustom
      ? ''
      : rosterMatch?.staff_key || staffSelectionMode;

    if (!resolvedName) {
      setFormError('Pilih nama staff GA atau tuliskan nama staff baru terlebih dahulu.');
      return;
    }

    const cleanUrl = portfolioUrl.trim();
    if (!cleanUrl || !isSafeHttpUrl(cleanUrl)) {
      setFormError('Masukkan URL portofolio yang valid (wajib diawali https:// atau http://).');
      return;
    }

    const payload = {
      staff_key: resolvedKey || undefined,
      staff_name: resolvedName,
      unit_name: unitName.trim() || 'General Affairs',
      position_title: positionTitle.trim() || 'Staff General Affairs',
      portfolio_title: portfolioTitle.trim() || `Portal Portofolio — ${resolvedName}`,
      platform: platform.trim() || 'Lainnya',
      portfolio_url: cleanUrl,
      bio: bio.trim(),
    };

    setSaving(true);
    try {
      let savedItem: PublicStaffPortfolioItem;
      try {
        const res = await api.savePublicStaffPortfolioLink(payload);
        savedItem = res.item;
        setServerItems((prev) => {
          const filtered = prev.filter(
            (i) =>
              i.staff_key !== savedItem.staff_key &&
              i.staff_name.trim().toLowerCase() !== savedItem.staff_name.trim().toLowerCase()
          );
          return [savedItem, ...filtered];
        });
      } catch {
        // Offline / read-only fallback
        savedItem = {
          portfolio_id: `PRT-LOC-${Date.now()}`,
          staff_key:
            resolvedKey ||
            `STF-LOC-${resolvedName.toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 20)}`,
          staff_name: resolvedName,
          unit_name: payload.unit_name,
          position_title: payload.position_title,
          portfolio_title: payload.portfolio_title,
          platform: payload.platform,
          portfolio_url: cleanUrl,
          bio: payload.bio,
          updated_at: new Date().toISOString(),
          storage_scope: 'local_browser',
        };
      }

      const nextLocal = [
        savedItem,
        ...localItems.filter(
          (i) =>
            i.staff_key !== savedItem.staff_key &&
            i.staff_name.trim().toLowerCase() !== savedItem.staff_name.trim().toLowerCase()
        ),
      ];
      writeLocalPortfolios(nextLocal);
      setLocalItems(nextLocal);
      setModalOpen(false);
      setSuccessNotice(`Link portal portofolio untuk ${resolvedName} berhasil disimpan dan ditampilkan.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan link portofolio.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePublicLink = async (card: MergedStaffPortfolioCard) => {
    const item = card.portfolio;
    if (!item || item.storage_scope === 'seed' || item.storage_scope === 'sheets_synced') return;
    try {
      if (item.storage_scope === 'public_portal') {
        await api.deletePublicStaffPortfolioLink(item.portfolio_id).catch(() => undefined);
      }
      setServerItems((prev) => prev.filter((i) => i.portfolio_id !== item.portfolio_id));
      const nextLocal = localItems.filter((i) => i.portfolio_id !== item.portfolio_id);
      writeLocalPortfolios(nextLocal);
      setLocalItems(nextLocal);
      setSuccessNotice(`Tautan portofolio ${card.staff_name} telah dihapus.`);
    } catch {
      // Ignore silent errors
    }
  };

  return (
    <section id="staff-portfolio" className="border-b border-slate-200 bg-[#F4F6F5] py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
              Direktori Portofolio SDM · TA 2026–2027
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
              Portal Portofolio Staff General Affairs
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Kumpulan tautan portal portofolio masing-masing personel General Affairs Lazuardi —
              dilengkapi mekanisme upload link mandiri agar setiap staf dapat menautkan profil
              karya, sertifikasi, dan dokumentasi kerjanya.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openModalForNew}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Upload Link Portofolio</span>
            </button>
            <button
              type="button"
              onClick={onNavigateLogin}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[#14532D] hover:text-[#14532D] whitespace-nowrap shrink-0"
            >
              <CloudUpload className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
              <span>Kelola di Portal GA</span>
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="mt-8 grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:divide-y-0 sm:divide-x lg:grid-cols-4">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Staff GA</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {stats.totalStaff}
            </p>
            <p className="mt-1 text-xs text-slate-600">Manajemen &amp; seluruh unit operasional</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Sudah Unggah Link</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
              {stats.linkedCount}{' '}
              <span className="text-sm font-semibold text-slate-500">({stats.coveragePct}%)</span>
            </p>
            <p className="mt-1 text-xs text-slate-600">Portal portofolio aktif &amp; dapat diakses</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Belum Unggah Link</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {stats.unlinkedCount}
            </p>
            <p className="mt-1 text-xs text-slate-600">Menunggu tautan portofolio staf</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Unit Terwakili</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {stats.unitCount}
            </p>
            <p className="mt-1 text-xs text-slate-600">Lazmart, Driver, Resources, IT, Security</p>
          </div>
        </div>

        {/* Upload Link Mechanism Steps */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Mekanisme Upload Link Portal Portofolio Staff GA
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Setiap personel dapat menautkan link Canva Portfolio, Google Sites, Google Drive,
                atau halaman web portofolio pribadi dalam 3 langkah.
              </p>
            </div>
            <button
              type="button"
              onClick={openModalForNew}
              className="inline-flex items-center gap-1.5 self-start text-xs font-semibold text-[#14532D] hover:underline sm:self-auto whitespace-nowrap shrink-0"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mulai Upload Link →</span>
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-3 lg:divide-y-0 lg:divide-x">
            <div className="pb-4 lg:pr-6 lg:pb-0">
              <p className="font-mono text-xs font-bold text-[#14532D]">01. Pilih Nama Staff GA</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Pilih nama Anda langsung dari daftar 24 personel GA 2026–2027 atau tambahkan nama
                staf baru. Unit &amp; jabatan terisi otomatis.
              </p>
            </div>
            <div className="py-4 lg:px-6 lg:py-0">
              <p className="font-mono text-xs font-bold text-[#14532D]">
                02. Tempel Link Portal Portofolio
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Masukkan tautan HTTPS (Canva Link, Google Sites, Google Drive, LinkedIn, atau portal
                web pribadi) beserta judul &amp; ringkasan karya.
              </p>
            </div>
            <div className="pt-4 lg:pt-0 lg:pl-6">
              <p className="font-mono text-xs font-bold text-[#14532D]">
                03. Tayang di Direktori Utama
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Kartu profil langsung aktif dengan tombol buka portofolio dan dapat diperbarui
                kapan saja atau disinkronkan ke Google Sheets melalui Portal GA.
              </p>
            </div>
          </div>
        </div>

        {successNotice && (
          <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-[#14532D]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{successNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessNotice(null)}
              className="rounded p-1 hover:bg-emerald-100"
              aria-label="Tutup pemberitahuan"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Filter Bar & Staff Portfolio Grid */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
                role="tablist"
                aria-label="Filter unit portofolio staff"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedUnit === 'ALL'}
                  onClick={() => setSelectedUnit('ALL')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    selectedUnit === 'ALL'
                      ? 'bg-white text-[#14532D] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua ({allStaffCards.length})
                </button>
                {STAFF_PORTFOLIO_UNITS.map((unit) => {
                  const count = allStaffCards.filter((c) => c.unit_name === unit).length;
                  const active = selectedUnit === unit;
                  return (
                    <button
                      key={unit}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedUnit(unit)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-[#14532D] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {unit} ({count})
                    </button>
                  );
                })}
              </div>

              <select
                value={linkStatusFilter}
                onChange={(e) =>
                  setLinkStatusFilter(e.target.value as 'ALL' | 'LINKED' | 'UNLINKED')
                }
                aria-label="Filter status tautan portofolio"
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
              >
                <option value="ALL">Semua Status Link</option>
                <option value="LINKED">Sudah Unggah Link</option>
                <option value="UNLINKED">Belum Unggah Link</option>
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
                placeholder="Cari nama staf, jabatan, unit..."
                aria-label="Cari portofolio staff"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#14532D] focus:outline-none lg:w-64"
              />
            </div>
          </div>

          <div className="p-5 sm:p-6">
            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Memuat direktori portofolio staff General Affairs...
              </p>
            ) : visibleCards.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-[#F4F6F5] px-6 py-12 text-center">
                <Briefcase className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
                <h4 className="mt-3 font-display text-base font-bold text-slate-900">
                  Tidak Ada Personel yang Cocok dengan Filter Ini
                </h4>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
                  Coba ubah filter unit, status tautan, atau kata kunci pencarian.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUnit('ALL');
                    setLinkStatusFilter('ALL');
                    setSearchQuery('');
                  }}
                  className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Reset Filter
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {visibleCards.map((card) => {
                  const p = card.portfolio;
                  const hasLink = Boolean(p?.portfolio_url);
                  const isRemovable =
                    p && (p.storage_scope === 'public_portal' || p.storage_scope === 'local_browser');

                  return (
                    <article
                      key={card.staff_key}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
                    >
                      <div>
                        {/* Card Header */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`flex h-10 w-10 items-center justify-center rounded-lg font-display text-xs font-bold shrink-0 ${
                                hasLink
                                  ? 'bg-[#14532D] text-white'
                                  : 'border border-slate-200 bg-[#F4F6F5] text-slate-700'
                              }`}
                            >
                              {getStaffInitials(card.staff_name)}
                            </div>
                            <div className="min-w-0">
                              <h3 className="truncate font-display text-base font-bold text-slate-900">
                                {card.staff_name}
                              </h3>
                              <p className="truncate text-xs text-slate-500">
                                <span className="font-semibold text-[#14532D]">{card.unit_name}</span>
                                <span aria-hidden="true"> · </span>
                                <span>{card.position_title}</span>
                              </p>
                            </div>
                          </div>

                          {isRemovable && (
                            <button
                              type="button"
                              onClick={() => void handleRemovePublicLink(card)}
                              title="Hapus tautan yang diunggah"
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Link Body */}
                        {hasLink && p ? (
                          <div className="mt-4 rounded-lg border border-slate-200 bg-[#F4F6F5] p-3.5">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold text-[#14532D]">{p.platform}</span>
                              <span className="font-mono text-slate-500">
                                {formatHostname(p.portfolio_url)}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs font-semibold text-slate-900">
                              {p.portfolio_title}
                            </p>
                            {p.bio && (
                              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                                {p.bio}
                              </p>
                            )}
                            <p className="mt-2 truncate font-mono text-[11px] text-slate-500">
                              {p.portfolio_url}
                            </p>
                          </div>
                        ) : (
                          <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-[#F4F6F5]/70 p-4 text-center">
                            <Globe className="mx-auto h-5 w-5 text-slate-400" aria-hidden="true" />
                            <p className="mt-1.5 text-xs font-medium text-slate-700">
                              Link portofolio belum diunggah
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              Klik tombol di bawah untuk menautkan portal portofolio {card.staff_name}.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Card Footer Actions */}
                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        {hasLink && p ? (
                          <>
                            <a
                              href={p.portfolio_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline underline-offset-4"
                            >
                              <span>Buka Portofolio</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              onClick={() => openModalForStaff(card)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#14532D] hover:text-[#14532D]"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              <span>Ubah Link</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openModalForStaff(card)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#166534]"
                            >
                              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Upload Link</span>
                            </button>
                            {card.unit_portal_url && (
                              <a
                                href={card.unit_portal_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#14532D] hover:underline"
                              >
                                <span>Portal Unit</span>
                                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                              </a>
                            )}
                          </>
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

      {/* Upload Link Portofolio Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-portfolio-upload-title"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3
                  id="staff-portfolio-upload-title"
                  className="font-display text-lg font-bold text-slate-900"
                >
                  Upload Link Portal Portofolio Staff GA
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tautkan link portofolio digital (Canva, Google Sites, Google Drive, atau web
                  pribadi) untuk ditampilkan pada menu utama.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Tutup modal upload link"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveLink} className="mt-5 space-y-4">
              {formError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </p>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Pilih Staff General Affairs
                </label>
                <select
                  value={staffSelectionMode}
                  onChange={(e) => applyRosterSelection(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                >
                  {allStaffCards
                    .filter((c) => !c.isCustomStaff)
                    .map((c) => (
                      <option key={c.staff_key} value={c.staff_key}>
                        {c.staff_name} — {c.unit_name}{' '}
                        {c.portfolio?.portfolio_url ? '(Sudah ada link)' : '(Belum unggah)'}
                      </option>
                    ))}
                  <option value="__CUSTOM__">+ Tambah Nama Staff Baru / Lainnya...</option>
                </select>
              </div>

              {staffSelectionMode === '__CUSTOM__' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama Lengkap Staff Baru
                  </label>
                  <div className="relative mt-1">
                    <UserPlus
                      className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      required
                      value={customStaffName}
                      onChange={(e) => setCustomStaffName(e.target.value)}
                      placeholder="Masukkan nama lengkap staff..."
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit GA</label>
                  <select
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  >
                    {STAFF_PORTFOLIO_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Jabatan / Peran
                  </label>
                  <input
                    type="text"
                    required
                    value={positionTitle}
                    onChange={(e) => setPositionTitle(e.target.value)}
                    placeholder="Contoh: Staff Unit IT / Security"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Judul Portal Portofolio
                  </label>
                  <input
                    type="text"
                    required
                    value={portfolioTitle}
                    onChange={(e) => setPortfolioTitle(e.target.value)}
                    placeholder="Contoh: Portofolio Kerja & Training 2026"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Platform Portal
                  </label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  >
                    {STAFF_PORTFOLIO_PLATFORMS.map((plat) => (
                      <option key={plat} value={plat}>
                        {plat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Link URL Portal Portofolio (HTTPS)
                </label>
                <div className="relative mt-1">
                  <Link2
                    className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#14532D]"
                    aria-hidden="true"
                  />
                  <input
                    type="url"
                    required
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://canva.link/... atau https://sites.google.com/..."
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-8 font-mono text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                {portfolioUrl.trim() && isSafeHttpUrl(portfolioUrl) && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#14532D]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>URL valid · Host: {formatHostname(portfolioUrl)}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Ringkasan / Sorotan Karya (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Contoh: Dokumentasi proyek maintenance, laporan kinerja unit, dan sertifikasi K3..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    onNavigateLogin();
                  }}
                  className="text-xs font-semibold text-[#14532D] hover:underline"
                >
                  Simpan Permanen via Google Sheets (Portal) →
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-[#14532D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan Link Portofolio'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

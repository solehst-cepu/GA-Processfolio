import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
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
  type SessionInfo,
  type StaffPortfolioRecord,
} from '../../shared/schema';
import {
  GA_STAFF_ROSTER_2026_2027,
  getStaffInitials,
  mergeStaffRosterWithPortfolios,
  type MergedStaffPortfolioCard,
} from '../data/staffPortfolioRoster';
import { api } from '../lib/api';
import { ConfirmModal } from './ConfirmModal';

interface StaffPortfolioViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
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

export const StaffPortfolioView: React.FC<StaffPortfolioViewProps> = ({ session, onToast }) => {
  const role = session.user?.role_code || 'STAFF';
  const myId = session.user?.user_id || '';
  const canManageAll = role === 'SUPER_ADMIN' || role === 'GA_MANAGER' || role === 'UNIT_HEAD';

  const [records, setRecords] = useState<StaffPortfolioRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUnit, setSelectedUnit] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LINKED' | 'UNLINKED'>('ALL');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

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
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StaffPortfolioRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getStaffPortfolios();
      setRecords(res.portfolios || []);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Gagal memuat data portofolio staff.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeRecords = useMemo(
    () => records.filter((r) => r.status === 'Aktif'),
    [records]
  );

  const recordById = useMemo(() => {
    const m = new Map<string, StaffPortfolioRecord>();
    for (const r of activeRecords) m.set(r.portfolio_id, r);
    return m;
  }, [activeRecords]);

  const allStaffCards = useMemo(() => {
    const publicFormat: PublicStaffPortfolioItem[] = activeRecords.map((r) => ({
      portfolio_id: r.portfolio_id,
      staff_key: r.staff_key,
      staff_name: r.staff_name,
      unit_name: r.unit_name,
      position_title: r.position_title,
      portfolio_title: r.portfolio_title,
      platform: r.platform,
      portfolio_url: r.portfolio_url,
      bio: r.bio,
      updated_at: r.updated_at || r.created_at,
      storage_scope: 'sheets_synced',
    }));
    return mergeStaffRosterWithPortfolios(publicFormat);
  }, [activeRecords]);

  const stats = useMemo(() => {
    const totalStaff = allStaffCards.length;
    const linked = allStaffCards.filter((c) => Boolean(c.portfolio?.portfolio_url)).length;
    return {
      totalStaff,
      linked,
      unlinked: totalStaff - linked,
      coveragePct: totalStaff > 0 ? Math.round((linked / totalStaff) * 100) : 0,
    };
  }, [allStaffCards]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allStaffCards.filter((card) => {
      if (selectedUnit !== 'ALL' && card.unit_name !== selectedUnit) return false;
      const hasLink = Boolean(card.portfolio?.portfolio_url);
      if (statusFilter === 'LINKED' && !hasLink) return false;
      if (statusFilter === 'UNLINKED' && hasLink) return false;
      if (q) {
        const hay = `${card.staff_name} ${card.unit_name} ${card.position_title} ${
          card.portfolio?.portfolio_title || ''
        } ${card.portfolio?.platform || ''} ${card.portfolio?.portfolio_url || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allStaffCards, search, selectedUnit, statusFilter]);

  const applyRosterSelection = (key: string, cardOverride?: MergedStaffPortfolioCard) => {
    setStaffSelectionMode(key);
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

    const found = cardOverride || allStaffCards.find((c) => c.staff_key === key);
    if (found) {
      setCustomStaffName(found.staff_name);
      setUnitName(found.unit_name);
      setPositionTitle(found.position_title);
      setPortfolioTitle(found.portfolio?.portfolio_title || `Portofolio Kerja — ${found.staff_name}`);
      setPlatform(found.portfolio?.platform || STAFF_PORTFOLIO_PLATFORMS[0]);
      setPortfolioUrl(found.portfolio?.portfolio_url || '');
      setBio(found.portfolio?.bio || '');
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

  const openModalForCard = (card: MergedStaffPortfolioCard) => {
    if (card.isCustomStaff) {
      setStaffSelectionMode('__CUSTOM__');
      setCustomStaffName(card.staff_name);
      setUnitName(card.unit_name);
      setPositionTitle(card.position_title);
      setPortfolioTitle(card.portfolio?.portfolio_title || `Portofolio Kerja — ${card.staff_name}`);
      setPlatform(card.portfolio?.platform || STAFF_PORTFOLIO_PLATFORMS[0]);
      setPortfolioUrl(card.portfolio?.portfolio_url || '');
      setBio(card.portfolio?.bio || '');
    } else {
      applyRosterSelection(card.staff_key, card);
    }
    setModalOpen(true);
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isCustom = staffSelectionMode === '__CUSTOM__';
    const rosterMatch = isCustom
      ? null
      : GA_STAFF_ROSTER_2026_2027.find((s) => s.staff_key === staffSelectionMode);

    const resolvedName = (isCustom ? customStaffName : rosterMatch?.staff_name || customStaffName).trim();
    const resolvedKey = isCustom ? '' : rosterMatch?.staff_key || staffSelectionMode;

    if (!resolvedName) {
      onToast('Nama staff General Affairs wajib dipilih atau diisi.', 'error');
      return;
    }
    const cleanUrl = portfolioUrl.trim();
    if (!cleanUrl || !isSafeHttpUrl(cleanUrl)) {
      onToast('Masukkan URL portofolio yang valid (diawali https:// atau http://).', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await api.saveStaffPortfolio({
        staff_key: resolvedKey || undefined,
        staff_name: resolvedName,
        unit_name: unitName.trim() || 'General Affairs',
        position_title: positionTitle.trim() || 'Staff General Affairs',
        portfolio_title: portfolioTitle.trim() || `Portal Portofolio — ${resolvedName}`,
        platform: platform.trim() || 'Lainnya',
        portfolio_url: cleanUrl,
        bio: bio.trim(),
      });
      setRecords((prev) => [
        res.portfolio,
        ...prev.filter((r) => r.portfolio_id !== res.portfolio.portfolio_id),
      ]);
      setModalOpen(false);
      onToast(`Link portofolio ${resolvedName} tersimpan ke Google Sheets & disinkronkan.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan link portofolio.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteStaffPortfolio(deleteTarget.portfolio_id);
      setRecords((prev) => prev.filter((r) => r.portfolio_id !== deleteTarget.portfolio_id));
      onToast(`Link portofolio ${deleteTarget.staff_name} telah dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus link portofolio.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
            Direktori SDM &amp; Karya · Google Sheets Sync
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            Portal Portofolio Staff General Affairs
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola tautan portal portofolio masing-masing staff GA. Setiap tautan tersimpan di
            Google Sheets dan langsung tayang pada halaman utama situs.
          </p>
        </div>

        <button
          type="button"
          onClick={openModalForNew}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#166534] sm:self-auto whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Upload Link Portofolio</span>
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Personel GA</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalStaff}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Sudah Unggah Link</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
            {stats.linked}{' '}
            <span className="text-sm font-semibold text-slate-500">({stats.coveragePct}%)</span>
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Belum Unggah Link</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.unlinked}
          </p>
        </div>
      </div>

      {/* Filters & Content */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              aria-label="Filter unit"
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
            >
              <option value="ALL">Semua Unit</option>
              {STAFF_PORTFOLIO_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'LINKED' | 'UNLINKED')}
              aria-label="Filter status link"
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
            >
              <option value="ALL">Semua Status Link</option>
              <option value="LINKED">Sudah Ada Link</option>
              <option value="UNLINKED">Belum Unggah Link</option>
            </select>

            <div className="inline-flex rounded-lg bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  viewMode === 'grid' ? 'bg-white text-[#14532D] shadow-xs' : 'text-slate-600'
                }`}
              >
                Kartu
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  viewMode === 'table' ? 'bg-white text-[#14532D] shadow-xs' : 'text-slate-600'
                }`}
              >
                Tabel
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama staf, unit, atau URL..."
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none lg:w-64"
            />
          </div>
        </div>

        <div className="p-5">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Memuat data dari Google Sheets...
            </p>
          ) : filteredCards.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-[#F4F6F5] py-12 text-center">
              <Briefcase className="mx-auto h-9 w-9 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                Tidak ada data staff sesuai filter.
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredCards.map((card) => {
                const p = card.portfolio;
                const hasLink = Boolean(p?.portfolio_url);
                const sheetRecord = p ? recordById.get(p.portfolio_id) : undefined;
                const canDelete =
                  Boolean(sheetRecord) && (canManageAll || sheetRecord?.uploaded_by === myId);

                return (
                  <article
                    key={card.staff_key}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <div>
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
                            <h3 className="truncate font-display text-sm font-bold text-slate-900">
                              {card.staff_name}
                            </h3>
                            <p className="truncate text-xs text-slate-500">
                              <span className="font-semibold text-[#14532D]">{card.unit_name}</span>
                              <span> · {card.position_title}</span>
                            </p>
                          </div>
                        </div>
                        {canDelete && sheetRecord && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(sheetRecord)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 shrink-0"
                            title="Hapus link portofolio"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {hasLink && p ? (
                        <div className="mt-4 rounded-lg border border-slate-200 bg-[#F4F6F5] p-3">
                          <p className="text-[11px] font-semibold text-[#14532D]">
                            {p.platform} · {formatHostname(p.portfolio_url)}
                          </p>
                          <p className="mt-1 text-xs font-semibold text-slate-900">
                            {p.portfolio_title}
                          </p>
                          {p.bio && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-600">{p.bio}</p>
                          )}
                          <p className="mt-2 truncate font-mono text-[11px] text-slate-500">
                            {p.portfolio_url}
                          </p>
                        </div>
                      ) : (
                        <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-[#F4F6F5]/60 p-4 text-center">
                          <Globe className="mx-auto h-5 w-5 text-slate-400" />
                          <p className="mt-1 text-xs text-slate-600">Belum ada link portofolio</p>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      {hasLink && p ? (
                        <>
                          <a
                            href={p.portfolio_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline"
                          >
                            <span>Buka Portofolio</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => openModalForCard(card)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#14532D]"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Ubah Link</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openModalForCard(card)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                        >
                          <Link2 className="h-3.5 w-3.5" />
                          <span>Upload Link</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2.5 pr-4">Nama Staff</th>
                    <th className="py-2.5 pr-4">Unit &amp; Jabatan</th>
                    <th className="py-2.5 pr-4">Platform &amp; Judul</th>
                    <th className="py-2.5 pr-4">Link Portofolio</th>
                    <th className="py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCards.map((card) => {
                    const p = card.portfolio;
                    return (
                      <tr key={card.staff_key} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4 font-semibold text-slate-900">{card.staff_name}</td>
                        <td className="py-3 pr-4 text-slate-600">
                          <span className="font-semibold text-[#14532D]">{card.unit_name}</span> ·{' '}
                          {card.position_title}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">
                          {p ? `${p.platform} — ${p.portfolio_title}` : '-'}
                        </td>
                        <td className="py-3 pr-4">
                          {p ? (
                            <a
                              href={p.portfolio_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-[#14532D] hover:underline"
                            >
                              <span>{formatHostname(p.portfolio_url)}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-slate-400">Belum diunggah</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openModalForCard(card)}
                            className="text-xs font-semibold text-[#14532D] hover:underline"
                          >
                            {p ? 'Ubah Link' : 'Upload Link'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal Upload Link */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Upload Link Portofolio Staff GA
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tautan akan disimpan ke sheet STAFF_PORTFOLIOS dan ditayangkan pada halaman utama.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="mt-5 space-y-4">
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
                    <UserPlus className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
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
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Platform</label>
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
                <input
                  type="url"
                  required
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://canva.link/... atau https://sites.google.com/..."
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
                {portfolioUrl.trim() && isSafeHttpUrl(portfolioUrl) && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#14532D]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>URL valid · {formatHostname(portfolioUrl)}</span>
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
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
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
                  {saving ? 'Menyimpan...' : 'Simpan ke Google Sheets'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Link Portofolio Staff?"
        description={
          deleteTarget
            ? `Tautan portofolio milik ${deleteTarget.staff_name} akan dihapus dari daftar aktif.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        tone="danger"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

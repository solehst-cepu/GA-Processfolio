import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Sliders,
  ToggleLeft,
  ToggleRight,
  X,
} from 'lucide-react';
import {
  KPI_CATEGORIES,
  KPI_DATA_SOURCES,
  KPI_DIRECTIONS,
  KPI_MEASUREMENT_TYPES,
  KPI_PERIOD_FREQUENCIES,
  type BusinessProcessRecord,
  type JobDescriptionRecord,
  type KpiIndicatorRecord,
  type KpiScoringConfigRecord,
  type KpiTemplateRecord,
  type PositionRecord,
  type SessionInfo,
  type SopDocumentRecord,
  type UnitRecord,
} from '../../shared/schema';
import { api } from '../lib/api';

interface KpiMasterViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type MasterSubTab = 'catalog' | 'templates' | 'scoring';

export const KpiMasterView: React.FC<KpiMasterViewProps> = ({ session, onToast }) => {
  const role = session.user?.role_code || 'STAFF';
  const isManagerOrAdmin = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const [subTab, setSubTab] = useState<MasterSubTab>('catalog');
  const [indicators, setIndicators] = useState<KpiIndicatorRecord[]>([]);
  const [templates, setTemplates] = useState<KpiTemplateRecord[]>([]);
  const [scoringConfigs, setScoringConfigs] = useState<KpiScoringConfigRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [jds, setJds] = useState<JobDescriptionRecord[]>([]);
  const [bps, setBps] = useState<BusinessProcessRecord[]>([]);
  const [sops, setSops] = useState<SopDocumentRecord[]>([]);

  const [search, setSearch] = useState('');
  const [filterUnit, setFilterUnit] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterStatus, setFilterStatus] = useState('Aktif');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Catalog Create/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingKpi, setEditingKpi] = useState<KpiIndicatorRecord | null>(null);
  const [formState, setFormState] = useState({
    kpi_code: '',
    indicator_name: '',
    kpi_description: '',
    category: 'Operational Performance' as string,
    measurement_unit: '%',
    measurement_type: 'Percentage' as string,
    formula: '',
    data_source: 'Work Assignments' as string,
    direction: 'Higher is Better' as string,
    target_value: '90',
    weight_pct: '20',
    frequency: 'Bulanan' as string,
    max_cap_pct: '100',
    rating_scale_max: '5',
    zero_actual_policy: 'na',
    unit_id: '',
    position_id: '',
    jd_id: '',
    process_id: '',
    sop_id: '',
    status: 'Aktif',
  });

  // Template modal
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [tplForm, setTplForm] = useState({
    template_name: '',
    unit_id: '',
    position_id: '',
    kpi_id: '',
    default_target: '90',
    default_weight: '20',
    measurement_period: 'Bulanan',
    description: '',
  });

  // Scoring config draft
  const [scoringDraft, setScoringDraft] = useState<KpiScoringConfigRecord[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [masterRes, unitRes, posRes, jdRes, bpRes, sopRes] = await Promise.all([
        api.getKpiMasterData(),
        api.getUnits(),
        api.getPositions(),
        api.getJobDescriptions(),
        api.getBusinessProcesses(),
        api.getSops(),
      ]);
      setIndicators(masterRes.indicators);
      setTemplates(masterRes.templates);
      setScoringConfigs(masterRes.scoringConfigs);
      setScoringDraft(masterRes.scoringConfigs);
      setUnits(unitRes.units.filter((u) => u.status !== 'Archived'));
      setPositions(posRes.positions.filter((p) => p.status !== 'Archived'));
      setJds(jdRes.jobDescriptions.filter((j) => j.status !== 'Archived'));
      setBps(bpRes.businessProcesses.filter((b) => b.status !== 'Archived'));
      setSops(sopRes.sops.filter((s) => s.status !== 'Archived' && s.status !== 'Obsolete'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat KPI Master.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const posMap = useMemo(() => new Map(positions.map((p) => [p.position_id, p])), [positions]);
  const bpMap = useMemo(() => new Map(bps.map((b) => [b.process_id, b])), [bps]);
  const sopMap = useMemo(() => new Map(sops.map((s) => [s.sop_id, s])), [sops]);
  const indMap = useMemo(() => new Map(indicators.map((i) => [i.kpi_id, i])), [indicators]);

  const filteredIndicators = useMemo(() => {
    const q = search.trim().toLowerCase();
    return indicators.filter((ind) => {
      if (filterUnit && ind.unit_id !== filterUnit) return false;
      if (filterCategory && ind.category !== filterCategory) return false;
      if (filterStatus && ind.status !== filterStatus) return false;
      if (!q) return true;
      return (
        ind.kpi_code.toLowerCase().includes(q) ||
        ind.indicator_name.toLowerCase().includes(q) ||
        ind.kpi_description.toLowerCase().includes(q)
      );
    });
  }, [filterCategory, filterStatus, filterUnit, indicators, search]);

  const openCreateModal = () => {
    setEditingKpi(null);
    setFormState({
      kpi_code: '',
      indicator_name: '',
      kpi_description: '',
      category: 'Operational Performance',
      measurement_unit: '%',
      measurement_type: 'Percentage',
      formula: '(Realisasi / Target) × 100%',
      data_source: 'Work Assignments',
      direction: 'Higher is Better',
      target_value: '90',
      weight_pct: '20',
      frequency: 'Bulanan',
      max_cap_pct: '100',
      rating_scale_max: '5',
      zero_actual_policy: 'na',
      unit_id: units[0]?.unit_id || '',
      position_id: '',
      jd_id: '',
      process_id: '',
      sop_id: '',
      status: 'Aktif',
    });
    setModalOpen(true);
  };

  const openEditModal = (ind: KpiIndicatorRecord) => {
    setEditingKpi(ind);
    setFormState({
      kpi_code: ind.kpi_code,
      indicator_name: ind.indicator_name,
      kpi_description: ind.kpi_description || ind.definition,
      category: ind.category || 'Operational Performance',
      measurement_unit: ind.measurement_unit || ind.unit_measure || '%',
      measurement_type: ind.measurement_type || 'Percentage',
      formula: ind.formula || ind.measurement_method || '',
      data_source: ind.data_source || 'Manual Input',
      direction: ind.direction || 'Higher is Better',
      target_value: ind.target_value || '90',
      weight_pct: ind.weight_pct || '20',
      frequency: ind.frequency || 'Bulanan',
      max_cap_pct: ind.max_cap_pct || '100',
      rating_scale_max: ind.rating_scale_max || '5',
      zero_actual_policy: ind.zero_actual_policy === 'allow_100' ? 'allow_100' : 'na',
      unit_id: ind.unit_id,
      position_id: ind.position_id,
      jd_id: ind.jd_id,
      process_id: ind.process_id,
      sop_id: ind.sop_id,
      status: ind.status || 'Aktif',
    });
    setModalOpen(true);
  };

  const handleSaveIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingKpi) {
        await api.updateKpiIndicator(editingKpi.kpi_id, formState);
        onToast(`KPI Master ${formState.kpi_code} berhasil diperbarui.`);
      } else {
        await api.createKpiIndicator(formState);
        onToast(`KPI Master ${formState.kpi_code} berhasil ditambahkan.`);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan KPI Master.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (ind: KpiIndicatorRecord) => {
    const nextStatus = ind.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
    try {
      await api.deactivateKpiIndicator(ind.kpi_id, nextStatus);
      onToast(`Status indikator ${ind.kpi_code} diubah menjadi ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengubah status KPI.', 'error');
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createKpiTemplate(tplForm);
      onToast('Template KPI berhasil ditambahkan.');
      setTplModalOpen(false);
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan template KPI.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveScoringConfig = async () => {
    setSaving(true);
    try {
      const res = await api.updateKpiScoringConfig(scoringDraft);
      setScoringConfigs(res.configs);
      setScoringDraft(res.configs);
      onToast('Konfigurasi skala kategori kinerja berhasil disimpan.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi skala.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">KPI Master & Katalog Indikator</h2>
          <p className="mt-1 text-xs text-slate-500">
            Pengelolaan indikator KPI GA terhubung dengan Unit Kerja, Jabatan, Job Description, Business Process, dan SOP.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
          {isManagerOrAdmin && subTab === 'catalog' && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah KPI Master</span>
            </button>
          )}
          {isManagerOrAdmin && subTab === 'templates' && (
            <button
              type="button"
              onClick={() => {
                setTplForm({
                  template_name: '',
                  unit_id: units[0]?.unit_id || '',
                  position_id: '',
                  kpi_id: indicators[0]?.kpi_id || '',
                  default_target: '90',
                  default_weight: '20',
                  measurement_period: 'Bulanan',
                  description: '',
                });
                setTplModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Template KPI</span>
            </button>
          )}
        </div>
      </div>

      {/* Subtabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('catalog')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            subTab === 'catalog'
              ? 'bg-[#14532D] text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Katalog KPI Master ({indicators.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('templates')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            subTab === 'templates'
              ? 'bg-[#14532D] text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Settings2 className="h-3.5 w-3.5" />
          <span>Template KPI Unit ({templates.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('scoring')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            subTab === 'scoring'
              ? 'bg-[#14532D] text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          <span>Skala Kategori Penilaian ({scoringConfigs.length})</span>
        </button>
      </div>

      {subTab === 'catalog' && (
        <>
          {/* Filter Bar */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode atau nama KPI..."
                className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>
            <select
              value={filterUnit}
              onChange={(e) => setFilterUnit(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
            >
              <option value="">Semua Unit GA</option>
              {units.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.unit_name}
                </option>
              ))}
            </select>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
            >
              <option value="">Semua Kategori KPI</option>
              {KPI_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
            >
              <option value="">Semua Status</option>
              <option value="Aktif">Aktif</option>
              <option value="Nonaktif">Nonaktif</option>
            </select>
          </div>

          {/* Catalog Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Kode & Indikator</th>
                    <th className="px-4 py-3">Kategori & Tipe</th>
                    <th className="px-4 py-3">Arah & Sumber Data</th>
                    <th className="px-4 py-3">Keterkaitan (Unit / BP / SOP)</th>
                    <th className="px-4 py-3 text-right">Target / Cap</th>
                    <th className="px-4 py-3">Status</th>
                    {isManagerOrAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredIndicators.length === 0 ? (
                    <tr>
                      <td colSpan={isManagerOrAdmin ? 7 : 6} className="px-4 py-8 text-center text-slate-500">
                        Tidak ada indikator KPI yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredIndicators.map((ind) => {
                      const uName = unitMap.get(ind.unit_id)?.unit_name || ind.unit_id || '-';
                      const posName = posMap.get(ind.position_id)?.position_name || '';
                      const bpName = bpMap.get(ind.process_id)?.process_name || '';
                      const sopCode = sopMap.get(ind.sop_id)?.document_number || sopMap.get(ind.sop_id)?.sop_code || '';
                      return (
                        <tr key={ind.kpi_id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 align-top">
                            <div className="font-mono text-[11px] font-semibold text-[#14532D]">{ind.kpi_code}</div>
                            <div className="mt-0.5 font-semibold text-slate-900">{ind.indicator_name}</div>
                            <div className="mt-0.5 line-clamp-2 max-w-xs text-[11px] text-slate-500">
                              {ind.kpi_description || ind.definition}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="font-medium text-slate-800">{ind.category}</div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {ind.measurement_type} ({ind.measurement_unit || ind.unit_measure})
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400">Periode: {ind.frequency}</div>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="font-medium text-slate-800">{ind.direction}</div>
                            <div className="mt-0.5 text-[11px] text-slate-600">Sumber: {ind.data_source}</div>
                            <div className="mt-0.5 max-w-[200px] truncate text-[11px] text-slate-400" title={ind.formula}>
                              Rumus: {ind.formula || ind.measurement_method}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top text-[11px] text-slate-600">
                            <div className="font-semibold text-slate-800">{uName}</div>
                            {posName && <div>Jabatan: {posName}</div>}
                            {bpName && <div>BP: {bpName}</div>}
                            {sopCode && <div>SOP: {sopCode}</div>}
                          </td>
                          <td className="px-4 py-3 text-right align-top tabular-nums">
                            <div className="font-semibold text-slate-900">
                              {ind.target_value} {ind.measurement_unit || ind.unit_measure}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">Cap: {ind.max_cap_pct}%</div>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                ind.status === 'Aktif'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {ind.status}
                            </span>
                          </td>
                          {isManagerOrAdmin && (
                            <td className="px-4 py-3 text-right align-top">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(ind)}
                                  className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                  title="Edit KPI Master"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleActive(ind)}
                                  className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                  title={ind.status === 'Aktif' ? 'Nonaktifkan KPI' : 'Aktifkan KPI'}
                                >
                                  {ind.status === 'Aktif' ? (
                                    <ToggleRight className="h-3.5 w-3.5 text-emerald-700" />
                                  ) : (
                                    <ToggleLeft className="h-3.5 w-3.5 text-slate-400" />
                                  )}
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {subTab === 'templates' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            Template KPI adalah katalog rekomendasi awal per Unit & Jabatan. Template tidak otomatis menjadi target KPI resmi sebelum disalin ke Unit KPI / Individual KPI dan disetujui GA Manager.
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Nama Template</th>
                    <th className="px-4 py-3">Unit GA</th>
                    <th className="px-4 py-3">Jabatan</th>
                    <th className="px-4 py-3">Indikator KPI</th>
                    <th className="px-4 py-3 text-right">Target Default</th>
                    <th className="px-4 py-3 text-right">Bobot Default</th>
                    <th className="px-4 py-3">Periode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {templates.map((t) => {
                    const ind = indMap.get(t.kpi_id);
                    return (
                      <tr key={t.template_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          <div>{t.template_name}</div>
                          <div className="text-[11px] font-normal text-slate-500">{t.description}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{unitMap.get(t.unit_id)?.unit_name || t.unit_id}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {t.position_id ? posMap.get(t.position_id)?.position_name || t.position_id : 'Tingkat Unit'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-[11px] text-[#14532D]">{ind?.kpi_code || t.kpi_id}</div>
                          <div className="text-slate-800">{ind?.indicator_name || '-'}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                          {t.default_target} {ind?.measurement_unit || ''}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                          {t.default_weight}%
                        </td>
                        <td className="px-4 py-3 text-slate-600">{t.measurement_period}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'scoring' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Konfigurasi Skala Kategori Penilaian Kinerja</h3>
              <p className="text-xs text-slate-500">
                Rentang skor penilaian unit & individu dapat disesuaikan oleh Super Admin atau GA Manager.
              </p>
            </div>
            {isManagerOrAdmin && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveScoringConfig()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Skala Penilaian'}</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Kategori Penilaian</th>
                  <th className="px-3 py-2.5">Skor Minimum</th>
                  <th className="px-3 py-2.5">Skor Maksimum</th>
                  <th className="px-3 py-2.5">Warna Indikator</th>
                  <th className="px-3 py-2.5">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scoringDraft.map((cfg, idx) => (
                  <tr key={cfg.config_id || idx}>
                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        disabled={!isManagerOrAdmin}
                        value={cfg.category_name}
                        onChange={(e) => {
                          const next = [...scoringDraft];
                          next[idx] = { ...cfg, category_name: e.target.value };
                          setScoringDraft(next);
                        }}
                        className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!isManagerOrAdmin}
                        value={cfg.minimum_score}
                        onChange={(e) => {
                          const next = [...scoringDraft];
                          next[idx] = { ...cfg, minimum_score: e.target.value };
                          setScoringDraft(next);
                        }}
                        className="w-24 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs tabular-nums disabled:bg-slate-50"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!isManagerOrAdmin}
                        value={cfg.maximum_score}
                        onChange={(e) => {
                          const next = [...scoringDraft];
                          next[idx] = { ...cfg, maximum_score: e.target.value };
                          setScoringDraft(next);
                        }}
                        className="w-24 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs tabular-nums disabled:bg-slate-50"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <select
                        disabled={!isManagerOrAdmin}
                        value={cfg.color_token}
                        onChange={(e) => {
                          const next = [...scoringDraft];
                          next[idx] = { ...cfg, color_token: e.target.value };
                          setScoringDraft(next);
                        }}
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs disabled:bg-slate-50"
                      >
                        <option value="emerald">Hijau Tua (Emerald)</option>
                        <option value="green">Hijau (Green)</option>
                        <option value="amber">Kuning (Amber)</option>
                        <option value="orange">Oranye (Orange)</option>
                        <option value="red">Merah (Red)</option>
                      </select>
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        disabled={!isManagerOrAdmin}
                        value={cfg.description}
                        onChange={(e) => {
                          const next = [...scoringDraft];
                          next[idx] = { ...cfg, description: e.target.value };
                          setScoringDraft(next);
                        }}
                        className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 disabled:bg-slate-50"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Create/Edit KPI Master */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingKpi ? `Edit KPI Master (${editingKpi.kpi_code})` : 'Tambah Indikator KPI Master Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveIndicator} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Kode KPI *</label>
                  <input
                    type="text"
                    required
                    value={formState.kpi_code}
                    onChange={(e) => setFormState({ ...formState, kpi_code: e.target.value.toUpperCase() })}
                    placeholder="Mis. KPI-SEC-06"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono uppercase focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">Nama Indikator KPI *</label>
                  <input
                    type="text"
                    required
                    value={formState.indicator_name}
                    onChange={(e) => setFormState({ ...formState, indicator_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Deskripsi KPI</label>
                <textarea
                  rows={2}
                  value={formState.kpi_description}
                  onChange={(e) => setFormState({ ...formState, kpi_description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Kategori KPI</label>
                  <select
                    value={formState.category}
                    onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    {KPI_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Jenis Pengukuran</label>
                  <select
                    value={formState.measurement_type}
                    onChange={(e) => setFormState({ ...formState, measurement_type: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    {KPI_MEASUREMENT_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Satuan Pengukuran</label>
                  <input
                    type="text"
                    value={formState.measurement_unit}
                    onChange={(e) => setFormState({ ...formState, measurement_unit: e.target.value })}
                    placeholder="%, Menit, Kali, Skor"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Arah Penilaian</label>
                  <select
                    value={formState.direction}
                    onChange={(e) => setFormState({ ...formState, direction: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    {KPI_DIRECTIONS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Sumber Data</label>
                  <select
                    value={formState.data_source}
                    onChange={(e) => setFormState({ ...formState, data_source: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    {KPI_DATA_SOURCES.map((ds) => (
                      <option key={ds} value={ds}>{ds}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Frekuensi Periode</label>
                  <select
                    value={formState.frequency}
                    onChange={(e) => setFormState({ ...formState, frequency: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    {KPI_PERIOD_FREQUENCIES.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Target Default</label>
                  <input
                    type="text"
                    value={formState.target_value}
                    onChange={(e) => setFormState({ ...formState, target_value: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Batas Skor Maks (%)</label>
                  <input
                    type="number"
                    min="50"
                    max="200"
                    value={formState.max_cap_pct}
                    onChange={(e) => setFormState({ ...formState, max_cap_pct: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Skala Rating Maks</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={formState.rating_scale_max}
                    onChange={(e) => setFormState({ ...formState, rating_scale_max: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Kebijakan Actual = 0</label>
                  <select
                    value={formState.zero_actual_policy}
                    onChange={(e) => setFormState({ ...formState, zero_actual_policy: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="na">Tandai N/A (Tidak ada kejadian)</option>
                    <option value="allow_100">Skor 100% (Zero-Defect / Zero Incident)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Rumus / Formula Perhitungan</label>
                <input
                  type="text"
                  value={formState.formula}
                  onChange={(e) => setFormState({ ...formState, formula: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Unit Terkait</label>
                  <select
                    value={formState.unit_id}
                    onChange={(e) => setFormState({ ...formState, unit_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">Lintas Unit / Pilih Unit</option>
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>{u.unit_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Jabatan Terkait</label>
                  <select
                    value={formState.position_id}
                    onChange={(e) => setFormState({ ...formState, position_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">-- Opsional --</option>
                    {positions
                      .filter((p) => !formState.unit_id || p.unit_id === formState.unit_id)
                      .map((p) => (
                        <option key={p.position_id} value={p.position_id}>{p.position_name}</option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Job Description Terkait</label>
                  <select
                    value={formState.jd_id}
                    onChange={(e) => setFormState({ ...formState, jd_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">-- Opsional --</option>
                    {jds
                      .filter((j) => !formState.unit_id || j.unit_id === formState.unit_id)
                      .map((j) => (
                        <option key={j.jd_id} value={j.jd_id}>{j.title}</option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Business Process Terkait</label>
                  <select
                    value={formState.process_id}
                    onChange={(e) => setFormState({ ...formState, process_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">-- Opsional --</option>
                    {bps
                      .filter((b) => !formState.unit_id || b.unit_id === formState.unit_id)
                      .map((b) => (
                        <option key={b.process_id} value={b.process_id}>{b.process_name}</option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">SOP Terkait</label>
                  <select
                    value={formState.sop_id}
                    onChange={(e) => setFormState({ ...formState, sop_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">-- Opsional --</option>
                    {sops
                      .filter((s) => !formState.unit_id || s.unit_id === formState.unit_id)
                      .map((s) => (
                        <option key={s.sop_id} value={s.sop_id}>
                          {s.document_number || s.sop_code} - {s.title}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#14532D] px-4 py-2 font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan KPI Master'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah Template KPI */}
      {tplModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Tambah Template KPI Unit</h3>
              <button
                type="button"
                onClick={() => setTplModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTemplate} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Nama Template *</label>
                <input
                  type="text"
                  required
                  value={tplForm.template_name}
                  onChange={(e) => setTplForm({ ...tplForm, template_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Unit GA *</label>
                  <select
                    required
                    value={tplForm.unit_id}
                    onChange={(e) => setTplForm({ ...tplForm, unit_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  >
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>{u.unit_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Indikator KPI *</label>
                  <select
                    required
                    value={tplForm.kpi_id}
                    onChange={(e) => setTplForm({ ...tplForm, kpi_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  >
                    {indicators.map((i) => (
                      <option key={i.kpi_id} value={i.kpi_id}>{i.kpi_code} - {i.indicator_name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Target Default</label>
                  <input
                    type="number"
                    step="0.01"
                    value={tplForm.default_target}
                    onChange={(e) => setTplForm({ ...tplForm, default_target: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Bobot Default (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={tplForm.default_weight}
                    onChange={(e) => setTplForm({ ...tplForm, default_weight: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Periode</label>
                  <select
                    value={tplForm.measurement_period}
                    onChange={(e) => setTplForm({ ...tplForm, measurement_period: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  >
                    {KPI_PERIOD_FREQUENCIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Catatan Template</label>
                <textarea
                  rows={2}
                  value={tplForm.description}
                  onChange={(e) => setTplForm({ ...tplForm, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTplModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#14532D] px-4 py-2 font-semibold text-white hover:bg-[#166534]"
                >
                  Simpan Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

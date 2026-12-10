import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  GitBranch,
  History,
  Plus,
  Printer,
  Send,
  X,
} from 'lucide-react';
import type {
  BusinessProcessRecord,
  JobDescriptionRecord,
  PositionRecord,
  SessionInfo,
  UnitRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { printStructuredDocument } from '../lib/printExport';
import { ConfirmModal } from './ConfirmModal';

interface JobDescriptionsViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  initialSelectedJdId?: string | null;
  onOpenBusinessProcess?: (processId: string) => void;
}

const EMPTY_JD_FORM = {
  unit_id: '',
  position_id: '',
  title: '',
  purpose: '',
  responsibilities: '',
  activities: '',
  routine_duties: '',
  periodic_duties: '',
  incidental_duties: '',
  authority: '',
  decision_limits: '',
  coordination_authority: '',
  superior_relation: '',
  subordinate_relation: '',
  internal_relation: '',
  external_relation: '',
  coordination: '',
  outputs: '',
  quality_standards: '',
  work_frequency: 'Daily',
  revision_note: '',
};

export const JobDescriptionsView: React.FC<JobDescriptionsViewProps> = ({
  session,
  onToast,
  initialSelectedJdId,
  onOpenBusinessProcess,
}) => {
  const [jds, setJds] = useState<JobDescriptionRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [bps, setBps] = useState<BusinessProcessRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [unitFilter, setUnitFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Detail modal/drawer
  const [detailJd, setDetailJd] = useState<JobDescriptionRecord | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  // Create/Edit modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingJd, setEditingJd] = useState<JobDescriptionRecord | null>(null);
  const [form, setForm] = useState(EMPTY_JD_FORM);
  const [saving, setSaving] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const callerRole = session.user?.role_code || 'STAFF';
  const canEdit = callerRole === 'SUPER_ADMIN' || callerRole === 'UNIT_HEAD';
  const canApprove = callerRole === 'SUPER_ADMIN' || callerRole === 'GA_MANAGER';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [jdRes, unitRes, posRes, bpRes] = await Promise.all([
        api.getJobDescriptions(),
        api.getUnits(),
        api.getPositions(),
        api.getBusinessProcesses(),
      ]);
      setJds(jdRes.jobDescriptions);
      setUnits(unitRes.units.filter((u) => u.status !== 'Archived'));
      setPositions(posRes.positions.filter((p) => p.status !== 'Archived'));
      setBps(bpRes.businessProcesses);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat Job Description.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (initialSelectedJdId && jds.length > 0) {
      const match = jds.find((j) => j.jd_id === initialSelectedJdId);
      if (match) {
        setDetailJd(match);
      }
    }
  }, [initialSelectedJdId, jds]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const posMap = useMemo(() => new Map(positions.map((p) => [p.position_id, p])), [positions]);

  const filteredJds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return jds.filter((j) => {
      if (unitFilter !== 'ALL' && j.unit_id !== unitFilter) return false;
      if (statusFilter !== 'ALL' && j.status !== statusFilter) return false;
      if (q) {
        const posName = posMap.get(j.position_id)?.position_name.toLowerCase() || '';
        return (
          j.title.toLowerCase().includes(q) ||
          j.jd_id.toLowerCase().includes(q) ||
          posName.includes(q)
        );
      }
      return true;
    });
  }, [jds, unitFilter, statusFilter, searchQuery, posMap]);

  const openCreateModal = () => {
    const defaultUnitId =
      callerRole === 'UNIT_HEAD' ? session.user?.unit_id || '' : units[0]?.unit_id || '';
    const firstPos = positions.find((p) => p.unit_id === defaultUnitId);
    setEditingJd(null);
    setForm({
      ...EMPTY_JD_FORM,
      unit_id: defaultUnitId,
      position_id: firstPos?.position_id || '',
      title: firstPos ? `Job Description ${firstPos.position_name}` : '',
      superior_relation: firstPos?.reports_to_position_id
        ? posMap.get(firstPos.reports_to_position_id)?.position_name || ''
        : 'GA Manager',
    });
    setFormModalOpen(true);
  };

  const openEditModal = (jd: JobDescriptionRecord) => {
    setEditingJd(jd);
    setForm({
      unit_id: jd.unit_id,
      position_id: jd.position_id,
      title: jd.title,
      purpose: jd.purpose,
      responsibilities: jd.responsibilities,
      activities: jd.activities,
      routine_duties: jd.routine_duties,
      periodic_duties: jd.periodic_duties,
      incidental_duties: jd.incidental_duties,
      authority: jd.authority,
      decision_limits: jd.decision_limits,
      coordination_authority: jd.coordination_authority,
      superior_relation: jd.superior_relation,
      subordinate_relation: jd.subordinate_relation,
      internal_relation: jd.internal_relation,
      external_relation: jd.external_relation,
      coordination: jd.coordination,
      outputs: jd.outputs,
      quality_standards: jd.quality_standards,
      work_frequency: jd.work_frequency || 'Daily',
      revision_note: '',
    });
    setFormModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingJd) {
        const res = await api.updateJobDescription(editingJd.jd_id, form);
        onToast(`Job Description ${res.jobDescription.title} berhasil diperbarui.`);
        if (detailJd?.jd_id === editingJd.jd_id) {
          setDetailJd(res.jobDescription);
        }
      } else {
        await api.createJobDescription(form);
        onToast('Job Description baru berhasil dibuat sebagai Draft.');
      }
      setFormModalOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan Job Description.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForApproval = (jd: JobDescriptionRecord) => {
    setConfirmState({
      open: true,
      title: `Ajukan Persetujuan ${jd.jd_id}?`,
      message: `Dokumen "${jd.title}" akan dikirim ke GA Manager untuk ditinjau dan disetujui.`,
      onConfirm: async () => {
        const res = await api.submitJobDescription(jd.jd_id);
        onToast(`${jd.jd_id} diajukan untuk persetujuan GA Manager.`);
        setDetailJd(res.jobDescription);
        await loadData();
      },
    });
  };

  const handleApprove = (jd: JobDescriptionRecord) => {
    setConfirmState({
      open: true,
      title: `Setujui Job Description ${jd.jd_id}?`,
      message: `Status dokumen "${jd.title}" akan ditetapkan menjadi Approved (resmi berlaku).`,
      onConfirm: async () => {
        const res = await api.approveJobDescription(jd.jd_id, 'Disetujui melalui sistem GA Processfolio');
        onToast(`Job Description ${jd.jd_id} resmi disetujui.`);
        setDetailJd(res.jobDescription);
        await loadData();
      },
    });
  };

  const handlePrintJd = (jd: JobDescriptionRecord) => {
    const unitName = unitMap.get(jd.unit_id)?.unit_name || jd.unit_id;
    const pos = posMap.get(jd.position_id);
    const linkedBps = bps.filter((b) => b.jd_id === jd.jd_id || b.position_id === jd.position_id);

    printStructuredDocument({
      docType: 'Job Description',
      docCode: jd.jd_id,
      title: jd.title,
      subtitle: `${pos?.position_name || jd.position_id} · Unit ${unitName}`,
      meta: [
        { label: 'Unit Kerja', value: unitName },
        { label: 'Jabatan', value: pos ? `${pos.position_name} (${pos.position_code})` : jd.position_id },
        { label: 'Versi / Status', value: `v${jd.version || '1.0'} · ${jd.status}` },
        { label: 'Melapor Kepada', value: jd.superior_relation || '-' },
        { label: 'Frekuensi Kerja', value: jd.work_frequency || '-' },
        { label: 'Disetujui Oleh', value: jd.approved_by || 'Menunggu persetujuan' },
      ],
      sections: [
        {
          title: 'Informasi Umum & Tujuan Jabatan',
          fields: [{ label: 'Tujuan Jabatan', value: jd.purpose }],
        },
        {
          title: 'Tugas & Tanggung Jawab',
          fields: [
            { label: 'Tanggung Jawab Utama', value: jd.responsibilities },
            { label: 'Aktivitas Kunci', value: jd.activities },
            { label: 'Tugas Rutin', value: jd.routine_duties },
            { label: 'Tugas Periodik', value: jd.periodic_duties },
            { label: 'Tugas Insidental', value: jd.incidental_duties },
          ],
        },
        {
          title: 'Wewenang & Batas Keputusan',
          fields: [
            { label: 'Wewenang Jabatan', value: jd.authority },
            { label: 'Batas Pengambilan Keputusan', value: jd.decision_limits },
            { label: 'Kewenangan Koordinasi', value: jd.coordination_authority },
          ],
        },
        {
          title: 'Hubungan Kerja',
          fields: [
            { label: 'Dengan Atasan', value: jd.superior_relation },
            { label: 'Dengan Bawahan', value: jd.subordinate_relation },
            { label: 'Dengan Unit Internal', value: jd.internal_relation },
            { label: 'Dengan Pihak Eksternal', value: jd.external_relation },
            { label: 'Koordinasi Lintas Pihak', value: jd.coordination },
          ],
        },
        {
          title: 'Output & Standar Kerja',
          fields: [
            { label: 'Output Kerja Utama', value: jd.outputs },
            { label: 'Standar Kualitas / SLA', value: jd.quality_standards },
            { label: 'Frekuensi Evaluasi Kerja', value: jd.work_frequency },
          ],
        },
        {
          title: 'Business Process Terkait',
          table: {
            headers: ['Kode Proses', 'Nama Business Process', 'Kategori', 'Frekuensi', 'Status'],
            rows:
              linkedBps.length > 0
                ? linkedBps.map((b) => [b.process_code, b.process_name, b.category, b.frequency, b.status])
                : [['-', 'Belum ada Business Process tertaut', '-', '-', '-']],
          },
        },
      ],
    });
  };

  const parsedHistory = useMemo(() => {
    if (!detailJd?.history_json) return [];
    try {
      const parsed = JSON.parse(detailJd.history_json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [detailJd]);

  const linkedBpsForDetail = useMemo(() => {
    if (!detailJd) return [];
    return bps.filter((b) => b.jd_id === detailJd.jd_id || b.position_id === detailJd.position_id);
  }, [detailJd, bps]);

  const positionOptionsForForm = useMemo(() => {
    return positions.filter((p) => !form.unit_id || p.unit_id === form.unit_id);
  }, [positions, form.unit_id]);

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Job Description Management</h2>
            <p className="mt-1 text-xs text-slate-500">
              Template standar Lazuardi (6 bagian), kontrol versi, alur persetujuan GA Manager,
              relasi ke Business Process, serta ekspor cetak PDF.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Buat Job Description</span>
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul, ID, atau jabatan..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#14532D] focus:outline-none"
          />
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
          >
            <option value="ALL">Semua Unit Kerja</option>
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.unit_name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
          >
            <option value="ALL">Semua Status</option>
            <option value="Draft">Draft</option>
            <option value="Submitted">Submitted</option>
            <option value="Approved">Approved</option>
          </select>
        </div>
      </div>

      {/* Table / Cards */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : filteredJds.length === 0 ? (
          <div className="py-10 text-center">
            <FileText className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">
              Belum ada Job Description sesuai filter
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tambahkan uraian jabatan standar untuk mendokumentasikan peran dan tanggung jawab unit.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">ID &amp; Versi</th>
                  <th className="py-2.5 pr-4">Judul &amp; Jabatan</th>
                  <th className="py-2.5 pr-4">Unit</th>
                  <th className="py-2.5 pr-4">Frekuensi</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJds.map((jd) => {
                  const pos = posMap.get(jd.position_id);
                  const canEditRow =
                    callerRole === 'SUPER_ADMIN' ||
                    (callerRole === 'UNIT_HEAD' && jd.unit_id === session.user?.unit_id);

                  return (
                    <tr key={jd.jd_id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                        <span className="font-semibold text-[#14532D]">{jd.jd_id}</span> · v
                        {jd.version || '1.0'}
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() => {
                            setShowHistory(false);
                            setDetailJd(jd);
                          }}
                          className="font-semibold text-slate-900 hover:text-[#14532D] hover:underline text-left"
                        >
                          {jd.title}
                        </button>
                        <p className="text-xs text-slate-500">
                          {pos ? `${pos.position_name} (${pos.position_code})` : jd.position_id}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {unitMap.get(jd.unit_id)?.unit_name || jd.unit_id}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {jd.work_frequency || 'Daily'}
                      </td>
                      <td className="py-3 pr-4 text-xs font-semibold">
                        <span
                          className={
                            jd.status === 'Approved' || jd.status === 'Active'
                              ? 'text-[#14532D]'
                              : jd.status === 'Submitted'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }
                        >
                          {jd.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setShowHistory(false);
                              setDetailJd(jd);
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#14532D]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Detail</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintJd(jd)}
                            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>PDF</span>
                          </button>
                          {canEditRow && (
                            <button
                              type="button"
                              onClick={() => openEditModal(jd)}
                              className="inline-flex items-center gap-1 font-semibold text-[#14532D] hover:underline"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Edit</span>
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
        )}
      </div>

      {/* DETAIL MODAL */}
      {detailJd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#14532D]">
                  {detailJd.jd_id} · Versi {detailJd.version || '1.0'} · Status: {detailJd.status}
                </p>
                <h3 className="mt-1 text-lg font-bold text-slate-900">{detailJd.title}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowHistory((s) => !s)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>{showHistory ? 'Lihat Dokumen' : 'Riwayat Versi'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintJd(detailJd)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak / Export PDF</span>
                </button>
                {canEdit &&
                  (callerRole === 'SUPER_ADMIN' || detailJd.unit_id === session.user?.unit_id) &&
                  detailJd.status === 'Draft' && (
                    <button
                      type="button"
                      onClick={() => handleSubmitForApproval(detailJd)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Ajukan Approval</span>
                    </button>
                  )}
                {canApprove && detailJd.status === 'Submitted' && (
                  <button
                    type="button"
                    onClick={() => handleApprove(detailJd)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Setujui Resmi</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetailJd(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                  aria-label="Tutup detail Job Description"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {showHistory ? (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">Riwayat Perubahan &amp; Persetujuan</h4>
                  {parsedHistory.length === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada catatan histori.</p>
                  ) : (
                    parsedHistory.map((h: Record<string, string>, idx: number) => (
                      <div key={idx} className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3 text-xs">
                        <div className="flex items-center justify-between font-semibold text-slate-900">
                          <span>
                            Versi {h.version} · {h.action || 'REVISI'}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {h.date ? new Date(h.date).toLocaleString('id-ID') : '-'}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-700">{h.note}</p>
                        <p className="mt-1 font-mono text-[11px] text-slate-500">Oleh: {h.actor}</p>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <>
                  {/* Section 1 */}
                  <section className="rounded-xl border border-slate-200 bg-[#F4F6F5]/60 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-[#14532D]">
                      1. Informasi Umum
                    </h4>
                    <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                      <div>
                        <span className="text-slate-500">Unit Kerja</span>
                        <p className="font-semibold text-slate-900">
                          {unitMap.get(detailJd.unit_id)?.unit_name || detailJd.unit_id}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Jabatan</span>
                        <p className="font-semibold text-slate-900">
                          {posMap.get(detailJd.position_id)?.position_name || detailJd.position_id}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Melapor Kepada</span>
                        <p className="font-semibold text-slate-900">
                          {detailJd.superior_relation || '-'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 text-xs">
                      <span className="text-slate-500">Tujuan Jabatan</span>
                      <p className="mt-0.5 leading-relaxed text-slate-800">{detailJd.purpose}</p>
                    </div>
                  </section>

                  {/* Section 2 */}
                  <section className="rounded-xl border border-slate-200 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-[#14532D]">
                      2. Tugas &amp; Tanggung Jawab
                    </h4>
                    <div className="mt-3 grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                      <div>
                        <p className="font-semibold text-slate-700">Tanggung Jawab Utama</p>
                        <p className="mt-1 whitespace-pre-line text-slate-600">{detailJd.responsibilities || '-'}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-700">Aktivitas Kunci</p>
                        <p className="mt-1 whitespace-pre-line text-slate-600">{detailJd.activities || '-'}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-700">Tugas Rutin</p>
                        <p className="mt-1 whitespace-pre-line text-slate-600">{detailJd.routine_duties || '-'}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-700">Tugas Periodik</p>
                        <p className="mt-1 whitespace-pre-line text-slate-600">{detailJd.periodic_duties || '-'}</p>
                      </div>
                      <div className="md:col-span-2">
                        <p className="font-semibold text-slate-700">Tugas Insidental</p>
                        <p className="mt-1 whitespace-pre-line text-slate-600">{detailJd.incidental_duties || '-'}</p>
                      </div>
                    </div>
                  </section>

                  {/* Section 3 & 4 */}
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <section className="rounded-xl border border-slate-200 p-4 text-xs">
                      <h4 className="font-bold uppercase tracking-wide text-[#14532D]">
                        3. Wewenang
                      </h4>
                      <div className="mt-3 space-y-2.5">
                        <div>
                          <p className="font-semibold text-slate-700">Wewenang Jabatan</p>
                          <p className="mt-0.5 text-slate-600">{detailJd.authority || '-'}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-700">Batas Pengambilan Keputusan</p>
                          <p className="mt-0.5 text-slate-600">{detailJd.decision_limits || '-'}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-700">Kewenangan Koordinasi</p>
                          <p className="mt-0.5 text-slate-600">{detailJd.coordination_authority || '-'}</p>
                        </div>
                      </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 p-4 text-xs">
                      <h4 className="font-bold uppercase tracking-wide text-[#14532D]">
                        4. Hubungan Kerja
                      </h4>
                      <div className="mt-3 space-y-2">
                        <p>
                          <span className="font-semibold text-slate-700">Atasan:</span>{' '}
                          <span className="text-slate-600">{detailJd.superior_relation || '-'}</span>
                        </p>
                        <p>
                          <span className="font-semibold text-slate-700">Bawahan:</span>{' '}
                          <span className="text-slate-600">{detailJd.subordinate_relation || '-'}</span>
                        </p>
                        <p>
                          <span className="font-semibold text-slate-700">Unit Internal:</span>{' '}
                          <span className="text-slate-600">{detailJd.internal_relation || '-'}</span>
                        </p>
                        <p>
                          <span className="font-semibold text-slate-700">Pihak Eksternal:</span>{' '}
                          <span className="text-slate-600">{detailJd.external_relation || '-'}</span>
                        </p>
                      </div>
                    </section>
                  </div>

                  {/* Section 5 & 6 */}
                  <section className="rounded-xl border border-slate-200 p-4 text-xs">
                    <h4 className="font-bold uppercase tracking-wide text-[#14532D]">
                      5. Output &amp; Standar Kerja
                    </h4>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <p className="font-semibold text-slate-700">Output Kerja</p>
                        <p className="mt-1 text-slate-600">{detailJd.outputs || '-'}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-700">Standar Kualitas / SLA</p>
                        <p className="mt-1 text-slate-600">{detailJd.quality_standards || '-'}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-700">Frekuensi Kerja</p>
                        <p className="mt-1 text-slate-600">{detailJd.work_frequency || 'Daily'}</p>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-xl border border-slate-200 p-4 text-xs">
                    <h4 className="font-bold uppercase tracking-wide text-[#14532D]">
                      6. Business Process Terkait
                    </h4>
                    <div className="mt-3 space-y-2">
                      {linkedBpsForDetail.length === 0 ? (
                        <p className="text-slate-500">Belum ada Business Process yang ditautkan.</p>
                      ) : (
                        linkedBpsForDetail.map((bp) => (
                          <div
                            key={bp.process_id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F4F6F5] px-3 py-2.5"
                          >
                            <div>
                              <span className="font-mono font-semibold text-[#14532D]">{bp.process_code}</span>{' '}
                              <span className="font-semibold text-slate-900">· {bp.process_name}</span>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {bp.category} · {bp.frequency} · {bp.status}
                              </p>
                            </div>
                            {onOpenBusinessProcess && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailJd(null);
                                  onOpenBusinessProcess(bp.process_id);
                                }}
                                className="inline-flex items-center gap-1 font-semibold text-[#14532D] hover:underline"
                              >
                                <GitBranch className="h-3.5 w-3.5" />
                                <span>Buka Proses</span>
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT JD MODAL */}
      {formModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingJd ? `Edit Job Description · ${editingJd.jd_id}` : 'Buat Job Description Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 space-y-5 overflow-y-auto p-6 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">Unit Kerja</label>
                  <select
                    required
                    disabled={callerRole !== 'SUPER_ADMIN'}
                    value={form.unit_id}
                    onChange={(e) => {
                      const nextUnit = e.target.value;
                      const firstPos = positions.find((p) => p.unit_id === nextUnit);
                      setForm((prev) => ({
                        ...prev,
                        unit_id: nextUnit,
                        position_id: firstPos?.position_id || '',
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100"
                  >
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>
                        {u.unit_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Jabatan</label>
                  <select
                    required
                    value={form.position_id}
                    onChange={(e) => {
                      const pid = e.target.value;
                      const pObj = posMap.get(pid);
                      setForm((prev) => ({
                        ...prev,
                        position_id: pid,
                        title: prev.title || (pObj ? `Job Description ${pObj.position_name}` : ''),
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Pilih Jabatan</option>
                    {positionOptionsForForm.map((p) => (
                      <option key={p.position_id} value={p.position_id}>
                        {p.position_name} ({p.position_code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700">Judul Job Description</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Frekuensi Kerja</label>
                  <select
                    value={form.work_frequency}
                    onChange={(e) => setForm({ ...form, work_frequency: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Monthly">Monthly</option>
                    <option value="Quarterly">Quarterly</option>
                    <option value="Annually">Annually</option>
                    <option value="As Required">As Required</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Tujuan Jabatan</label>
                <textarea
                  required
                  rows={2}
                  value={form.purpose}
                  onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">Tanggung Jawab Utama</label>
                  <textarea
                    rows={3}
                    value={form.responsibilities}
                    onChange={(e) => setForm({ ...form, responsibilities: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Aktivitas Kunci</label>
                  <textarea
                    rows={3}
                    value={form.activities}
                    onChange={(e) => setForm({ ...form, activities: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Tugas Rutin</label>
                  <textarea
                    rows={2}
                    value={form.routine_duties}
                    onChange={(e) => setForm({ ...form, routine_duties: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Tugas Periodik</label>
                  <textarea
                    rows={2}
                    value={form.periodic_duties}
                    onChange={(e) => setForm({ ...form, periodic_duties: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Tugas Insidental</label>
                <input
                  type="text"
                  value={form.incidental_duties}
                  onChange={(e) => setForm({ ...form, incidental_duties: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-semibold text-slate-700">Wewenang Jabatan</label>
                  <textarea
                    rows={2}
                    value={form.authority}
                    onChange={(e) => setForm({ ...form, authority: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Batas Keputusan</label>
                  <textarea
                    rows={2}
                    value={form.decision_limits}
                    onChange={(e) => setForm({ ...form, decision_limits: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Kewenangan Koordinasi</label>
                  <textarea
                    rows={2}
                    value={form.coordination_authority}
                    onChange={(e) => setForm({ ...form, coordination_authority: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">Hubungan dengan Atasan</label>
                  <input
                    type="text"
                    value={form.superior_relation}
                    onChange={(e) => setForm({ ...form, superior_relation: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Hubungan dengan Bawahan</label>
                  <input
                    type="text"
                    value={form.subordinate_relation}
                    onChange={(e) => setForm({ ...form, subordinate_relation: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Hubungan Internal</label>
                  <input
                    type="text"
                    value={form.internal_relation}
                    onChange={(e) => setForm({ ...form, internal_relation: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Hubungan Eksternal</label>
                  <input
                    type="text"
                    value={form.external_relation}
                    onChange={(e) => setForm({ ...form, external_relation: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">Output Kerja</label>
                  <textarea
                    rows={2}
                    value={form.outputs}
                    onChange={(e) => setForm({ ...form, outputs: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Standar Kualitas / SLA</label>
                  <textarea
                    rows={2}
                    value={form.quality_standards}
                    onChange={(e) => setForm({ ...form, quality_standards: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {editingJd && (
                <div>
                  <label className="block font-semibold text-slate-700">Catatan Revisi</label>
                  <input
                    type="text"
                    value={form.revision_note}
                    onChange={(e) => setForm({ ...form, revision_note: e.target.value })}
                    placeholder="Ringkasan perubahan pada versi ini..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Job Description'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        description={confirmState?.message || ''}
        confirmLabel="Ya, Konfirmasi"
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          const fn = confirmState?.onConfirm;
          setConfirmState(null);
          if (fn) void fn();
        }}
      />
    </div>
  );
};

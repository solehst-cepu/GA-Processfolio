import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Archive,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  GitBranch,
  History,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  SOP_STATUSES,
  type BusinessProcessRecord,
  type DocumentApprovalRecord,
  type DocumentRecord,
  type DocumentRevisionRecord,
  type JobDescriptionRecord,
  type PositionRecord,
  type SessionInfo,
  type SopDocumentRecord,
  type SopStepRecord,
  type UnitRecord,
  type WorkInstructionRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { printStructuredDocument } from '../lib/printExport';
import { ConfirmModal } from './ConfirmModal';

interface SopManagementViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  initialSelectedSopId?: string | null;
  initialCreateForProcessId?: string | null;
  onOpenBusinessProcess?: (processId: string) => void;
  onOpenWorkInstructions?: (wiId?: string, createForSopId?: string) => void;
}

interface SopStepDraft {
  step_id: string;
  activity: string;
  responsible_role: string;
  description: string;
  document_used: string;
  output: string;
  time_standard: string;
}

const EMPTY_STEP = (): SopStepDraft => ({
  step_id: '',
  activity: '',
  responsible_role: '',
  description: '',
  document_used: '',
  output: '',
  time_standard: '',
});

const EMPTY_SOP_FORM = {
  document_number: '',
  title: '',
  unit_id: '',
  process_id: '',
  position_id: '',
  jd_id: '',
  purpose: '',
  scope: '',
  definitions: '',
  references: '',
  responsible_parties: '',
  tools_documents: '',
  service_time_standard: '',
  success_indicators: '',
  risk_control: '',
  created_date: new Date().toISOString().slice(0, 10),
  effective_date: '',
  review_date: '',
};

type SortField = 'document_number' | 'title' | 'unit' | 'effective_date' | 'review_date' | 'status';

function getSopStatusClass(status: string): string {
  switch (status) {
    case 'Published':
      return 'text-emerald-700 font-semibold';
    case 'Approved':
      return 'text-teal-700 font-semibold';
    case 'Submitted for Review':
    case 'Under Review':
      return 'text-amber-700 font-semibold';
    case 'Revision Required':
      return 'text-red-700 font-semibold';
    case 'Archived':
    case 'Obsolete':
      return 'text-slate-400 font-medium';
    default:
      return 'text-slate-700 font-medium';
  }
}

function getReviewUrgencyText(reviewDate: string, status: string): { label: string; cls: string } | null {
  if (!reviewDate || ['Archived', 'Obsolete'].includes(status)) return null;
  const todayMs = new Date(new Date().toISOString().slice(0, 10)).getTime();
  const rMs = new Date(reviewDate.slice(0, 10)).getTime();
  if (Number.isNaN(rMs)) return null;
  const days = Math.ceil((rMs - todayMs) / 86_400_000);
  if (days < 0) {
    return { label: `Terlambat ${Math.abs(days)} hari`, cls: 'text-red-700 font-semibold' };
  }
  if (days <= 30) {
    return { label: `Review ${days} hari lagi`, cls: 'text-amber-700 font-semibold' };
  }
  return null;
}

export const SopManagementView: React.FC<SopManagementViewProps> = ({
  session,
  onToast,
  initialSelectedSopId,
  initialCreateForProcessId,
  onOpenBusinessProcess,
  onOpenWorkInstructions,
}) => {
  const [sops, setSops] = useState<SopDocumentRecord[]>([]);
  const [stepCounts, setStepCounts] = useState<Record<string, number>>({});
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [processes, setProcesses] = useState<BusinessProcessRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [jds, setJds] = useState<JobDescriptionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters, sorting, pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortField, setSortField] = useState<SortField>('document_number');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Detail modal/panel state
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<{
    sop: SopDocumentRecord;
    steps: SopStepRecord[];
    workInstructions: WorkInstructionRecord[];
    unit: UnitRecord | null;
    process: BusinessProcessRecord | null;
    position: PositionRecord | null;
    jobDescription: JobDescriptionRecord | null;
    revisions: DocumentRevisionRecord[];
    approvals: DocumentApprovalRecord[];
    relatedDocuments: DocumentRecord[];
  } | null>(null);
  const [detailTab, setDetailTab] = useState<'overview' | 'steps' | 'linked' | 'history'>('overview');

  // Step Editor state inside Detail
  const [stepDrafts, setStepDrafts] = useState<SopStepDraft[]>([]);
  const [savingSteps, setSavingSteps] = useState(false);

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingSopId, setEditingSopId] = useState<string | null>(null);
  const [sopForm, setSopForm] = useState(EMPTY_SOP_FORM);
  const [createSteps, setCreateSteps] = useState<SopStepDraft[]>([EMPTY_STEP()]);
  const [savingForm, setSavingForm] = useState(false);

  // Workflow Modals
  const [workflowModal, setWorkflowModal] = useState<{
    mode: 'review_revision' | 'approve' | 'publish' | 'revise' | 'archive';
    sop: SopDocumentRecord;
  } | null>(null);
  const [workflowNotes, setWorkflowNotes] = useState('');
  const [publishEffDate, setPublishEffDate] = useState(new Date().toISOString().slice(0, 10));
  const [publishRevDate, setPublishRevDate] = useState('');
  const [reviseBumpMode, setReviseBumpMode] = useState<'minor' | 'major'>('minor');
  const [reviseReason, setReviseReason] = useState('');
  const [archiveTargetStatus, setArchiveTargetStatus] = useState<'Archived' | 'Obsolete'>('Archived');
  const [actingWorkflow, setActingWorkflow] = useState(false);

  const [confirmSubmitSop, setConfirmSubmitSop] = useState<SopDocumentRecord | null>(null);

  const role = session.user?.role_code || 'STAFF';
  const isCrossUnit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';
  const canApprovePublish = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sopRes, orgRes] = await Promise.all([api.getSops(), api.getOrganizationStructure()]);
      setSops(sopRes.sops);
      setStepCounts(sopRes.stepCounts);
      setUnits(orgRes.units.filter((u) => u.status !== 'Archived'));
      setProcesses(orgRes.businessProcesses.filter((p) => p.status !== 'Archived'));
      setPositions(orgRes.positions.filter((p) => p.status !== 'Archived'));
      setJds(orgRes.jobDescriptions.filter((j) => j.status !== 'Archived'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat daftar SOP.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openDetail = useCallback(
    async (sopId: string) => {
      setDetailLoading(true);
      try {
        const detail = await api.getSopDetail(sopId);
        setDetailData(detail);
        setDetailTab('overview');
        setStepDrafts(
          detail.steps.length > 0
            ? detail.steps.map((s) => ({
                step_id: s.step_id,
                activity: s.activity,
                responsible_role: s.responsible_role,
                description: s.description,
                document_used: s.document_used,
                output: s.output,
                time_standard: s.time_standard,
              }))
            : [EMPTY_STEP()]
        );
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal memuat detail SOP.', 'error');
      } finally {
        setDetailLoading(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    if (initialSelectedSopId) {
      void openDetail(initialSelectedSopId);
    }
  }, [initialSelectedSopId, openDetail]);

  const handledCreateForProcessRef = useRef<string | null>(null);

  useEffect(() => {
    if (!initialCreateForProcessId) {
      handledCreateForProcessRef.current = null;
      return;
    }
    if (
      handledCreateForProcessRef.current !== initialCreateForProcessId &&
      processes.length > 0
    ) {
      const bp = processes.find((p) => p.process_id === initialCreateForProcessId);
      if (bp) {
        handledCreateForProcessRef.current = initialCreateForProcessId;
        setEditingSopId(null);
        setSopForm({
          ...EMPTY_SOP_FORM,
          unit_id: bp.unit_id,
          process_id: bp.process_id,
          position_id: bp.position_id,
          jd_id: bp.jd_id,
          title: `SOP ${bp.process_name}`,
          purpose: bp.objective,
          scope: bp.scope,
          tools_documents: bp.tools_resources,
          risk_control: bp.risk,
          success_indicators: bp.performance_indicator,
          created_date: new Date().toISOString().slice(0, 10),
        });
        setCreateSteps([EMPTY_STEP()]);
        setFormOpen(true);
      }
    }
  }, [initialCreateForProcessId, processes]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const processMap = useMemo(() => new Map(processes.map((p) => [p.process_id, p])), [processes]);
  const positionMap = useMemo(() => new Map(positions.map((p) => [p.position_id, p])), [positions]);

  const filteredSortedSops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = sops.filter((s) => {
      if (unitFilter !== 'ALL' && s.unit_id !== unitFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (dateFrom && (s.effective_date || s.created_date) < dateFrom) return false;
      if (dateTo && (s.effective_date || s.created_date) > dateTo) return false;
      if (q) {
        const bpName = processMap.get(s.process_id)?.process_name || '';
        const unitName = unitMap.get(s.unit_id)?.unit_name || '';
        const hay = `${s.document_number} ${s.sop_id} ${s.title} ${bpName} ${unitName} ${s.responsible_parties}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      let va = '';
      let vb = '';
      if (sortField === 'unit') {
        va = unitMap.get(a.unit_id)?.unit_name || '';
        vb = unitMap.get(b.unit_id)?.unit_name || '';
      } else {
        va = String(a[sortField] || '');
        vb = String(b[sortField] || '');
      }
      const cmp = va.localeCompare(vb);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [sops, unitFilter, statusFilter, dateFrom, dateTo, searchQuery, sortField, sortDir, processMap, unitMap]);

  const totalPages = Math.max(1, Math.ceil(filteredSortedSops.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedSops = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredSortedSops.slice(start, start + pageSize);
  }, [filteredSortedSops, safePage, totalPages]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const canEditSopRecord = (sop: SopDocumentRecord): boolean => {
    if (['Published', 'Archived', 'Obsolete'].includes(sop.status)) return false;
    if (isCrossUnit) return true;
    if (sop.unit_id !== session.unit?.unit_id) return false;
    if (role === 'STAFF') return ['Draft', 'Revision Required'].includes(sop.status);
    return role === 'UNIT_HEAD';
  };

  const canReviewSopRecord = (sop: SopDocumentRecord): boolean => {
    if (!['Submitted for Review', 'Under Review'].includes(sop.status)) return false;
    if (canApprovePublish) return true;
    return role === 'UNIT_HEAD' && sop.unit_id === session.unit?.unit_id;
  };

  const openCreateModal = () => {
    setEditingSopId(null);
    const defaultUnit = isCrossUnit ? units[0]?.unit_id || '' : session.unit?.unit_id || '';
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    setSopForm({
      ...EMPTY_SOP_FORM,
      unit_id: defaultUnit,
      created_date: new Date().toISOString().slice(0, 10),
      review_date: nextYear.toISOString().slice(0, 10),
    });
    setCreateSteps([EMPTY_STEP()]);
    setFormOpen(true);
  };

  const openEditModal = (sop: SopDocumentRecord) => {
    setEditingSopId(sop.sop_id);
    setSopForm({
      document_number: sop.document_number,
      title: sop.title,
      unit_id: sop.unit_id,
      process_id: sop.process_id,
      position_id: sop.position_id,
      jd_id: sop.jd_id,
      purpose: sop.purpose,
      scope: sop.scope,
      definitions: sop.definitions,
      references: sop.references,
      responsible_parties: sop.responsible_parties,
      tools_documents: sop.tools_documents,
      service_time_standard: sop.service_time_standard,
      success_indicators: sop.success_indicators,
      risk_control: sop.risk_control,
      created_date: sop.created_date || new Date().toISOString().slice(0, 10),
      effective_date: sop.effective_date,
      review_date: sop.review_date,
    });
    setFormOpen(true);
  };

  const handleSaveSop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sopForm.title.trim() || !sopForm.unit_id) {
      onToast('Judul SOP dan Unit GA wajib diisi.', 'error');
      return;
    }
    setSavingForm(true);
    try {
      if (editingSopId) {
        const res = await api.updateSop(editingSopId, sopForm);
        onToast(`SOP ${res.sop.document_number} berhasil diperbarui.`);
        setFormOpen(false);
        await loadData();
        if (detailData?.sop.sop_id === editingSopId) {
          await openDetail(editingSopId);
        }
      } else {
        const validSteps = createSteps.filter((st) => st.activity.trim() || st.description.trim());
        const res = await api.createSop({
          ...sopForm,
          steps: validSteps,
        });
        onToast(`Draft SOP ${res.sop.document_number} berhasil dibuat.`);
        setFormOpen(false);
        await loadData();
        await openDetail(res.sop.sop_id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan SOP.', 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const moveStep = (
    list: SopStepDraft[],
    setter: React.Dispatch<React.SetStateAction<SopStepDraft[]>>,
    index: number,
    dir: -1 | 1
  ) => {
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const copy = [...list];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setter(copy);
  };

  const handleSaveDetailSteps = async () => {
    if (!detailData) return;
    const valid = stepDrafts.filter((s) => s.activity.trim() || s.description.trim());
    if (valid.length === 0) {
      onToast('Tambahkan minimal 1 langkah prosedur yang terisi.', 'error');
      return;
    }
    setSavingSteps(true);
    try {
      await api.saveSopSteps(detailData.sop.sop_id, valid);
      onToast('Langkah prosedur SOP berhasil disimpan.');
      await loadData();
      await openDetail(detailData.sop.sop_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan langkah prosedur.', 'error');
    } finally {
      setSavingSteps(false);
    }
  };

  const handleConfirmSubmit = async () => {
    if (!confirmSubmitSop) return;
    setActingWorkflow(true);
    try {
      await api.submitSop(confirmSubmitSop.sop_id);
      onToast(`SOP ${confirmSubmitSop.document_number} diajukan untuk review.`);
      setConfirmSubmitSop(null);
      await loadData();
      if (detailData?.sop.sop_id === confirmSubmitSop.sop_id) {
        await openDetail(confirmSubmitSop.sop_id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengajukan review SOP.', 'error');
    } finally {
      setActingWorkflow(false);
    }
  };

  const handleStartReview = async (sop: SopDocumentRecord) => {
    setActingWorkflow(true);
    try {
      await api.reviewSop(sop.sop_id, 'UNDER_REVIEW', 'Pemeriksaan dokumen dimulai.');
      onToast(`SOP ${sop.document_number} masuk tahap Under Review.`);
      await loadData();
      await openDetail(sop.sop_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memulai review.', 'error');
    } finally {
      setActingWorkflow(false);
    }
  };

  const handleExecuteWorkflowModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workflowModal) return;
    const { mode, sop } = workflowModal;
    setActingWorkflow(true);
    try {
      if (mode === 'review_revision') {
        if (!workflowNotes.trim()) {
          onToast('Catatan revisi wajib diisi.', 'error');
          setActingWorkflow(false);
          return;
        }
        await api.reviewSop(sop.sop_id, 'REVISION_REQUIRED', workflowNotes.trim());
        onToast(`SOP ${sop.document_number} dikembalikan untuk revisi.`);
      } else if (mode === 'approve') {
        await api.approveSop(sop.sop_id, workflowNotes.trim());
        onToast(`SOP ${sop.document_number} berstatus Approved dan siap diterbitkan.`);
      } else if (mode === 'publish') {
        await api.publishSop(sop.sop_id, {
          effective_date: publishEffDate,
          review_date: publishRevDate,
          notes: workflowNotes.trim(),
        });
        onToast(`SOP ${sop.document_number} resmi diterbitkan (Published).`);
      } else if (mode === 'revise') {
        await api.reviseSop(sop.sop_id, {
          bump_mode: reviseBumpMode,
          change_summary: workflowNotes.trim(),
          reason: reviseReason.trim(),
        });
        onToast(`Revisi baru SOP ${sop.document_number} berhasil dibuka sebagai Draft.`);
      } else if (mode === 'archive') {
        await api.archiveSop(sop.sop_id, archiveTargetStatus, workflowNotes.trim());
        onToast(`SOP ${sop.document_number} dipindahkan ke status ${archiveTargetStatus}.`);
      }
      setWorkflowModal(null);
      setWorkflowNotes('');
      setReviseReason('');
      await loadData();
      await openDetail(sop.sop_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses aksi SOP.', 'error');
    } finally {
      setActingWorkflow(false);
    }
  };

  const handlePrintSop = () => {
    if (!detailData) return;
    const { sop, steps, unit, process, position } = detailData;
    printStructuredDocument({
      docType: 'Standard Operating Procedure (SOP)',
      docCode: sop.document_number,
      title: sop.title,
      subtitle: `${unit?.unit_name || sop.unit_id}${process ? ` · Business Process: ${process.process_name}` : ''}`,
      meta: [
        { label: 'Nomor SOP', value: sop.document_number },
        { label: 'Versi / Status', value: `v${sop.version} (${sop.status})` },
        { label: 'Unit GA', value: unit ? `${unit.unit_code} — ${unit.unit_name}` : sop.unit_id },
        { label: 'Penanggung Jawab', value: position?.position_name || sop.responsible_parties || '-' },
        { label: 'Tanggal Berlaku', value: sop.effective_date || '-' },
        { label: 'Review Berikutnya', value: sop.review_date || '-' },
      ],
      sections: [
        {
          title: 'Tujuan, Ruang Lingkup & Referensi',
          fields: [
            { label: 'Tujuan', value: sop.purpose },
            { label: 'Ruang Lingkup', value: sop.scope },
            { label: 'Definisi', value: sop.definitions },
            { label: 'Referensi / Dasar Kebijakan', value: sop.references },
          ],
        },
        {
          title: 'Tanggung Jawab & Sumber Daya',
          fields: [
            { label: 'Pihak yang Bertanggung Jawab', value: sop.responsible_parties },
            { label: 'Peralatan & Dokumen Pendukung', value: sop.tools_documents },
            { label: 'Standar Waktu Pelayanan', value: sop.service_time_standard },
            { label: 'Indikator Keberhasilan', value: sop.success_indicators },
            { label: 'Risiko & Pengendalian', value: sop.risk_control },
          ],
        },
        {
          title: 'Prosedur Pelaksanaan',
          table: {
            headers: ['No', 'Aktivitas', 'Penanggung Jawab', 'Deskripsi Pelaksanaan', 'Dokumen/Form', 'Output', 'Waktu'],
            rows:
              steps.length > 0
                ? steps.map((st) => [
                    st.step_number,
                    st.activity,
                    st.responsible_role,
                    st.description,
                    st.document_used,
                    st.output,
                    st.time_standard,
                  ])
                : [['1', sop.procedure_summary || 'Belum ada langkah terperinci', '-', '-', '-', '-', '-']],
          },
        },
        {
          title: 'Pengesahan Dokumen',
          fields: [
            { label: 'Dibuat Oleh', value: `${sop.created_by} (${sop.created_date || sop.created_at.slice(0, 10)})` },
            { label: 'Diperiksa Oleh', value: sop.reviewed_by ? `${sop.reviewed_by} (${sop.reviewed_at.slice(0, 10)})` : '-' },
            { label: 'Disetujui & Diterbitkan Oleh', value: sop.published_by ? `${sop.published_by} (${sop.published_at.slice(0, 10)})` : sop.approved_by || '-' },
          ],
        },
      ],
    });
  };

  const summaryStats = useMemo(() => {
    const active = sops.filter((s) => s.status !== 'Archived' && s.status !== 'Obsolete');
    return {
      total: active.length,
      published: active.filter((s) => s.status === 'Published').length,
      draft: active.filter((s) => s.status === 'Draft' || s.status === 'Revision Required').length,
      pending: active.filter((s) =>
        ['Submitted for Review', 'Under Review', 'Approved'].includes(s.status)
      ).length,
    };
  }, [sops]);

  const unitScopedProcesses = useMemo(
    () => processes.filter((p) => !sopForm.unit_id || p.unit_id === sopForm.unit_id),
    [processes, sopForm.unit_id]
  );
  const unitScopedPositions = useMemo(
    () => positions.filter((p) => !sopForm.unit_id || p.unit_id === sopForm.unit_id),
    [positions, sopForm.unit_id]
  );
  const unitScopedJds = useMemo(
    () => jds.filter((j) => !sopForm.unit_id || j.unit_id === sopForm.unit_id),
    [jds, sopForm.unit_id]
  );

  return (
    <div className="space-y-6">
      {/* Top Header & Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">SOP Management</h2>
            <p className="mt-1 text-xs text-slate-600">
              Pengelolaan Standard Operating Procedure terintegrasi dengan Unit GA, Business Process,
              Jabatan, dan kontrol persetujuan berjenjang.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Buat SOP Baru</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Total SOP Aktif</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {summaryStats.total}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">SOP Published</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {summaryStats.published}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Menunggu Review / Publish</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {summaryStats.pending}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Draft & Perlu Revisi</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-700 tabular-nums">
              {summaryStats.draft}
            </p>
          </div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nomor SOP, judul, proses, atau PIC..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
            />
          </div>

          {isCrossUnit && (
            <div className="md:col-span-2">
              <select
                value={unitFilter}
                onChange={(e) => {
                  setUnitFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter Unit GA"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#14532D] focus:outline-none"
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

          <div className={isCrossUnit ? 'md:col-span-2' : 'md:col-span-3'}>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter Status SOP"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#14532D] focus:outline-none"
            >
              <option value="ALL">Semua Status</option>
              {SOP_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              title="Dari tanggal berlaku"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-[#14532D] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              title="Sampai tanggal berlaku"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-[#14532D] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          {loading ? (
            <div className="space-y-3 py-6">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : paginatedSops.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center">
              <FileText className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-800">Belum ada SOP yang cocok</p>
              <p className="mt-1 text-xs text-slate-500">
                Ubah kata kunci pencarian/filter atau klik Buat SOP Baru untuk menambahkan prosedur.
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-3">
                    <button type="button" onClick={() => toggleSort('document_number')} className="hover:text-slate-900">
                      Nomor SOP {sortField === 'document_number' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th className="py-3 pr-3">
                    <button type="button" onClick={() => toggleSort('title')} className="hover:text-slate-900">
                      Nama SOP {sortField === 'title' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th className="py-3 pr-3">
                    <button type="button" onClick={() => toggleSort('unit')} className="hover:text-slate-900">
                      Unit GA {sortField === 'unit' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th className="py-3 pr-3">Business Process</th>
                  <th className="py-3 pr-3">Penanggung Jawab</th>
                  <th className="py-3 pr-3">Versi</th>
                  <th className="py-3 pr-3">
                    <button type="button" onClick={() => toggleSort('effective_date')} className="hover:text-slate-900">
                      Berlaku {sortField === 'effective_date' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th className="py-3 pr-3">
                    <button type="button" onClick={() => toggleSort('review_date')} className="hover:text-slate-900">
                      Evaluasi Berikutnya {sortField === 'review_date' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th className="py-3 pr-3">
                    <button type="button" onClick={() => toggleSort('status')} className="hover:text-slate-900">
                      Status {sortField === 'status' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th className="py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedSops.map((sop) => {
                  const unit = unitMap.get(sop.unit_id);
                  const bp = processMap.get(sop.process_id);
                  const pos = positionMap.get(sop.position_id);
                  const urgency = getReviewUrgencyText(sop.review_date, sop.status);
                  const stepsN = stepCounts[sop.sop_id] ?? 0;

                  return (
                    <tr key={sop.sop_id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-[#14532D] whitespace-nowrap">
                        {sop.document_number}
                      </td>
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={() => void openDetail(sop.sop_id)}
                          className="text-left font-semibold text-slate-900 hover:text-[#14532D] hover:underline"
                        >
                          {sop.title}
                        </button>
                        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                          {sop.sop_id} · {stepsN} langkah prosedur
                        </p>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-700 whitespace-nowrap">
                        {unit ? `${unit.unit_code} · ${unit.unit_name}` : sop.unit_id}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-700">
                        {bp ? `${bp.process_code} — ${bp.process_name}` : '-'}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-700">
                        {pos?.position_name || sop.responsible_parties || '-'}
                      </td>
                      <td className="py-3 pr-3 font-mono text-xs text-slate-800 tabular-nums">
                        v{sop.version}
                      </td>
                      <td className="py-3 pr-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {sop.effective_date || '-'}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span className="font-mono text-xs text-slate-700 tabular-nums">
                          {sop.review_date || '-'}
                        </span>
                        {urgency && (
                          <p className={`text-[11px] ${urgency.cls}`}>{urgency.label}</p>
                        )}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span className={`text-xs ${getSopStatusClass(sop.status)}`}>
                          {sop.status}
                        </span>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openDetail(sop.sop_id)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            title="Lihat Detail SOP"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {canEditSopRecord(sop) && (
                            <button
                              type="button"
                              onClick={() => openEditModal(sop)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              title="Edit SOP"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {filteredSortedSops.length > pageSize && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-600">
            <span className="tabular-nums">
              Menampilkan {(safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, filteredSortedSops.length)} dari {filteredSortedSops.length} SOP
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage(Math.max(1, safePage - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <span className="font-mono tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* SOP Detail Panel */}
      {(detailLoading || detailData) && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          {detailLoading ? (
            <div className="h-48 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            detailData && (
              <div className="space-y-6">
                <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#14532D]">
                        {detailData.sop.document_number}
                      </span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">v{detailData.sop.version}</span>
                      <span>·</span>
                      <span className={getSopStatusClass(detailData.sop.status)}>
                        {detailData.sop.status}
                      </span>
                      <span>·</span>
                      <span>{detailData.unit?.unit_name || detailData.sop.unit_id}</span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold text-slate-900">
                      {detailData.sop.title}
                    </h3>
                    {detailData.sop.review_notes && (
                      <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        Catatan Review: {detailData.sop.review_notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handlePrintSop}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Cetak / PDF</span>
                    </button>

                    {canEditSopRecord(detailData.sop) && (
                      <button
                        type="button"
                        onClick={() => openEditModal(detailData.sop)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit SOP</span>
                      </button>
                    )}

                    {['Draft', 'Revision Required'].includes(detailData.sop.status) &&
                      (isCrossUnit || detailData.sop.unit_id === session.unit?.unit_id) && (
                        <button
                          type="button"
                          onClick={() => setConfirmSubmitSop(detailData.sop)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Ajukan Review</span>
                        </button>
                      )}

                    {canReviewSopRecord(detailData.sop) && (
                      <>
                        {detailData.sop.status === 'Submitted for Review' && (
                          <button
                            type="button"
                            disabled={actingWorkflow}
                            onClick={() => void handleStartReview(detailData.sop)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <ClipboardList className="h-3.5 w-3.5" />
                            <span>Mulai Review</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setWorkflowNotes('');
                            setWorkflowModal({ mode: 'review_revision', sop: detailData.sop });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Minta Revisi</span>
                        </button>
                      </>
                    )}

                    {canApprovePublish &&
                      ['Submitted for Review', 'Under Review'].includes(detailData.sop.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            setWorkflowNotes('');
                            setWorkflowModal({ mode: 'approve', sop: detailData.sop });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Setujui (Approve)</span>
                        </button>
                      )}

                    {canApprovePublish && detailData.sop.status === 'Approved' && (
                      <button
                        type="button"
                        onClick={() => {
                          setWorkflowNotes('');
                          setPublishEffDate(
                            detailData.sop.effective_date || new Date().toISOString().slice(0, 10)
                          );
                          setPublishRevDate(detailData.sop.review_date || '');
                          setWorkflowModal({ mode: 'publish', sop: detailData.sop });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Terbitkan (Publish)</span>
                      </button>
                    )}

                    {['Published', 'Approved'].includes(detailData.sop.status) &&
                      (isCrossUnit ||
                        (role === 'UNIT_HEAD' && detailData.sop.unit_id === session.unit?.unit_id)) && (
                        <button
                          type="button"
                          onClick={() => {
                            setWorkflowNotes('');
                            setReviseReason('');
                            setReviseBumpMode('minor');
                            setWorkflowModal({ mode: 'revise', sop: detailData.sop });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          <FilePlus2 className="h-3.5 w-3.5" />
                          <span>Buat Revisi</span>
                        </button>
                      )}

                    {!['Archived', 'Obsolete'].includes(detailData.sop.status) &&
                      (isCrossUnit ||
                        (role === 'UNIT_HEAD' && detailData.sop.unit_id === session.unit?.unit_id)) && (
                        <button
                          type="button"
                          onClick={() => {
                            setWorkflowNotes('');
                            setArchiveTargetStatus('Archived');
                            setWorkflowModal({ mode: 'archive', sop: detailData.sop });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>Arsipkan</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => setDetailData(null)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label="Tutup detail SOP"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Detail Sub-tabs */}
                <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                  {[
                    { id: 'overview', label: 'Informasi & Substansi SOP' },
                    { id: 'steps', label: `Prosedur Pelaksanaan (${detailData.steps.length})` },
                    {
                      id: 'linked',
                      label: `Instruksi Kerja & Dokumen (${detailData.workInstructions.length + detailData.relatedDocuments.length})`,
                    },
                    {
                      id: 'history',
                      label: `Riwayat Revisi & Approval (${detailData.revisions.length + detailData.approvals.length})`,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDetailTab(tab.id as typeof detailTab)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                        detailTab === tab.id
                          ? 'bg-[#14532D] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {detailTab === 'overview' && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="space-y-4 lg:col-span-8">
                      {[
                        { label: 'Tujuan', value: detailData.sop.purpose },
                        { label: 'Ruang Lingkup', value: detailData.sop.scope },
                        { label: 'Definisi', value: detailData.sop.definitions },
                        { label: 'Referensi / Dasar Kebijakan', value: detailData.sop.references },
                        { label: 'Pihak yang Bertanggung Jawab', value: detailData.sop.responsible_parties },
                        { label: 'Peralatan & Dokumen Pendukung', value: detailData.sop.tools_documents },
                        { label: 'Standar Waktu Pelayanan', value: detailData.sop.service_time_standard },
                        { label: 'Indikator Keberhasilan', value: detailData.sop.success_indicators },
                        { label: 'Risiko & Pengendalian', value: detailData.sop.risk_control },
                      ].map((item) => (
                        <div key={item.label} className="rounded-lg border border-slate-200 bg-[#F8FAF9] p-4">
                          <p className="text-xs font-semibold text-slate-600">{item.label}</p>
                          <p className="mt-1 whitespace-pre-line text-sm text-slate-900">
                            {item.value || '-'}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-4 lg:col-span-4">
                      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs">
                        <p className="font-bold text-slate-900">Keterkaitan & Pengendalian</p>
                        <div>
                          <span className="text-slate-500">Unit GA:</span>
                          <p className="font-semibold text-slate-800">
                            {detailData.unit?.unit_name || detailData.sop.unit_id}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">Business Process Terkait:</span>
                          {detailData.process ? (
                            <div className="mt-0.5 flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#14532D]">
                                {detailData.process.process_code} — {detailData.process.process_name}
                              </span>
                              {onOpenBusinessProcess && (
                                <button
                                  type="button"
                                  onClick={() => onOpenBusinessProcess(detailData.process!.process_id)}
                                  className="text-xs font-semibold text-[#14532D] hover:underline shrink-0"
                                >
                                  Buka BP →
                                </button>
                              )}
                            </div>
                          ) : (
                            <p className="text-slate-700">-</p>
                          )}
                        </div>
                        <div>
                          <span className="text-slate-500">Jabatan & Job Description:</span>
                          <p className="font-semibold text-slate-800">
                            {detailData.position?.position_name || '-'}
                          </p>
                          {detailData.jobDescription && (
                            <p className="text-slate-600">{detailData.jobDescription.title}</p>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                          <div>
                            <span className="text-slate-500">Dibuat:</span>
                            <p className="font-mono text-slate-800">
                              {detailData.sop.created_date || detailData.sop.created_at.slice(0, 10)}
                            </p>
                          </div>
                          <div>
                            <span className="text-slate-500">Berlaku:</span>
                            <p className="font-mono text-slate-800">
                              {detailData.sop.effective_date || '-'}
                            </p>
                          </div>
                          <div>
                            <span className="text-slate-500">Review Berikutnya:</span>
                            <p className="font-mono text-slate-800">
                              {detailData.sop.review_date || '-'}
                            </p>
                          </div>
                          <div>
                            <span className="text-slate-500">Dibuat Oleh:</span>
                            <p className="truncate text-slate-800">{detailData.sop.created_by}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {detailTab === 'steps' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          Langkah Prosedur Pelaksanaan SOP
                        </h4>
                        <p className="text-xs text-slate-500">
                          {canEditSopRecord(detailData.sop)
                            ? 'Tambahkan, urutkan naik/turun, atau perbarui rincian setiap langkah kerja.'
                            : 'Mode baca saja karena status dokumen saat ini sudah disetujui/diterbitkan/diarsipkan.'}
                        </p>
                      </div>
                      {canEditSopRecord(detailData.sop) && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setStepDrafts((prev) => [...prev, EMPTY_STEP()])}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Tambah Langkah</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingSteps}
                            onClick={() => void handleSaveDetailSteps()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>{savingSteps ? 'Menyimpan...' : 'Simpan Langkah'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {canEditSopRecord(detailData.sop) ? (
                      <div className="space-y-3">
                        {stepDrafts.map((st, idx) => (
                          <div
                            key={`${st.step_id || 'new'}-${idx}`}
                            className="rounded-lg border border-slate-200 bg-[#F8FAF9] p-4"
                          >
                            <div className="mb-3 flex items-center justify-between">
                              <span className="font-mono text-xs font-bold text-[#14532D]">
                                Langkah #{idx + 1}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveStep(stepDrafts, setStepDrafts, idx, -1)}
                                  className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                  title="Naikkan urutan"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === stepDrafts.length - 1}
                                  onClick={() => moveStep(stepDrafts, setStepDrafts, idx, 1)}
                                  className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                  title="Turunkan urutan"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                {stepDrafts.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStepDrafts((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                    className="rounded border border-red-200 bg-white p-1 text-red-600 hover:bg-red-50"
                                    title="Hapus langkah"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600">
                                  Aktivitas
                                </label>
                                <input
                                  type="text"
                                  value={st.activity}
                                  onChange={(e) =>
                                    setStepDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, activity: e.target.value } : item
                                      )
                                    )
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                  placeholder="Nama aktivitas langkah..."
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600">
                                  Penanggung Jawab
                                </label>
                                <input
                                  type="text"
                                  value={st.responsible_role}
                                  onChange={(e) =>
                                    setStepDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, responsible_role: e.target.value }
                                          : item
                                      )
                                    )
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                  placeholder="Jabatan / PIC..."
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600">
                                  Standar Waktu
                                </label>
                                <input
                                  type="text"
                                  value={st.time_standard}
                                  onChange={(e) =>
                                    setStepDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, time_standard: e.target.value } : item
                                      )
                                    )
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                  placeholder="Contoh: 5 menit"
                                />
                              </div>
                              <div className="md:col-span-3">
                                <label className="block text-[11px] font-semibold text-slate-600">
                                  Deskripsi Pelaksanaan
                                </label>
                                <textarea
                                  rows={2}
                                  value={st.description}
                                  onChange={(e) =>
                                    setStepDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, description: e.target.value } : item
                                      )
                                    )
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                  placeholder="Jelaskan cara pelaksanaan secara rinci..."
                                />
                              </div>
                              <div className="md:col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-600">
                                  Dokumen / Formulir Digunakan
                                </label>
                                <input
                                  type="text"
                                  value={st.document_used}
                                  onChange={(e) =>
                                    setStepDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, document_used: e.target.value } : item
                                      )
                                    )
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600">
                                  Output Dihasilkan
                                </label>
                                <input
                                  type="text"
                                  value={st.output}
                                  onChange={(e) =>
                                    setStepDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, output: e.target.value } : item
                                      )
                                    )
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="py-2.5 pr-3">No</th>
                              <th className="py-2.5 pr-3">Aktivitas</th>
                              <th className="py-2.5 pr-3">Penanggung Jawab</th>
                              <th className="py-2.5 pr-3">Deskripsi Pelaksanaan</th>
                              <th className="py-2.5 pr-3">Dokumen/Form</th>
                              <th className="py-2.5 pr-3">Output</th>
                              <th className="py-2.5">Standar Waktu</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {detailData.steps.map((st) => (
                              <tr key={st.step_id}>
                                <td className="py-2.5 pr-3 font-mono font-bold text-[#14532D] tabular-nums">
                                  {st.step_number}
                                </td>
                                <td className="py-2.5 pr-3 font-semibold text-slate-900">{st.activity}</td>
                                <td className="py-2.5 pr-3 text-slate-700">{st.responsible_role}</td>
                                <td className="py-2.5 pr-3 text-slate-700">{st.description}</td>
                                <td className="py-2.5 pr-3 text-slate-600">{st.document_used || '-'}</td>
                                <td className="py-2.5 pr-3 text-slate-700">{st.output || '-'}</td>
                                <td className="py-2.5 font-mono text-slate-700">{st.time_standard || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {detailTab === 'linked' && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 p-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-slate-900">
                          Instruksi Kerja Turunan ({detailData.workInstructions.length})
                        </h4>
                        {onOpenWorkInstructions && (
                          <button
                            type="button"
                            onClick={() => onOpenWorkInstructions(undefined, detailData.sop.sop_id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Buat IK Terkait</span>
                          </button>
                        )}
                      </div>
                      <div className="mt-3 divide-y divide-slate-100">
                        {detailData.workInstructions.length === 0 ? (
                          <p className="py-4 text-xs text-slate-500">
                            Belum ada Instruksi Kerja yang terhubung ke SOP ini.
                          </p>
                        ) : (
                          detailData.workInstructions.map((wi) => (
                            <div key={wi.wi_id} className="flex items-center justify-between py-2.5">
                              <div>
                                <p className="text-xs font-semibold text-slate-900">{wi.title}</p>
                                <p className="font-mono text-[11px] text-slate-500">
                                  {wi.ik_number} · v{wi.version} · {wi.status}
                                </p>
                              </div>
                              {onOpenWorkInstructions && (
                                <button
                                  type="button"
                                  onClick={() => onOpenWorkInstructions(wi.wi_id)}
                                  className="text-xs font-semibold text-[#14532D] hover:underline"
                                >
                                  Buka IK →
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 p-4">
                      <h4 className="text-sm font-bold text-slate-900">
                        Dokumen Pendukung Terkait ({detailData.relatedDocuments.length})
                      </h4>
                      <div className="mt-3 divide-y divide-slate-100">
                        {detailData.relatedDocuments.length === 0 ? (
                          <p className="py-4 text-xs text-slate-500">
                            Belum ada file Document Center yang ditautkan ke SOP ini.
                          </p>
                        ) : (
                          detailData.relatedDocuments.map((doc) => (
                            <div key={doc.doc_id} className="py-2.5">
                              <p className="text-xs font-semibold text-slate-900">{doc.title}</p>
                              <p className="font-mono text-[11px] text-slate-500">
                                {doc.document_number} · {doc.category} · v{doc.version}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {detailTab === 'history' && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 p-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <History className="h-4 w-4 text-[#14532D]" />
                        <span>Riwayat Revisi Versi ({detailData.revisions.length})</span>
                      </div>
                      <div className="mt-3 divide-y divide-slate-100">
                        {detailData.revisions.length === 0 ? (
                          <p className="py-4 text-xs text-slate-500">Belum ada riwayat revisi versi.</p>
                        ) : (
                          detailData.revisions.map((rev) => (
                            <div key={rev.revision_id} className="py-3 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-mono font-bold text-[#14532D]">
                                  v{rev.version}
                                  {rev.previous_version ? ` (dari v${rev.previous_version})` : ''}
                                </span>
                                <span className="text-slate-500">{rev.status}</span>
                              </div>
                              <p className="mt-1 font-medium text-slate-800">{rev.change_summary}</p>
                              <p className="mt-0.5 text-slate-500">
                                Alasan: {rev.reason || '-'} · {rev.requested_by}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 p-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <GitBranch className="h-4 w-4 text-[#14532D]" />
                        <span>Log Persetujuan & Status ({detailData.approvals.length})</span>
                      </div>
                      <div className="mt-3 divide-y divide-slate-100">
                        {detailData.approvals.length === 0 ? (
                          <p className="py-4 text-xs text-slate-500">Belum ada catatan persetujuan.</p>
                        ) : (
                          detailData.approvals.map((apr) => (
                            <div key={apr.approval_id} className="py-3 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-mono font-semibold text-slate-900">
                                  {apr.action} ({apr.from_status} → {apr.to_status})
                                </span>
                                <span className="font-mono text-[11px] text-slate-400">
                                  {new Date(apr.timestamp).toLocaleString('id-ID')}
                                </span>
                              </div>
                              <p className="mt-1 text-slate-700">{apr.notes || '-'}</p>
                              <p className="mt-0.5 text-slate-500">
                                {apr.actor_email} · {apr.actor_role} · v{apr.version}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* Create / Edit SOP Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingSopId ? 'Edit Dokumen SOP' : 'Buat Dokumen SOP Baru'}
                </h3>
                <p className="text-xs text-slate-500">
                  Lengkapi identitas SOP, keterkaitan Business Process, serta langkah kerja.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveSop(e)} className="mt-5 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Unit Kerja GA *
                  </label>
                  <select
                    required
                    disabled={Boolean(editingSopId && role !== 'SUPER_ADMIN') || !isCrossUnit}
                    value={sopForm.unit_id}
                    onChange={(e) =>
                      setSopForm((f) => ({
                        ...f,
                        unit_id: e.target.value,
                        process_id: '',
                        position_id: '',
                        jd_id: '',
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  >
                    <option value="">Pilih Unit GA...</option>
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>
                        {u.unit_code} — {u.unit_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nomor Dokumen {role === 'SUPER_ADMIN' ? '(Otomatis atau Kustom)' : '(Otomatis)'}
                  </label>
                  <input
                    type="text"
                    disabled={role !== 'SUPER_ADMIN'}
                    value={sopForm.document_number}
                    onChange={(e) => setSopForm((f) => ({ ...f, document_number: e.target.value }))}
                    placeholder="Otomatis: SOP-LAZ-GA-[UNIT]-XXX"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Judul SOP *</label>
                  <input
                    type="text"
                    required
                    value={sopForm.title}
                    onChange={(e) => setSopForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Contoh: SOP Pemeriksaan Keamanan Tamu & Pengendalian Gerbang Sekolah"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Business Process Terkait
                  </label>
                  <select
                    value={sopForm.process_id}
                    onChange={(e) => setSopForm((f) => ({ ...f, process_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Pilih Business Process --</option>
                    {unitScopedProcesses.map((bp) => (
                      <option key={bp.process_id} value={bp.process_id}>
                        {bp.process_code} — {bp.process_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Jabatan Penanggung Jawab
                  </label>
                  <select
                    value={sopForm.position_id}
                    onChange={(e) => setSopForm((f) => ({ ...f, position_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Pilih Jabatan --</option>
                    {unitScopedPositions.map((pos) => (
                      <option key={pos.position_id} value={pos.position_id}>
                        {pos.position_name} ({pos.level})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Job Description Terkait
                  </label>
                  <select
                    value={sopForm.jd_id}
                    onChange={(e) => setSopForm((f) => ({ ...f, jd_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Pilih Job Description --</option>
                    {unitScopedJds.map((jd) => (
                      <option key={jd.jd_id} value={jd.jd_id}>
                        {jd.jd_id} — {jd.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Pihak yang Bertanggung Jawab
                  </label>
                  <input
                    type="text"
                    value={sopForm.responsible_parties}
                    onChange={(e) =>
                      setSopForm((f) => ({ ...f, responsible_parties: e.target.value }))
                    }
                    placeholder="Contoh: Kepala Unit Security, Petugas Shift"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Tujuan SOP</label>
                  <textarea
                    rows={2}
                    value={sopForm.purpose}
                    onChange={(e) => setSopForm((f) => ({ ...f, purpose: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Ruang Lingkup</label>
                  <textarea
                    rows={2}
                    value={sopForm.scope}
                    onChange={(e) => setSopForm((f) => ({ ...f, scope: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Definisi</label>
                  <textarea
                    rows={2}
                    value={sopForm.definitions}
                    onChange={(e) => setSopForm((f) => ({ ...f, definitions: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Referensi / Dasar Kebijakan
                  </label>
                  <textarea
                    rows={2}
                    value={sopForm.references}
                    onChange={(e) => setSopForm((f) => ({ ...f, references: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Peralatan & Dokumen Pendukung
                  </label>
                  <input
                    type="text"
                    value={sopForm.tools_documents}
                    onChange={(e) =>
                      setSopForm((f) => ({ ...f, tools_documents: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Standar Waktu Pelayanan
                  </label>
                  <input
                    type="text"
                    value={sopForm.service_time_standard}
                    onChange={(e) =>
                      setSopForm((f) => ({ ...f, service_time_standard: e.target.value }))
                    }
                    placeholder="Contoh: Maksimal 3 menit / tiket"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Indikator Keberhasilan
                  </label>
                  <input
                    type="text"
                    value={sopForm.success_indicators}
                    onChange={(e) =>
                      setSopForm((f) => ({ ...f, success_indicators: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Risiko & Pengendalian
                  </label>
                  <input
                    type="text"
                    value={sopForm.risk_control}
                    onChange={(e) => setSopForm((f) => ({ ...f, risk_control: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3 sm:col-span-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Tanggal Pembuatan
                    </label>
                    <input
                      type="date"
                      value={sopForm.created_date}
                      onChange={(e) => setSopForm((f) => ({ ...f, created_date: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Tanggal Berlaku
                    </label>
                    <input
                      type="date"
                      value={sopForm.effective_date}
                      onChange={(e) =>
                        setSopForm((f) => ({ ...f, effective_date: e.target.value }))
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
                      value={sopForm.review_date}
                      onChange={(e) => setSopForm((f) => ({ ...f, review_date: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              {!editingSopId && (
                <div className="border-t border-slate-200 pt-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-900">
                      Prosedur Pelaksanaan (Langkah Kerja Awal)
                    </p>
                    <button
                      type="button"
                      onClick={() => setCreateSteps((prev) => [...prev, EMPTY_STEP()])}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Tambah Langkah</span>
                    </button>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {createSteps.map((st, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-[#F8FAF9] p-3 text-xs"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="font-mono font-bold text-[#14532D]">
                            Langkah #{idx + 1}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveStep(createSteps, setCreateSteps, idx, -1)}
                              className="rounded border border-slate-200 bg-white p-1 disabled:opacity-40"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === createSteps.length - 1}
                              onClick={() => moveStep(createSteps, setCreateSteps, idx, 1)}
                              className="rounded border border-slate-200 bg-white p-1 disabled:opacity-40"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            {createSteps.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCreateSteps((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="rounded border border-red-200 bg-white p-1 text-red-600"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input
                            type="text"
                            placeholder="Aktivitas..."
                            value={st.activity}
                            onChange={(e) =>
                              setCreateSteps((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, activity: e.target.value } : item
                                )
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                          <input
                            type="text"
                            placeholder="Penanggung jawab..."
                            value={st.responsible_role}
                            onChange={(e) =>
                              setCreateSteps((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, responsible_role: e.target.value } : item
                                )
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                          <input
                            type="text"
                            placeholder="Standar waktu (mis. 5 mnt)"
                            value={st.time_standard}
                            onChange={(e) =>
                              setCreateSteps((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, time_standard: e.target.value } : item
                                )
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                          <input
                            type="text"
                            placeholder="Deskripsi pelaksanaan..."
                            value={st.description}
                            onChange={(e) =>
                              setCreateSteps((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, description: e.target.value } : item
                                )
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 sm:col-span-2"
                          />
                          <input
                            type="text"
                            placeholder="Dokumen / output..."
                            value={st.output}
                            onChange={(e) =>
                              setCreateSteps((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, output: e.target.value } : item
                                )
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="rounded-lg bg-[#14532D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  {savingForm
                    ? 'Menyimpan...'
                    : editingSopId
                      ? 'Simpan Perubahan SOP'
                      : 'Simpan sebagai Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Workflow Action Modal */}
      {workflowModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleExecuteWorkflowModal(e)}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {workflowModal.mode === 'review_revision' && 'Kembalikan SOP untuk Revisi'}
              {workflowModal.mode === 'approve' && 'Setujui SOP (Approve)'}
              {workflowModal.mode === 'publish' && 'Terbitkan SOP Resmi (Publish)'}
              {workflowModal.mode === 'revise' && 'Buat Revisi Versi Baru SOP'}
              {workflowModal.mode === 'archive' && 'Arsipkan SOP'}
            </h3>
            <p className="mt-1 font-mono text-xs text-slate-500">
              {workflowModal.sop.document_number} · v{workflowModal.sop.version}
            </p>

            <div className="mt-4 space-y-3">
              {workflowModal.mode === 'publish' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Tanggal Berlaku
                    </label>
                    <input
                      type="date"
                      required
                      value={publishEffDate}
                      onChange={(e) => setPublishEffDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Review Berikutnya
                    </label>
                    <input
                      type="date"
                      value={publishRevDate}
                      onChange={(e) => setPublishRevDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              {workflowModal.mode === 'revise' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Jenis Kenaikan Versi
                    </label>
                    <select
                      value={reviseBumpMode}
                      onChange={(e) => setReviseBumpMode(e.target.value as 'minor' | 'major')}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      <option value="minor">Revisi Minor (mis. 1.0 → 1.1)</option>
                      <option value="major">Revisi Mayor (mis. 1.1 → 2.0)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Alasan Revisi
                    </label>
                    <input
                      type="text"
                      required
                      value={reviseReason}
                      onChange={(e) => setReviseReason(e.target.value)}
                      placeholder="Contoh: Penyesuaian alur pengamanan tahun ajaran baru"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </>
              )}

              {workflowModal.mode === 'archive' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Status Arsip</label>
                  <select
                    value={archiveTargetStatus}
                    onChange={(e) =>
                      setArchiveTargetStatus(e.target.value as 'Archived' | 'Obsolete')
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="Archived">Archived (Diarsipkan)</option>
                    <option value="Obsolete">Obsolete (Tidak Berlaku Lagi)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {workflowModal.mode === 'review_revision'
                    ? 'Catatan Revisi (Wajib) *'
                    : workflowModal.mode === 'revise'
                      ? 'Ringkasan Perubahan *'
                      : 'Catatan Persetujuan / Penerbitan'}
                </label>
                <textarea
                  rows={3}
                  required={workflowModal.mode === 'review_revision' || workflowModal.mode === 'revise'}
                  value={workflowNotes}
                  onChange={(e) => setWorkflowNotes(e.target.value)}
                  placeholder="Tuliskan catatan untuk riwayat persetujuan dokumen..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWorkflowModal(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={actingWorkflow}
                className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
              >
                {actingWorkflow ? 'Memproses...' : 'Konfirmasi'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={confirmSubmitSop !== null}
        title="Ajukan SOP untuk Review?"
        description={
          confirmSubmitSop
            ? `SOP "${confirmSubmitSop.title}" (${confirmSubmitSop.document_number}) akan diajukan ke Unit Head / GA Manager untuk diperiksa.`
            : ''
        }
        loading={actingWorkflow}
        onCancel={() => setConfirmSubmitSop(null)}
        onConfirm={() => void handleConfirmSubmit()}
      />
    </div>
  );
};

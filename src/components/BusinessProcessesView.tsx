import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  GitBranch,
  GripVertical,
  History,
  Plus,
  Printer,
  Save,
  Send,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import type {
  BusinessProcessRecord,
  JobDescriptionRecord,
  PositionRecord,
  ProcessFlowchartRecord,
  ProcessStakeholderRecord,
  ProcessStepRecord,
  SessionInfo,
  UnitRecord,
  UserRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { printStructuredDocument } from '../lib/printExport';
import { ConfirmModal } from './ConfirmModal';

interface BusinessProcessesViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  initialSelectedProcessId?: string | null;
  onOpenFlowchart: (processId: string) => void;
  onOpenJobDescription?: (jdId: string) => void;
  onCreateSopForProcess?: (processId: string) => void;
}

const PROCESS_CATEGORIES = [
  'Management Process',
  'Core Operational Process',
  'Supporting Process',
  'Monitoring & Evaluation Process',
];

const PROCESS_FREQUENCIES = [
  'Daily',
  'Weekly',
  'Monthly',
  'Quarterly',
  'Annually',
  'Incident Based',
  'As Required',
];

const EMPTY_BP_FORM = {
  process_code: '',
  process_name: '',
  unit_id: '',
  owner_user_id: '',
  position_id: '',
  jd_id: '',
  category: 'Core Operational Process',
  objective: '',
  scope: '',
  input: '',
  output: '',
  frequency: 'Daily',
  stakeholders: '',
  tools_resources: '',
  risk: '',
  performance_indicator: '',
  revision_note: '',
  duplicate_from_id: '',
};

interface StepDraft {
  step_id: string;
  node_type: string;
  label: string;
  description: string;
  role_responsible: string;
  input: string;
  output: string;
  tools: string;
  duration: string;
  decision: string;
  next_step_id: string;
  risk_control: string;
}

export const BusinessProcessesView: React.FC<BusinessProcessesViewProps> = ({
  session,
  onToast,
  initialSelectedProcessId,
  onOpenFlowchart,
  onOpenJobDescription,
  onCreateSopForProcess,
}) => {
  const [processes, setProcesses] = useState<BusinessProcessRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [jds, setJds] = useState<JobDescriptionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [unitFilter, setUnitFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Detail State
  const [detailData, setDetailData] = useState<{
    process: BusinessProcessRecord;
    unit: UnitRecord | null;
    owner: UserRecord | null;
    position: PositionRecord | null;
    jobDescription: JobDescriptionRecord | null;
    steps: ProcessStepRecord[];
    flowchart: ProcessFlowchartRecord | null;
    stakeholdersList: ProcessStakeholderRecord[];
    kpis: Record<string, string>[];
  } | null>(null);
  const [detailTab, setDetailTab] = useState<'overview' | 'steps' | 'history'>('overview');
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Editable steps draft + drag-and-drop index
  const [stepsDraft, setStepsDraft] = useState<StepDraft[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [savingSteps, setSavingSteps] = useState(false);

  // Add/Edit step inline modal
  const [stepModalOpen, setStepModalOpen] = useState(false);
  const [editingStepIdx, setEditingStepIdx] = useState<number | null>(null);
  const [stepForm, setStepForm] = useState<StepDraft>({
    step_id: '',
    node_type: 'ACTIVITY',
    label: '',
    description: '',
    role_responsible: '',
    input: '',
    output: '',
    tools: '',
    duration: '',
    decision: '',
    next_step_id: '',
    risk_control: '',
  });

  // BP Form Modal
  const [bpModalOpen, setBpModalOpen] = useState(false);
  const [editingBp, setEditingBp] = useState<BusinessProcessRecord | null>(null);
  const [bpForm, setBpForm] = useState(EMPTY_BP_FORM);
  const [savingBp, setSavingBp] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const callerRole = session.user?.role_code || 'STAFF';
  const canEdit = callerRole === 'SUPER_ADMIN' || callerRole === 'UNIT_HEAD';
  const canApprove = callerRole === 'SUPER_ADMIN' || callerRole === 'GA_MANAGER';

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const [bpRes, unitRes, userRes, posRes, jdRes] = await Promise.all([
        api.getBusinessProcesses(),
        api.getUnits(),
        api.getUsers(),
        api.getPositions(),
        api.getJobDescriptions(),
      ]);
      setProcesses(bpRes.businessProcesses);
      setUnits(unitRes.units.filter((u) => u.status !== 'Archived'));
      setUsers(userRes.users.filter((u) => u.status === 'Aktif'));
      setPositions(posRes.positions.filter((p) => p.status !== 'Archived'));
      setJds(jdRes.jobDescriptions);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat Business Process.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  const openDetail = useCallback(
    async (processId: string, tab: 'overview' | 'steps' | 'history' = 'overview') => {
      setLoadingDetail(true);
      setDetailTab(tab);
      try {
        const res = await api.getBusinessProcessDetail(processId);
        setDetailData(res);
        setStepsDraft(
          res.steps.map((s) => ({
            step_id: s.step_id,
            node_type: s.node_type || 'ACTIVITY',
            label: s.label,
            description: s.description,
            role_responsible: s.role_responsible,
            input: s.input,
            output: s.output,
            tools: s.tools,
            duration: s.duration,
            decision: s.decision,
            next_step_id: s.next_step_id,
            risk_control: s.risk_control,
          }))
        );
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal memuat detail proses.', 'error');
      } finally {
        setLoadingDetail(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (initialSelectedProcessId) {
      void openDetail(initialSelectedProcessId);
    }
  }, [initialSelectedProcessId, openDetail]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);
  const posMap = useMemo(() => new Map(positions.map((p) => [p.position_id, p])), [positions]);

  const filteredProcesses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return processes.filter((bp) => {
      if (unitFilter !== 'ALL' && bp.unit_id !== unitFilter) return false;
      if (categoryFilter !== 'ALL' && bp.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && bp.status !== statusFilter) return false;
      if (q) {
        return (
          bp.process_name.toLowerCase().includes(q) ||
          bp.process_code.toLowerCase().includes(q) ||
          bp.process_id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [processes, unitFilter, categoryFilter, statusFilter, searchQuery]);

  const openCreateModal = (duplicateFrom?: BusinessProcessRecord) => {
    const defaultUnitId =
      duplicateFrom?.unit_id ||
      (callerRole === 'UNIT_HEAD' ? session.user?.unit_id || '' : units[0]?.unit_id || '');
    setEditingBp(null);
    if (duplicateFrom) {
      setBpForm({
        process_code: `${duplicateFrom.process_code}-COPY`,
        process_name: `${duplicateFrom.process_name} (Salinan)`,
        unit_id: callerRole === 'UNIT_HEAD' ? session.user?.unit_id || defaultUnitId : duplicateFrom.unit_id,
        owner_user_id: duplicateFrom.owner_user_id || session.user?.user_id || '',
        position_id: duplicateFrom.position_id,
        jd_id: duplicateFrom.jd_id,
        category: duplicateFrom.category || 'Core Operational Process',
        objective: duplicateFrom.objective,
        scope: duplicateFrom.scope,
        input: duplicateFrom.input,
        output: duplicateFrom.output,
        frequency: duplicateFrom.frequency || 'Daily',
        stakeholders: duplicateFrom.stakeholders,
        tools_resources: duplicateFrom.tools_resources,
        risk: duplicateFrom.risk,
        performance_indicator: duplicateFrom.performance_indicator,
        revision_note: '',
        duplicate_from_id: duplicateFrom.process_id,
      });
    } else {
      setBpForm({
        ...EMPTY_BP_FORM,
        unit_id: defaultUnitId,
        owner_user_id: session.user?.user_id || '',
      });
    }
    setBpModalOpen(true);
  };

  const openEditModal = (bp: BusinessProcessRecord) => {
    setEditingBp(bp);
    setBpForm({
      process_code: bp.process_code,
      process_name: bp.process_name,
      unit_id: bp.unit_id,
      owner_user_id: bp.owner_user_id,
      position_id: bp.position_id,
      jd_id: bp.jd_id,
      category: bp.category || 'Core Operational Process',
      objective: bp.objective,
      scope: bp.scope,
      input: bp.input,
      output: bp.output,
      frequency: bp.frequency || 'Daily',
      stakeholders: bp.stakeholders,
      tools_resources: bp.tools_resources,
      risk: bp.risk,
      performance_indicator: bp.performance_indicator,
      revision_note: '',
      duplicate_from_id: '',
    });
    setBpModalOpen(true);
  };

  const handleSaveBp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBp(true);
    try {
      if (editingBp) {
        await api.updateBusinessProcess(editingBp.process_id, bpForm);
        onToast(`Business Process ${bpForm.process_name} berhasil diperbarui.`);
        if (detailData?.process.process_id === editingBp.process_id) {
          await openDetail(editingBp.process_id, detailTab);
        }
      } else {
        const res = await api.createBusinessProcess(bpForm);
        onToast(`Business Process ${res.businessProcess.process_code} berhasil dibuat.`);
      }
      setBpModalOpen(false);
      await loadList();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan Business Process.', 'error');
    } finally {
      setSavingBp(false);
    }
  };

  const handleSubmitBp = (bp: BusinessProcessRecord) => {
    setConfirmState({
      open: true,
      title: `Ajukan Review ${bp.process_code}?`,
      message: `Proses "${bp.process_name}" akan diajukan ke GA Manager untuk direview dan disetujui.`,
      onConfirm: async () => {
        await api.submitBusinessProcess(bp.process_id);
        onToast(`${bp.process_code} diajukan untuk review GA Manager.`);
        await loadList();
        if (detailData?.process.process_id === bp.process_id) {
          await openDetail(bp.process_id, detailTab);
        }
      },
    });
  };

  const handleApproveBp = (bp: BusinessProcessRecord) => {
    setConfirmState({
      open: true,
      title: `Aktifkan & Setujui ${bp.process_code}?`,
      message: `Proses "${bp.process_name}" akan ditetapkan berstatus Active sebagai acuan SOP resmi.`,
      onConfirm: async () => {
        await api.approveBusinessProcess(bp.process_id, 'Active', 'Disetujui & diaktifkan');
        onToast(`${bp.process_code} resmi disetujui dan berstatus Active.`);
        await loadList();
        if (detailData?.process.process_id === bp.process_id) {
          await openDetail(bp.process_id, detailTab);
        }
      },
    });
  };

  const handleArchiveBp = (bp: BusinessProcessRecord) => {
    const isDraft = bp.status === 'Draft';
    setConfirmState({
      open: true,
      title: isDraft ? `Hapus Draft ${bp.process_code}?` : `Arsipkan ${bp.process_code}?`,
      message: isDraft
        ? `Draft "${bp.process_name}" akan dihapus dari daftar aktif.`
        : `Proses "${bp.process_name}" akan diarsipkan dan tidak tampil sebagai proses aktif.`,
      onConfirm: async () => {
        await api.archiveBusinessProcess(bp.process_id, 'Archived');
        onToast(`${bp.process_code} berhasil diarsipkan.`);
        if (detailData?.process.process_id === bp.process_id) {
          setDetailData(null);
        }
        await loadList();
      },
    });
  };

  // Drag & Drop Steps Handlers
  const moveStep = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= stepsDraft.length || fromIdx === toIdx) return;
    setStepsDraft((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
  };

  const openAddStep = () => {
    setEditingStepIdx(null);
    setStepForm({
      step_id: '',
      node_type: stepsDraft.length === 0 ? 'START' : 'ACTIVITY',
      label: '',
      description: '',
      role_responsible:
        detailData?.position?.position_name || detailData?.owner?.full_name || 'Staff Unit',
      input: '',
      output: '',
      tools: '',
      duration: '5 menit',
      decision: '',
      next_step_id: '',
      risk_control: '',
    });
    setStepModalOpen(true);
  };

  const openEditStep = (idx: number) => {
    setEditingStepIdx(idx);
    setStepForm(stepsDraft[idx]);
    setStepModalOpen(true);
  };

  const handleConfirmStepForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingStepIdx !== null) {
      setStepsDraft((prev) => prev.map((st, idx) => (idx === editingStepIdx ? stepForm : st)));
    } else {
      setStepsDraft((prev) => [...prev, stepForm]);
    }
    setStepModalOpen(false);
  };

  const handleDeleteStep = (idx: number) => {
    setStepsDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveStepsToSheets = async () => {
    if (!detailData) return;
    setSavingSteps(true);
    try {
      const res = await api.saveProcessSteps(detailData.process.process_id, stepsDraft);
      setStepsDraft(
        res.steps.map((s) => ({
          step_id: s.step_id,
          node_type: s.node_type || 'ACTIVITY',
          label: s.label,
          description: s.description,
          role_responsible: s.role_responsible,
          input: s.input,
          output: s.output,
          tools: s.tools,
          duration: s.duration,
          decision: s.decision,
          next_step_id: s.next_step_id,
          risk_control: s.risk_control,
        }))
      );
      setDetailData((prev) => (prev ? { ...prev, steps: res.steps } : null));
      onToast(`${res.steps.length} langkah proses tersimpan ke Google Sheets.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan langkah proses.', 'error');
    } finally {
      setSavingSteps(false);
    }
  };

  const handlePrintBp = (
    bp: BusinessProcessRecord,
    stepsList: ProcessStepRecord[] = []
  ) => {
    const unitName = unitMap.get(bp.unit_id)?.unit_name || bp.unit_id;
    const ownerName = userMap.get(bp.owner_user_id)?.full_name || bp.owner_user_id;
    const posName = posMap.get(bp.position_id)?.position_name || bp.position_id || '-';

    printStructuredDocument({
      docType: 'Business Process',
      docCode: bp.process_code,
      title: bp.process_name,
      subtitle: `${bp.category} · Unit ${unitName}`,
      meta: [
        { label: 'Process ID', value: bp.process_id },
        { label: 'Process Owner', value: ownerName },
        { label: 'Jabatan Terkait', value: posName },
        { label: 'Frekuensi', value: bp.frequency },
        { label: 'Versi / Status', value: `v${bp.version || '1.0'} · ${bp.status}` },
        { label: 'Disetujui Oleh', value: bp.approved_by || 'Menunggu persetujuan' },
      ],
      sections: [
        {
          title: 'Definisi, Ruang Lingkup & Input/Output',
          fields: [
            { label: 'Tujuan Proses', value: bp.objective },
            { label: 'Ruang Lingkup', value: bp.scope },
            { label: 'Input Proses', value: bp.input },
            { label: 'Output Proses', value: bp.output },
            { label: 'Pihak Terkait (Stakeholders)', value: bp.stakeholders },
            { label: 'Tools & Sumber Daya', value: bp.tools_resources },
          ],
        },
        {
          title: 'Risiko & Indikator Kinerja (KPI)',
          fields: [
            { label: 'Identifikasi Risiko', value: bp.risk },
            { label: 'Indikator Kinerja (KPI Terencana)', value: bp.performance_indicator },
          ],
        },
        {
          title: 'Urutan Langkah Proses (Process Steps)',
          table: {
            headers: ['No', 'Tipe', 'Aktivitas', 'Penanggung Jawab', 'Output / Kontrol Risiko'],
            rows:
              stepsList.length > 0
                ? stepsList.map((s, idx) => [
                    String(idx + 1),
                    s.node_type,
                    s.label + (s.description ? `\n${s.description}` : ''),
                    s.role_responsible,
                    [s.output, s.risk_control].filter(Boolean).join(' · ') || '-',
                  ])
                : [['-', '-', 'Belum ada langkah proses tercatat', '-', '-']],
          },
        },
      ],
    });
  };

  const parsedHistory = useMemo(() => {
    if (!detailData?.process.history_json) return [];
    try {
      const p = JSON.parse(detailData.process.history_json);
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }, [detailData]);

  const unitScopedPositions = useMemo(
    () => positions.filter((p) => !bpForm.unit_id || p.unit_id === bpForm.unit_id),
    [positions, bpForm.unit_id]
  );

  const unitScopedJds = useMemo(
    () => jds.filter((j) => !bpForm.unit_id || j.unit_id === bpForm.unit_id),
    [jds, bpForm.unit_id]
  );

  const canEditDetailProcess =
    detailData &&
    (callerRole === 'SUPER_ADMIN' ||
      (callerRole === 'UNIT_HEAD' && detailData.process.unit_id === session.user?.unit_id));

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Business Process Management</h2>
            <p className="mt-1 text-xs text-slate-500">
              Pemetaan proses kerja per unit lengkap dengan Job Description, langkah terstruktur
              drag-and-drop, kontrol risiko, KPI, dan akses ke Process Flowchart.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Buat Business Process</span>
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode atau nama proses..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#14532D] focus:outline-none"
          />
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="ALL">Semua Unit</option>
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.unit_name}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="ALL">Semua Kategori</option>
            {PROCESS_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="ALL">Semua Status</option>
            <option value="Draft">Draft</option>
            <option value="Submitted">Submitted</option>
            <option value="Under Review">Under Review</option>
            <option value="Approved">Approved</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Business Process List */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : filteredProcesses.length === 0 ? (
          <div className="py-10 text-center">
            <GitBranch className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">
              Belum ada Business Process sesuai filter
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Kode</th>
                  <th className="py-2.5 pr-4">Nama Business Process</th>
                  <th className="py-2.5 pr-4">Unit &amp; Owner</th>
                  <th className="py-2.5 pr-4">Kategori &amp; Frekuensi</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProcesses.map((bp) => {
                  const canEditRow =
                    callerRole === 'SUPER_ADMIN' ||
                    (callerRole === 'UNIT_HEAD' && bp.unit_id === session.user?.unit_id);

                  return (
                    <tr key={bp.process_id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#14532D]">
                        {bp.process_code}
                        <p className="text-[11px] font-normal text-slate-400">
                          {bp.process_id} · v{bp.version || '1.0'}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() => void openDetail(bp.process_id)}
                          className="font-semibold text-slate-900 hover:text-[#14532D] hover:underline text-left"
                        >
                          {bp.process_name}
                        </button>
                        <p className="text-xs text-slate-500 line-clamp-1">{bp.objective}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <p className="font-medium text-slate-800">
                          {unitMap.get(bp.unit_id)?.unit_name || bp.unit_id}
                        </p>
                        <p className="text-slate-500">
                          {userMap.get(bp.owner_user_id)?.full_name || bp.owner_user_id}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        <p>{bp.category}</p>
                        <p className="text-slate-400">{bp.frequency}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs font-semibold">
                        <span
                          className={
                            bp.status === 'Active' || bp.status === 'Approved'
                              ? 'text-[#14532D]'
                              : bp.status === 'Submitted' || bp.status === 'Under Review'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }
                        >
                          {bp.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2.5 text-xs">
                          <button
                            type="button"
                            onClick={() => void openDetail(bp.process_id)}
                            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#14532D]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Detail</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenFlowchart(bp.process_id)}
                            className="inline-flex items-center gap-1 font-semibold text-[#14532D] hover:underline"
                          >
                            <Workflow className="h-3.5 w-3.5" />
                            <span>Flowchart</span>
                          </button>
                          {canEditRow && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(bp)}
                                className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-900"
                                title="Edit Business Process"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openCreateModal(bp)}
                                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                                title="Duplikasi Proses"
                              >
                                <Copy className="h-3.5 w-3.5" />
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

      {/* DETAIL MODAL */}
      {(detailData || loadingDetail) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl">
            {loadingDetail && !detailData ? (
              <div className="p-10 text-center text-sm text-slate-600">
                Memuat detail Business Process &amp; langkah kerja...
              </div>
            ) : (
              detailData && (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#14532D]">
                        {detailData.process.process_code} · {detailData.process.process_id} · v
                        {detailData.process.version || '1.0'} · {detailData.process.status}
                      </p>
                      <h3 className="mt-1 text-lg font-bold text-slate-900">
                        {detailData.process.process_name}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {onCreateSopForProcess && (
                        <button
                          type="button"
                          onClick={() => {
                            const pid = detailData.process.process_id;
                            setDetailData(null);
                            onCreateSopForProcess(pid);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-emerald-100"
                        >
                          <FileCheck2 className="h-3.5 w-3.5" />
                          <span>Buat SOP</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenFlowchart(detailData.process.process_id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#14532D] px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-emerald-50"
                      >
                        <Workflow className="h-3.5 w-3.5" />
                        <span>Buka Flowchart</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintBp(detailData.process, detailData.steps)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>
                      {canEditDetailProcess && detailData.process.status === 'Draft' && (
                        <button
                          type="button"
                          onClick={() => handleSubmitBp(detailData.process)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Ajukan Review</span>
                        </button>
                      )}
                      {canApprove &&
                        (detailData.process.status === 'Submitted' ||
                          detailData.process.status === 'Under Review') && (
                          <button
                            type="button"
                            onClick={() => handleApproveBp(detailData.process)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Setujui &amp; Aktifkan</span>
                          </button>
                        )}
                      {(canApprove ||
                        (canEditDetailProcess && detailData.process.status === 'Draft')) && (
                        <button
                          type="button"
                          onClick={() => handleArchiveBp(detailData.process)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>{detailData.process.status === 'Draft' ? 'Hapus Draft' : 'Arsipkan'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailData(null)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                        aria-label="Tutup detail Business Process"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                  </div>

                  {/* Detail Tabs */}
                  <div className="flex gap-2 border-b border-slate-200 bg-[#F4F6F5] px-6 py-2.5">
                    {[
                      { id: 'overview' as const, label: 'Ringkasan & Relasi Terintegrasi' },
                      {
                        id: 'steps' as const,
                        label: `Langkah Proses (${stepsDraft.length})`,
                      },
                      { id: 'history' as const, label: 'Riwayat Versi' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDetailTab(t.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          detailTab === t.id
                            ? 'bg-[#14532D] text-white'
                            : 'text-slate-700 hover:bg-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 overflow-y-auto p-6">
                    {detailTab === 'overview' && (
                      <div className="space-y-5 text-xs">
                        {/* Cross-module Integration Strip */}
                        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-[#F4F6F5] p-4 sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">Unit Kerja</p>
                            <p className="mt-0.5 font-bold text-slate-900">
                              {detailData.unit?.unit_name || detailData.process.unit_id}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">Process Owner</p>
                            <p className="mt-0.5 font-bold text-slate-900">
                              {detailData.owner?.full_name || detailData.process.owner_user_id}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">Jabatan Terkait</p>
                            <p className="mt-0.5 font-bold text-slate-900">
                              {detailData.position?.position_name || '-'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">Job Description</p>
                            {detailData.jobDescription ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const jdId = detailData.jobDescription!.jd_id;
                                  setDetailData(null);
                                  onOpenJobDescription?.(jdId);
                                }}
                                className="mt-0.5 inline-flex items-center gap-1 font-bold text-[#14532D] hover:underline text-left"
                              >
                                <FileText className="h-3.5 w-3.5 shrink-0" />
                                <span>{detailData.jobDescription.title}</span>
                              </button>
                            ) : (
                              <p className="mt-0.5 text-slate-500">Belum ditautkan</p>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                            <h4 className="font-bold uppercase tracking-wide text-[#14532D]">
                              Ruang Lingkup &amp; Alur I/O
                            </h4>
                            <div>
                              <p className="font-semibold text-slate-700">Tujuan Proses</p>
                              <p className="text-slate-600">{detailData.process.objective || '-'}</p>
                            </div>
                            <div>
                              <p className="font-semibold text-slate-700">Ruang Lingkup</p>
                              <p className="text-slate-600">{detailData.process.scope || '-'}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-3 pt-1">
                              <div>
                                <p className="font-semibold text-slate-700">Input</p>
                                <p className="text-slate-600">{detailData.process.input || '-'}</p>
                              </div>
                              <div>
                                <p className="font-semibold text-slate-700">Output</p>
                                <p className="text-slate-600">{detailData.process.output || '-'}</p>
                              </div>
                            </div>
                          </div>

                          <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                            <h4 className="font-bold uppercase tracking-wide text-[#14532D]">
                              Kontrol, Risiko &amp; KPI Terencana
                            </h4>
                            <div>
                              <p className="font-semibold text-slate-700">Stakeholders &amp; Tools</p>
                              <p className="text-slate-600">
                                {detailData.process.stakeholders || '-'} ·{' '}
                                {detailData.process.tools_resources || '-'}
                              </p>
                            </div>
                            <div>
                              <p className="font-semibold text-slate-700">Risiko Operasional</p>
                              <p className="text-slate-600">{detailData.process.risk || '-'}</p>
                            </div>
                            <div>
                              <p className="font-semibold text-slate-700">KPI Terencana</p>
                              <p className="font-semibold text-[#14532D]">
                                {detailData.process.performance_indicator || '-'}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 p-4">
                          <div className="flex items-center justify-between">
                            <h4 className="font-bold uppercase tracking-wide text-[#14532D]">
                              Ringkasan Process Steps &amp; Flowchart
                            </h4>
                            <button
                              type="button"
                              onClick={() => setDetailTab('steps')}
                              className="font-semibold text-[#14532D] hover:underline"
                            >
                              Kelola Langkah Proses ({stepsDraft.length}) →
                            </button>
                          </div>
                          {stepsDraft.length === 0 ? (
                            <p className="mt-2 text-slate-500">
                              Belum ada langkah proses yang ditambahkan.
                            </p>
                          ) : (
                            <ol className="mt-3 space-y-1.5">
                              {stepsDraft.map((s, idx) => (
                                <li
                                  key={s.step_id || idx}
                                  className="flex items-center justify-between rounded-lg bg-[#F4F6F5] px-3 py-2"
                                >
                                  <span>
                                    <span className="font-mono font-bold text-[#14532D]">
                                      {idx + 1}.
                                    </span>{' '}
                                    <span className="font-semibold text-slate-900">{s.label}</span>{' '}
                                    <span className="text-slate-500">({s.node_type})</span>
                                  </span>
                                  <span className="text-slate-600">{s.role_responsible}</span>
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      </div>
                    )}

                    {/* TAB 2: DRAG & DROP PROCESS STEPS EDITOR */}
                    {detailTab === 'steps' && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">
                              Urutan Langkah Proses (Drag-and-Drop)
                            </h4>
                            <p className="text-xs text-slate-500">
                              Seret baris atau gunakan tombol panah untuk mengatur urutan, lalu simpan ke Google Sheets.
                            </p>
                          </div>
                          {canEditDetailProcess && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={openAddStep}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Tambah Langkah</span>
                              </button>
                              <button
                                type="button"
                                disabled={savingSteps}
                                onClick={() => void handleSaveStepsToSheets()}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                              >
                                <Save className="h-3.5 w-3.5" />
                                <span>{savingSteps ? 'Menyimpan...' : 'Simpan Urutan Langkah'}</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {stepsDraft.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                            Belum ada langkah proses. Klik &ldquo;Tambah Langkah&rdquo; untuk memulai.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {stepsDraft.map((st, idx) => (
                              <div
                                key={`${st.step_id || 'new'}-${idx}`}
                                draggable={Boolean(canEditDetailProcess)}
                                onDragStart={() => setDragIndex(idx)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={() => {
                                  if (dragIndex !== null) {
                                    moveStep(dragIndex, idx);
                                    setDragIndex(null);
                                  }
                                }}
                                className={`flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 transition-colors ${
                                  dragIndex === idx ? 'border-[#14532D] bg-emerald-50/40' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-start gap-3 min-w-0">
                                  {canEditDetailProcess && (
                                    <GripVertical className="mt-1 h-4 w-4 shrink-0 cursor-grab text-slate-400" />
                                  )}
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className="font-mono font-bold text-[#14532D]">
                                        Langkah {idx + 1}
                                      </span>
                                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                                        · {st.node_type}
                                      </span>
                                      {st.duration && (
                                        <span className="text-[11px] text-slate-500">
                                          · {st.duration}
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                                      {st.label}
                                    </p>
                                    {st.description && (
                                      <p className="mt-0.5 text-xs text-slate-600">{st.description}</p>
                                    )}
                                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                                      <span>PIC: {st.role_responsible || '-'}</span>
                                      {st.output && <span>Output: {st.output}</span>}
                                      {st.decision && <span>Keputusan: {st.decision}</span>}
                                      {st.risk_control && <span>Kontrol: {st.risk_control}</span>}
                                    </div>
                                  </div>
                                </div>

                                {canEditDetailProcess && (
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => moveStep(idx, idx - 1)}
                                      className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                                      title="Geser ke atas"
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === stepsDraft.length - 1}
                                      onClick={() => moveStep(idx, idx + 1)}
                                      className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                                      title="Geser ke bawah"
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditStep(idx)}
                                      className="rounded p-1 text-slate-600 hover:bg-slate-100"
                                      title="Edit langkah"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteStep(idx)}
                                      className="rounded p-1 text-red-600 hover:bg-red-50"
                                      title="Hapus langkah"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* TAB 3: HISTORY */}
                    {detailTab === 'history' && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <History className="h-4 w-4 text-[#14532D]" />
                          <span>Riwayat Perubahan Business Process</span>
                        </div>
                        {parsedHistory.length === 0 ? (
                          <p className="text-xs text-slate-500">Belum ada histori tercatat.</p>
                        ) : (
                          parsedHistory.map((h: Record<string, string>, i: number) => (
                            <div
                              key={i}
                              className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3 text-xs"
                            >
                              <div className="flex justify-between font-semibold text-slate-900">
                                <span>
                                  v{h.version} · {h.action}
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
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* CREATE / EDIT BP MODAL */}
      {bpModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingBp
                  ? `Edit Business Process · ${editingBp.process_code}`
                  : bpForm.duplicate_from_id
                  ? `Duplikasi Business Process (${bpForm.duplicate_from_id})`
                  : 'Buat Business Process Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setBpModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBp} className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-semibold text-slate-700">Kode Proses</label>
                  <input
                    type="text"
                    required
                    value={bpForm.process_code}
                    onChange={(e) =>
                      setBpForm({ ...bpForm, process_code: e.target.value.toUpperCase() })
                    }
                    placeholder="BP-SEC-02"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700">Nama Business Process</label>
                  <input
                    type="text"
                    required
                    value={bpForm.process_name}
                    onChange={(e) => setBpForm({ ...bpForm, process_name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-semibold text-slate-700">Unit Kerja</label>
                  <select
                    required
                    disabled={callerRole !== 'SUPER_ADMIN'}
                    value={bpForm.unit_id}
                    onChange={(e) =>
                      setBpForm({
                        ...bpForm,
                        unit_id: e.target.value,
                        position_id: '',
                        jd_id: '',
                      })
                    }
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
                  <label className="block font-semibold text-slate-700">Process Owner</label>
                  <select
                    value={bpForm.owner_user_id}
                    onChange={(e) => setBpForm({ ...bpForm, owner_user_id: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Pilih Owner</option>
                    {users.map((u) => (
                      <option key={u.user_id} value={u.user_id}>
                        {u.full_name} ({u.role_code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Kategori Proses</label>
                  <select
                    value={bpForm.category}
                    onChange={(e) => setBpForm({ ...bpForm, category: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {PROCESS_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-semibold text-slate-700">Jabatan Terkait</label>
                  <select
                    value={bpForm.position_id}
                    onChange={(e) => setBpForm({ ...bpForm, position_id: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Opsional</option>
                    {unitScopedPositions.map((p) => (
                      <option key={p.position_id} value={p.position_id}>
                        {p.position_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Job Description</label>
                  <select
                    value={bpForm.jd_id}
                    onChange={(e) => setBpForm({ ...bpForm, jd_id: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Opsional</option>
                    {unitScopedJds.map((j) => (
                      <option key={j.jd_id} value={j.jd_id}>
                        {j.jd_id} · {j.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Frekuensi</label>
                  <select
                    value={bpForm.frequency}
                    onChange={(e) => setBpForm({ ...bpForm, frequency: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {PROCESS_FREQUENCIES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">Tujuan Proses</label>
                  <textarea
                    rows={2}
                    value={bpForm.objective}
                    onChange={(e) => setBpForm({ ...bpForm, objective: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Ruang Lingkup</label>
                  <textarea
                    rows={2}
                    value={bpForm.scope}
                    onChange={(e) => setBpForm({ ...bpForm, scope: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Input Proses</label>
                  <input
                    type="text"
                    value={bpForm.input}
                    onChange={(e) => setBpForm({ ...bpForm, input: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Output Proses</label>
                  <input
                    type="text"
                    value={bpForm.output}
                    onChange={(e) => setBpForm({ ...bpForm, output: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Pihak Terkait (Stakeholders)</label>
                  <input
                    type="text"
                    value={bpForm.stakeholders}
                    onChange={(e) => setBpForm({ ...bpForm, stakeholders: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Tools &amp; Sumber Daya</label>
                  <input
                    type="text"
                    value={bpForm.tools_resources}
                    onChange={(e) => setBpForm({ ...bpForm, tools_resources: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Risiko Proses</label>
                  <input
                    type="text"
                    value={bpForm.risk}
                    onChange={(e) => setBpForm({ ...bpForm, risk: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">KPI Terencana</label>
                  <input
                    type="text"
                    value={bpForm.performance_indicator}
                    onChange={(e) =>
                      setBpForm({ ...bpForm, performance_indicator: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {editingBp && (
                <div>
                  <label className="block font-semibold text-slate-700">Catatan Revisi</label>
                  <input
                    type="text"
                    value={bpForm.revision_note}
                    onChange={(e) => setBpForm({ ...bpForm, revision_note: e.target.value })}
                    placeholder="Ringkasan perubahan..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setBpModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingBp}
                  className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  {savingBp ? 'Menyimpan...' : 'Simpan Business Process'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT STEP MODAL */}
      {stepModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingStepIdx !== null ? 'Edit Langkah Proses' : 'Tambah Langkah Proses'}
              </h3>
              <button
                type="button"
                onClick={() => setStepModalOpen(false)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmStepForm} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">Tipe Langkah</label>
                  <select
                    value={stepForm.node_type}
                    onChange={(e) => setStepForm({ ...stepForm, node_type: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="START">Start</option>
                    <option value="ACTIVITY">Activity / Process</option>
                    <option value="DECISION">Decision Point</option>
                    <option value="INPUT_OUTPUT">Input / Output</option>
                    <option value="DOCUMENT">Document</option>
                    <option value="END">End</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Estimasi Durasi</label>
                  <input
                    type="text"
                    value={stepForm.duration}
                    onChange={(e) => setStepForm({ ...stepForm, duration: e.target.value })}
                    placeholder="5 menit"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700">Nama Aktivitas / Langkah</label>
                <input
                  type="text"
                  required
                  value={stepForm.label}
                  onChange={(e) => setStepForm({ ...stepForm, label: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700">Deskripsi Detail</label>
                <textarea
                  rows={2}
                  value={stepForm.description}
                  onChange={(e) => setStepForm({ ...stepForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">Penanggung Jawab (PIC)</label>
                  <input
                    type="text"
                    value={stepForm.role_responsible}
                    onChange={(e) =>
                      setStepForm({ ...stepForm, role_responsible: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Output Langkah</label>
                  <input
                    type="text"
                    value={stepForm.output}
                    onChange={(e) => setStepForm({ ...stepForm, output: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              {stepForm.node_type === 'DECISION' && (
                <div>
                  <label className="block font-semibold text-slate-700">Kondisi Keputusan (Ya / Tidak)</label>
                  <input
                    type="text"
                    value={stepForm.decision}
                    onChange={(e) => setStepForm({ ...stepForm, decision: e.target.value })}
                    placeholder="Ya -> Lanjut; Tidak -> Eskalasi"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700">Kontrol Risiko</label>
                <input
                  type="text"
                  value={stepForm.risk_control}
                  onChange={(e) => setStepForm({ ...stepForm, risk_control: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStepModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#14532D] px-3.5 py-2 font-semibold text-white"
                >
                  Terapkan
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
        confirmLabel="Ya, Lanjutkan"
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

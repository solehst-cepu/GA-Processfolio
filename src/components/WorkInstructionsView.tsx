import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Eye,
  FilePlus2,
  ImagePlus,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  MAX_UPLOAD_SIZE_BYTES,
  SOP_STATUSES,
  type BusinessProcessRecord,
  type DocumentApprovalRecord,
  type DocumentRevisionRecord,
  type PositionRecord,
  type SessionInfo,
  type SopDocumentRecord,
  type UnitRecord,
  type WorkInstructionRecord,
  type WorkInstructionStepRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { printStructuredDocument } from '../lib/printExport';
import { ConfirmModal } from './ConfirmModal';

interface WorkInstructionsViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  initialSelectedWiId?: string | null;
  initialCreateForSopId?: string | null;
  onOpenSop?: (sopId: string) => void;
}

interface WiStepDraft {
  step_id: string;
  title: string;
  instruction: string;
  warning_note: string;
  standard_time: string;
  expected_output: string;
  image_drive_file_id: string;
  image_drive_url: string;
  image_base64?: string;
  image_file_name?: string;
  image_mime_type?: string;
  localPreviewUrl?: string;
}

const EMPTY_WI_STEP = (): WiStepDraft => ({
  step_id: '',
  title: '',
  instruction: '',
  warning_note: '',
  standard_time: '',
  expected_output: '',
  image_drive_file_id: '',
  image_drive_url: '',
});

const EMPTY_WI_FORM = {
  ik_number: '',
  title: '',
  unit_id: '',
  sop_id: '',
  process_id: '',
  position_id: '',
  responsible_role: '',
  purpose: '',
  scope: '',
  tools_materials: '',
  safety_warnings: '',
  expected_result: '',
  reference: '',
  effective_date: '',
  review_date: '',
};

const StepDriveImage: React.FC<{
  stepId: string;
  hasDriveImage: boolean;
  localPreviewUrl?: string;
  alt: string;
}> = ({ stepId, hasDriveImage, localPreviewUrl, alt }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (localPreviewUrl || !hasDriveImage || !stepId) {
      setBlobUrl(null);
      return;
    }
    let active = true;
    let createdUrl: string | null = null;
    api
      .fetchWorkInstructionStepImageBlob(stepId)
      .then(({ blob }) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [stepId, hasDriveImage, localPreviewUrl]);

  const src = localPreviewUrl || blobUrl;
  if (!src) return null;

  return (
    <img
      src={src}
      alt={alt}
      className="mt-2 max-h-44 rounded-lg border border-slate-200 bg-white object-contain"
    />
  );
};

function getStatusClass(status: string): string {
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

function readFileAsBase64(file: File): Promise<{ base64: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve({ base64, previewUrl: result });
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export const WorkInstructionsView: React.FC<WorkInstructionsViewProps> = ({
  session,
  onToast,
  initialSelectedWiId,
  initialCreateForSopId,
  onOpenSop,
}) => {
  const [items, setItems] = useState<WorkInstructionRecord[]>([]);
  const [stepCounts, setStepCounts] = useState<Record<string, number>>({});
  const [sops, setSops] = useState<SopDocumentRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [processes, setProcesses] = useState<BusinessProcessRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sopFilter, setSopFilter] = useState('ALL');

  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<{
    workInstruction: WorkInstructionRecord;
    steps: WorkInstructionStepRecord[];
    sop: SopDocumentRecord | null;
    process: BusinessProcessRecord | null;
    unit: UnitRecord | null;
    position: PositionRecord | null;
    revisions: DocumentRevisionRecord[];
    approvals: DocumentApprovalRecord[];
  } | null>(null);

  const [stepDrafts, setStepDrafts] = useState<WiStepDraft[]>([EMPTY_WI_STEP()]);
  const [savingSteps, setSavingSteps] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingWiId, setEditingWiId] = useState<string | null>(null);
  const [wiForm, setWiForm] = useState(EMPTY_WI_FORM);
  const [savingForm, setSavingForm] = useState(false);

  const [confirmSubmitWi, setConfirmSubmitWi] = useState<WorkInstructionRecord | null>(null);
  const [workflowModal, setWorkflowModal] = useState<{
    mode: 'review_revision' | 'approve' | 'publish' | 'revise' | 'archive';
    wi: WorkInstructionRecord;
  } | null>(null);
  const [workflowNotes, setWorkflowNotes] = useState('');
  const [acting, setActing] = useState(false);

  const role = session.user?.role_code || 'STAFF';
  const isCrossUnit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';
  const canApprovePublish = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [wiRes, sopRes, orgRes] = await Promise.all([
        api.getWorkInstructions(),
        api.getSops(),
        api.getOrganizationStructure(),
      ]);
      setItems(wiRes.workInstructions);
      setStepCounts(wiRes.stepCounts);
      setSops(sopRes.sops);
      setUnits(orgRes.units.filter((u) => u.status !== 'Archived'));
      setProcesses(orgRes.businessProcesses.filter((p) => p.status !== 'Archived'));
      setPositions(orgRes.positions.filter((p) => p.status !== 'Archived'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat Instruksi Kerja.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openDetail = useCallback(
    async (wiId: string) => {
      setDetailLoading(true);
      try {
        const res = await api.getWorkInstructionDetail(wiId);
        setDetailData(res);
        setStepDrafts(
          res.steps.length > 0
            ? res.steps.map((s) => ({
                step_id: s.step_id,
                title: s.title,
                instruction: s.instruction,
                warning_note: s.warning_note,
                standard_time: s.standard_time,
                expected_output: s.expected_output,
                image_drive_file_id: s.image_drive_file_id,
                image_drive_url: s.image_drive_url,
              }))
            : [EMPTY_WI_STEP()]
        );
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal memuat detail Instruksi Kerja.', 'error');
      } finally {
        setDetailLoading(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    if (initialSelectedWiId) {
      void openDetail(initialSelectedWiId);
    }
  }, [initialSelectedWiId, openDetail]);

  const handledCreateForSopRef = useRef<string | null>(null);

  useEffect(() => {
    if (!initialCreateForSopId) {
      handledCreateForSopRef.current = null;
      return;
    }
    if (handledCreateForSopRef.current !== initialCreateForSopId && sops.length > 0) {
      const parentSop = sops.find((s) => s.sop_id === initialCreateForSopId);
      if (parentSop) {
        handledCreateForSopRef.current = initialCreateForSopId;
        setEditingWiId(null);
        setWiForm({
          ...EMPTY_WI_FORM,
          unit_id: parentSop.unit_id,
          sop_id: parentSop.sop_id,
          process_id: parentSop.process_id,
          position_id: parentSop.position_id,
          reference: parentSop.document_number,
          title: `IK ${parentSop.title}`,
        });
        setFormOpen(true);
      }
    }
  }, [initialCreateForSopId, sops]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const sopMap = useMemo(() => new Map(sops.map((s) => [s.sop_id, s])), [sops]);
  const positionMap = useMemo(() => new Map(positions.map((p) => [p.position_id, p])), [positions]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((w) => {
      if (unitFilter !== 'ALL' && w.unit_id !== unitFilter) return false;
      if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
      if (sopFilter !== 'ALL' && w.sop_id !== sopFilter) return false;
      if (q) {
        const hay = `${w.ik_number} ${w.wi_id} ${w.title} ${w.responsible_role}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, unitFilter, statusFilter, sopFilter, searchQuery]);

  const canEditWi = (wi: WorkInstructionRecord): boolean => {
    if (['Published', 'Archived', 'Obsolete'].includes(wi.status)) return false;
    if (isCrossUnit) return true;
    if (wi.unit_id !== session.unit?.unit_id) return false;
    if (role === 'STAFF') return ['Draft', 'Revision Required'].includes(wi.status);
    return role === 'UNIT_HEAD';
  };

  const handleOpenCreate = () => {
    setEditingWiId(null);
    const defaultUnit = isCrossUnit ? units[0]?.unit_id || '' : session.unit?.unit_id || '';
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    setWiForm({
      ...EMPTY_WI_FORM,
      unit_id: defaultUnit,
      review_date: nextYear.toISOString().slice(0, 10),
    });
    setFormOpen(true);
  };

  const handleOpenEdit = (wi: WorkInstructionRecord) => {
    setEditingWiId(wi.wi_id);
    setWiForm({
      ik_number: wi.ik_number,
      title: wi.title,
      unit_id: wi.unit_id,
      sop_id: wi.sop_id,
      process_id: wi.process_id,
      position_id: wi.position_id,
      responsible_role: wi.responsible_role,
      purpose: wi.purpose,
      scope: wi.scope,
      tools_materials: wi.tools_materials,
      safety_warnings: wi.safety_warnings,
      expected_result: wi.expected_result,
      reference: wi.reference,
      effective_date: wi.effective_date,
      review_date: wi.review_date,
    });
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wiForm.title.trim() || !wiForm.unit_id) {
      onToast('Judul Instruksi Kerja dan Unit GA wajib diisi.', 'error');
      return;
    }
    setSavingForm(true);
    try {
      if (editingWiId) {
        const res = await api.updateWorkInstruction(editingWiId, wiForm);
        onToast(`Instruksi Kerja ${res.workInstruction.ik_number} diperbarui.`);
        setFormOpen(false);
        await loadData();
        if (detailData?.workInstruction.wi_id === editingWiId) {
          await openDetail(editingWiId);
        }
      } else {
        const res = await api.createWorkInstruction(wiForm);
        onToast(`Draft Instruksi Kerja ${res.workInstruction.ik_number} dibuat.`);
        setFormOpen(false);
        await loadData();
        await openDetail(res.workInstruction.wi_id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan Instruksi Kerja.', 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const handleStepImagePick = async (idx: number, file: File | null) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      onToast('Gambar langkah kerja harus berformat JPG atau PNG.', 'error');
      return;
    }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      onToast('Ukuran gambar maksimal 4 MB.', 'error');
      return;
    }
    try {
      const { base64, previewUrl } = await readFileAsBase64(file);
      setStepDrafts((prev) =>
        prev.map((st, i) =>
          i === idx
            ? {
                ...st,
                image_base64: base64,
                image_file_name: file.name,
                image_mime_type: file.type,
                localPreviewUrl: previewUrl,
              }
            : st
        )
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membaca file gambar.', 'error');
    }
  };

  const handleSaveSteps = async () => {
    if (!detailData) return;
    const valid = stepDrafts.filter((s) => s.title.trim() || s.instruction.trim());
    if (valid.length === 0) {
      onToast('Tambahkan minimal 1 langkah instruksi kerja.', 'error');
      return;
    }
    setSavingSteps(true);
    try {
      await api.saveWorkInstructionSteps(detailData.workInstruction.wi_id, valid);
      onToast('Langkah teknis Instruksi Kerja & gambar Drive tersimpan.');
      await loadData();
      await openDetail(detailData.workInstruction.wi_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan langkah Instruksi Kerja.', 'error');
    } finally {
      setSavingSteps(false);
    }
  };

  const moveStep = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= stepDrafts.length) return;
    const copy = [...stepDrafts];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setStepDrafts(copy);
  };

  const handleSubmitWi = async () => {
    if (!confirmSubmitWi) return;
    setActing(true);
    try {
      await api.actWorkInstruction(confirmSubmitWi.wi_id, 'submit');
      onToast(`IK ${confirmSubmitWi.ik_number} diajukan untuk review.`);
      setConfirmSubmitWi(null);
      await loadData();
      await openDetail(confirmSubmitWi.wi_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengajukan review IK.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleQuickReview = async (wi: WorkInstructionRecord) => {
    setActing(true);
    try {
      await api.actWorkInstruction(wi.wi_id, 'review', { decision: 'UNDER_REVIEW' });
      onToast(`IK ${wi.ik_number} berstatus Under Review.`);
      await loadData();
      await openDetail(wi.wi_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memulai review IK.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleWorkflowSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workflowModal) return;
    setActing(true);
    try {
      const { mode, wi } = workflowModal;
      if (mode === 'review_revision') {
        await api.actWorkInstruction(wi.wi_id, 'review', {
          decision: 'REVISION_REQUIRED',
          notes: workflowNotes.trim(),
        });
      } else if (mode === 'approve') {
        await api.actWorkInstruction(wi.wi_id, 'approve', { notes: workflowNotes.trim() });
      } else if (mode === 'publish') {
        await api.actWorkInstruction(wi.wi_id, 'publish', { notes: workflowNotes.trim() });
      } else if (mode === 'revise') {
        await api.actWorkInstruction(wi.wi_id, 'revise', { change_summary: workflowNotes.trim() });
      } else if (mode === 'archive') {
        await api.actWorkInstruction(wi.wi_id, 'archive', { notes: workflowNotes.trim() });
      }
      onToast(`Status Instruksi Kerja ${wi.ik_number} diperbarui.`);
      setWorkflowModal(null);
      setWorkflowNotes('');
      await loadData();
      await openDetail(wi.wi_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses status IK.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handlePrintWi = () => {
    if (!detailData) return;
    const { workInstruction: wi, steps, unit, sop, position } = detailData;
    printStructuredDocument({
      docType: 'Instruksi Kerja (Work Instruction)',
      docCode: wi.ik_number,
      title: wi.title,
      subtitle: `${unit?.unit_name || wi.unit_id}${sop ? ` · SOP Induk: ${sop.document_number}` : ''}`,
      meta: [
        { label: 'Nomor IK', value: wi.ik_number },
        { label: 'Versi / Status', value: `v${wi.version} (${wi.status})` },
        { label: 'Unit Kerja', value: unit?.unit_name || wi.unit_id },
        { label: 'Pelaksana', value: position?.position_name || wi.responsible_role || '-' },
        { label: 'Tanggal Berlaku', value: wi.effective_date || '-' },
        { label: 'Review Berikutnya', value: wi.review_date || '-' },
      ],
      sections: [
        {
          title: 'Ruang Lingkup, Alat & Keselamatan',
          fields: [
            { label: 'Tujuan', value: wi.purpose },
            { label: 'Ruang Lingkup', value: wi.scope },
            { label: 'Alat & Bahan', value: wi.tools_materials },
            { label: 'Peringatan Keselamatan / Perhatian Khusus', value: wi.safety_warnings },
            { label: 'Hasil yang Diharapkan', value: wi.expected_result },
            { label: 'Referensi', value: wi.reference },
          ],
        },
        {
          title: 'Langkah Detail Instruksi Kerja',
          table: {
            headers: ['No', 'Judul Langkah', 'Instruksi Teknis', 'Catatan Peringatan', 'Waktu', 'Output'],
            rows:
              steps.length > 0
                ? steps.map((st) => [
                    st.step_number,
                    st.title,
                    st.instruction,
                    st.warning_note,
                    st.standard_time,
                    st.expected_output,
                  ])
                : [['1', 'Ringkasan', wi.steps_summary || '-', '-', '-', wi.expected_result || '-']],
          },
        },
      ],
    });
  };

  const unitSops = useMemo(
    () => sops.filter((s) => !wiForm.unit_id || s.unit_id === wiForm.unit_id),
    [sops, wiForm.unit_id]
  );
  const unitProcesses = useMemo(
    () => processes.filter((p) => !wiForm.unit_id || p.unit_id === wiForm.unit_id),
    [processes, wiForm.unit_id]
  );
  const unitPositions = useMemo(
    () => positions.filter((p) => !wiForm.unit_id || p.unit_id === wiForm.unit_id),
    [positions, wiForm.unit_id]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Instruksi Kerja (Work Instructions)</h2>
            <p className="mt-1 text-xs text-slate-600">
              Panduan teknis langkah demi langkah yang terhubung ke SOP induk, peralatan kerja,
              peringatan keselamatan, serta ilustrasi di Google Drive.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Buat Instruksi Kerja</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor IK, judul, atau pelaksana..."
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
          <div className="md:col-span-3">
            <select
              value={sopFilter}
              onChange={(e) => setSopFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ALL">Semua SOP Induk</option>
              {sops.map((s) => (
                <option key={s.sop_id} value={s.sop_id}>
                  {s.document_number} — {s.title.slice(0, 42)}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ALL">Semua Status</option>
              {SOP_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center">
            <Wrench className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-slate-800">Belum ada Instruksi Kerja</p>
            <p className="mt-1 text-xs text-slate-500">
              Tambahkan panduan kerja teknis yang terhubung ke SOP unit Anda.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-3">Nomor IK</th>
                  <th className="py-3 pr-3">Judul Instruksi Kerja</th>
                  <th className="py-3 pr-3">SOP Induk</th>
                  <th className="py-3 pr-3">Unit GA</th>
                  <th className="py-3 pr-3">Pelaksana</th>
                  <th className="py-3 pr-3">Versi</th>
                  <th className="py-3 pr-3">Status</th>
                  <th className="py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((wi) => {
                  const unit = unitMap.get(wi.unit_id);
                  const parentSop = sopMap.get(wi.sop_id);
                  const pos = positionMap.get(wi.position_id);
                  return (
                    <tr key={wi.wi_id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-[#14532D] whitespace-nowrap">
                        {wi.ik_number}
                      </td>
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={() => void openDetail(wi.wi_id)}
                          className="text-left font-semibold text-slate-900 hover:text-[#14532D] hover:underline"
                        >
                          {wi.title}
                        </button>
                        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                          {wi.wi_id} · {stepCounts[wi.wi_id] ?? 0} langkah teknis
                        </p>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-700">
                        {parentSop ? (
                          <span className="font-mono text-[#14532D]">{parentSop.document_number}</span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-700 whitespace-nowrap">
                        {unit ? `${unit.unit_code} · ${unit.unit_name}` : wi.unit_id}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-700">
                        {pos?.position_name || wi.responsible_role || '-'}
                      </td>
                      <td className="py-3 pr-3 font-mono text-xs tabular-nums">v{wi.version}</td>
                      <td className="py-3 pr-3">
                        <span className={`text-xs ${getStatusClass(wi.status)}`}>{wi.status}</span>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openDetail(wi.wi_id)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Lihat Detail"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {canEditWi(wi) && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(wi)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title="Edit IK"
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
          </div>
        )}
      </div>

      {/* Detail Panel */}
      {(detailLoading || detailData) && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          {detailLoading ? (
            <div className="h-44 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            detailData && (
              <div className="space-y-6">
                <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#14532D]">
                        {detailData.workInstruction.ik_number}
                      </span>
                      <span>·</span>
                      <span className="font-mono">v{detailData.workInstruction.version}</span>
                      <span>·</span>
                      <span className={getStatusClass(detailData.workInstruction.status)}>
                        {detailData.workInstruction.status}
                      </span>
                      <span>·</span>
                      <span>{detailData.unit?.unit_name || detailData.workInstruction.unit_id}</span>
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">
                      {detailData.workInstruction.title}
                    </h3>
                    {detailData.sop && (
                      <div className="mt-1 text-xs text-slate-600">
                        SOP Induk:{' '}
                        <button
                          type="button"
                          onClick={() => onOpenSop?.(detailData.sop!.sop_id)}
                          className="font-mono font-semibold text-[#14532D] hover:underline"
                        >
                          {detailData.sop.document_number} — {detailData.sop.title}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handlePrintWi}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Cetak / PDF</span>
                    </button>

                    {canEditWi(detailData.workInstruction) && (
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(detailData.workInstruction)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit Info</span>
                      </button>
                    )}

                    {['Draft', 'Revision Required'].includes(detailData.workInstruction.status) &&
                      (isCrossUnit ||
                        detailData.workInstruction.unit_id === session.unit?.unit_id) && (
                        <button
                          type="button"
                          onClick={() => setConfirmSubmitWi(detailData.workInstruction)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Ajukan Review</span>
                        </button>
                      )}

                    {['Submitted for Review', 'Under Review'].includes(
                      detailData.workInstruction.status
                    ) &&
                      (isCrossUnit ||
                        (role === 'UNIT_HEAD' &&
                          detailData.workInstruction.unit_id === session.unit?.unit_id)) && (
                        <>
                          {detailData.workInstruction.status === 'Submitted for Review' && (
                            <button
                              type="button"
                              disabled={acting}
                              onClick={() => void handleQuickReview(detailData.workInstruction)}
                              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"
                            >
                              Mulai Review
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setWorkflowNotes('');
                              setWorkflowModal({
                                mode: 'review_revision',
                                wi: detailData.workInstruction,
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Minta Revisi</span>
                          </button>
                        </>
                      )}

                    {canApprovePublish &&
                      ['Submitted for Review', 'Under Review'].includes(
                        detailData.workInstruction.status
                      ) && (
                        <button
                          type="button"
                          onClick={() => {
                            setWorkflowNotes('');
                            setWorkflowModal({ mode: 'approve', wi: detailData.workInstruction });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-2 text-xs font-semibold text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </button>
                      )}

                    {canApprovePublish && detailData.workInstruction.status === 'Approved' && (
                      <button
                        type="button"
                        onClick={() => {
                          setWorkflowNotes('');
                          setWorkflowModal({ mode: 'publish', wi: detailData.workInstruction });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Publish</span>
                      </button>
                    )}

                    {['Published', 'Approved'].includes(detailData.workInstruction.status) &&
                      (isCrossUnit ||
                        (role === 'UNIT_HEAD' &&
                          detailData.workInstruction.unit_id === session.unit?.unit_id)) && (
                        <button
                          type="button"
                          onClick={() => {
                            setWorkflowNotes('');
                            setWorkflowModal({ mode: 'revise', wi: detailData.workInstruction });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800"
                        >
                          <FilePlus2 className="h-3.5 w-3.5" />
                          <span>Revisi</span>
                        </button>
                      )}

                    {!['Archived', 'Obsolete'].includes(detailData.workInstruction.status) &&
                      (isCrossUnit ||
                        (role === 'UNIT_HEAD' &&
                          detailData.workInstruction.unit_id === session.unit?.unit_id)) && (
                        <button
                          type="button"
                          onClick={() => {
                            setWorkflowNotes('');
                            setWorkflowModal({ mode: 'archive', wi: detailData.workInstruction });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>Arsipkan</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => setDetailData(null)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {[
                    { label: 'Tujuan', val: detailData.workInstruction.purpose },
                    { label: 'Ruang Lingkup', val: detailData.workInstruction.scope },
                    { label: 'Alat & Bahan', val: detailData.workInstruction.tools_materials },
                    {
                      label: 'Peringatan Keselamatan / Khusus',
                      val: detailData.workInstruction.safety_warnings,
                      warn: true,
                    },
                    { label: 'Hasil yang Diharapkan', val: detailData.workInstruction.expected_result },
                    { label: 'Referensi', val: detailData.workInstruction.reference },
                  ].map((b) => (
                    <div
                      key={b.label}
                      className={`rounded-lg border p-3.5 ${
                        b.warn
                          ? 'border-amber-200 bg-amber-50/70'
                          : 'border-slate-200 bg-[#F8FAF9]'
                      }`}
                    >
                      <p className="text-[11px] font-semibold text-slate-600">{b.label}</p>
                      <p className="mt-1 whitespace-pre-line text-xs text-slate-900">
                        {b.val || '-'}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Steps + Drive Illustration Editor */}
                <div className="border-t border-slate-200 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        Langkah Kerja Detail & Ilustrasi Visual ({detailData.steps.length})
                      </h4>
                      <p className="text-xs text-slate-500">
                        Foto/ilustrasi tiap langkah disimpan aman ke folder{' '}
                        <span className="font-mono">WORK_INSTRUCTIONS/</span> unit di Google Drive.
                      </p>
                    </div>
                    {canEditWi(detailData.workInstruction) && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setStepDrafts((prev) => [...prev, EMPTY_WI_STEP()])}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Tambah Langkah</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingSteps}
                          onClick={() => void handleSaveSteps()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{savingSteps ? 'Menyimpan...' : 'Simpan Langkah'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-3">
                    {canEditWi(detailData.workInstruction) ? (
                      stepDrafts.map((st, idx) => (
                        <div
                          key={`${st.step_id || 'new'}-${idx}`}
                          className="rounded-lg border border-slate-200 bg-[#F8FAF9] p-4 text-xs"
                        >
                          <div className="mb-3 flex items-center justify-between">
                            <span className="font-mono font-bold text-[#14532D]">
                              Langkah #{idx + 1}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveStep(idx, -1)}
                                className="rounded border border-slate-200 bg-white p-1 disabled:opacity-40"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === stepDrafts.length - 1}
                                onClick={() => moveStep(idx, 1)}
                                className="rounded border border-slate-200 bg-white p-1 disabled:opacity-40"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              {stepDrafts.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setStepDrafts((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="rounded border border-red-200 bg-white p-1 text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                            <div>
                              <label className="block font-semibold text-slate-600">
                                Judul Langkah
                              </label>
                              <input
                                type="text"
                                value={st.title}
                                onChange={(e) =>
                                  setStepDrafts((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, title: e.target.value } : item
                                    )
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-600">
                                Standar Waktu
                              </label>
                              <input
                                type="text"
                                value={st.standard_time}
                                onChange={(e) =>
                                  setStepDrafts((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, standard_time: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="Contoh: 2 menit"
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-600">
                                Output Langkah
                              </label>
                              <input
                                type="text"
                                value={st.expected_output}
                                onChange={(e) =>
                                  setStepDrafts((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? { ...item, expected_output: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                              />
                            </div>
                            <div className="md:col-span-2">
                              <label className="block font-semibold text-slate-600">
                                Instruksi Kerja Teknis
                              </label>
                              <textarea
                                rows={2}
                                value={st.instruction}
                                onChange={(e) =>
                                  setStepDrafts((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, instruction: e.target.value } : item
                                    )
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-amber-800">
                                Catatan Peringatan
                              </label>
                              <textarea
                                rows={2}
                                value={st.warning_note}
                                onChange={(e) =>
                                  setStepDrafts((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, warning_note: e.target.value } : item
                                    )
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5"
                              />
                            </div>
                            <div className="md:col-span-3">
                              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50">
                                <ImagePlus className="h-3.5 w-3.5 text-[#14532D]" />
                                <span>
                                  {st.image_file_name
                                    ? `Gambar dipilih: ${st.image_file_name}`
                                    : st.image_drive_file_id
                                      ? 'Ganti Foto / Ilustrasi Drive (JPG/PNG)'
                                      : 'Unggah Foto / Ilustrasi Langkah (JPG/PNG, maks 4 MB)'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png"
                                  className="hidden"
                                  onChange={(e) =>
                                    void handleStepImagePick(idx, e.target.files?.[0] || null)
                                  }
                                />
                              </label>
                              <StepDriveImage
                                stepId={st.step_id}
                                hasDriveImage={Boolean(st.image_drive_file_id)}
                                localPreviewUrl={st.localPreviewUrl}
                                alt={st.title || `Langkah ${idx + 1}`}
                              />
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      detailData.steps.map((st) => (
                        <div key={st.step_id} className="rounded-lg border border-slate-200 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-bold text-slate-900">
                              <span className="font-mono text-[#14532D]">#{st.step_number}</span>{' '}
                              {st.title}
                            </p>
                            {st.standard_time && (
                              <span className="font-mono text-xs text-slate-500">
                                {st.standard_time}
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-xs text-slate-700 whitespace-pre-line">
                            {st.instruction}
                          </p>
                          {st.warning_note && (
                            <p className="mt-2 flex items-start gap-1.5 rounded bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                              <span>{st.warning_note}</span>
                            </p>
                          )}
                          <StepDriveImage
                            stepId={st.step_id}
                            hasDriveImage={Boolean(st.image_drive_file_id)}
                            alt={st.title || `Langkah ${st.step_number}`}
                          />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* Create / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingWiId ? 'Edit Instruksi Kerja' : 'Buat Instruksi Kerja Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveForm(e)} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit GA *</label>
                  <select
                    required
                    disabled={Boolean(editingWiId && role !== 'SUPER_ADMIN') || !isCrossUnit}
                    value={wiForm.unit_id}
                    onChange={(e) =>
                      setWiForm((f) => ({
                        ...f,
                        unit_id: e.target.value,
                        sop_id: '',
                        process_id: '',
                        position_id: '',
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
                    Nomor IK {role === 'SUPER_ADMIN' ? '(Otomatis / Kustom)' : '(Otomatis)'}
                  </label>
                  <input
                    type="text"
                    disabled={role !== 'SUPER_ADMIN'}
                    value={wiForm.ik_number}
                    onChange={(e) => setWiForm((f) => ({ ...f, ik_number: e.target.value }))}
                    placeholder="Otomatis: IK-LAZ-GA-[UNIT]-XXX"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Judul Instruksi Kerja *
                  </label>
                  <input
                    type="text"
                    required
                    value={wiForm.title}
                    onChange={(e) => setWiForm((f) => ({ ...f, title: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">SOP Induk</label>
                  <select
                    value={wiForm.sop_id}
                    onChange={(e) => {
                      const s = sops.find((item) => item.sop_id === e.target.value);
                      setWiForm((f) => ({
                        ...f,
                        sop_id: e.target.value,
                        process_id: s?.process_id || f.process_id,
                        reference: s?.document_number || f.reference,
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Pilih SOP Induk --</option>
                    {unitSops.map((s) => (
                      <option key={s.sop_id} value={s.sop_id}>
                        {s.document_number} — {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Business Process Terkait
                  </label>
                  <select
                    value={wiForm.process_id}
                    onChange={(e) => setWiForm((f) => ({ ...f, process_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Pilih Business Process --</option>
                    {unitProcesses.map((bp) => (
                      <option key={bp.process_id} value={bp.process_id}>
                        {bp.process_code} — {bp.process_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Jabatan Pelaksana
                  </label>
                  <select
                    value={wiForm.position_id}
                    onChange={(e) => setWiForm((f) => ({ ...f, position_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Pilih Jabatan --</option>
                    {unitPositions.map((p) => (
                      <option key={p.position_id} value={p.position_id}>
                        {p.position_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Penanggung Jawab Pelaksana
                  </label>
                  <input
                    type="text"
                    value={wiForm.responsible_role}
                    onChange={(e) =>
                      setWiForm((f) => ({ ...f, responsible_role: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Tujuan</label>
                  <textarea
                    rows={2}
                    value={wiForm.purpose}
                    onChange={(e) => setWiForm((f) => ({ ...f, purpose: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Ruang Lingkup
                  </label>
                  <textarea
                    rows={2}
                    value={wiForm.scope}
                    onChange={(e) => setWiForm((f) => ({ ...f, scope: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Alat & Bahan yang Digunakan
                  </label>
                  <textarea
                    rows={2}
                    value={wiForm.tools_materials}
                    onChange={(e) =>
                      setWiForm((f) => ({ ...f, tools_materials: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Peringatan Keselamatan / Perhatian Khusus
                  </label>
                  <textarea
                    rows={2}
                    value={wiForm.safety_warnings}
                    onChange={(e) =>
                      setWiForm((f) => ({ ...f, safety_warnings: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-amber-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Hasil yang Diharapkan
                  </label>
                  <input
                    type="text"
                    value={wiForm.expected_result}
                    onChange={(e) =>
                      setWiForm((f) => ({ ...f, expected_result: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Referensi</label>
                  <input
                    type="text"
                    value={wiForm.reference}
                    onChange={(e) => setWiForm((f) => ({ ...f, reference: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tanggal Berlaku
                  </label>
                  <input
                    type="date"
                    value={wiForm.effective_date}
                    onChange={(e) =>
                      setWiForm((f) => ({ ...f, effective_date: e.target.value }))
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
                    value={wiForm.review_date}
                    onChange={(e) => setWiForm((f) => ({ ...f, review_date: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="rounded-lg bg-[#14532D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  {savingForm ? 'Menyimpan...' : editingWiId ? 'Simpan Perubahan' : 'Buat Draft IK'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {workflowModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleWorkflowSubmit(e)}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {workflowModal.mode === 'review_revision' && 'Kembalikan IK untuk Revisi'}
              {workflowModal.mode === 'approve' && 'Setujui Instruksi Kerja'}
              {workflowModal.mode === 'publish' && 'Terbitkan Instruksi Kerja'}
              {workflowModal.mode === 'revise' && 'Buat Revisi Versi Baru IK'}
              {workflowModal.mode === 'archive' && 'Arsipkan Instruksi Kerja'}
            </h3>
            <p className="mt-1 font-mono text-xs text-slate-500">
              {workflowModal.wi.ik_number} · v{workflowModal.wi.version}
            </p>
            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700">
                Catatan / Ringkasan Perubahan
              </label>
              <textarea
                rows={3}
                required={
                  workflowModal.mode === 'review_revision' || workflowModal.mode === 'revise'
                }
                value={workflowNotes}
                onChange={(e) => setWorkflowNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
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
                disabled={acting}
                className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
              >
                {acting ? 'Memproses...' : 'Konfirmasi'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={confirmSubmitWi !== null}
        title="Ajukan Instruksi Kerja untuk Review?"
        description={
          confirmSubmitWi
            ? `Instruksi Kerja "${confirmSubmitWi.title}" akan diajukan ke Unit Head / GA Manager.`
            : ''
        }
        loading={acting}
        onCancel={() => setConfirmSubmitWi(null)}
        onConfirm={() => void handleSubmitWi()}
      />
    </div>
  );
};

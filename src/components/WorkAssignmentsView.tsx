import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Edit3,
  Eye,
  FileCheck2,
  GitBranch,
  History,
  PauseCircle,
  Play,
  Plus,
  Search,
  Send,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  WORK_ASSIGNMENT_STATUSES,
  WORK_CATEGORIES,
  WORK_PRIORITIES,
  type BusinessProcessRecord,
  type ChecklistSubmissionRecord,
  type EvidenceRecord,
  type SessionInfo,
  type SopDocumentRecord,
  type UnitRecord,
  type UserRecord,
  type WorkAssignmentMemberRecord,
  type WorkAssignmentRecord,
  type WorkInstructionRecord,
  type WorkLogRecord,
  type WorkStatusHistoryRecord,
  type WorkVerificationRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { ConfirmModal } from './ConfirmModal';
import { EvidenceAttachments } from './EvidenceAttachments';

interface WorkAssignmentsViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  initialWorkId?: string | null;
  onOpenBusinessProcess?: (processId: string) => void;
  onOpenSop?: (sopId: string) => void;
  onOpenWorkInstruction?: (wiId: string) => void;
}

function getStatusTextClass(status: string): string {
  switch (status) {
    case 'Completed':
      return 'text-emerald-700 font-semibold';
    case 'Submitted':
    case 'Under Verification':
    case 'In Progress':
    case 'Accepted':
      return 'text-amber-700 font-semibold';
    case 'Rejected':
    case 'Pending':
      return 'text-red-700 font-semibold';
    case 'Cancelled':
      return 'text-slate-400 font-medium line-through';
    default:
      return 'text-slate-700 font-semibold';
  }
}

function getPriorityTextClass(priority: string): string {
  if (priority === 'Urgent') return 'text-red-700 font-bold';
  if (priority === 'High') return 'text-amber-700 font-semibold';
  if (priority === 'Low') return 'text-slate-500 font-medium';
  return 'text-slate-700 font-medium';
}

export const WorkAssignmentsView: React.FC<WorkAssignmentsViewProps> = ({
  session,
  onToast,
  initialWorkId,
  onOpenBusinessProcess,
  onOpenSop,
  onOpenWorkInstruction,
}) => {
  const role = session.user?.role_code || 'STAFF';
  const myUserId = session.user?.user_id || '';
  const canCreateOrEdit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER' || role === 'UNIT_HEAD';

  const [subTab, setSubTab] = useState<'my_tasks' | 'all' | 'my_history'>(
    role === 'STAFF' ? 'my_tasks' : 'all'
  );
  const [assignments, setAssignments] = useState<WorkAssignmentRecord[]>([]);
  const [membersByWork, setMembersByWork] = useState<Record<string, WorkAssignmentMemberRecord[]>>({});
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [processes, setProcesses] = useState<BusinessProcessRecord[]>([]);
  const [sops, setSops] = useState<SopDocumentRecord[]>([]);
  const [wis, setWis] = useState<WorkInstructionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterUnit, setFilterUnit] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingWork, setEditingWork] = useState<WorkAssignmentRecord | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [formState, setFormState] = useState({
    title: '',
    description: '',
    unit_id: session.unit?.unit_id || '',
    business_process_id: '',
    sop_id: '',
    ik_id: '',
    work_category: 'Daily Routine',
    priority: 'Normal',
    start_date: new Date().toISOString().slice(0, 10),
    due_date: new Date().toISOString().slice(0, 10),
    responsible_user_id: '',
    member_user_ids: [] as string[],
    target_result: '',
    notes: '',
    status: 'Assigned',
  });

  // Detail modal state
  const [selectedDetail, setSelectedDetail] = useState<{
    assignment: WorkAssignmentRecord;
    members: WorkAssignmentMemberRecord[];
    workLogs: WorkLogRecord[];
    checklistSubmissions: ChecklistSubmissionRecord[];
    evidences: EvidenceRecord[];
    verifications: WorkVerificationRecord[];
    history: WorkStatusHistoryRecord[];
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailTab, setDetailTab] = useState<'ringkasan' | 'worklogs' | 'evidence' | 'riwayat'>('ringkasan');

  // Action prompts (Pending / Submit / Cancel)
  const [noteModal, setNoteModal] = useState<{
    type: 'pending' | 'submit' | 'cancel';
    work: WorkAssignmentRecord;
    note: string;
  } | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [waRes, orgRes, sopRes, wiRes] = await Promise.all([
        api.getWorkAssignments(),
        api.getOrganizationStructure(),
        api.getSops(),
        api.getWorkInstructions(),
      ]);
      setAssignments(waRes.assignments);
      setMembersByWork(waRes.membersByWork);
      setUnits(orgRes.units.filter((u) => u.status !== 'Archived'));
      setUsers(orgRes.users.filter((u) => u.status === 'Aktif'));
      setProcesses(orgRes.businessProcesses);
      setSops(sopRes.sops);
      setWis(wiRes.workInstructions);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat data penugasan.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openDetail = useCallback(
    async (workId: string) => {
      setLoadingDetail(true);
      setDetailTab('ringkasan');
      try {
        const res = await api.getWorkAssignmentDetail(workId);
        setSelectedDetail({
          assignment: res.assignment,
          members: res.members,
          workLogs: res.workLogs,
          checklistSubmissions: res.checklistSubmissions,
          evidences: res.evidences,
          verifications: res.verifications,
          history: res.history,
        });
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal memuat detail penugasan.', 'error');
      } finally {
        setLoadingDetail(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    if (initialWorkId) {
      void openDetail(initialWorkId);
    }
  }, [initialWorkId, openDetail]);

  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);
  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const bpMap = useMemo(() => new Map(processes.map((p) => [p.process_id, p])), [processes]);
  const sopMap = useMemo(() => new Map(sops.map((s) => [s.sop_id, s])), [sops]);
  const wiMap = useMemo(() => new Map(wis.map((w) => [w.wi_id, w])), [wis]);

  const today = new Date().toISOString().slice(0, 10);

  const isMyAssignment = useCallback(
    (w: WorkAssignmentRecord) => {
      if (w.responsible_user_id === myUserId) return true;
      return (membersByWork[w.work_id] || []).some((m) => m.user_id === myUserId);
    },
    [membersByWork, myUserId]
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((w) => {
      const mine = isMyAssignment(w);
      if (subTab === 'my_tasks') {
        if (!mine || ['Completed', 'Cancelled'].includes(w.status)) return false;
      } else if (subTab === 'my_history') {
        if (!mine || !['Completed', 'Cancelled'].includes(w.status)) return false;
      }
      if (filterUnit && w.unit_id !== filterUnit) return false;
      if (filterStatus && w.status !== filterStatus) return false;
      if (filterPriority && w.priority !== filterPriority) return false;
      if (q) {
        const picName = userMap.get(w.responsible_user_id)?.full_name.toLowerCase() || '';
        const match =
          w.work_number.toLowerCase().includes(q) ||
          w.title.toLowerCase().includes(q) ||
          picName.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [assignments, filterPriority, filterStatus, filterUnit, isMyAssignment, search, subTab, userMap]);

  const openCreateModal = () => {
    const defaultUnitId = role === 'UNIT_HEAD' ? session.unit?.unit_id || '' : units[0]?.unit_id || '';
    const unitUsers = users.filter((u) => !defaultUnitId || u.unit_id === defaultUnitId);
    setEditingWork(null);
    setFormState({
      title: '',
      description: '',
      unit_id: defaultUnitId,
      business_process_id: '',
      sop_id: '',
      ik_id: '',
      work_category: 'Daily Routine',
      priority: 'Normal',
      start_date: today,
      due_date: today,
      responsible_user_id: unitUsers[0]?.user_id || '',
      member_user_ids: [],
      target_result: '',
      notes: '',
      status: 'Assigned',
    });
    setFormOpen(true);
  };

  const openEditModal = (w: WorkAssignmentRecord) => {
    setEditingWork(w);
    const existingMembers = (membersByWork[w.work_id] || []).map((m) => m.user_id);
    setFormState({
      title: w.title,
      description: w.description,
      unit_id: w.unit_id,
      business_process_id: w.business_process_id,
      sop_id: w.sop_id,
      ik_id: w.ik_id,
      work_category: w.work_category || 'Daily Routine',
      priority: w.priority || 'Normal',
      start_date: w.start_date || today,
      due_date: w.due_date || today,
      responsible_user_id: w.responsible_user_id,
      member_user_ids: existingMembers,
      target_result: w.target_result,
      notes: w.notes,
      status: w.status,
    });
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingForm(true);
    try {
      if (editingWork) {
        await api.updateWorkAssignment(editingWork.work_id, formState);
        await api.updateWorkAssignmentMembers(
          editingWork.work_id,
          Array.from(new Set([formState.responsible_user_id, ...formState.member_user_ids]))
            .filter(Boolean)
            .map((uid) => ({
              user_id: uid,
              member_role: uid === formState.responsible_user_id ? 'Penanggung Jawab' : 'Anggota Tim',
            }))
        );
        onToast(`Penugasan ${editingWork.work_number} diperbarui.`);
      } else {
        await api.createWorkAssignment(formState);
        onToast('Penugasan pekerjaan berhasil dibuat dan dikirim ke pelaksana.');
      }
      setFormOpen(false);
      await loadData();
      if (selectedDetail && editingWork && selectedDetail.assignment.work_id === editingWork.work_id) {
        await openDetail(editingWork.work_id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan penugasan.', 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const handleQuickAccept = async (w: WorkAssignmentRecord) => {
    try {
      await api.acceptWorkAssignment(w.work_id);
      onToast(`Tugas ${w.work_number} diterima.`);
      await loadData();
      if (selectedDetail?.assignment.work_id === w.work_id) await openDetail(w.work_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menerima tugas.', 'error');
    }
  };

  const handleQuickStart = async (w: WorkAssignmentRecord) => {
    try {
      await api.updateWorkAssignmentStatus(w.work_id, 'In Progress', 'Mulai dikerjakan');
      onToast(`Progres ${w.work_number} dimulai (In Progress).`);
      await loadData();
      if (selectedDetail?.assignment.work_id === w.work_id) await openDetail(w.work_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memulai pekerjaan.', 'error');
    }
  };

  const executeNoteAction = async () => {
    if (!noteModal) return;
    setSubmittingAction(true);
    try {
      const { type, work, note } = noteModal;
      if (type === 'pending') {
        await api.updateWorkAssignmentStatus(work.work_id, 'Pending', note);
        onToast(`Tugas ${work.work_number} ditandai Pending.`);
      } else if (type === 'submit') {
        await api.submitWorkAssignment(work.work_id, note);
        onToast(`Tugas ${work.work_number} diajukan untuk verifikasi atasan.`);
      } else if (type === 'cancel') {
        await api.cancelWorkAssignment(work.work_id, note);
        onToast(`Tugas ${work.work_number} dibatalkan.`);
      }
      setNoteModal(null);
      await loadData();
      if (selectedDetail?.assignment.work_id === work.work_id) await openDetail(work.work_id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses status penugasan.', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  const toggleMember = (userId: string) => {
    setFormState((prev) => {
      const exists = prev.member_user_ids.includes(userId);
      return {
        ...prev,
        member_user_ids: exists
          ? prev.member_user_ids.filter((id) => id !== userId)
          : [...prev.member_user_ids, userId],
      };
    });
  };

  const formBps = processes.filter((p) => !formState.unit_id || p.unit_id === formState.unit_id);
  const formSops = sops.filter(
    (s) =>
      (!formState.unit_id || s.unit_id === formState.unit_id) &&
      (!formState.business_process_id || s.process_id === formState.business_process_id)
  );
  const formWis = wis.filter(
    (w) =>
      (!formState.unit_id || w.unit_id === formState.unit_id) &&
      (!formState.sop_id || w.sop_id === formState.sop_id)
  );
  const formUsers = users.filter((u) => !formState.unit_id || u.unit_id === formState.unit_id);

  const myTaskCount = assignments.filter(
    (w) => isMyAssignment(w) && !['Completed', 'Cancelled'].includes(w.status)
  ).length;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Work Assignment (Penugasan Kerja)</h2>
            <p className="mt-1 text-xs text-slate-500">
              Penugasan pekerjaan operasional GA yang terhubung ke Unit, Business Process, SOP, dan
              Instruksi Kerja hingga tahap verifikasi atasan.
            </p>
          </div>
          {canCreateOrEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Buat Penugasan Baru</span>
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setSubTab('my_tasks')}
            className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'my_tasks'
                ? 'bg-[#14532D] text-white'
                : 'bg-[#F4F6F5] text-slate-700 hover:bg-slate-200'
            }`}
          >
            Tugas Saya ({myTaskCount})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('all')}
            className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'all'
                ? 'bg-[#14532D] text-white'
                : 'bg-[#F4F6F5] text-slate-700 hover:bg-slate-200'
            }`}
          >
            Semua Penugasan ({assignments.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('my_history')}
            className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'my_history'
                ? 'bg-[#14532D] text-white'
                : 'bg-[#F4F6F5] text-slate-700 hover:bg-slate-200'
            }`}
          >
            Riwayat Pekerjaan Saya
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor, judul, atau PIC..."
              className="min-h-[40px] w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
            />
          </div>
          <select
            value={filterUnit}
            onChange={(e) => setFilterUnit(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-[#14532D] focus:outline-none"
          >
            <option value="">Semua Unit GA</option>
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.unit_code} · {u.unit_name}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-[#14532D] focus:outline-none"
          >
            <option value="">Semua Status</option>
            {WORK_ASSIGNMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-[#14532D] focus:outline-none"
          >
            <option value="">Semua Prioritas</option>
            {WORK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Cards / Mobile-friendly list + Desktop Table */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : filteredList.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Belum ada penugasan pekerjaan yang sesuai dengan filter saat ini.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredList.map((w) => {
            const unit = unitMap.get(w.unit_id);
            const pic = userMap.get(w.responsible_user_id);
            const team = membersByWork[w.work_id] || [];
            const bp = bpMap.get(w.business_process_id);
            const sop = sopMap.get(w.sop_id);
            const overdue =
              Boolean(w.due_date) &&
              w.due_date.slice(0, 10) < today &&
              !['Completed', 'Cancelled'].includes(w.status);
            const mine = isMyAssignment(w);

            return (
              <div
                key={w.work_id}
                className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span className="font-mono font-semibold text-[#14532D]">{w.work_number}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-medium text-slate-700">{unit?.unit_name || w.unit_id}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600">{w.work_category}</span>
                      <span className="text-slate-300">·</span>
                      <span className={getPriorityTextClass(w.priority)}>{w.priority}</span>
                      <span className="text-slate-300">·</span>
                      <span className={getStatusTextClass(w.status)}>{w.status}</span>
                      {overdue && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-bold text-red-700">TERLAMBAT</span>
                        </>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-900">{w.title}</h3>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>
                        PIC:{' '}
                        <span className="font-semibold text-slate-800">
                          {pic?.full_name || w.responsible_user_id}
                        </span>
                        {team.length > 1 ? ` (+${team.length - 1} tim)` : ''}
                      </span>
                      <span className="font-mono tabular-nums">
                        Deadline: {w.due_date || '-'}
                      </span>
                      {bp && <span>BP: {bp.process_code}</span>}
                      {sop && <span>SOP: {sop.document_number}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {mine && w.status === 'Assigned' && (
                      <button
                        type="button"
                        onClick={() => void handleQuickAccept(w)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                      >
                        <Check className="h-4 w-4" />
                        <span>Terima Tugas</span>
                      </button>
                    )}

                    {mine && (w.status === 'Accepted' || w.status === 'Pending' || w.status === 'Rejected') && (
                      <button
                        type="button"
                        onClick={() => void handleQuickStart(w)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                      >
                        <Play className="h-4 w-4" />
                        <span>Mulai Kerjakan</span>
                      </button>
                    )}

                    {mine && ['Accepted', 'In Progress'].includes(w.status) && (
                      <>
                        <button
                          type="button"
                          onClick={() => setNoteModal({ type: 'pending', work: w, note: '' })}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <PauseCircle className="h-4 w-4" />
                          <span>Pending</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setNoteModal({ type: 'submit', work: w, note: '' })}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#166534] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#14532D]"
                        >
                          <Send className="h-4 w-4" />
                          <span>Ajukan Verifikasi</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => void openDetail(w.work_id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Detail</span>
                    </button>

                    {canCreateOrEdit && !['Completed', 'Cancelled'].includes(w.status) && (
                      <button
                        type="button"
                        onClick={() => openEditModal(w)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-4 w-4" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingWork ? `Edit Penugasan ${editingWork.work_number}` : 'Buat Penugasan Pekerjaan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Judul Pekerjaan *</label>
                <input
                  type="text"
                  required
                  value={formState.title}
                  onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                  placeholder="Contoh: Inspeksi & Pembersihan AC Ruang Kelas Lantai 2"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit Kerja *</label>
                  <select
                    required
                    disabled={role === 'UNIT_HEAD'}
                    value={formState.unit_id}
                    onChange={(e) => {
                      const nextUnit = e.target.value;
                      const firstUser = users.find((u) => u.unit_id === nextUnit)?.user_id || '';
                      setFormState({
                        ...formState,
                        unit_id: nextUnit,
                        business_process_id: '',
                        sop_id: '',
                        ik_id: '',
                        responsible_user_id: firstUser,
                      });
                    }}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">-- Pilih Unit --</option>
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>
                        {u.unit_code} · {u.unit_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Kategori Pekerjaan</label>
                  <select
                    value={formState.work_category}
                    onChange={(e) => setFormState({ ...formState, work_category: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#14532D] focus:outline-none"
                  >
                    {WORK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Traceability Chain */}
              <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-4 space-y-3">
                <p className="text-xs font-bold text-[#14532D]">
                  Keterkaitan Dokumen Standar (Single Source of Truth)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Business Process
                    </label>
                    <select
                      value={formState.business_process_id}
                      onChange={(e) =>
                        setFormState({ ...formState, business_process_id: e.target.value })
                      }
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                    >
                      <option value="">-- Opsional --</option>
                      {formBps.map((bp) => (
                        <option key={bp.process_id} value={bp.process_id}>
                          {bp.process_code} · {bp.process_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">SOP Terkait</label>
                    <select
                      value={formState.sop_id}
                      onChange={(e) => setFormState({ ...formState, sop_id: e.target.value })}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                    >
                      <option value="">-- Opsional --</option>
                      {formSops.map((s) => (
                        <option key={s.sop_id} value={s.sop_id}>
                          {s.document_number} · {s.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Instruksi Kerja (IK)
                    </label>
                    <select
                      value={formState.ik_id}
                      onChange={(e) => setFormState({ ...formState, ik_id: e.target.value })}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                    >
                      <option value="">-- Opsional --</option>
                      {formWis.map((w) => (
                        <option key={w.wi_id} value={w.wi_id}>
                          {w.ik_number} · {w.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Prioritas</label>
                  <select
                    value={formState.priority}
                    onChange={(e) => setFormState({ ...formState, priority: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    {WORK_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Tanggal Mulai</label>
                  <input
                    type="date"
                    value={formState.start_date}
                    onChange={(e) => setFormState({ ...formState, start_date: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Deadline *</label>
                  <input
                    type="date"
                    required
                    value={formState.due_date}
                    onChange={(e) => setFormState({ ...formState, due_date: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Penanggung Jawab Utama (PIC) *
                </label>
                <select
                  required
                  value={formState.responsible_user_id}
                  onChange={(e) => setFormState({ ...formState, responsible_user_id: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">-- Pilih Pegawai --</option>
                  {(formUsers.length > 0 ? formUsers : users).map((u) => (
                    <option key={u.user_id} value={u.user_id}>
                      {u.full_name} ({u.role_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Anggota Tim Tambahan (opsional)
                </label>
                <div className="mt-1.5 grid max-h-32 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5 sm:grid-cols-2">
                  {(formUsers.length > 0 ? formUsers : users)
                    .filter((u) => u.user_id !== formState.responsible_user_id)
                    .map((u) => (
                      <label key={u.user_id} className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={formState.member_user_ids.includes(u.user_id)}
                          onChange={() => toggleMember(u.user_id)}
                          className="h-4 w-4 accent-[#14532D]"
                        />
                        <span className="truncate">{u.full_name}</span>
                      </label>
                    ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Deskripsi Pekerjaan</label>
                <textarea
                  rows={2}
                  value={formState.description}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#14532D] focus:outline-none"
                  placeholder="Detail instruksi pelaksanaan..."
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Target Hasil</label>
                  <input
                    type="text"
                    value={formState.target_result}
                    onChange={(e) => setFormState({ ...formState, target_result: e.target.value })}
                    placeholder="Contoh: Seluruh unit AC bersih & suhu tercapai"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Catatan Tambahan</label>
                  <input
                    type="text"
                    value={formState.notes}
                    onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="min-h-[44px] rounded-lg bg-[#14532D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                >
                  {savingForm ? 'Menyimpan...' : editingWork ? 'Simpan Perubahan' : 'Kirim Penugasan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {(selectedDetail || loadingDetail) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
            {loadingDetail || !selectedDetail ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Memuat detail penugasan & jejak verifikasi...
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#14532D]">
                        {selectedDetail.assignment.work_number}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className={getStatusTextClass(selectedDetail.assignment.status)}>
                        {selectedDetail.assignment.status}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className={getPriorityTextClass(selectedDetail.assignment.priority)}>
                        {selectedDetail.assignment.priority}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900">
                      {selectedDetail.assignment.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDetail(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 border-b border-slate-200 px-6 py-2.5">
                  {(
                    [
                      ['ringkasan', 'Ringkasan & Referensi'],
                      ['worklogs', `Work Logs (${selectedDetail.workLogs.length})`],
                      ['evidence', `Bukti Foto/Dok (${selectedDetail.evidences.length})`],
                      ['riwayat', `Riwayat Status (${selectedDetail.history.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDetailTab(key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        detailTab === key
                          ? 'bg-[#14532D] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                  {detailTab === 'ringkasan' && (
                    <>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-4 space-y-2 text-xs">
                          <p>
                            <span className="font-semibold text-slate-700">Unit Kerja:</span>{' '}
                            {unitMap.get(selectedDetail.assignment.unit_id)?.unit_name ||
                              selectedDetail.assignment.unit_id}
                          </p>
                          <p>
                            <span className="font-semibold text-slate-700">Kategori:</span>{' '}
                            {selectedDetail.assignment.work_category}
                          </p>
                          <p>
                            <span className="font-semibold text-slate-700">Periode:</span>{' '}
                            <span className="font-mono">
                              {selectedDetail.assignment.start_date} s/d {selectedDetail.assignment.due_date}
                            </span>
                          </p>
                          <p>
                            <span className="font-semibold text-slate-700">Target Hasil:</span>{' '}
                            {selectedDetail.assignment.target_result || '-'}
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-4 space-y-2 text-xs">
                          <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                            <Users className="h-3.5 w-3.5 text-[#14532D]" />
                            <span>Tim Pelaksana</span>
                          </p>
                          <ul className="space-y-1">
                            {selectedDetail.members.map((m) => (
                              <li key={m.assignment_member_id} className="text-slate-700">
                                {userMap.get(m.user_id)?.full_name || m.user_id} ·{' '}
                                <span className="text-slate-500">{m.member_role}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {selectedDetail.assignment.description && (
                        <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-700">
                          <p className="font-semibold text-slate-900">Deskripsi Pekerjaan</p>
                          <p className="mt-1 whitespace-pre-line">{selectedDetail.assignment.description}</p>
                        </div>
                      )}

                      {/* Traceability links */}
                      <div className="rounded-lg border border-slate-200 bg-white p-4">
                        <p className="text-xs font-bold text-slate-900">
                          Dasar Prosedur & Instruksi Kerja
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {selectedDetail.assignment.business_process_id && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenBusinessProcess?.(selectedDetail.assignment.business_process_id)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F4F6F5] px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-emerald-50"
                            >
                              <GitBranch className="h-3.5 w-3.5" />
                              <span>
                                BP:{' '}
                                {bpMap.get(selectedDetail.assignment.business_process_id)
                                  ?.process_name || selectedDetail.assignment.business_process_id}
                              </span>
                            </button>
                          )}
                          {selectedDetail.assignment.sop_id && (
                            <button
                              type="button"
                              onClick={() => onOpenSop?.(selectedDetail.assignment.sop_id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F4F6F5] px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-emerald-50"
                            >
                              <FileCheck2 className="h-3.5 w-3.5" />
                              <span>
                                SOP:{' '}
                                {sopMap.get(selectedDetail.assignment.sop_id)?.document_number ||
                                  selectedDetail.assignment.sop_id}
                              </span>
                            </button>
                          )}
                          {selectedDetail.assignment.ik_id && (
                            <button
                              type="button"
                              onClick={() => onOpenWorkInstruction?.(selectedDetail.assignment.ik_id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F4F6F5] px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-emerald-50"
                            >
                              <Wrench className="h-3.5 w-3.5" />
                              <span>
                                IK:{' '}
                                {wiMap.get(selectedDetail.assignment.ik_id)?.ik_number ||
                                  selectedDetail.assignment.ik_id}
                              </span>
                            </button>
                          )}
                          {!selectedDetail.assignment.business_process_id &&
                            !selectedDetail.assignment.sop_id &&
                            !selectedDetail.assignment.ik_id && (
                              <span className="text-xs text-slate-500">
                                Belum ditautkan ke dokumen SOP/BP.
                              </span>
                            )}
                        </div>
                      </div>

                      {selectedDetail.verifications.length > 0 && (
                        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
                          <p className="text-xs font-bold text-slate-900">Riwayat Verifikasi Atasan</p>
                          {selectedDetail.verifications.map((v) => (
                            <div
                              key={v.verification_id}
                              className="rounded-lg border border-slate-100 bg-[#F4F6F5] p-3 text-xs"
                            >
                              <div className="flex items-center justify-between font-semibold">
                                <span
                                  className={
                                    v.result === 'Approved' ? 'text-emerald-700' : 'text-red-700'
                                  }
                                >
                                  {v.result}
                                </span>
                                <span className="font-mono text-slate-500">
                                  {v.verification_date.slice(0, 16).replace('T', ' ')}
                                </span>
                              </div>
                              <p className="mt-1 text-slate-700">
                                Verifikator: {userMap.get(v.verifier_id)?.full_name || v.verifier_id}
                              </p>
                              {(v.required_correction || v.notes) && (
                                <p className="mt-1 text-slate-600">
                                  Catatan: {v.required_correction || v.notes}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {detailTab === 'worklogs' && (
                    <div className="space-y-3">
                      {selectedDetail.workLogs.length === 0 ? (
                        <p className="text-center text-xs text-slate-500">
                          Belum ada Work Log untuk penugasan ini. Catat aktivitas di menu Work Logs.
                        </p>
                      ) : (
                        selectedDetail.workLogs.map((wl) => (
                          <div key={wl.work_log_id} className="rounded-lg border border-slate-200 p-4 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-[#14532D]">
                                {wl.work_date} · {wl.start_time}-{wl.end_time} ({wl.duration_minutes} mnt)
                              </span>
                              <span className={getStatusTextClass(wl.status)}>{wl.status}</span>
                            </div>
                            <p className="mt-1.5 font-semibold text-slate-900">{wl.activity_description}</p>
                            {wl.result && <p className="mt-1 text-slate-600">Hasil: {wl.result}</p>}
                            {wl.obstacles && <p className="mt-1 text-amber-800">Kendala: {wl.obstacles}</p>}
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {detailTab === 'evidence' && (
                    <EvidenceAttachments
                      unitId={selectedDetail.assignment.unit_id}
                      workId={selectedDetail.assignment.work_id}
                      evidences={selectedDetail.evidences}
                      canUpload={!['Completed', 'Cancelled'].includes(selectedDetail.assignment.status)}
                      canDelete={
                        canCreateOrEdit ||
                        isMyAssignment(selectedDetail.assignment)
                      }
                      onUploaded={(ev) =>
                        setSelectedDetail((prev) =>
                          prev ? { ...prev, evidences: [ev, ...prev.evidences] } : prev
                        )
                      }
                      onDeleted={(id) =>
                        setSelectedDetail((prev) =>
                          prev
                            ? {
                                ...prev,
                                evidences: prev.evidences.filter((e) => e.evidence_id !== id),
                              }
                            : prev
                        )
                      }
                      onToast={onToast}
                    />
                  )}

                  {detailTab === 'riwayat' && (
                    <div className="space-y-2.5">
                      {selectedDetail.history.map((h) => (
                        <div
                          key={h.history_id}
                          className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              {h.previous_status} → {h.new_status}
                            </p>
                            <p className="mt-0.5 text-slate-600">{h.change_notes}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              Oleh: {userMap.get(h.changed_by)?.full_name || h.changed_by}
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">
                            {h.changed_at.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {canCreateOrEdit &&
                  !['Completed', 'Cancelled'].includes(selectedDetail.assignment.status) && (
                    <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          setNoteModal({
                            type: 'cancel',
                            work: selectedDetail.assignment,
                            note: '',
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>Batalkan Penugasan</span>
                      </button>
                    </div>
                  )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Action Note Modal (Pending / Submit / Cancel) */}
      {noteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              {noteModal.type === 'pending'
                ? 'Tandai Tugas Pending'
                : noteModal.type === 'submit'
                  ? 'Ajukan Verifikasi Pekerjaan'
                  : 'Batalkan Penugasan'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {noteModal.work.work_number} · {noteModal.work.title}
            </p>
            <textarea
              rows={3}
              value={noteModal.note}
              onChange={(e) => setNoteModal({ ...noteModal, note: e.target.value })}
              placeholder={
                noteModal.type === 'pending'
                  ? 'Tuliskan alasan kendala / penundaan (wajib diisi)...'
                  : 'Tuliskan ringkasan catatan penyelesaian atau keterangan...'
              }
              className="mt-3 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#14532D] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteModal(null)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submittingAction || (noteModal.type === 'pending' && !noteModal.note.trim())}
                onClick={() => void executeNoteAction()}
                className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                  noteModal.type === 'cancel'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-[#14532D] hover:bg-[#166534]'
                }`}
              >
                {submittingAction ? 'Memproses...' : 'Konfirmasi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

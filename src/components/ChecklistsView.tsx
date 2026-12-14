import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Eye,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHECKLIST_ANSWER_TYPES,
  CHECKLIST_FREQUENCIES,
  type ChecklistItemRecord,
  type ChecklistResponseRecord,
  type ChecklistSubmissionRecord,
  type ChecklistTemplateRecord,
  type EvidenceRecord,
  type SessionInfo,
  type SopDocumentRecord,
  type UnitRecord,
  type UserRecord,
  type WorkAssignmentRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { EvidenceThumbnail, fileToBase64 } from './EvidenceAttachments';

interface ChecklistsViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  initialSubmissionId?: string | null;
}

interface RunnerAnswerState {
  answer_value: string;
  numeric_value: string;
  text_value: string;
  notes: string;
  evidence_id: string;
  evidence_name: string;
  create_follow_up_wo: boolean;
}

export const ChecklistsView: React.FC<ChecklistsViewProps> = ({
  session,
  onToast,
  initialSubmissionId,
}) => {
  const role = session.user?.role_code || 'STAFF';
  const myId = session.user?.user_id || '';
  const canManageTemplates = role === 'SUPER_ADMIN' || role === 'GA_MANAGER' || role === 'UNIT_HEAD';

  const [tab, setTab] = useState<'runner' | 'templates' | 'history'>('runner');
  const [templates, setTemplates] = useState<ChecklistTemplateRecord[]>([]);
  const [itemCounts, setItemCounts] = useState<Record<string, number>>({});
  const [submissions, setSubmissions] = useState<ChecklistSubmissionRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [sops, setSops] = useState<SopDocumentRecord[]>([]);
  const [assignments, setAssignments] = useState<WorkAssignmentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Runner state
  const [selectedRunTplId, setSelectedRunTplId] = useState<string>('');
  const [runItems, setRunItems] = useState<ChecklistItemRecord[]>([]);
  const [loadingRunItems, setLoadingRunItems] = useState(false);
  const [runWorkId, setRunWorkId] = useState('');
  const [runDate, setRunDate] = useState(new Date().toISOString().slice(0, 10));
  const [answers, setAnswers] = useState<Record<string, RunnerAnswerState>>({});
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const [submittingChecklist, setSubmittingChecklist] = useState(false);

  // Template modal & items editor
  const [tplFormOpen, setTplFormOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<ChecklistTemplateRecord | null>(null);
  const [savingTpl, setSavingTpl] = useState(false);
  const [tplForm, setTplForm] = useState({
    title: '',
    unit_id: session.unit?.unit_id || '',
    sop_id: '',
    frequency: 'Harian',
    assigned_user_id: '',
    scheduled_info: '',
    description: '',
    is_active: true,
  });

  const [itemsEditorTpl, setItemsEditorTpl] = useState<ChecklistTemplateRecord | null>(null);
  const [editorItems, setEditorItems] = useState<Partial<ChecklistItemRecord>[]>([]);
  const [savingItems, setSavingItems] = useState(false);

  // Submission Detail & Verification
  const [subDetail, setSubDetail] = useState<{
    submission: ChecklistSubmissionRecord;
    template: ChecklistTemplateRecord | null;
    items: ChecklistItemRecord[];
    responses: ChecklistResponseRecord[];
    evidences: EvidenceRecord[];
  } | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifying, setVerifying] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, subRes, orgRes, sopRes, waRes] = await Promise.all([
        api.getChecklistTemplates(),
        api.getChecklistSubmissions(),
        api.getOrganizationStructure(),
        api.getSops(),
        api.getWorkAssignments(),
      ]);
      setTemplates(tplRes.templates);
      setItemCounts(tplRes.itemCounts);
      setSubmissions(subRes.submissions);
      setUnits(orgRes.units.filter((u) => u.status !== 'Archived'));
      setUsers(orgRes.users.filter((u) => u.status === 'Aktif'));
      setSops(sopRes.sops);
      setAssignments(waRes.assignments);
      if (tplRes.templates.length > 0) {
        const firstActive = tplRes.templates.find((t) => t.is_active === 'true') || tplRes.templates[0];
        setSelectedRunTplId((prev) => prev || firstActive.template_id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat data checklist.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedRunTplId) {
      setRunItems([]);
      return;
    }
    let active = true;
    setLoadingRunItems(true);
    api
      .getChecklistItems(selectedRunTplId)
      .then((res) => {
        if (!active) return;
        setRunItems(res.items);
        const init: Record<string, RunnerAnswerState> = {};
        for (const it of res.items) {
          init[it.item_id] = {
            answer_value: it.answer_type === 'Sesuai' ? '' : '',
            numeric_value: '',
            text_value: '',
            notes: '',
            evidence_id: '',
            evidence_name: '',
            create_follow_up_wo: false,
          };
        }
        setAnswers(init);
      })
      .catch((err) => {
        if (!active) return;
        onToast(err instanceof Error ? err.message : 'Gagal memuat item checklist.', 'error');
      })
      .finally(() => {
        if (active) setLoadingRunItems(false);
      });
    return () => {
      active = false;
    };
  }, [onToast, selectedRunTplId]);

  const openSubmissionDetail = useCallback(
    async (submissionId: string) => {
      try {
        const res = await api.getChecklistSubmissionDetail(submissionId);
        setSubDetail(res);
        setVerifyNotes('');
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal memuat detail checklist.', 'error');
      }
    },
    [onToast]
  );

  useEffect(() => {
    if (initialSubmissionId) {
      setTab('history');
      void openSubmissionDetail(initialSubmissionId);
    }
  }, [initialSubmissionId, openSubmissionDetail]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);
  const sopMap = useMemo(() => new Map(sops.map((s) => [s.sop_id, s])), [sops]);
  const tplMap = useMemo(() => new Map(templates.map((t) => [t.template_id, t])), [templates]);

  const activeRunTpl = tplMap.get(selectedRunTplId);

  const liveCompliance = useMemo(() => {
    let c = 0;
    let nc = 0;
    let na = 0;
    Object.values(answers).forEach((a) => {
      if (a.answer_value === 'Sesuai') c++;
      else if (a.answer_value === 'Tidak Sesuai') nc++;
      else if (a.answer_value === 'Tidak Berlaku') na++;
    });
    const denom = c + nc;
    return {
      compliant: c,
      nonCompliant: nc,
      na,
      pctText: denom === 0 ? 'N/A' : `${Math.round((c / denom) * 1000) / 10}%`,
    };
  }, [answers]);

  const handleUploadItemEvidence = async (itemId: string, file: File | null) => {
    if (!file || !activeRunTpl) return;
    setUploadingItemId(itemId);
    try {
      const base64 = await fileToBase64(file);
      const res = await api.uploadEvidence({
        unit_id: activeRunTpl.unit_id,
        work_id: runWorkId || undefined,
        evidence_type: 'Checklist',
        description: `Lampiran item checklist ${itemId}`,
        file_name: file.name,
        mime_type: file.type,
        file_base64: base64,
      });
      setAnswers((prev) => ({
        ...prev,
        [itemId]: {
          ...prev[itemId],
          evidence_id: res.evidence.evidence_id,
          evidence_name: res.evidence.file_name,
        },
      }));
      onToast(`Foto bukti "${res.evidence.file_name}" terlampir.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunggah bukti item.', 'error');
    } finally {
      setUploadingItemId(null);
    }
  };

  const handleSubmitChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRunTplId || runItems.length === 0) {
      onToast('Pilih template yang memiliki minimal 1 item pemeriksaan.', 'error');
      return;
    }

    for (const it of runItems) {
      const a = answers[it.item_id];
      if (!a) continue;
      if (it.is_required === 'true' && !a.answer_value && !a.numeric_value && !a.text_value) {
        onToast(`Item "${it.item_name}" wajib diisi.`, 'error');
        return;
      }
      if (a.answer_value === 'Tidak Sesuai' && !a.notes.trim()) {
        onToast(`Catatan temuan wajib diisi untuk "${it.item_name}" yang berstatus Tidak Sesuai.`, 'error');
        return;
      }
    }

    setSubmittingChecklist(true);
    try {
      const res = await api.submitChecklist({
        template_id: selectedRunTplId,
        work_id: runWorkId || undefined,
        scheduled_date: runDate,
        responses: runItems.map((it) => {
          const a = answers[it.item_id] || {
            answer_value: '',
            numeric_value: '',
            text_value: '',
            notes: '',
            evidence_id: '',
            evidence_name: '',
            create_follow_up_wo: false,
          };
          return {
            item_id: it.item_id,
            answer_value: a.answer_value,
            numeric_value: a.numeric_value,
            text_value: a.text_value,
            notes: a.notes,
            evidence_id: a.evidence_id,
            create_follow_up_wo: a.create_follow_up_wo,
          };
        }),
      });
      const woCount = res.createdWorkOrders.length;
      onToast(
        `Checklist tersimpan (Kepatuhan: ${res.submission.compliance_percentage}${
          res.submission.compliance_percentage !== 'N/A' ? '%' : ''
        })${woCount > 0 ? ` + ${woCount} Work Order tindak lanjut dibuat` : ''}.`
      );
      setTab('history');
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim hasil checklist.', 'error');
    } finally {
      setSubmittingChecklist(false);
    }
  };

  const openEditTemplate = (tpl: ChecklistTemplateRecord | null) => {
    setEditingTpl(tpl);
    setTplForm({
      title: tpl?.title || '',
      unit_id: tpl?.unit_id || (role === 'UNIT_HEAD' ? session.unit?.unit_id || '' : units[0]?.unit_id || ''),
      sop_id: tpl?.sop_id || '',
      frequency: tpl?.frequency || 'Harian',
      assigned_user_id: tpl?.assigned_user_id || '',
      scheduled_info: tpl?.scheduled_info || '',
      description: tpl?.description || '',
      is_active: tpl ? tpl.is_active !== 'false' : true,
    });
    setTplFormOpen(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTpl(true);
    try {
      if (editingTpl) {
        await api.updateChecklistTemplate(editingTpl.template_id, tplForm);
        onToast('Template checklist diperbarui.');
      } else {
        await api.createChecklistTemplate(tplForm);
        onToast('Template checklist baru dibuat.');
      }
      setTplFormOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan template checklist.', 'error');
    } finally {
      setSavingTpl(false);
    }
  };

  const openItemsEditor = async (tpl: ChecklistTemplateRecord) => {
    setItemsEditorTpl(tpl);
    try {
      const res = await api.getChecklistItems(tpl.template_id);
      setEditorItems(res.items);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat item template.', 'error');
    }
  };

  const handleSaveItems = async () => {
    if (!itemsEditorTpl) return;
    setSavingItems(true);
    try {
      await api.saveChecklistItems(itemsEditorTpl.template_id, editorItems);
      onToast('Daftar item checklist tersimpan.');
      setItemsEditorTpl(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan item checklist.', 'error');
    } finally {
      setSavingItems(false);
    }
  };

  const handleVerifySubmission = async (decision: 'Approved' | 'Revision Required') => {
    if (!subDetail) return;
    if (decision === 'Revision Required' && !verifyNotes.trim()) {
      onToast('Catatan perbaikan wajib diisi.', 'error');
      return;
    }
    setVerifying(true);
    try {
      await api.verifyChecklistSubmission(subDetail.submission.submission_id, decision, verifyNotes);
      onToast(
        decision === 'Approved'
          ? 'Checklist diverifikasi.'
          : 'Checklist dikembalikan untuk perbaikan.'
      );
      setSubDetail(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memverifikasi checklist.', 'error');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Checklist Operasional GA</h2>
            <p className="mt-1 text-xs text-slate-500">
              Inspeksi &amp; checklist standar berkala terhubung ke SOP, dengan deteksi temuan
              otomatis ke Work Order dan perhitungan kepatuhan akurat.
            </p>
          </div>
          {canManageTemplates && (
            <button
              type="button"
              onClick={() => openEditTemplate(null)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Buat Template Checklist</span>
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setTab('runner')}
            className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'runner' ? 'bg-[#14532D] text-white' : 'bg-[#F4F6F5] text-slate-700 hover:bg-slate-200'
            }`}
          >
            Checklist Saya (Isi Checklist)
          </button>
          {canManageTemplates && (
            <button
              type="button"
              onClick={() => setTab('templates')}
              className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold ${
                tab === 'templates'
                  ? 'bg-[#14532D] text-white'
                  : 'bg-[#F4F6F5] text-slate-700 hover:bg-slate-200'
              }`}
            >
              Template &amp; Item ({templates.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'history' ? 'bg-[#14532D] text-white' : 'bg-[#F4F6F5] text-slate-700 hover:bg-slate-200'
            }`}
          >
            Riwayat &amp; Verifikasi ({submissions.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : tab === 'runner' ? (
        <form onSubmit={handleSubmitChecklist} className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Pilih Template Checklist *
                </label>
                <select
                  value={selectedRunTplId}
                  onChange={(e) => setSelectedRunTplId(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {templates
                    .filter((t) => t.is_active !== 'false')
                    .map((t) => (
                      <option key={t.template_id} value={t.template_id}>
                        {t.title} ({t.frequency})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tanggal Pemeriksaan</label>
                <input
                  type="date"
                  value={runDate}
                  onChange={(e) => setRunDate(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Tautkan Penugasan (opsional)
                </label>
                <select
                  value={runWorkId}
                  onChange={(e) => setRunWorkId(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">-- Pemeriksaan Rutin Mandiri --</option>
                  {assignments
                    .filter((a) => !['Completed', 'Cancelled'].includes(a.status))
                    .map((a) => (
                      <option key={a.work_id} value={a.work_id}>
                        {a.work_number} · {a.title}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {activeRunTpl && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F4F6F5] px-4 py-3 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-800">
                    Unit: {unitMap.get(activeRunTpl.unit_id)?.unit_name || activeRunTpl.unit_id} · SOP:{' '}
                    {sopMap.get(activeRunTpl.sop_id)?.document_number || activeRunTpl.sop_id || '-'}
                  </p>
                  {activeRunTpl.scheduled_info && (
                    <p className="text-slate-600">Jadwal: {activeRunTpl.scheduled_info}</p>
                  )}
                </div>
                <div className="font-mono font-bold text-[#14532D] tabular-nums">
                  Skor Kepatuhan Sementara: {liveCompliance.pctText} ({liveCompliance.compliant} Sesuai ·{' '}
                  {liveCompliance.nonCompliant} Tidak Sesuai · {liveCompliance.na} N/A)
                </div>
              </div>
            )}
          </div>

          {loadingRunItems ? (
            <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ) : runItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Template ini belum memiliki item pemeriksaan.
            </div>
          ) : (
            <div className="space-y-3">
              {runItems.map((it, idx) => {
                const st = answers[it.item_id] || {
                  answer_value: '',
                  numeric_value: '',
                  text_value: '',
                  notes: '',
                  evidence_id: '',
                  evidence_name: '',
                  create_follow_up_wo: false,
                };
                const isNonCompliant = st.answer_value === 'Tidak Sesuai';

                return (
                  <div
                    key={it.item_id}
                    className={`rounded-xl border bg-white p-5 ${
                      isNonCompliant ? 'border-red-300' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div>
                        <p className="font-mono text-[11px] font-semibold text-slate-500">
                          Item #{idx + 1} {it.is_required === 'true' ? '· Wajib' : ''}
                        </p>
                        <h4 className="mt-0.5 text-sm font-bold text-slate-900">{it.item_name}</h4>
                        {it.description && <p className="mt-0.5 text-xs text-slate-600">{it.description}</p>}
                        {it.expected_standard && (
                          <p className="mt-1 text-xs text-[#14532D]">
                            <span className="font-semibold">Standar:</span> {it.expected_standard}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 shrink-0">
                        {it.answer_type === 'Angka atau Kuantitas' ? (
                          <input
                            type="number"
                            value={st.numeric_value}
                            onChange={(e) =>
                              setAnswers((prev) => ({
                                ...prev,
                                [it.item_id]: {
                                  ...st,
                                  numeric_value: e.target.value,
                                  answer_value: e.target.value ? 'Angka' : '',
                                },
                              }))
                            }
                            placeholder="Masukkan angka..."
                            className="min-h-[44px] w-40 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                          />
                        ) : it.answer_type === 'Catatan Teks' ? (
                          <input
                            type="text"
                            value={st.text_value}
                            onChange={(e) =>
                              setAnswers((prev) => ({
                                ...prev,
                                [it.item_id]: {
                                  ...st,
                                  text_value: e.target.value,
                                  answer_value: e.target.value ? 'Catatan' : '',
                                },
                              }))
                            }
                            placeholder="Tuliskan catatan..."
                            className="min-h-[44px] w-64 rounded-lg border border-slate-300 px-3 text-sm"
                          />
                        ) : (
                          (['Sesuai', 'Tidak Sesuai', 'Tidak Berlaku'] as const).map((opt) => {
                            const active = st.answer_value === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [it.item_id]: { ...st, answer_value: opt },
                                  }))
                                }
                                className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                                  active
                                    ? opt === 'Sesuai'
                                      ? 'border-emerald-700 bg-emerald-700 text-white'
                                      : opt === 'Tidak Sesuai'
                                        ? 'border-red-700 bg-red-700 text-white'
                                        : 'border-slate-700 bg-slate-700 text-white'
                                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Catatan Pemeriksaan {isNonCompliant ? '(Wajib untuk Tidak Sesuai *)' : '(opsional)'}
                        </label>
                        <input
                          type="text"
                          value={st.notes}
                          onChange={(e) =>
                            setAnswers((prev) => ({
                              ...prev,
                              [it.item_id]: { ...st, notes: e.target.value },
                            }))
                          }
                          placeholder={
                            isNonCompliant
                              ? 'Jelaskan ketidaksesuaian yang ditemukan...'
                              : 'Catatan tambahan...'
                          }
                          className={`mt-1 min-h-[40px] w-full rounded-lg border px-3 text-xs ${
                            isNonCompliant ? 'border-red-300 bg-red-50/30' : 'border-slate-200'
                          }`}
                        />
                      </div>

                      <div className="flex flex-wrap items-end justify-between gap-2">
                        <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-[#F4F6F5] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200">
                          <Camera className="h-3.5 w-3.5 text-[#14532D]" />
                          <span>
                            {uploadingItemId === it.item_id
                              ? 'Mengunggah...'
                              : st.evidence_name || 'Foto Bukti (Opsional)'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,application/pdf"
                            capture="environment"
                            disabled={uploadingItemId === it.item_id}
                            onChange={(e) => {
                              const f = e.target.files?.[0] || null;
                              e.target.value = '';
                              void handleUploadItemEvidence(it.item_id, f);
                            }}
                            className="hidden"
                          />
                        </label>

                        {isNonCompliant && (
                          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-red-700">
                            <input
                              type="checkbox"
                              checked={st.create_follow_up_wo}
                              onChange={(e) =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [it.item_id]: { ...st, create_follow_up_wo: e.target.checked },
                                }))
                              }
                              className="h-4 w-4 accent-red-700"
                            />
                            <span>Buat Work Order Tindak Lanjut</span>
                          </label>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={submittingChecklist}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#14532D] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  <span>{submittingChecklist ? 'Mengirim Checklist...' : 'Kirim Hasil Checklist'}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      ) : tab === 'templates' ? (
        <div className="space-y-3">
          {templates.map((tpl) => (
            <div
              key={tpl.template_id}
              className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-[#14532D]">{tpl.template_id}</span>
                  <span className="text-slate-300">·</span>
                  <span>{unitMap.get(tpl.unit_id)?.unit_name || tpl.unit_id}</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-semibold text-slate-700">{tpl.frequency}</span>
                  <span className="text-slate-300">·</span>
                  <span className={tpl.is_active === 'false' ? 'text-slate-400' : 'text-emerald-700 font-semibold'}>
                    {tpl.is_active === 'false' ? 'Nonaktif' : 'Aktif'}
                  </span>
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-900">{tpl.title}</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  SOP: {sopMap.get(tpl.sop_id)?.document_number || '-'} ·{' '}
                  <span className="font-mono font-semibold text-slate-700">
                    {itemCounts[tpl.template_id] || 0} item pemeriksaan
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void openItemsEditor(tpl)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  <span>Kelola Item</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditTemplate(tpl)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-4 w-4" />
                  <span>Edit</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          {submissions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada pengisian checklist yang tersimpan.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F4F6F5] text-slate-600">
                  <th className="px-4 py-3 font-semibold">Tanggal &amp; ID</th>
                  <th className="px-4 py-3 font-semibold">Template &amp; Unit</th>
                  <th className="px-4 py-3 font-semibold">Petugas</th>
                  <th className="px-4 py-3 font-semibold">Kepatuhan</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {submissions.map((s) => (
                  <tr key={s.submission_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono">
                      <p className="font-semibold text-[#14532D]">{s.submission_id}</p>
                      <p className="text-[11px] text-slate-500">{s.scheduled_date}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {tplMap.get(s.template_id)?.title || s.template_id}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {unitMap.get(s.unit_id)?.unit_name || s.unit_id}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {userMap.get(s.user_id)?.full_name || s.user_id}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold tabular-nums">
                      <span
                        className={
                          s.non_compliant_count !== '0' ? 'text-amber-700' : 'text-emerald-700'
                        }
                      >
                        {s.compliance_percentage}
                        {s.compliance_percentage !== 'N/A' ? '%' : ''}
                      </span>
                      <p className="text-[11px] font-normal text-slate-500">
                        {s.compliant_count} Sesuai · {s.non_compliant_count} Temuan
                      </p>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-700">{s.status}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void openSubmissionDetail(s.submission_id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Detail</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Template Modal */}
      {tplFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingTpl ? 'Edit Template Checklist' : 'Buat Template Checklist Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setTplFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveTemplate} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Judul Checklist *</label>
                <input
                  type="text"
                  required
                  value={tplForm.title}
                  onChange={(e) => setTplForm({ ...tplForm, title: e.target.value })}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit Kerja *</label>
                  <select
                    required
                    disabled={role === 'UNIT_HEAD'}
                    value={tplForm.unit_id}
                    onChange={(e) => setTplForm({ ...tplForm, unit_id: e.target.value, sop_id: '' })}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>
                        {u.unit_code} · {u.unit_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Frekuensi</label>
                  <select
                    value={tplForm.frequency}
                    onChange={(e) => setTplForm({ ...tplForm, frequency: e.target.value })}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    {CHECKLIST_FREQUENCIES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">SOP Terkait</label>
                <select
                  value={tplForm.sop_id}
                  onChange={(e) => setTplForm({ ...tplForm, sop_id: e.target.value })}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                >
                  <option value="">-- Opsional --</option>
                  {sops
                    .filter((s) => !tplForm.unit_id || s.unit_id === tplForm.unit_id)
                    .map((s) => (
                      <option key={s.sop_id} value={s.sop_id}>
                        {s.document_number} · {s.title}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Jadwal / Shift</label>
                <input
                  type="text"
                  value={tplForm.scheduled_info}
                  onChange={(e) => setTplForm({ ...tplForm, scheduled_info: e.target.value })}
                  placeholder="Contoh: Setiap Senin pagi pukul 07:30"
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Deskripsi</label>
                <textarea
                  rows={2}
                  value={tplForm.description}
                  onChange={(e) => setTplForm({ ...tplForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={tplForm.is_active}
                  onChange={(e) => setTplForm({ ...tplForm, is_active: e.target.checked })}
                  className="h-4 w-4 accent-[#14532D]"
                />
                <span>Template Aktif</span>
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setTplFormOpen(false)}
                  className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingTpl}
                  className="min-h-[40px] rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white"
                >
                  {savingTpl ? 'Menyimpan...' : 'Simpan Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Items Builder Modal */}
      {itemsEditorTpl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <p className="font-mono text-xs font-bold text-[#14532D]">{itemsEditorTpl.template_id}</p>
                <h3 className="text-base font-bold text-slate-900">
                  Kelola Item: {itemsEditorTpl.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setItemsEditorTpl(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {editorItems.map((it, idx) => (
                <div key={idx} className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#14532D]">Item #{idx + 1}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...editorItems];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          setEditorItems(next);
                        }}
                        className="rounded p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === editorItems.length - 1}
                        onClick={() => {
                          const next = [...editorItems];
                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                          setEditorItems(next);
                        }}
                        className="rounded p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorItems(editorItems.filter((_, i) => i !== idx))}
                        className="rounded p-1 text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      value={it.item_name || ''}
                      onChange={(e) => {
                        const next = [...editorItems];
                        next[idx] = { ...it, item_name: e.target.value };
                        setEditorItems(next);
                      }}
                      placeholder="Nama item pemeriksaan..."
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold"
                    />
                    <select
                      value={it.answer_type || 'Sesuai'}
                      onChange={(e) => {
                        const next = [...editorItems];
                        next[idx] = { ...it, answer_type: e.target.value };
                        setEditorItems(next);
                      }}
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                    >
                      {CHECKLIST_ANSWER_TYPES.map((t) => (
                        <option key={t} value={t}>
                          Tipe: {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      value={it.expected_standard || ''}
                      onChange={(e) => {
                        const next = [...editorItems];
                        next[idx] = { ...it, expected_standard: e.target.value };
                        setEditorItems(next);
                      }}
                      placeholder="Standar yang diharapkan..."
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs"
                    />
                    <input
                      type="text"
                      value={it.description || ''}
                      onChange={(e) => {
                        const next = [...editorItems];
                        next[idx] = { ...it, description: e.target.value };
                        setEditorItems(next);
                      }}
                      placeholder="Keterangan cara cek (opsional)..."
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs"
                    />
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setEditorItems([
                    ...editorItems,
                    {
                      item_name: '',
                      description: '',
                      expected_standard: '',
                      answer_type: 'Sesuai',
                      is_required: 'true',
                    },
                  ])
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-4 py-2 text-xs font-semibold text-[#14532D] hover:bg-emerald-50"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Item Checklist</span>
              </button>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setItemsEditorTpl(null)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingItems}
                onClick={() => void handleSaveItems()}
                className="min-h-[40px] rounded-lg bg-[#14532D] px-5 text-xs font-semibold text-white"
              >
                {savingItems ? 'Menyimpan...' : 'Simpan Daftar Item'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submission Detail & Verification Modal */}
      {subDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <p className="font-mono text-xs font-bold text-[#14532D]">
                  {subDetail.submission.submission_id} · Kepatuhan:{' '}
                  {subDetail.submission.compliance_percentage}
                  {subDetail.submission.compliance_percentage !== 'N/A' ? '%' : ''} ·{' '}
                  {subDetail.submission.status}
                </p>
                <h3 className="mt-1 text-base font-bold text-slate-900">
                  {subDetail.template?.title || subDetail.submission.template_id}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSubDetail(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {subDetail.responses.map((r, i) => {
                const it = subDetail.items.find((x) => x.item_id === r.item_id);
                const ev = subDetail.evidences.find((e) => e.evidence_id === r.evidence_id);
                return (
                  <div key={r.response_id} className="rounded-lg border border-slate-200 p-4 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-slate-900">
                        {i + 1}. {it?.item_name || r.item_id}
                      </p>
                      <span
                        className={`font-semibold ${
                          r.answer_value === 'Tidak Sesuai'
                            ? 'text-red-700'
                            : r.answer_value === 'Sesuai'
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {r.answer_value || r.numeric_value || r.text_value}
                      </span>
                    </div>
                    {r.notes && <p className="mt-1 text-slate-600">Catatan: {r.notes}</p>}
                    {r.follow_up_work_order_id && (
                      <p className="mt-1 font-mono text-[11px] font-semibold text-red-700">
                        Tindak Lanjut Work Order: {r.follow_up_work_order_id}
                      </p>
                    )}
                    {ev && (
                      <div className="mt-2">
                        <EvidenceThumbnail evidence={ev} className="h-16 w-20" />
                      </div>
                    )}
                  </div>
                );
              })}

              {canManageTemplates &&
                subDetail.submission.status === 'Submitted' &&
                (subDetail.submission.user_id !== myId || role === 'SUPER_ADMIN') && (
                  <div className="rounded-xl border border-slate-200 bg-[#F4F6F5] p-4 space-y-3">
                    <p className="text-xs font-bold text-slate-900">Verifikasi Hasil Checklist</p>
                    <textarea
                      rows={2}
                      value={verifyNotes}
                      onChange={(e) => setVerifyNotes(e.target.value)}
                      placeholder="Catatan verifikator (wajib diisi jika meminta perbaikan)..."
                      className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => void handleVerifySubmission('Revision Required')}
                        className="min-h-[40px] rounded-lg border border-red-200 bg-red-50 px-3.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        Minta Perbaikan
                      </button>
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => void handleVerifySubmission('Approved')}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white hover:bg-[#166534]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Verifikasi &amp; Setujui</span>
                      </button>
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Clock,
  GitBranch,
  History,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
} from 'lucide-react';
import {
  DOCUMENT_CATEGORIES,
  type DocumentApprovalRecord,
  type DocumentRevisionRecord,
  type DocumentSettingRecord,
  type SessionInfo,
  type UnitRecord,
} from '../../shared/schema';
import { api } from '../lib/api';

interface DocumentControlViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  onOpenSop: (sopId: string) => void;
  onOpenWorkInstruction: (wiId: string) => void;
  onOpenDocumentCenter: () => void;
}

export const DocumentControlView: React.FC<DocumentControlViewProps> = ({
  session,
  onToast,
  onOpenSop,
  onOpenWorkInstruction,
  onOpenDocumentCenter,
}) => {
  const [loading, setLoading] = useState(true);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [overview, setOverview] = useState<{
    pendingApprovals: Array<{
      document_type: 'SOP' | 'WORK_INSTRUCTION';
      document_id: string;
      document_number: string;
      title: string;
      unit_id: string;
      version: string;
      status: string;
      updated_at: string;
    }>;
    revisionRequired: Array<{
      document_type: 'SOP' | 'WORK_INSTRUCTION';
      document_id: string;
      document_number: string;
      title: string;
      unit_id: string;
      version: string;
      review_notes: string;
      updated_at: string;
    }>;
    dueForReview: Array<{
      document_type: string;
      document_id: string;
      document_number: string;
      title: string;
      unit_id: string;
      version: string;
      status: string;
      review_date: string;
      days_remaining: number;
    }>;
    overdueReview: Array<{
      document_type: string;
      document_id: string;
      document_number: string;
      title: string;
      unit_id: string;
      version: string;
      status: string;
      review_date: string;
      days_remaining: number;
    }>;
    revisions: DocumentRevisionRecord[];
    approvals: DocumentApprovalRecord[];
    settings: DocumentSettingRecord[];
  } | null>(null);

  const [activeTab, setActiveTab] = useState<'alerts' | 'revisions' | 'approvals' | 'settings'>('alerts');

  // Super Admin settings form
  const [sopPrefix, setSopPrefix] = useState('SOP-LAZ-GA');
  const [ikPrefix, setIkPrefix] = useState('IK-LAZ-GA');
  const [docPrefix, setDocPrefix] = useState('DOC-LAZ-GA');
  const [reminderDays, setReminderDays] = useState('30');
  const [categoriesText, setCategoriesText] = useState(DOCUMENT_CATEGORIES.join(', '));
  const [savingSettings, setSavingSettings] = useState(false);

  const isSuperAdmin = session.user?.role_code === 'SUPER_ADMIN';

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, org] = await Promise.all([
        api.getDocumentControlOverview(),
        api.getOrganizationStructure(),
      ]);
      setOverview(ov);
      setUnits(org.units);

      const getVal = (k: string, fb: string) =>
        ov.settings.find((s) => s.setting_key === k)?.setting_value || fb;
      setSopPrefix(getVal('SOP_NUMBER_PREFIX', 'SOP-LAZ-GA'));
      setIkPrefix(getVal('IK_NUMBER_PREFIX', 'IK-LAZ-GA'));
      setDocPrefix(getVal('DOC_NUMBER_PREFIX', 'DOC-LAZ-GA'));
      setReminderDays(getVal('REVIEW_REMINDER_DAYS', '30'));
      try {
        const parsedCats = JSON.parse(
          getVal('ACTIVE_DOCUMENT_CATEGORIES', JSON.stringify([...DOCUMENT_CATEGORIES]))
        );
        if (Array.isArray(parsedCats)) {
          setCategoriesText(parsedCats.join(', '));
        }
      } catch {
        setCategoriesText(DOCUMENT_CATEGORIES.join(', '));
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat Document Control.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);

  const jumpToDoc = (type: string, id: string) => {
    if (type === 'SOP') onOpenSop(id);
    else if (type === 'WORK_INSTRUCTION') onOpenWorkInstruction(id);
    else onOpenDocumentCenter();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const cats = categoriesText
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      await api.updateDocumentSettings([
        { setting_key: 'SOP_NUMBER_PREFIX', setting_value: sopPrefix.trim() || 'SOP-LAZ-GA' },
        { setting_key: 'IK_NUMBER_PREFIX', setting_value: ikPrefix.trim() || 'IK-LAZ-GA' },
        { setting_key: 'DOC_NUMBER_PREFIX', setting_value: docPrefix.trim() || 'DOC-LAZ-GA' },
        {
          setting_key: 'REVIEW_REMINDER_DAYS',
          setting_value: String(Math.max(7, parseInt(reminderDays, 10) || 30)),
        },
        {
          setting_key: 'ACTIVE_DOCUMENT_CATEGORIES',
          setting_value: JSON.stringify(cats.length > 0 ? cats : [...DOCUMENT_CATEGORIES]),
        },
      ]);
      onToast('Pengaturan penomoran & kategori dokumen berhasil disimpan.');
      await loadOverview();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!overview) return null;

  return (
    <div className="space-y-6">
      {/* Header & Summary Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Document Control & Versioning</h2>
            <p className="mt-1 text-xs text-slate-600">
              Pemantauan antrean persetujuan, pengingat jadwal evaluasi berkala, riwayat revisi,
              serta tata kelola penomoran dokumen GA Lazuardi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 lg:grid-cols-4">
          <div className="rounded-lg border border-red-200 bg-red-50/50 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-red-800">
              <span>Melewati Jadwal Review</span>
              <AlertTriangle className="h-4 w-4 text-red-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-red-700 tabular-nums">
              {overview.overdueReview.length}
            </p>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-amber-800">
              <span>Mendekati Jadwal Review</span>
              <Clock className="h-4 w-4 text-amber-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {overview.dueForReview.length}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-[#F8FAF9] p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Menunggu Persetujuan / Publish</span>
              <Bell className="h-4 w-4 text-[#14532D]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
              {overview.pendingApprovals.length}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-[#F8FAF9] p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Membutuhkan Revisi</span>
              <RotateCcw className="h-4 w-4 text-red-600" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {overview.revisionRequired.length}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {[
            { id: 'alerts', label: 'Antrean & Pengingat Review' },
            { id: 'revisions', label: `Riwayat Revisi (${overview.revisions.length})` },
            { id: 'approvals', label: `Jejak Persetujuan (${overview.approvals.length})` },
            ...(isSuperAdmin
              ? [{ id: 'settings', label: 'Konfigurasi Penomoran & Kategori' }]
              : []),
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === t.id
                  ? 'bg-[#14532D] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'alerts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Pending Approvals */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#14532D]" />
              <h3 className="text-sm font-bold text-slate-900">
                Dokumen Menunggu Review / Approval / Publish
              </h3>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {overview.pendingApprovals.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Tidak ada dokumen yang menunggu persetujuan saat ini.
                </p>
              ) : (
                overview.pendingApprovals.map((item) => (
                  <div key={`${item.document_type}-${item.document_id}`} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {item.document_number} · {unitMap.get(item.unit_id)?.unit_code || item.unit_id} ·{' '}
                        <span className="font-semibold text-amber-700">{item.status}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToDoc(item.document_type, item.document_id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline shrink-0"
                    >
                      <span>Tinjau</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Revision Required */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-red-600" />
              <h3 className="text-sm font-bold text-slate-900">Dokumen Membutuhkan Revisi</h3>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {overview.revisionRequired.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Tidak ada dokumen yang dikembalikan untuk revisi.
                </p>
              ) : (
                overview.revisionRequired.map((item) => (
                  <div key={`${item.document_type}-${item.document_id}`} className="py-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                      <button
                        type="button"
                        onClick={() => jumpToDoc(item.document_type, item.document_id)}
                        className="text-xs font-semibold text-[#14532D] hover:underline shrink-0"
                      >
                        Perbaiki →
                      </button>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {item.document_number} · v{item.version}
                    </p>
                    {item.review_notes && (
                      <p className="mt-1 text-xs text-red-700">Catatan: {item.review_notes}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Overdue Review */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Melewati Jadwal Evaluasi / Review
              </h3>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {overview.overdueReview.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Semua dokumen berada dalam rentang jadwal evaluasi aktif.
                </p>
              ) : (
                overview.overdueReview.map((item) => (
                  <div key={`${item.document_type}-${item.document_id}`} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-red-700">
                        {item.document_number} · Review: {item.review_date} (Terlambat{' '}
                        {Math.abs(item.days_remaining)} hari)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToDoc(item.document_type, item.document_id)}
                      className="text-xs font-semibold text-[#14532D] hover:underline shrink-0"
                    >
                      Buka →
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Due Soon Review */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Mendekati Jadwal Evaluasi ({reminderDays} hari ke depan)
              </h3>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {overview.dueForReview.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Belum ada dokumen yang mendekati jatuh tempo review.
                </p>
              ) : (
                overview.dueForReview.map((item) => (
                  <div key={`${item.document_type}-${item.document_id}`} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-amber-800">
                        {item.document_number} · Review: {item.review_date} ({item.days_remaining}{' '}
                        hari lagi)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToDoc(item.document_type, item.document_id)}
                      className="text-xs font-semibold text-[#14532D] hover:underline shrink-0"
                    >
                      Buka →
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'revisions' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#14532D]" />
            <h3 className="text-sm font-bold text-slate-900">
              Log Revisi & Kontrol Versi (DOCUMENT_REVISIONS)
            </h3>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3">ID Revisi</th>
                  <th className="py-2.5 pr-3">Jenis</th>
                  <th className="py-2.5 pr-3">No. Dokumen</th>
                  <th className="py-2.5 pr-3">Versi</th>
                  <th className="py-2.5 pr-3">Ringkasan Perubahan</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5">Pemohon</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.revisions.map((rev) => (
                  <tr key={rev.revision_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#14532D]">
                      {rev.revision_id}
                    </td>
                    <td className="py-2.5 pr-3">{rev.document_type}</td>
                    <td className="py-2.5 pr-3 font-mono">
                      <button
                        type="button"
                        onClick={() => jumpToDoc(rev.document_type, rev.document_id)}
                        className="font-semibold text-[#14532D] hover:underline"
                      >
                        {rev.document_number}
                      </button>
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">
                      v{rev.version}
                      {rev.previous_version ? ` (← v${rev.previous_version})` : ''}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-800">{rev.change_summary}</td>
                    <td className="py-2.5 pr-3 font-semibold">{rev.status}</td>
                    <td className="py-2.5 text-slate-600">{rev.requested_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'approvals' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#14532D]" />
            <h3 className="text-sm font-bold text-slate-900">
              Catatan Persetujuan & Penerbitan (DOCUMENT_APPROVALS)
            </h3>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3">Waktu</th>
                  <th className="py-2.5 pr-3">Dokumen</th>
                  <th className="py-2.5 pr-3">Aksi & Transisi</th>
                  <th className="py-2.5 pr-3">Aktor</th>
                  <th className="py-2.5">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.approvals.map((apr) => (
                  <tr key={apr.approval_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(apr.timestamp).toLocaleString('id-ID')}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#14532D]">
                      {apr.document_number} (v{apr.version})
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="font-mono font-semibold text-slate-800">{apr.action}</span>{' '}
                      <span className="text-slate-500">
                        ({apr.from_status} → {apr.to_status})
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">
                      {apr.actor_email} · {apr.actor_role}
                    </td>
                    <td className="py-2.5 text-slate-700">{apr.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'settings' && isSuperAdmin && (
        <form
          onSubmit={(e) => void handleSaveSettings(e)}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
        >
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-[#14532D]" />
            <h3 className="text-sm font-bold text-slate-900">
              Konfigurasi Penomoran & Kategori Dokumen (Super Admin)
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Prefix Nomor SOP</label>
              <input
                type="text"
                value={sopPrefix}
                onChange={(e) => setSopPrefix(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Prefix Nomor Instruksi Kerja
              </label>
              <input
                type="text"
                value={ikPrefix}
                onChange={(e) => setIkPrefix(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Prefix Document Center
              </label>
              <input
                type="text"
                value={docPrefix}
                onChange={(e) => setDocPrefix(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Pengingat Review (Hari)
              </label>
              <input
                type="number"
                min={7}
                max={180}
                value={reminderDays}
                onChange={(e) => setReminderDays(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-semibold text-slate-700">
                Kategori Dokumen Aktif (pisahkan dengan koma)
              </label>
              <input
                type="text"
                value={categoriesText}
                onChange={(e) => setCategoriesText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingSettings ? 'Menyimpan...' : 'Simpan Konfigurasi'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

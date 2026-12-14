import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Clock,
  Download,
  FileText,
  Plus,
  Send,
} from 'lucide-react';
import {
  WORK_CATEGORIES,
  type BusinessProcessRecord,
  type SessionInfo,
  type SopDocumentRecord,
  type UnitRecord,
  type UserRecord,
  type WorkAssignmentRecord,
  type WorkLogRecord,
  type WorkOrderRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { fileToBase64 } from './EvidenceAttachments';

interface WorkLogsViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

function calcDurationPreview(start: string, end: string): { minutes: number; error: string | null } {
  const sM = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(start);
  const eM = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(end);
  if (!sM || !eM) return { minutes: 0, error: null };
  const sMin = parseInt(sM[1], 10) * 60 + parseInt(sM[2], 10);
  const eMin = parseInt(eM[1], 10) * 60 + parseInt(eM[2], 10);
  if (eMin < sMin) {
    return { minutes: 0, error: 'Waktu selesai tidak boleh lebih awal dari waktu mulai.' };
  }
  return { minutes: eMin - sMin, error: null };
}

export const WorkLogsView: React.FC<WorkLogsViewProps> = ({ session, onToast }) => {
  const role = session.user?.role_code || 'STAFF';
  const myId = session.user?.user_id || '';
  const isCrossUnit = role === 'SUPER_ADMIN' || role === 'GA_MANAGER';

  const [tab, setTab] = useState<'list' | 'create'>(role === 'STAFF' ? 'create' : 'list');
  const [logs, setLogs] = useState<WorkLogRecord[]>([]);
  const [assignments, setAssignments] = useState<WorkAssignmentRecord[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrderRecord[]>([]);
  const [processes, setProcesses] = useState<BusinessProcessRecord[]>([]);
  const [sops, setSops] = useState<SopDocumentRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterUnit, setFilterUnit] = useState('');
  const [filterUser, setFilterUser] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [saving, setSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [form, setForm] = useState({
    work_date: new Date().toISOString().slice(0, 10),
    work_id: '',
    work_order_id: '',
    process_id: '',
    sop_id: '',
    work_type: 'Daily Routine',
    start_time: '08:00',
    end_time: '09:00',
    activity_description: '',
    result: '',
    obstacles: '',
    follow_up: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [wlRes, waRes, woRes, orgRes, sopRes] = await Promise.all([
        api.getWorkLogs({
          unit_id: filterUnit || undefined,
          user_id: filterUser || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        }),
        api.getWorkAssignments(),
        api.getWorkOrders(),
        api.getOrganizationStructure(),
        api.getSops(),
      ]);
      setLogs(wlRes.workLogs);
      setAssignments(waRes.assignments);
      setWorkOrders(woRes.workOrders);
      setUnits(orgRes.units.filter((u) => u.status !== 'Archived'));
      setUsers(orgRes.users.filter((u) => u.status === 'Aktif'));
      setProcesses(orgRes.businessProcesses);
      setSops(sopRes.sops);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat Work Logs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, filterUnit, filterUser, onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);
  const sopMap = useMemo(() => new Map(sops.map((s) => [s.sop_id, s])), [sops]);

  const durationCalc = calcDurationPreview(form.start_time, form.end_time);

  const handleSaveLog = async (submitNow: boolean) => {
    if (durationCalc.error) {
      onToast(durationCalc.error, 'error');
      return;
    }
    if (!form.activity_description.trim()) {
      onToast('Deskripsi aktivitas wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      const created = await api.createWorkLog({
        ...form,
        unit_id: session.unit?.unit_id,
        submit: submitNow,
      });
      if (photoFile) {
        const base64 = await fileToBase64(photoFile);
        await api.uploadEvidence({
          unit_id: created.workLog.unit_id,
          work_id: form.work_id || undefined,
          work_order_id: form.work_order_id || undefined,
          work_log_id: created.workLog.work_log_id,
          evidence_type: 'Foto Setelah Pekerjaan',
          description: form.activity_description.slice(0, 100),
          file_name: photoFile.name,
          mime_type: photoFile.type,
          file_base64: base64,
        });
      }
      onToast(
        submitNow
          ? 'Work Log tersimpan & langsung diajukan.'
          : 'Work Log tersimpan sebagai Draft.'
      );
      setPhotoFile(null);
      setForm((prev) => ({
        ...prev,
        activity_description: '',
        result: '',
        obstacles: '',
        follow_up: '',
      }));
      setTab('list');
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan Work Log.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitDraft = async (workLogId: string) => {
    try {
      await api.submitWorkLog(workLogId);
      onToast('Work Log diajukan untuk pemeriksaan.');
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengajukan Work Log.', 'error');
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'work_log_id',
      'work_date',
      'unit',
      'petugas',
      'work_type',
      'start_time',
      'end_time',
      'duration_minutes',
      'activity_description',
      'result',
      'obstacles',
      'follow_up',
      'status',
    ];
    const escapeCell = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = logs.map((l) =>
      [
        l.work_log_id,
        l.work_date,
        unitMap.get(l.unit_id)?.unit_name || l.unit_id,
        userMap.get(l.user_id || l.staff_user_id)?.full_name || l.user_id,
        l.work_type,
        l.start_time,
        l.end_time,
        l.duration_minutes,
        l.activity_description,
        l.result,
        l.obstacles,
        l.follow_up,
        l.status,
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lazuardi_work_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalMinutes = logs.reduce((acc, l) => acc + (parseInt(l.duration_minutes || '0', 10) || 0), 0);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Work Logs (Catatan Kerja Harian)</h2>
            <p className="mt-1 text-xs text-slate-500">
              Pencatatan aktivitas kerja harian staf lapangan lengkap dengan durasi otomatis,
              tautan SOP/Penugasan, kendala, dan foto bukti.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold ${
                tab === 'create'
                  ? 'bg-[#14532D] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Plus className="h-4 w-4" />
              <span>Buat Work Log</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('list')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold ${
                tab === 'list'
                  ? 'bg-[#14532D] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FileText className="h-4 w-4" />
              <span>Daftar &amp; Riwayat ({logs.length})</span>
            </button>
          </div>
        </div>
      </div>

      {tab === 'create' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-base font-bold text-slate-900">Form Input Aktivitas Kerja Harian</h3>
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tanggal Kerja *</label>
                <input
                  type="date"
                  value={form.work_date}
                  onChange={(e) => setForm({ ...form, work_date: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Jam Mulai *</label>
                <input
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Jam Selesai *</label>
                <input
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] px-4 py-2.5 text-xs">
              {durationCalc.error ? (
                <span className="font-semibold text-red-700">{durationCalc.error}</span>
              ) : (
                <span className="flex items-center gap-1.5 font-semibold text-[#14532D]">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Durasi Otomatis: {durationCalc.minutes} menit</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Jenis Pekerjaan</label>
                <select
                  value={form.work_type}
                  onChange={(e) => setForm({ ...form, work_type: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                >
                  {WORK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tautkan Penugasan</label>
                <select
                  value={form.work_id}
                  onChange={(e) => {
                    const wa = assignments.find((a) => a.work_id === e.target.value);
                    setForm({
                      ...form,
                      work_id: e.target.value,
                      process_id: wa?.business_process_id || form.process_id,
                      sop_id: wa?.sop_id || form.sop_id,
                    });
                  }}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                >
                  <option value="">-- Tidak terhubung --</option>
                  {assignments
                    .filter((a) => !['Completed', 'Cancelled'].includes(a.status))
                    .map((a) => (
                      <option key={a.work_id} value={a.work_id}>
                        {a.work_number} · {a.title}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tautkan Work Order</label>
                <select
                  value={form.work_order_id}
                  onChange={(e) => setForm({ ...form, work_order_id: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                >
                  <option value="">-- Tidak terhubung --</option>
                  {workOrders
                    .filter((o) => !['Closed', 'Verified'].includes(o.status))
                    .map((o) => (
                      <option key={o.work_order_id} value={o.work_order_id}>
                        {o.ticket_number} · {o.location}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">SOP Terkait</label>
                <select
                  value={form.sop_id}
                  onChange={(e) => setForm({ ...form, sop_id: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                >
                  <option value="">-- Opsional --</option>
                  {sops.map((s) => (
                    <option key={s.sop_id} value={s.sop_id}>
                      {s.document_number} · {s.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Aktivitas yang Dilaksanakan *
              </label>
              <textarea
                rows={3}
                value={form.activity_description}
                onChange={(e) => setForm({ ...form, activity_description: e.target.value })}
                placeholder="Tuliskan detail pekerjaan yang baru saja diselesaikan..."
                className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Hasil Pekerjaan</label>
                <textarea
                  rows={2}
                  value={form.result}
                  onChange={(e) => setForm({ ...form, result: e.target.value })}
                  placeholder="Contoh: Semua titik patroli aman"
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Kendala (jika ada)</label>
                <textarea
                  rows={2}
                  value={form.obstacles}
                  onChange={(e) => setForm({ ...form, obstacles: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tindak Lanjut</label>
                <textarea
                  rows={2}
                  value={form.follow_up}
                  onChange={(e) => setForm({ ...form, follow_up: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Lampirkan Foto / Bukti Kerja (opsional, JPG/PNG/PDF max 4 MB)
              </label>
              <label className="mt-1.5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-[#F4F6F5] px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200">
                <Camera className="h-4 w-4 text-[#14532D]" />
                <span>{photoFile ? photoFile.name : 'Ambil Foto Kamera / Pilih File'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  capture="environment"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={saving || Boolean(durationCalc.error)}
                onClick={() => void handleSaveLog(false)}
                className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Simpan sebagai Draft
              </button>
              <button
                type="button"
                disabled={saving || Boolean(durationCalc.error)}
                onClick={() => void handleSaveLog(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#14532D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>{saving ? 'Menyimpan...' : 'Simpan & Submit'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {isCrossUnit && (
                <select
                  value={filterUnit}
                  onChange={(e) => setFilterUnit(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs"
                >
                  <option value="">Semua Unit GA</option>
                  {units.map((u) => (
                    <option key={u.unit_id} value={u.unit_id}>
                      {u.unit_code} · {u.unit_name}
                    </option>
                  ))}
                </select>
              )}
              {role !== 'STAFF' && (
                <select
                  value={filterUser}
                  onChange={(e) => setFilterUser(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs"
                >
                  <option value="">Semua Petugas</option>
                  {users.map((u) => (
                    <option key={u.user_id} value={u.user_id}>
                      {u.full_name}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-3 text-xs"
                aria-label="Dari tanggal"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-3 text-xs"
                aria-label="Sampai tanggal"
              />
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={logs.length === 0}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-[#F4F6F5] px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Ekspor CSV ({Math.round(totalMinutes / 60 * 10) / 10} jam)</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ) : logs.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Belum ada catatan Work Log yang cocok dengan filter.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F4F6F5] text-slate-600">
                    <th className="px-4 py-3 font-semibold">Tanggal &amp; Jam</th>
                    <th className="px-4 py-3 font-semibold">Petugas &amp; Unit</th>
                    <th className="px-4 py-3 font-semibold">Aktivitas &amp; Hasil</th>
                    <th className="px-4 py-3 font-semibold">Referensi</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((wl) => (
                    <tr key={wl.work_log_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{wl.work_date}</p>
                        <p className="text-[11px] text-slate-500">
                          {wl.start_time}-{wl.end_time} ({wl.duration_minutes} mnt)
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {userMap.get(wl.user_id || wl.staff_user_id)?.full_name || wl.user_id}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {unitMap.get(wl.unit_id)?.unit_name || wl.unit_id} · {wl.work_type}
                        </p>
                      </td>
                      <td className="px-4 py-3 max-w-md">
                        <p className="font-semibold text-slate-900">{wl.activity_description}</p>
                        {wl.result && <p className="mt-0.5 text-slate-600">Hasil: {wl.result}</p>}
                        {wl.obstacles && <p className="mt-0.5 text-amber-700">Kendala: {wl.obstacles}</p>}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        {wl.work_id && <p>WRK: {wl.work_id}</p>}
                        {wl.work_order_id && <p>WO: {wl.work_order_id}</p>}
                        {wl.sop_id && <p>SOP: {sopMap.get(wl.sop_id)?.document_number || wl.sop_id}</p>}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700">{wl.status}</td>
                      <td className="px-4 py-3 text-right">
                        {wl.status === 'Draft' && (wl.user_id === myId || wl.staff_user_id === myId) && (
                          <button
                            type="button"
                            onClick={() => void handleSubmitDraft(wl.work_log_id)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Submit</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};

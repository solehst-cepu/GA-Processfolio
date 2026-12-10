import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import type { AuditLogRecord } from '../../shared/schema';
import { api } from '../lib/api';

interface AuditLogsViewProps {
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const AuditLogsView: React.FC<AuditLogsViewProps> = ({ onToast }) => {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      try {
        const res = await api.getAuditLogs(targetPage, 25);
        setLogs(res.logs);
        setPage(res.page);
        setTotalPages(res.totalPages);
        setTotal(res.total);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal memuat audit log.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    void loadLogs(1);
  }, [loadLogs]);

  const filtered = logs.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.actor_email.toLowerCase().includes(q) ||
      l.summary.toLowerCase().includes(q) ||
      l.entity_id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Jejak Audit Sistem (AUDIT_LOGS)</h2>
          <p className="mt-1 text-xs text-slate-500">
            Catatan kronologis seluruh perubahan data, inisialisasi, dan aktivitas pengguna.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadLogs(page)}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Segarkan</span>
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter aksi, email, atau ringkasan..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-[#14532D] focus:outline-none"
            />
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Total {total} catatan
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Tidak ada catatan audit.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Waktu</th>
                  <th className="py-2.5 pr-4">Aksi</th>
                  <th className="py-2.5 pr-4">Pelaku</th>
                  <th className="py-2.5 pr-4">Entitas</th>
                  <th className="py-2.5">Ringkasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((l) => (
                  <tr key={l.log_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {new Date(l.timestamp).toLocaleString('id-ID')}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-[#14532D] whitespace-nowrap">
                      {l.action}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-700">
                      <p>{l.actor_email}</p>
                      <p className="text-[11px] text-slate-500">{l.actor_role}</p>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {l.entity_type} · {l.entity_id}
                    </td>
                    <td className="py-2.5 text-xs text-slate-700">{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-600">
          <span className="font-mono tabular-nums">
            Halaman {page} dari {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => void loadLogs(page - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => void loadLogs(page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40"
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

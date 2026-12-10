import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Briefcase, Building2, Edit3, ExternalLink, Plus, X } from 'lucide-react';
import type { PositionRecord, SessionInfo, UnitRecord, UserRecord } from '../../shared/schema';
import { api } from '../lib/api';

interface UnitsViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const UnitsView: React.FC<UnitsViewProps> = ({ session, onToast }) => {
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<UnitRecord | null>(null);
  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');
  const [unitDesc, setUnitDesc] = useState('');
  const [unitHeadId, setUnitHeadId] = useState('');

  const [posModalOpen, setPosModalOpen] = useState(false);
  const [posUnitId, setPosUnitId] = useState('');
  const [posCode, setPosCode] = useState('');
  const [posName, setPosName] = useState('');
  const [posLevel, setPosLevel] = useState('Staff');

  const [saving, setSaving] = useState(false);

  const callerRole = session.user?.role_code || 'STAFF';
  const isSuperAdmin = callerRole === 'SUPER_ADMIN';
  const canAddPosition = callerRole === 'SUPER_ADMIN' || callerRole === 'UNIT_HEAD';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, posRes, usrRes] = await Promise.all([
        api.getUnits(),
        api.getPositions(),
        api.getUsers(),
      ]);
      setUnits(uRes.units.filter((u) => u.status !== 'Archived'));
      setPositions(posRes.positions.filter((p) => p.status !== 'Archived'));
      setUsers(usrRes.users.filter((usr) => usr.status === 'Aktif'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat struktur unit.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);
  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);

  const openCreateUnit = () => {
    setEditingUnit(null);
    setUnitCode('');
    setUnitName('');
    setUnitDesc('');
    setUnitHeadId('');
    setUnitModalOpen(true);
  };

  const openEditUnit = (u: UnitRecord) => {
    setEditingUnit(u);
    setUnitCode(u.unit_code);
    setUnitName(u.unit_name);
    setUnitDesc(u.description);
    setUnitHeadId(u.head_user_id);
    setUnitModalOpen(true);
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingUnit) {
        await api.updateUnit(editingUnit.unit_id, {
          unit_name: unitName,
          description: unitDesc,
          head_user_id: unitHeadId,
        });
        onToast(`Unit ${unitName} berhasil diperbarui.`);
      } else {
        await api.createUnit({
          unit_code: unitCode,
          unit_name: unitName,
          head_user_id: unitHeadId,
          description: unitDesc,
        });
        onToast(`Unit baru ${unitName} berhasil dibuat beserta folder Drive.`);
      }
      setUnitModalOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan unit.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openCreatePosition = () => {
    setPosUnitId(callerRole === 'UNIT_HEAD' ? session.user?.unit_id || '' : units[0]?.unit_id || '');
    setPosCode('');
    setPosName('');
    setPosLevel('Staff');
    setPosModalOpen(true);
  };

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createPosition({
        unit_id: posUnitId,
        position_code: posCode,
        position_name: posName,
        level: posLevel,
        reports_to_position_id: '',
      });
      onToast(`Jabatan ${posName} berhasil ditambahkan.`);
      setPosModalOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menambah jabatan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Struktur Unit & Jabatan Organisasi</h2>
          <p className="mt-1 text-xs text-slate-500">
            Pengelolaan dinamis 6 unit utama General Affairs beserta struktur jabatan pada
            worksheet UNITS dan POSITIONS.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {canAddPosition && (
            <button
              type="button"
              onClick={openCreatePosition}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Briefcase className="h-4 w-4" />
              <span>Tambah Jabatan</span>
            </button>
          )}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={openCreateUnit}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Unit</span>
            </button>
          )}
        </div>
      </div>

      {/* Units Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {units.map((u) => {
            const head = userMap.get(u.head_user_id);
            const staffCount = users.filter((usr) => usr.unit_id === u.unit_id).length;
            const posCount = positions.filter((p) => p.unit_id === u.unit_id).length;
            const canEditUnit =
              isSuperAdmin || (callerRole === 'UNIT_HEAD' && session.user?.unit_id === u.unit_id);

            return (
              <div key={u.unit_id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-slate-500">
                        {u.unit_code} · {u.unit_id}
                      </p>
                      <h3 className="mt-1 text-base font-bold text-slate-900">{u.unit_name}</h3>
                    </div>
                    <Building2 className="h-5 w-5 text-[#14532D] shrink-0" />
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{u.description}</p>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Unit Head</span>
                    <span className="font-semibold text-slate-900">
                      {head ? head.full_name : 'Belum ditetapkan'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                    <span>{staffCount} Personel</span>
                    <span>{posCount} Jabatan</span>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    {u.drive_folder_id ? (
                      <a
                        href={`https://drive.google.com/drive/folders/${u.drive_folder_id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                      >
                        <span>Folder Drive</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">Drive belum tertaut</span>
                    )}

                    {canEditUnit && (
                      <button
                        type="button"
                        onClick={() => openEditUnit(u)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Ubah</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Positions Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-bold text-slate-900">Daftar Jabatan (POSITIONS)</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Pemetaan jabatan per unit kerja sebagai dasar Job Description (Phase 2)
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-4">ID</th>
                <th className="py-2.5 pr-4">Kode</th>
                <th className="py-2.5 pr-4">Nama Jabatan</th>
                <th className="py-2.5 pr-4">Unit</th>
                <th className="py-2.5">Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {positions.map((p) => (
                <tr key={p.position_id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-500 tabular-nums">
                    {p.position_id}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-[#14532D]">
                    {p.position_code}
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-slate-900">{p.position_name}</td>
                  <td className="py-2.5 pr-4 text-xs text-slate-600">
                    {unitMap.get(p.unit_id)?.unit_name || p.unit_id}
                  </td>
                  <td className="py-2.5 text-xs text-slate-600">{p.level}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unit Modal */}
      {unitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingUnit ? `Ubah Unit · ${editingUnit.unit_code}` : 'Tambah Unit Baru'}
              </h3>
              <button type="button" onClick={() => setUnitModalOpen(false)} className="rounded-lg p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveUnit} className="mt-4 space-y-4">
              {!editingUnit && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Kode Unit</label>
                  <input
                    type="text"
                    required
                    value={unitCode}
                    onChange={(e) => setUnitCode(e.target.value.toUpperCase())}
                    placeholder="Contoh: HSE"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700">Nama Unit</label>
                <input
                  type="text"
                  required
                  disabled={editingUnit !== null && !isSuperAdmin}
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 focus:border-[#14532D] focus:outline-none"
                />
              </div>
              {isSuperAdmin && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit Head</label>
                  <select
                    value={unitHeadId}
                    onChange={(e) => setUnitHeadId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">Belum ditetapkan</option>
                    {users.map((usr) => (
                      <option key={usr.user_id} value={usr.user_id}>
                        {usr.full_name} ({usr.role_code})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700">Deskripsi Tanggung Jawab</label>
                <textarea
                  rows={3}
                  value={unitDesc}
                  onChange={(e) => setUnitDesc(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setUnitModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Position Modal */}
      {posModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Tambah Jabatan Baru</h3>
              <button type="button" onClick={() => setPosModalOpen(false)} className="rounded-lg p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSavePosition} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Unit</label>
                <select
                  value={posUnitId}
                  disabled={!isSuperAdmin}
                  onChange={(e) => setPosUnitId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 focus:border-[#14532D] focus:outline-none"
                >
                  {units.map((u) => (
                    <option key={u.unit_id} value={u.unit_id}>
                      {u.unit_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Kode Jabatan</label>
                <input
                  type="text"
                  required
                  value={posCode}
                  onChange={(e) => setPosCode(e.target.value.toUpperCase())}
                  placeholder="Contoh: SEC-COORD"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#14532D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Nama Jabatan</label>
                <input
                  type="text"
                  required
                  value={posName}
                  onChange={(e) => setPosName(e.target.value)}
                  placeholder="Koordinator Shift Security"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Level</label>
                <select
                  value={posLevel}
                  onChange={(e) => setPosLevel(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                >
                  <option value="Manager">Manager</option>
                  <option value="Unit Head">Unit Head</option>
                  <option value="Koordinator">Koordinator</option>
                  <option value="Staff">Staff</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPosModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Jabatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

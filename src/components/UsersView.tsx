import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, Edit3, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import type {
  PositionRecord,
  RoleCode,
  SessionInfo,
  UnitRecord,
  UserRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { ConfirmModal } from './ConfirmModal';

interface UsersViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const ROLE_LABELS: Record<RoleCode, string> = {
  SUPER_ADMIN: 'Super Admin',
  GA_MANAGER: 'GA Manager',
  UNIT_HEAD: 'Unit Head',
  STAFF: 'Staff',
};

export const UsersView: React.FC<UsersViewProps> = ({ session, onToast }) => {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('Aktif');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [formEmail, setFormEmail] = useState('');
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState<RoleCode>('STAFF');
  const [formUnitId, setFormUnitId] = useState('');
  const [formPositionId, setFormPositionId] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formStatus, setFormStatus] = useState('Aktif');

  const [archiveTarget, setArchiveTarget] = useState<UserRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserRecord | null>(null);

  const callerRole = session.user?.role_code || 'STAFF';
  const isSuperAdmin = callerRole === 'SUPER_ADMIN';
  const canManage = isSuperAdmin || callerRole === 'UNIT_HEAD';
  const isEditingSelf = Boolean(editingUser && editingUser.user_id === session.user?.user_id);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, unitRes, posRes] = await Promise.all([
        api.getUsers(),
        api.getUnits(),
        api.getPositions(),
      ]);
      setUsers(uRes.users);
      setUnits(unitRes.units.filter((u) => u.status !== 'Archived'));
      setPositions(posRes.positions.filter((p) => p.status !== 'Archived'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.unit_id, u])), [units]);
  const posMap = useMemo(() => new Map(positions.map((p) => [p.position_id, p])), [positions]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (roleFilter !== 'ALL' && u.role_code !== roleFilter) return false;
      if (unitFilter !== 'ALL' && u.unit_id !== unitFilter) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.user_id.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, unitFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFormEmail('');
    setFormName('');
    setFormRole('STAFF');
    setFormUnitId(callerRole === 'UNIT_HEAD' ? session.user?.unit_id || '' : units[0]?.unit_id || '');
    setFormPositionId('');
    setFormPhone('');
    setFormStatus('Aktif');
    setModalOpen(true);
  };

  const openEditModal = (u: UserRecord) => {
    setEditingUser(u);
    setFormEmail(u.email);
    setFormName(u.full_name);
    setFormRole(u.role_code);
    setFormUnitId(u.unit_id);
    setFormPositionId(u.position_id);
    setFormPhone(u.phone);
    setFormStatus(u.status);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingUser) {
        const updatePayload: Parameters<typeof api.updateUser>[1] = {
          full_name: formName,
          position_id: formPositionId,
          phone: formPhone,
          status: formStatus,
        };
        if (isSuperAdmin) {
          updatePayload.role_code = formRole;
          updatePayload.unit_id = formUnitId;
          if (!isEditingSelf) {
            updatePayload.email = formEmail;
          }
        }
        await api.updateUser(editingUser.user_id, updatePayload);
        onToast(`Data pengguna ${formName} berhasil diperbarui.`);
      } else {
        await api.createUser({
          email: formEmail,
          full_name: formName,
          role_code: formRole,
          unit_id: formUnitId,
          position_id: formPositionId,
          phone: formPhone,
        });
        onToast(`Pengguna baru ${formName} berhasil ditambahkan.`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan pengguna.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setSaving(true);
    try {
      await api.updateUser(archiveTarget.user_id, { status: 'Archived' });
      onToast(`Pengguna ${archiveTarget.full_name} diarsipkan (tidak dihapus permanen).`);
      setArchiveTarget(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengarsipkan pengguna.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.deleteUser(deleteTarget.user_id);
      onToast(`Akun pengguna ${deleteTarget.full_name} berhasil dihapus permanen.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus akun pengguna.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const availablePositions = positions.filter((p) => !formUnitId || p.unit_id === formUnitId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Manajemen Pengguna & Hak Akses</h2>
          <p className="mt-1 text-xs text-slate-500">
            Kelola akun Google Workspace Lazuardi, peran (RBAC), unit kerja, dan jabatan pada
            worksheet USERS.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-4 w-4" />
            <span>Tambah Pengguna</span>
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, email, atau User ID..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter role"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-[#14532D] focus:outline-none"
            >
              <option value="ALL">Semua Role</option>
              <option value="SUPER_ADMIN">Super Admin</option>
              <option value="GA_MANAGER">GA Manager</option>
              <option value="UNIT_HEAD">Unit Head</option>
              <option value="STAFF">Staff</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              aria-label="Filter unit"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-[#14532D] focus:outline-none"
            >
              <option value="ALL">Semua Unit</option>
              {units.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.unit_name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter status"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-[#14532D] focus:outline-none"
            >
              <option value="Aktif">Status: Aktif</option>
              <option value="Nonaktif">Status: Nonaktif</option>
              <option value="Archived">Status: Archived</option>
              <option value="ALL">Semua Status</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="mt-5 overflow-x-auto">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-11 animate-pulse rounded bg-slate-100" />
              ))}
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center">
              <p className="text-sm font-medium text-slate-700">Tidak ada pengguna yang cocok.</p>
              <p className="mt-1 text-xs text-slate-500">
                Ubah filter pencarian atau tambahkan akun baru.
              </p>
              {canManage && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Pengguna</span>
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-4">ID</th>
                  <th className="py-3 pr-4">Nama & Email</th>
                  <th className="py-3 pr-4">Role</th>
                  <th className="py-3 pr-4">Unit & Jabatan</th>
                  <th className="py-3 pr-4">Status</th>
                  {canManage && <th className="py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const unit = unitMap.get(u.unit_id);
                  const pos = posMap.get(u.position_id);
                  const canEditRow =
                    callerRole === 'SUPER_ADMIN' ||
                    (callerRole === 'UNIT_HEAD' &&
                      u.unit_id === session.user?.unit_id &&
                      u.role_code === 'STAFF');

                  return (
                    <tr key={u.user_id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-mono text-xs text-slate-500 tabular-nums">
                        {u.user_id}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">{u.full_name}</p>
                        <p className="font-mono text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {ROLE_LABELS[u.role_code] || u.role_code}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="text-xs font-medium text-slate-800">
                          {unit ? unit.unit_name : u.unit_id || '-'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {pos ? pos.position_name : u.position_id || '-'}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`text-xs font-semibold ${
                            u.status === 'Aktif'
                              ? 'text-emerald-700'
                              : u.status === 'Nonaktif'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      {canManage && (
                        <td className="py-3 text-right">
                          {canEditRow ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Ubah</span>
                              </button>
                              {u.status !== 'Archived' &&
                                u.user_id !== session.user?.user_id && (
                                  <button
                                    type="button"
                                    onClick={() => setArchiveTarget(u)}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-50"
                                  >
                                    <Archive className="h-3.5 w-3.5" />
                                    <span>Arsip</span>
                                  </button>
                                )}
                              {isSuperAdmin && u.user_id !== session.user?.user_id && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(u)}
                                  className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Hapus</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? `Ubah Pengguna · ${editingUser.user_id}` : 'Tambah Pengguna Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Email Google Workspace
                </label>
                <input
                  type="email"
                  required
                  disabled={editingUser !== null && (!isSuperAdmin || isEditingSelf)}
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="nama@lazuardi.sch.id"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 focus:border-[#14532D] focus:outline-none"
                />
                {editingUser && isSuperAdmin && !isEditingSelf && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Super Admin dapat mengoreksi email akun apabila terdapat kesalahan input.
                  </p>
                )}
                {isEditingSelf && (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Email, role, dan status akun yang sedang digunakan login tidak dapat diubah.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Nama lengkap karyawan"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Role</label>
                  <select
                    value={formRole}
                    disabled={!isSuperAdmin || isEditingSelf}
                    onChange={(e) => setFormRole(e.target.value as RoleCode)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="STAFF">Staff</option>
                    <option value="UNIT_HEAD">Unit Head</option>
                    <option value="GA_MANAGER">GA Manager</option>
                    <option value="SUPER_ADMIN">Super Admin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit Kerja</label>
                  <select
                    value={formUnitId}
                    disabled={!isSuperAdmin}
                    onChange={(e) => {
                      setFormUnitId(e.target.value);
                      setFormPositionId('');
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">Pilih Unit</option>
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>
                        {u.unit_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Jabatan</label>
                  <select
                    value={formPositionId}
                    onChange={(e) => setFormPositionId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">Pilih Jabatan</option>
                    {availablePositions.map((p) => (
                      <option key={p.position_id} value={p.position_id}>
                        {p.position_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Nomor Telepon</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="08..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>

              {editingUser && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Status Akun</label>
                  <select
                    value={formStatus}
                    disabled={isEditingSelf}
                    onChange={(e) => setFormStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Nonaktif">Nonaktif</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={archiveTarget !== null}
        title="Arsipkan Akun Pengguna?"
        description={
          archiveTarget
            ? `Akun ${archiveTarget.full_name} (${archiveTarget.email}) akan diubah statusnya menjadi Archived dan tidak dapat mengakses sistem lagi. Riwayat audit tetap terjaga.`
            : ''
        }
        confirmLabel="Arsipkan"
        tone="danger"
        loading={saving}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => void handleConfirmArchive()}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title="Hapus Akun Pengguna Permanen?"
        description={
          deleteTarget
            ? `Akun ${deleteTarget.full_name} (${deleteTarget.email}) beserta penempatan jabatannya akan dihapus permanen dari worksheet USERS dan EMPLOYEE_ASSIGNMENTS. Riwayat log audit tetap tersimpan.`
            : ''
        }
        confirmLabel="Hapus Permanen"
        tone="danger"
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};

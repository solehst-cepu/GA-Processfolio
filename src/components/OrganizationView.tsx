import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Briefcase,
  Building2,
  Check,
  ChevronRight,
  CornerDownRight,
  Edit3,
  ExternalLink,
  FileText,
  GitBranch,
  Network,
  Plus,
  Power,
  RotateCcw,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  POSITION_LEVELS,
  type BusinessProcessRecord,
  type EmployeeAssignmentRecord,
  type JobDescriptionRecord,
  type PositionRecord,
  type SessionInfo,
  type UnitRecord,
  type UserRecord,
} from '../../shared/schema';
import { api } from '../lib/api';
import { ConfirmModal } from './ConfirmModal';

interface OrganizationViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  onOpenJobDescriptions?: (jdId?: string) => void;
  onOpenBusinessProcesses?: (processId?: string) => void;
}

type OrgSubTab = 'structure' | 'units_positions' | 'assignments';

export const OrganizationView: React.FC<OrganizationViewProps> = ({
  session,
  onToast,
  onOpenJobDescriptions,
  onOpenBusinessProcesses,
}) => {
  const [subTab, setSubTab] = useState<OrgSubTab>('structure');
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [assignments, setAssignments] = useState<EmployeeAssignmentRecord[]>([]);
  const [jds, setJds] = useState<JobDescriptionRecord[]>([]);
  const [bps, setBps] = useState<BusinessProcessRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [unitFilter, setUnitFilter] = useState('ALL');
  const [selectedPosition, setSelectedPosition] = useState<PositionRecord | null>(null);

  // Unit Modal
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<UnitRecord | null>(null);
  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');
  const [unitDesc, setUnitDesc] = useState('');
  const [unitHeadId, setUnitHeadId] = useState('');

  // Position Modal
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [editingPos, setEditingPos] = useState<PositionRecord | null>(null);
  const [posUnitId, setPosUnitId] = useState('');
  const [posCode, setPosCode] = useState('');
  const [posName, setPosName] = useState('');
  const [posLevel, setPosLevel] = useState('Staff');
  const [posSuperiorId, setPosSuperiorId] = useState('');
  const [posPurpose, setPosPurpose] = useState('');

  // Assignment Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignUserId, setAssignUserId] = useState('');
  const [assignPositionId, setAssignPositionId] = useState('');
  const [assignType, setAssignType] = useState<'Utama' | 'Tambahan'>('Utama');
  const [assignStartDate, setAssignStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [assignNotes, setAssignNotes] = useState('');

  // Confirm Dialog
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    tone?: 'danger' | 'primary';
    confirmLabel?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const [saving, setSaving] = useState(false);

  // Super Admin Hierarchy Edit Mode State
  const [hierarchyEditMode, setHierarchyEditMode] = useState(false);
  const [draftUnits, setDraftUnits] = useState<UnitRecord[]>([]);
  const [draftPositions, setDraftPositions] = useState<PositionRecord[]>([]);
  const [savingHierarchy, setSavingHierarchy] = useState(false);
  const [initExecLoading, setInitExecLoading] = useState(false);

  const callerRole = session.user?.role_code || 'STAFF';
  const isSuperAdmin = callerRole === 'SUPER_ADMIN';
  const canManageOrg = callerRole === 'SUPER_ADMIN' || callerRole === 'UNIT_HEAD';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getOrganizationStructure();
      setUnits(res.units);
      setPositions(res.positions);
      setUsers(res.users);
      setAssignments(res.assignments);
      setJds(res.jobDescriptions);
      setBps(res.businessProcesses);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat struktur organisasi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeUnits = hierarchyEditMode ? draftUnits : units;
  const activePositions = hierarchyEditMode ? draftPositions : positions;

  const userMap = useMemo(() => new Map(users.map((u) => [u.user_id, u])), [users]);
  const unitMap = useMemo(() => new Map(activeUnits.map((u) => [u.unit_id, u])), [activeUnits]);
  const posMap = useMemo(() => new Map(activePositions.map((p) => [p.position_id, p])), [activePositions]);

  const activeUsersByPosition = useMemo(() => {
    const map = new Map<string, UserRecord[]>();
    const seen = new Set<string>();

    // Primary via USERS.position_id
    for (const u of users) {
      if (u.status !== 'Aktif' || !u.position_id) continue;
      const list = map.get(u.position_id) ?? [];
      list.push(u);
      map.set(u.position_id, list);
      seen.add(`${u.user_id}:${u.position_id}`);
    }

    // Additional active assignments
    for (const asg of assignments) {
      if (asg.status !== 'Aktif') continue;
      const key = `${asg.user_id}:${asg.position_id}`;
      if (seen.has(key)) continue;
      const u = userMap.get(asg.user_id);
      if (u && u.status === 'Aktif') {
        const list = map.get(asg.position_id) ?? [];
        list.push(u);
        map.set(asg.position_id, list);
        seen.add(key);
      }
    }
    return map;
  }, [users, assignments, userMap]);

  const parseOrder = (raw?: string) => {
    const n = parseInt((raw || '').trim(), 10);
    return Number.isFinite(n) && n > 0 ? n : Number.MAX_SAFE_INTEGER;
  };

  const levelRank = useCallback((lvl: string) => {
    const normalized = lvl.trim().toLowerCase();
    if (normalized === 'direktur') return 1;
    if (normalized === 'deputy general manager' || normalized === 'deputy gm') return 2;
    if (normalized === 'manager') return 3;
    if (normalized === 'unit head') return 4;
    if (normalized === 'koordinator') return 5;
    if (normalized === 'staff') return 6;
    return 7;
  }, []);

  const isExecutiveLevel = useCallback((lvl: string) => {
    const normalized = lvl.trim().toLowerCase();
    return (
      normalized === 'direktur' ||
      normalized === 'deputy general manager' ||
      normalized === 'deputy gm' ||
      normalized === 'manager'
    );
  }, []);

  const sortUnitsList = useCallback(
    (list: UnitRecord[]) =>
      [...list].sort((a, b) => {
        const diff = parseOrder(a.hierarchy_order) - parseOrder(b.hierarchy_order);
        if (diff !== 0) return diff;
        return a.unit_id.localeCompare(b.unit_id);
      }),
    []
  );

  const sortPositionsList = useCallback(
    (list: PositionRecord[]) =>
      [...list].sort((a, b) => {
        const diff = parseOrder(a.hierarchy_order) - parseOrder(b.hierarchy_order);
        if (diff !== 0) return diff;
        const lvlDiff = levelRank(a.level) - levelRank(b.level);
        if (lvlDiff !== 0) return lvlDiff;
        return a.position_code.localeCompare(b.position_code);
      }),
    [levelRank]
  );

  const sortedUnits = useMemo(() => sortUnitsList(activeUnits), [activeUnits, sortUnitsList]);

  const filteredPositions = useMemo(() => {
    return sortPositionsList(
      activePositions.filter((p) => unitFilter === 'ALL' || p.unit_id === unitFilter)
    );
  }, [activePositions, unitFilter, sortPositionsList]);

  const directorPosition = useMemo(() => {
    return (
      activePositions.find(
        (p) =>
          p.position_code.toUpperCase() === 'DIR' ||
          p.level.trim().toLowerCase() === 'direktur' ||
          p.position_name.trim().toLowerCase() === 'direktur'
      ) ?? null
    );
  }, [activePositions]);

  const deputyGmPosition = useMemo(() => {
    return (
      activePositions.find(
        (p) =>
          p.position_code.toUpperCase() === 'DGM' ||
          p.level.trim().toLowerCase() === 'deputy general manager' ||
          p.position_name.toLowerCase().includes('deputy general manager') ||
          p.position_name.toLowerCase().includes('deputy gm')
      ) ?? null
    );
  }, [activePositions]);

  const topManagerPosition = useMemo(() => {
    return (
      activePositions.find(
        (p) =>
          p.position_id === 'POS-0001' ||
          p.position_code.toUpperCase() === 'GA-MGR' ||
          p.position_name.toLowerCase().includes('ga manager') ||
          (!p.reports_to_position_id &&
            p.level === 'Manager' &&
            p.position_id !== directorPosition?.position_id &&
            p.position_id !== deputyGmPosition?.position_id)
      ) ?? null
    );
  }, [activePositions, directorPosition?.position_id, deputyGmPosition?.position_id]);

  // Dynamic Executive Spine Positions (Direktur -> Deputy GM -> Manager / custom top-level nodes)
  const executivePositions = useMemo(() => {
    const list = activePositions.filter(
      (p) =>
        p.status !== 'Archived' &&
        (isExecutiveLevel(p.level) ||
          p.position_id === directorPosition?.position_id ||
          p.position_id === deputyGmPosition?.position_id ||
          p.position_id === topManagerPosition?.position_id)
    );
    return sortPositionsList(list);
  }, [
    activePositions,
    isExecutiveLevel,
    directorPosition?.position_id,
    deputyGmPosition?.position_id,
    topManagerPosition?.position_id,
    sortPositionsList,
  ]);

  const executivePositionIds = useMemo(
    () => new Set(executivePositions.map((p) => p.position_id)),
    [executivePositions]
  );

  // Build ordered executive tiers top-down by reports_to_position_id
  const executiveTiers = useMemo(() => {
    const tiers: PositionRecord[][] = [];
    const placed = new Set<string>();

    const roots = sortPositionsList(
      executivePositions.filter(
        (p) => !p.reports_to_position_id || !executivePositionIds.has(p.reports_to_position_id)
      )
    );

    let currentTier = roots.length > 0 ? roots : executivePositions.slice(0, 1);
    while (currentTier.length > 0) {
      tiers.push(currentTier);
      currentTier.forEach((p) => placed.add(p.position_id));
      const parentIds = new Set(currentTier.map((p) => p.position_id));
      const nextTier = sortPositionsList(
        executivePositions.filter(
          (p) => !placed.has(p.position_id) && parentIds.has(p.reports_to_position_id)
        )
      );
      currentTier = nextTier;
    }

    const leftovers = sortPositionsList(executivePositions.filter((p) => !placed.has(p.position_id)));
    if (leftovers.length > 0) {
      tiers.push(leftovers);
    }
    return tiers;
  }, [executivePositions, executivePositionIds, sortPositionsList]);

  const wouldCreateCycle = useCallback(
    (sourceList: PositionRecord[], childId: string, candidateParentId: string) => {
      if (!candidateParentId) return false;
      if (childId === candidateParentId) return true;
      const parentLookup = new Map(sourceList.map((p) => [p.position_id, p.reports_to_position_id]));
      const visited = new Set<string>([childId]);
      let cur: string | undefined = candidateParentId;
      while (cur) {
        if (visited.has(cur)) return true;
        visited.add(cur);
        cur = parentLookup.get(cur);
      }
      return false;
    },
    []
  );

  const enterHierarchyEditMode = () => {
    if (!isSuperAdmin) return;
    const orderedUnits = sortUnitsList(units).map((u, idx) => ({
      ...u,
      hierarchy_order: u.hierarchy_order?.trim() ? u.hierarchy_order : String(idx + 1),
    }));
    const orderedPositions = sortPositionsList(positions).map((p, idx) => ({
      ...p,
      hierarchy_order: p.hierarchy_order?.trim() ? p.hierarchy_order : String(idx + 1),
    }));
    setDraftUnits(orderedUnits);
    setDraftPositions(orderedPositions);
    setSelectedPosition(null);
    setHierarchyEditMode(true);
  };

  const cancelHierarchyEditMode = () => {
    setHierarchyEditMode(false);
    setDraftUnits([]);
    setDraftPositions([]);
  };

  const handleInitExecutives = async () => {
    if (!isSuperAdmin) return;
    setInitExecLoading(true);
    try {
      const res = await api.initExecutiveHierarchy();
      const refreshed = await api.getOrganizationStructure();
      setUnits(refreshed.units);
      setPositions(refreshed.positions);
      setUsers(refreshed.users);
      setAssignments(refreshed.assignments);
      setJds(refreshed.jobDescriptions);
      setBps(refreshed.businessProcesses);
      setDraftUnits(
        sortUnitsList(refreshed.units).map((u, idx) => ({
          ...u,
          hierarchy_order: u.hierarchy_order?.trim() ? u.hierarchy_order : String(idx + 1),
        }))
      );
      setDraftPositions(
        sortPositionsList(refreshed.positions).map((p, idx) => ({
          ...p,
          hierarchy_order: p.hierarchy_order?.trim() ? p.hierarchy_order : String(idx + 1),
        }))
      );
      onToast(
        res.createdCount > 0
          ? 'Posisi Direktur & Deputy General Manager berhasil ditambahkan ke database agar dapat diatur.'
          : 'Posisi pimpinan sudah terdaftar dan disinkronkan.'
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Gagal mendaftarkan posisi pimpinan ke database.',
        'error'
      );
    } finally {
      setInitExecLoading(false);
    }
  };

  const updateDraftPosition = (
    positionId: string,
    patch: Partial<Pick<PositionRecord, 'unit_id' | 'level' | 'reports_to_position_id' | 'hierarchy_order'>>
  ) => {
    setDraftPositions((prev) => {
      if (
        patch.reports_to_position_id !== undefined &&
        wouldCreateCycle(prev, positionId, patch.reports_to_position_id)
      ) {
        onToast('Perubahan ditolak: garis pelaporan tidak boleh membentuk siklus melingkar.', 'error');
        return prev;
      }
      return prev.map((p) => (p.position_id === positionId ? { ...p, ...patch } : p));
    });
  };

  const movePositionOrder = (positionId: string, direction: -1 | 1, scopeIds: string[]) => {
    if (scopeIds.length < 2) return;
    const idx = scopeIds.indexOf(positionId);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= scopeIds.length) return;

    const reordered = [...scopeIds];
    [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];

    const orderById = new Map<string, string>();
    reordered.forEach((id, i) => orderById.set(id, String(i + 1)));

    setDraftPositions((prev) =>
      prev.map((p) =>
        orderById.has(p.position_id) ? { ...p, hierarchy_order: orderById.get(p.position_id)! } : p
      )
    );
  };

  const moveUnitOrder = (unitId: string, direction: -1 | 1) => {
    const orderedIds = sortedUnits.map((u) => u.unit_id);
    const idx = orderedIds.indexOf(unitId);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= orderedIds.length) return;

    [orderedIds[idx], orderedIds[swapIdx]] = [orderedIds[swapIdx], orderedIds[idx]];
    const orderById = new Map<string, string>();
    orderedIds.forEach((id, i) => orderById.set(id, String(i + 1)));

    setDraftUnits((prev) =>
      prev.map((u) =>
        orderById.has(u.unit_id) ? { ...u, hierarchy_order: orderById.get(u.unit_id)! } : u
      )
    );
  };

  const hierarchyChangesCount = useMemo(() => {
    if (!hierarchyEditMode) return 0;
    const origUnitMap = new Map(units.map((u) => [u.unit_id, u]));
    const origPosMap = new Map(positions.map((p) => [p.position_id, p]));
    let count = 0;

    for (const du of draftUnits) {
      const orig = origUnitMap.get(du.unit_id);
      if (orig && (orig.hierarchy_order || '') !== (du.hierarchy_order || '')) count++;
    }
    for (const dp of draftPositions) {
      const orig = origPosMap.get(dp.position_id);
      if (
        orig &&
        (orig.unit_id !== dp.unit_id ||
          orig.level !== dp.level ||
          orig.reports_to_position_id !== dp.reports_to_position_id ||
          (orig.hierarchy_order || '') !== (dp.hierarchy_order || ''))
      ) {
        count++;
      }
    }
    return count;
  }, [hierarchyEditMode, draftUnits, draftPositions, units, positions]);

  const handleSaveHierarchy = async () => {
    if (!isSuperAdmin) return;
    const origUnitMap = new Map(units.map((u) => [u.unit_id, u]));
    const origPosMap = new Map(positions.map((p) => [p.position_id, p]));

    const changedUnits = draftUnits
      .filter((du) => {
        const orig = origUnitMap.get(du.unit_id);
        return orig && (orig.hierarchy_order || '') !== (du.hierarchy_order || '');
      })
      .map((du) => ({
        unit_id: du.unit_id,
        hierarchy_order: du.hierarchy_order || '',
      }));

    const changedPositions = draftPositions
      .filter((dp) => {
        const orig = origPosMap.get(dp.position_id);
        return (
          orig &&
          (orig.unit_id !== dp.unit_id ||
            orig.level !== dp.level ||
            orig.reports_to_position_id !== dp.reports_to_position_id ||
            (orig.hierarchy_order || '') !== (dp.hierarchy_order || ''))
        );
      })
      .map((dp) => ({
        position_id: dp.position_id,
        unit_id: dp.unit_id,
        level: dp.level,
        reports_to_position_id: dp.reports_to_position_id,
        hierarchy_order: dp.hierarchy_order || '',
      }));

    if (changedUnits.length === 0 && changedPositions.length === 0) {
      setHierarchyEditMode(false);
      onToast('Tidak ada perubahan susunan hierarki.');
      return;
    }

    setSavingHierarchy(true);
    try {
      await api.updateOrganizationHierarchy({
        units: changedUnits,
        positions: changedPositions,
      });
      setHierarchyEditMode(false);
      await loadData();
      onToast('Susunan bagan struktur hierarki berhasil diperbarui dan disimpan.');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Gagal menyimpan susunan bagan struktur hierarki.',
        'error'
      );
    } finally {
      setSavingHierarchy(false);
    }
  };

  // Unit handlers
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
        onToast(`Unit baru ${unitName} berhasil ditambahkan beserta folder Drive.`);
      }
      setUnitModalOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan unit.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleUnitStatus = (u: UnitRecord) => {
    const nextStatus = u.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
    setConfirmState({
      open: true,
      title: `${nextStatus === 'Nonaktif' ? 'Nonaktifkan' : 'Aktifkan'} Unit ${u.unit_name}?`,
      message:
        nextStatus === 'Nonaktif'
          ? 'Unit yang dinonaktifkan tidak akan tampil sebagai unit operasional aktif, namun seluruh histori dokumen tetap tersimpan.'
          : 'Unit akan diaktifkan kembali dalam struktur General Affairs.',
      onConfirm: async () => {
        await api.updateUnit(u.unit_id, { status: nextStatus });
        onToast(`Status unit ${u.unit_name} diubah menjadi ${nextStatus}.`);
        await loadData();
      },
    });
  };

  const handleDeleteUnit = (u: UnitRecord) => {
    if (!isSuperAdmin) return;
    setConfirmState({
      open: true,
      title: `Hapus Unit ${u.unit_name}?`,
      message: `Unit ${u.unit_name} (${u.unit_code}) akan dihapus permanen dari database. Pastikan tidak ada personel aktif, jabatan, atau dokumen proses aktif yang masih tertaut pada unit ini.`,
      tone: 'danger',
      confirmLabel: 'Hapus Permanen',
      onConfirm: async () => {
        await api.deleteUnit(u.unit_id);
        if (hierarchyEditMode) {
          setDraftUnits((prev) => prev.filter((item) => item.unit_id !== u.unit_id));
        }
        onToast(`Unit ${u.unit_name} berhasil dihapus.`);
        await loadData();
      },
    });
  };

  // Position handlers
  const openCreatePosition = (defaultUnitId?: string) => {
    setEditingPos(null);
    setPosUnitId(
      defaultUnitId ||
        (callerRole === 'UNIT_HEAD' ? session.user?.unit_id || '' : units[0]?.unit_id || '')
    );
    setPosCode('');
    setPosName('');
    setPosLevel('Staff');
    setPosSuperiorId(topManagerPosition?.position_id || '');
    setPosPurpose('');
    setPosModalOpen(true);
  };

  const openEditPosition = (p: PositionRecord) => {
    setEditingPos(p);
    setPosUnitId(p.unit_id);
    setPosCode(p.position_code);
    setPosName(p.position_name);
    setPosLevel(p.level);
    setPosSuperiorId(p.reports_to_position_id);
    setPosPurpose(p.purpose || '');
    setPosModalOpen(true);
  };

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingPos) {
        const res = await api.updatePosition(editingPos.position_id, {
          unit_id: posUnitId,
          position_code: posCode,
          position_name: posName,
          level: posLevel,
          reports_to_position_id: posSuperiorId,
          purpose: posPurpose,
        });
        if (hierarchyEditMode) {
          setDraftPositions((prev) =>
            prev.map((p) => (p.position_id === res.position.position_id ? res.position : p))
          );
        }
        onToast(`Jabatan ${posName} berhasil diperbarui.`);
      } else {
        const res = await api.createPosition({
          unit_id: posUnitId,
          position_code: posCode,
          position_name: posName,
          level: posLevel,
          reports_to_position_id: posSuperiorId,
          purpose: posPurpose,
        });
        if (hierarchyEditMode) {
          setDraftPositions((prev) => [...prev, res.position]);
        }
        onToast(`Jabatan baru ${posName} berhasil ditambahkan.`);
      }
      setPosModalOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan jabatan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePositionStatus = (p: PositionRecord) => {
    const nextStatus = p.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
    setConfirmState({
      open: true,
      title: `${nextStatus === 'Nonaktif' ? 'Nonaktifkan' : 'Aktifkan'} Jabatan ${p.position_name}?`,
      message: 'Histori Job Description dan penempatan pegawai sebelumnya tetap terjaga di database.',
      onConfirm: async () => {
        await api.updatePosition(p.position_id, { status: nextStatus });
        onToast(`Jabatan ${p.position_name} berstatus ${nextStatus}.`);
        await loadData();
      },
    });
  };

  const handleDeletePosition = (p: PositionRecord) => {
    if (!isSuperAdmin) return;
    setConfirmState({
      open: true,
      title: `Hapus Jabatan ${p.position_name}?`,
      message: `Jabatan ${p.position_name} (${p.position_code}) akan dihapus permanen dari database. Jabatan bawahan langsung (jika ada) akan otomatis diarahkan ke atasan jabatan ini, dan pastikan tidak ada personel aktif pada jabatan ini.`,
      tone: 'danger',
      confirmLabel: 'Hapus Jabatan',
      onConfirm: async () => {
        const res = await api.deletePosition(p.position_id);
        if (hierarchyEditMode) {
          setDraftPositions((prev) =>
            prev
              .filter((item) => item.position_id !== p.position_id)
              .map((item) =>
                item.reports_to_position_id === p.position_id
                  ? { ...item, reports_to_position_id: p.reports_to_position_id || '' }
                  : item
              )
          );
        }
        onToast(
          res.reparentedChildrenCount && res.reparentedChildrenCount > 0
            ? `Jabatan ${p.position_name} dihapus (${res.reparentedChildrenCount} jabatan bawahan otomatis disesuaikan atasannya).`
            : `Jabatan ${p.position_name} berhasil dihapus.`
        );
        await loadData();
      },
    });
  };

  // Assignment handlers
  const openCreateAssignment = (presetPositionId?: string) => {
    const eligibleUsers = users.filter((u) => u.status === 'Aktif');
    const eligiblePositions = positions.filter(
      (p) => p.status === 'Aktif' && (isSuperAdmin || p.unit_id === session.user?.unit_id)
    );
    setAssignUserId(eligibleUsers[0]?.user_id || '');
    setAssignPositionId(presetPositionId || eligiblePositions[0]?.position_id || '');
    setAssignType('Utama');
    setAssignStartDate(new Date().toISOString().slice(0, 10));
    setAssignNotes('');
    setAssignModalOpen(true);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createAssignment({
        user_id: assignUserId,
        position_id: assignPositionId,
        assignment_type: assignType,
        is_primary: assignType === 'Utama',
        start_date: assignStartDate,
        notes: assignNotes,
      });
      onToast('Penempatan pegawai berhasil disimpan ke Google Sheets.');
      setAssignModalOpen(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan penempatan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEndAssignment = (a: EmployeeAssignmentRecord) => {
    setConfirmState({
      open: true,
      title: 'Akhiri Penempatan Pegawai?',
      message: `Penempatan ${userMap.get(a.user_id)?.full_name || a.user_id} pada ${
        posMap.get(a.position_id)?.position_name || a.position_id
      } akan ditandai selesai.`,
      onConfirm: async () => {
        await api.updateAssignment(a.assignment_id, { status: 'Selesai' });
        onToast('Penempatan berhasil diselesaikan.');
        await loadData();
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-tabs */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Organization &amp; Position Management
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Hierarki General Affairs Lazuardi, struktur unit dinamis, relasi jabatan, dan
              riwayat penempatan personel.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {canManageOrg && (
              <>
                <button
                  type="button"
                  onClick={() => openCreatePosition()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>Tambah Jabatan</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateAssignment()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Tempatkan Pegawai</span>
                </button>
              </>
            )}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={openCreateUnit}
                className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Unit</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {[
            { id: 'structure' as const, label: 'Bagan Struktur Hierarki', icon: Network },
            { id: 'units_positions' as const, label: 'Unit & Daftar Jabatan', icon: Building2 },
            { id: 'assignments' as const, label: 'Penempatan & Mutasi Pegawai', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#14532D] text-white'
                    : 'bg-[#F4F6F5] text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
      ) : (
        <>
          {/* TAB 1: HIERARCHICAL ORG CHART */}
          {subTab === 'structure' && (
            <div className="space-y-6">
              {/* Super Admin Hierarchy Adjustment Toolbar */}
              {isSuperAdmin && (
                <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      {hierarchyEditMode
                        ? 'Mode Edit Susunan Bagan Struktur Hierarki Aktif'
                        : 'Kontrol Susunan Bagan Struktur Hierarki (Super Admin)'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {hierarchyEditMode
                        ? 'Atur urutan posisi (↑/↓), urutan unit (←/→), level jabatan, unit kerja, atau garis pelaporan "Melapor Ke" langsung pada bagan di bawah lalu simpan.'
                        : 'Aktifkan mode edit jika posisi pimpinan, atasan langsung, atau urutan unit pada bagan perlu diperbaiki.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!hierarchyEditMode ? (
                      <button
                        type="button"
                        onClick={enterHierarchyEditMode}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Atur Susunan Hierarki</span>
                      </button>
                    ) : (
                      <>
                        {(!directorPosition || !deputyGmPosition) && (
                          <button
                            type="button"
                            disabled={initExecLoading || savingHierarchy}
                            onClick={() => void handleInitExecutives()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>
                              {initExecLoading
                                ? 'Mendaftarkan...'
                                : 'Daftarkan Direktur & DGM ke DB'}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={savingHierarchy}
                          onClick={cancelHierarchyEditMode}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Batal</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingHierarchy}
                          onClick={() => void handleSaveHierarchy()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50 whitespace-nowrap"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>
                            {savingHierarchy
                              ? 'Menyimpan...'
                              : hierarchyChangesCount > 0
                                ? `Simpan Susunan (${hierarchyChangesCount})`
                                : 'Simpan Susunan'}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Executive Hierarchy Spine (Dynamic based on reports_to_position_id & hierarchy_order) */}
              <div className="flex flex-col items-center">
                {!directorPosition && (
                  <>
                    <div className="w-full max-w-md rounded-xl border border-slate-300 bg-white p-4 text-left">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-[11px] font-semibold text-slate-500">
                            DIR · Pimpinan Eksekutif Lazuardi
                          </p>
                          <h3 className="mt-1 text-base font-bold text-slate-900">Direktur</h3>
                        </div>
                        {hierarchyEditMode && isSuperAdmin && (
                          <button
                            type="button"
                            disabled={initExecLoading}
                            onClick={() => void handleInitExecutives()}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-[#14532D] hover:bg-slate-50 shrink-0"
                          >
                            Aktifkan Edit
                          </button>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600">
                        Menetapkan arah strategis, kebijakan institusi, dan pengawasan manajemen
                        puncak Sekolah Lazuardi.
                      </p>
                      <div className="mt-2.5 border-t border-slate-100 pt-2 text-xs text-slate-700">
                        Pejabat: <span className="font-semibold text-slate-900">Mustafa Kamil</span>
                      </div>
                    </div>
                    <div className="h-5 w-px bg-slate-300" aria-hidden="true" />
                  </>
                )}

                {!deputyGmPosition && (
                  <>
                    <div className="w-full max-w-md rounded-xl border border-slate-300 bg-white p-4 text-left">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-[11px] font-semibold text-slate-500">
                            DGM · Melapor ke Direktur
                          </p>
                          <h3 className="mt-1 text-base font-bold text-slate-900">
                            Deputy General Manager
                          </h3>
                        </div>
                        {hierarchyEditMode && isSuperAdmin && (
                          <button
                            type="button"
                            disabled={initExecLoading}
                            onClick={() => void handleInitExecutives()}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-[#14532D] hover:bg-slate-50 shrink-0"
                          >
                            Aktifkan Edit
                          </button>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600">
                        Mengkoordinasikan manajemen operasional sekolah dan membawahi langsung
                        General Affairs Manager.
                      </p>
                      <div className="mt-2.5 border-t border-slate-100 pt-2 text-xs text-slate-700">
                        Pejabat: <span className="font-semibold text-slate-900">Andini Fitriani</span>
                      </div>
                    </div>
                    <div className="h-5 w-px bg-slate-300" aria-hidden="true" />
                  </>
                )}

                {executiveTiers.map((tier, tierIdx) => {
                  const tierIds = tier.map((t) => t.position_id);
                  return (
                    <React.Fragment key={`exec-tier-${tierIdx}`}>
                      <div
                        className={`flex w-full justify-center ${
                          tier.length === 1 ? '' : 'flex-wrap gap-4'
                        }`}
                      >
                        {tier.map((execPos, cardIdx) => {
                          const holders = activeUsersByPosition.get(execPos.position_id) ?? [];
                          const superior = posMap.get(execPos.reports_to_position_id);
                          const defaultHolder =
                            execPos.position_id === directorPosition?.position_id
                              ? 'Mustafa Kamil'
                              : execPos.position_id === deputyGmPosition?.position_id
                                ? 'Andini Fitriani'
                                : execPos.position_id === topManagerPosition?.position_id
                                  ? 'Soleh Sohibudin'
                                  : 'Belum ditetapkan';
                          const superiorLabel = superior
                            ? `Melapor ke ${superior.position_name}`
                            : execPos.position_id === topManagerPosition?.position_id && !deputyGmPosition
                              ? 'Melapor ke Deputy General Manager'
                              : execPos.position_id === deputyGmPosition?.position_id && !directorPosition
                                ? 'Melapor ke Direktur'
                                : 'Pimpinan Eksekutif Lazuardi';
                          const isPrimaryManagerCard =
                            execPos.position_id === topManagerPosition?.position_id ||
                            execPos.level.trim().toLowerCase() === 'manager';

                          if (!hierarchyEditMode) {
                            return (
                              <button
                                key={execPos.position_id}
                                type="button"
                                onClick={() => setSelectedPosition(execPos)}
                                className={`w-full max-w-md rounded-xl bg-white p-4 text-left transition-shadow hover:shadow-md ${
                                  isPrimaryManagerCard
                                    ? 'border-2 border-[#14532D]'
                                    : 'border border-slate-300 hover:border-[#14532D]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <p
                                      className={`font-mono text-[11px] font-semibold ${
                                        isPrimaryManagerCard ? 'text-[#14532D]' : 'text-slate-500'
                                      }`}
                                    >
                                      {execPos.position_code} · {superiorLabel}
                                    </p>
                                    <h3 className="mt-1 text-base font-bold text-slate-900">
                                      {execPos.position_name}
                                    </h3>
                                  </div>
                                  <span className="text-xs font-semibold text-[#14532D] shrink-0">
                                    Lihat Detail →
                                  </span>
                                </div>
                                <p className="mt-1.5 text-xs text-slate-600">
                                  {execPos.purpose || 'Mengkoordinasikan tata kelola dan operasional unit.'}
                                </p>
                                <div className="mt-2.5 border-t border-slate-100 pt-2 text-xs text-slate-700">
                                  Pejabat:{' '}
                                  <span className="font-semibold text-slate-900">
                                    {holders.length > 0
                                      ? holders.map((u) => u.full_name).join(', ')
                                      : defaultHolder}
                                  </span>
                                </div>
                              </button>
                            );
                          }

                          const allExecScopeIds = executivePositions.map((e) => e.position_id);
                          const allExecIdx = allExecScopeIds.indexOf(execPos.position_id);

                          return (
                            <div
                              key={execPos.position_id}
                              className={`w-full max-w-md rounded-xl bg-white p-4 text-left ${
                                isPrimaryManagerCard
                                  ? 'border-2 border-[#14532D]'
                                  : 'border border-slate-300'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-mono text-[11px] font-semibold text-[#14532D]">
                                    {execPos.position_code} · {execPos.level}
                                  </p>
                                  <h3 className="mt-0.5 truncate text-base font-bold text-slate-900">
                                    {execPos.position_name}
                                  </h3>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={
                                      tier.length > 1 ? cardIdx === 0 : allExecIdx <= 0
                                    }
                                    onClick={() =>
                                      movePositionOrder(
                                        execPos.position_id,
                                        -1,
                                        tier.length > 1 ? tierIds : allExecScopeIds
                                      )
                                    }
                                    title="Geser naik urutan"
                                    className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      tier.length > 1
                                        ? cardIdx === tier.length - 1
                                        : allExecIdx === allExecScopeIds.length - 1
                                    }
                                    onClick={() =>
                                      movePositionOrder(
                                        execPos.position_id,
                                        1,
                                        tier.length > 1 ? tierIds : allExecScopeIds
                                      )
                                    }
                                    title="Geser turun urutan"
                                    className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditPosition(execPos)}
                                    title="Edit detail jabatan"
                                    className="rounded border border-slate-200 p-1 text-[#14532D] hover:bg-slate-50"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePosition(execPos)}
                                    title="Hapus jabatan"
                                    className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-500">
                                    Level Hierarki
                                  </label>
                                  <select
                                    value={execPos.level}
                                    onChange={(e) =>
                                      updateDraftPosition(execPos.position_id, { level: e.target.value })
                                    }
                                    className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-[#14532D] focus:outline-none"
                                  >
                                    {POSITION_LEVELS.map((lvl) => (
                                      <option key={lvl} value={lvl}>
                                        {lvl}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-500">
                                    Melapor Ke (Atasan)
                                  </label>
                                  <select
                                    value={execPos.reports_to_position_id}
                                    onChange={(e) =>
                                      updateDraftPosition(execPos.position_id, {
                                        reports_to_position_id: e.target.value,
                                      })
                                    }
                                    className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-[#14532D] focus:outline-none"
                                  >
                                    <option value="">Pimpinan Tertinggi (Root)</option>
                                    {activePositions
                                      .filter(
                                        (cand) =>
                                          cand.position_id !== execPos.position_id &&
                                          !wouldCreateCycle(
                                            activePositions,
                                            execPos.position_id,
                                            cand.position_id
                                          )
                                      )
                                      .map((cand) => (
                                        <option key={cand.position_id} value={cand.position_id}>
                                          {cand.position_name} ({cand.position_code})
                                        </option>
                                      ))}
                                  </select>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="h-5 w-px bg-slate-300" aria-hidden="true" />
                    </React.Fragment>
                  );
                })}

                {executiveTiers.length === 0 && (
                  <div className="h-5 w-px bg-slate-300" aria-hidden="true" />
                )}
              </div>

              {/* Units Tree Grid */}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {sortedUnits.map((u, unitIdx) => {
                  const unitPositionsRaw = activePositions.filter(
                    (p) => p.unit_id === u.unit_id && !executivePositionIds.has(p.position_id)
                  );
                  const unitPosIdSet = new Set(unitPositionsRaw.map((p) => p.position_id));
                  const childrenByParent = new Map<string, PositionRecord[]>();
                  const unitRoots: PositionRecord[] = [];

                  for (const pos of sortPositionsList(unitPositionsRaw)) {
                    if (
                      pos.reports_to_position_id &&
                      unitPosIdSet.has(pos.reports_to_position_id)
                    ) {
                      const arr = childrenByParent.get(pos.reports_to_position_id) ?? [];
                      arr.push(pos);
                      childrenByParent.set(pos.reports_to_position_id, arr);
                    } else {
                      unitRoots.push(pos);
                    }
                  }

                  // Flatten unit tree safely (DFS with cycle guard) so every position renders cleanly
                  const flattenedTree: Array<{
                    pos: PositionRecord;
                    depth: number;
                    siblingIds: string[];
                    siblingIndex: number;
                  }> = [];
                  const visitedTree = new Set<string>();
                  const walkUnitTree = (nodes: PositionRecord[], depth: number) => {
                    const sibIds = nodes.map((n) => n.position_id);
                    nodes.forEach((node, idx) => {
                      if (visitedTree.has(node.position_id)) return;
                      visitedTree.add(node.position_id);
                      flattenedTree.push({
                        pos: node,
                        depth,
                        siblingIds: sibIds,
                        siblingIndex: idx,
                      });
                      const kids = sortPositionsList(childrenByParent.get(node.position_id) ?? []);
                      if (kids.length > 0) {
                        walkUnitTree(kids, depth + 1);
                      }
                    });
                  };
                  walkUnitTree(sortPositionsList(unitRoots), 0);

                  // Safety: include any disconnected/cyclic unit positions
                  const missingInTree = sortPositionsList(
                    unitPositionsRaw.filter((p) => !visitedTree.has(p.position_id))
                  );
                  if (missingInTree.length > 0) {
                    walkUnitTree(missingInTree, 0);
                  }

                  const unitHead = userMap.get(u.head_user_id);

                  return (
                    <div
                      key={u.unit_id}
                      className={`flex flex-col rounded-xl border bg-white p-5 ${
                        u.status === 'Nonaktif' ? 'border-amber-200 bg-amber-50/20' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-semibold text-[#14532D]">
                            {u.unit_code} · {u.status}
                          </p>
                          <h4 className="mt-0.5 truncate text-sm font-bold text-slate-900">
                            {u.unit_name}
                          </h4>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Head: {unitHead?.full_name || 'Belum ditetapkan'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {hierarchyEditMode && isSuperAdmin ? (
                            <>
                              <button
                                type="button"
                                disabled={unitIdx === 0}
                                onClick={() => moveUnitOrder(u.unit_id, -1)}
                                title="Geser unit ke kiri/atas"
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={unitIdx === sortedUnits.length - 1}
                                onClick={() => moveUnitOrder(u.unit_id, 1)}
                                title="Geser unit ke kanan/bawah"
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                              >
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUnit(u)}
                                title="Hapus unit"
                                className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            canManageOrg &&
                            (isSuperAdmin || session.user?.unit_id === u.unit_id) && (
                              <button
                                type="button"
                                onClick={() => openCreatePosition(u.unit_id)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                title="Tambah jabatan di unit ini"
                              >
                                <Plus className="h-3 w-3" />
                                <span>Jabatan</span>
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      <div className="mt-4 space-y-2.5 flex-1">
                        {flattenedTree.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            Belum ada jabatan terdaftar pada unit ini.
                          </p>
                        ) : (
                          flattenedTree.map(({ pos, depth, siblingIds, siblingIndex }) => {
                            const holders = activeUsersByPosition.get(pos.position_id) ?? [];
                            const jdCount = jds.filter((j) => j.position_id === pos.position_id).length;
                            const bpCount = bps.filter((b) => b.position_id === pos.position_id).length;
                            const superior = posMap.get(pos.reports_to_position_id);
                            const indentPx = Math.min(depth, 3) * 14;

                            if (!hierarchyEditMode) {
                              return (
                                <div key={pos.position_id} style={{ paddingLeft: `${indentPx}px` }}>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedPosition(pos)}
                                    className="w-full rounded-lg border border-slate-200 bg-[#F4F6F5]/70 p-3 text-left transition-colors hover:border-[#14532D] hover:bg-emerald-50/30"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="font-mono text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                                          {depth > 0 && (
                                            <CornerDownRight className="h-3 w-3 text-slate-400 shrink-0" />
                                          )}
                                          <span>
                                            {pos.position_code} · {pos.level}
                                            {pos.status === 'Nonaktif' ? ' · Nonaktif' : ''}
                                          </span>
                                        </p>
                                        <p className="truncate text-xs font-bold text-slate-900">
                                          {pos.position_name}
                                        </p>
                                        {superior && (
                                          <p className="mt-0.5 truncate text-[10px] text-slate-500">
                                            Melapor ke: {superior.position_name}
                                          </p>
                                        )}
                                      </div>
                                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                    </div>
                                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                                      <span className="truncate">
                                        {holders.length > 0
                                          ? holders.map((h) => h.full_name).join(', ')
                                          : 'Posisi kosong'}
                                      </span>
                                      <span className="font-mono text-[10px] text-slate-500 shrink-0 tabular-nums">
                                        {jdCount} JD · {bpCount} BP
                                      </span>
                                    </div>
                                  </button>
                                </div>
                              );
                            }

                            return (
                              <div key={pos.position_id} style={{ paddingLeft: `${indentPx}px` }}>
                                <div className="w-full rounded-lg border border-slate-300 bg-[#F4F6F5] p-3 text-left">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="font-mono text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                                        {depth > 0 && (
                                          <CornerDownRight className="h-3 w-3 text-slate-400 shrink-0" />
                                        )}
                                        <span>
                                          {pos.position_code} · {pos.level}
                                        </span>
                                      </p>
                                      <p className="truncate text-xs font-bold text-slate-900">
                                        {pos.position_name}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        disabled={siblingIndex <= 0}
                                        onClick={() =>
                                          movePositionOrder(pos.position_id, -1, siblingIds)
                                        }
                                        title="Geser naik"
                                        className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                                      >
                                        <ArrowUp className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={siblingIndex >= siblingIds.length - 1}
                                        onClick={() =>
                                          movePositionOrder(pos.position_id, 1, siblingIds)
                                        }
                                        title="Geser turun"
                                        className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                                      >
                                        <ArrowDown className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openEditPosition(pos)}
                                        title="Edit detail jabatan"
                                        className="rounded border border-slate-200 bg-white p-1 text-[#14532D] hover:bg-slate-50"
                                      >
                                        <Edit3 className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeletePosition(pos)}
                                        title="Hapus jabatan"
                                        className="rounded border border-red-200 bg-white p-1 text-red-700 hover:bg-red-50"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>

                                  <div className="mt-2.5 space-y-1.5">
                                    <div>
                                      <label className="block text-[10px] font-semibold text-slate-500">
                                        Melapor Ke (Atasan)
                                      </label>
                                      <select
                                        value={pos.reports_to_position_id}
                                        onChange={(e) =>
                                          updateDraftPosition(pos.position_id, {
                                            reports_to_position_id: e.target.value,
                                          })
                                        }
                                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-[#14532D] focus:outline-none"
                                      >
                                        <option value="">Pimpinan Tertinggi (Root)</option>
                                        {activePositions
                                          .filter(
                                            (cand) =>
                                              cand.position_id !== pos.position_id &&
                                              !wouldCreateCycle(
                                                activePositions,
                                                pos.position_id,
                                                cand.position_id
                                              )
                                          )
                                          .map((cand) => (
                                            <option key={cand.position_id} value={cand.position_id}>
                                              {cand.position_name} (
                                              {unitMap.get(cand.unit_id)?.unit_code || cand.unit_id})
                                            </option>
                                          ))}
                                      </select>
                                    </div>

                                    <div className="grid grid-cols-2 gap-1.5">
                                      <div>
                                        <label className="block text-[10px] font-semibold text-slate-500">
                                          Level
                                        </label>
                                        <select
                                          value={pos.level}
                                          onChange={(e) =>
                                            updateDraftPosition(pos.position_id, {
                                              level: e.target.value,
                                            })
                                          }
                                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-[#14532D] focus:outline-none"
                                        >
                                          {POSITION_LEVELS.map((lvl) => (
                                            <option key={lvl} value={lvl}>
                                              {lvl}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-semibold text-slate-500">
                                          Unit
                                        </label>
                                        <select
                                          value={pos.unit_id}
                                          onChange={(e) =>
                                            updateDraftPosition(pos.position_id, {
                                              unit_id: e.target.value,
                                            })
                                          }
                                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-[#14532D] focus:outline-none"
                                        >
                                          {sortedUnits.map((unitOpt) => (
                                            <option key={unitOpt.unit_id} value={unitOpt.unit_id}>
                                              {unitOpt.unit_code}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: UNITS & POSITIONS CRUD */}
          {subTab === 'units_positions' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {units.map((u) => {
                  const head = userMap.get(u.head_user_id);
                  const staffCount = users.filter((usr) => usr.unit_id === u.unit_id && usr.status === 'Aktif').length;
                  const posCount = positions.filter((p) => p.unit_id === u.unit_id && p.status === 'Aktif').length;
                  const canEditUnit = isSuperAdmin || (callerRole === 'UNIT_HEAD' && session.user?.unit_id === u.unit_id);

                  return (
                    <div key={u.unit_id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-mono text-xs text-slate-500">
                              {u.unit_code} · {u.unit_id} · {u.status}
                            </p>
                            <h3 className="mt-1 text-base font-bold text-slate-900">{u.unit_name}</h3>
                          </div>
                          <Building2 className="h-5 w-5 text-[#14532D] shrink-0" />
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">{u.description}</p>
                      </div>

                      <div className="mt-4 border-t border-slate-100 pt-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500">Unit Head</span>
                          <span className="font-semibold text-slate-900">{head?.full_name || 'Belum ditetapkan'}</span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                          <span>{staffCount} Personel Aktif</span>
                          <span>{posCount} Jabatan Aktif</span>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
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

                          <div className="flex items-center gap-2">
                            {canEditUnit && (
                              <button
                                type="button"
                                onClick={() => openEditUnit(u)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Edit3 className="h-3 w-3" />
                                <span>Ubah</span>
                              </button>
                            )}
                            {isSuperAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleToggleUnitStatus(u)}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Power className="h-3 w-3" />
                                  <span>{u.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUnit(u)}
                                  className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Hapus</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Daftar Jabatan (POSITIONS)</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Kelola relasi atasan, tujuan jabatan, dan status keaktifan per unit.
                    </p>
                  </div>
                  <select
                    value={unitFilter}
                    onChange={(e) => setUnitFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-[#14532D] focus:outline-none"
                    aria-label="Filter jabatan menurut unit"
                  >
                    <option value="ALL">Semua Unit</option>
                    {units.map((u) => (
                      <option key={u.unit_id} value={u.unit_id}>
                        {u.unit_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-4">Kode</th>
                        <th className="py-2.5 pr-4">Nama Jabatan</th>
                        <th className="py-2.5 pr-4">Unit</th>
                        <th className="py-2.5 pr-4">Level</th>
                        <th className="py-2.5 pr-4">Melapor Ke</th>
                        <th className="py-2.5 pr-4">Personel</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPositions.map((p) => {
                        const superior = posMap.get(p.reports_to_position_id);
                        const holders = activeUsersByPosition.get(p.position_id) ?? [];
                        const canEditPos =
                          isSuperAdmin || (callerRole === 'UNIT_HEAD' && p.unit_id === session.user?.unit_id);
                        return (
                          <tr key={p.position_id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#14532D]">
                              {p.position_code}
                            </td>
                            <td className="py-3 pr-4">
                              <button
                                type="button"
                                onClick={() => setSelectedPosition(p)}
                                className="font-semibold text-slate-900 hover:text-[#14532D] hover:underline text-left"
                              >
                                {p.position_name}
                              </button>
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-600">
                              {unitMap.get(p.unit_id)?.unit_name || p.unit_id}
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-600">{p.level}</td>
                            <td className="py-3 pr-4 text-xs text-slate-600">
                              {superior
                                ? superior.position_name
                                : p.position_id === topManagerPosition?.position_id
                                  ? 'Deputy General Manager'
                                  : p.position_id === deputyGmPosition?.position_id
                                    ? 'Direktur'
                                    : 'Pimpinan Tertinggi'}
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-700">
                              {holders.length > 0 ? holders.map((h) => h.full_name).join(', ') : '-'}
                            </td>
                            <td className="py-3 pr-4 text-xs font-medium text-slate-700">{p.status}</td>
                            <td className="py-3 text-right">
                              {canEditPos && (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openEditPosition(p)}
                                    className="text-xs font-semibold text-[#14532D] hover:underline"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePositionStatus(p)}
                                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                                  >
                                    {p.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                                  </button>
                                  {isSuperAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePosition(p)}
                                      className="text-xs font-semibold text-red-700 hover:underline"
                                    >
                                      Hapus
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: EMPLOYEE ASSIGNMENTS */}
          {subTab === 'assignments' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Penempatan &amp; Riwayat Jabatan Pegawai
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Setiap pegawai memiliki 1 penugasan utama aktif; perubahan jabatan utama otomatis
                    mencatat histori penugasan sebelumnya.
                  </p>
                </div>
                {canManageOrg && (
                  <button
                    type="button"
                    onClick={() => openCreateAssignment()}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Penempatan Baru</span>
                  </button>
                )}
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-4">Pegawai</th>
                      <th className="py-2.5 pr-4">Unit</th>
                      <th className="py-2.5 pr-4">Jabatan</th>
                      <th className="py-2.5 pr-4">Jenis</th>
                      <th className="py-2.5 pr-4">Mulai</th>
                      <th className="py-2.5 pr-4">Selesai</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {assignments.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-6 text-center text-xs text-slate-500">
                          Belum ada data penempatan tercatat.
                        </td>
                      </tr>
                    ) : (
                      [...assignments]
                        .sort((a, b) => b.created_at.localeCompare(a.created_at))
                        .map((a) => (
                          <tr key={a.assignment_id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-4">
                              <p className="font-medium text-slate-900">
                                {userMap.get(a.user_id)?.full_name || a.user_id}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500">{a.assignment_id}</p>
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-600">
                              {unitMap.get(a.unit_id)?.unit_name || a.unit_id}
                            </td>
                            <td className="py-3 pr-4 text-xs font-semibold text-slate-800">
                              {posMap.get(a.position_id)?.position_name || a.position_id}
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-600">
                              {a.assignment_type} {a.is_primary === 'true' ? '(Utama)' : '(Tambahan)'}
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                              {a.start_date || '-'}
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                              {a.end_date || '-'}
                            </td>
                            <td className="py-3 pr-4 text-xs font-semibold">
                              <span className={a.status === 'Aktif' ? 'text-[#14532D]' : 'text-slate-500'}>
                                {a.status}
                              </span>
                            </td>
                            <td className="py-3 text-right">
                              {canManageOrg && a.status === 'Aktif' && (
                                <button
                                  type="button"
                                  onClick={() => handleEndAssignment(a)}
                                  className="text-xs font-semibold text-red-700 hover:underline"
                                >
                                  Akhiri
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* POSITION DETAIL DRAWER / MODAL (CROSS-MODULE INTEGRATION) */}
      {selectedPosition && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/50"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-5">
              <div>
                <p className="font-mono text-xs font-semibold text-[#14532D]">
                  {selectedPosition.position_code} · {selectedPosition.level}
                </p>
                <h3 className="mt-1 text-lg font-bold text-slate-900">
                  {selectedPosition.position_name}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {canManageOrg &&
                  (isSuperAdmin || selectedPosition.unit_id === session.user?.unit_id) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedPosition;
                        setSelectedPosition(null);
                        openEditPosition(target);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Ubah Posisi</span>
                    </button>
                  )}
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedPosition;
                      setSelectedPosition(null);
                      handleDeletePosition(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPosition(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                  aria-label="Tutup detail jabatan"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-[#F4F6F5] p-4 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500">Unit Kerja</p>
                  <p className="mt-0.5 text-xs font-bold text-slate-900">
                    {unitMap.get(selectedPosition.unit_id)?.unit_name || selectedPosition.unit_id}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500">Jabatan Atasan</p>
                  <p className="mt-0.5 text-xs font-bold text-slate-900">
                    {posMap.get(selectedPosition.reports_to_position_id)?.position_name ||
                      (selectedPosition.position_id === topManagerPosition?.position_id
                        ? 'Deputy General Manager (Andini Fitriani)'
                        : selectedPosition.position_id === deputyGmPosition?.position_id
                          ? 'Direktur (Mustafa Kamil)'
                          : 'Pimpinan Tertinggi Lazuardi')}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-[11px] font-semibold text-slate-500">Tujuan Jabatan</p>
                  <p className="mt-0.5 text-xs text-slate-700">
                    {selectedPosition.purpose || 'Belum dilengkapi.'}
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Personel Menjabat
                  </h4>
                  {canManageOrg && (
                    <button
                      type="button"
                      onClick={() => {
                        const pid = selectedPosition.position_id;
                        setSelectedPosition(null);
                        openCreateAssignment(pid);
                      }}
                      className="text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      + Tempatkan Pegawai
                    </button>
                  )}
                </div>
                <div className="mt-2 space-y-2">
                  {(activeUsersByPosition.get(selectedPosition.position_id) ?? []).length === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada personel aktif pada jabatan ini.</p>
                  ) : (
                    (activeUsersByPosition.get(selectedPosition.position_id) ?? []).map((u) => (
                      <div
                        key={u.user_id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{u.full_name}</p>
                          <p className="font-mono text-[11px] text-slate-500">{u.email}</p>
                        </div>
                        <span className="text-slate-600">{u.role_code}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Job Description Terkait
                </h4>
                <div className="mt-2 space-y-2">
                  {jds.filter((j) => j.position_id === selectedPosition.position_id).length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                      Belum ada Job Description terhubung ke jabatan ini.
                      {onOpenJobDescriptions && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPosition(null);
                            onOpenJobDescriptions();
                          }}
                          className="ml-2 font-semibold text-[#14532D] hover:underline"
                        >
                          Buka Modul Job Description →
                        </button>
                      )}
                    </div>
                  ) : (
                    jds
                      .filter((j) => j.position_id === selectedPosition.position_id)
                      .map((jd) => (
                        <div key={jd.jd_id} className="rounded-lg border border-slate-200 p-3.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{jd.title}</span>
                            <span className="font-mono text-[11px] font-semibold text-[#14532D]">
                              {jd.status} · v{jd.version}
                            </span>
                          </div>
                          <p className="mt-1.5 text-slate-600 line-clamp-3">
                            Tanggung jawab: {jd.responsibilities || jd.purpose}
                          </p>
                          {onOpenJobDescriptions && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPosition(null);
                                onOpenJobDescriptions(jd.jd_id);
                              }}
                              className="mt-2 inline-flex items-center gap-1 font-semibold text-[#14532D] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>Lihat Detail Job Description</span>
                            </button>
                          )}
                        </div>
                      ))
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Business Process Terkait
                </h4>
                <div className="mt-2 space-y-2">
                  {bps.filter((b) => b.position_id === selectedPosition.position_id).length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Belum ada Business Process yang ditautkan ke jabatan ini.
                    </p>
                  ) : (
                    bps
                      .filter((b) => b.position_id === selectedPosition.position_id)
                      .map((bp) => (
                        <div key={bp.process_id} className="rounded-lg border border-slate-200 p-3.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {bp.process_code} · {bp.process_name}
                            </span>
                            <span className="text-slate-600">{bp.status}</span>
                          </div>
                          <p className="mt-1 text-slate-600">{bp.objective}</p>
                          {onOpenBusinessProcesses && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPosition(null);
                                onOpenBusinessProcesses(bp.process_id);
                              }}
                              className="mt-2 inline-flex items-center gap-1 font-semibold text-[#14532D] hover:underline"
                            >
                              <GitBranch className="h-3.5 w-3.5" />
                              <span>Buka Detail Proses</span>
                            </button>
                          )}
                        </div>
                      ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* UNIT MODAL */}
      {unitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingUnit ? `Ubah Unit · ${editingUnit.unit_code}` : 'Tambah Unit Organisasi'}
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
                  {saving ? 'Menyimpan...' : 'Simpan Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POSITION MODAL */}
      {posModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingPos ? `Ubah Jabatan · ${editingPos.position_code}` : 'Tambah Jabatan Baru'}
              </h3>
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Kode Jabatan</label>
                  <input
                    type="text"
                    required
                    value={posCode}
                    onChange={(e) => setPosCode(e.target.value.toUpperCase())}
                    placeholder="SEC-COORD"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Level</label>
                  <select
                    value={posLevel}
                    onChange={(e) => setPosLevel(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  >
                    {POSITION_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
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
                <label className="block text-xs font-semibold text-slate-700">Jabatan Atasan (Melapor Ke)</label>
                <select
                  value={posSuperiorId}
                  onChange={(e) => setPosSuperiorId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                >
                  <option value="">Pimpinan Tertinggi (Root / Tanpa Atasan)</option>
                  {positions
                    .filter(
                      (p) =>
                        !editingPos ||
                        (p.position_id !== editingPos.position_id &&
                          !wouldCreateCycle(positions, editingPos.position_id, p.position_id))
                    )
                    .map((p) => (
                      <option key={p.position_id} value={p.position_id}>
                        {p.position_name} ({unitMap.get(p.unit_id)?.unit_code || p.unit_id})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tujuan Jabatan</label>
                <textarea
                  rows={2}
                  value={posPurpose}
                  onChange={(e) => setPosPurpose(e.target.value)}
                  placeholder="Ringkasan peran utama jabatan dalam unit..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                />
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

      {/* EMPLOYEE ASSIGNMENT MODAL */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Tempatkan Pegawai ke Jabatan</h3>
              <button type="button" onClick={() => setAssignModalOpen(false)} className="rounded-lg p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAssignment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Pegawai</label>
                <select
                  required
                  value={assignUserId}
                  onChange={(e) => setAssignUserId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                >
                  {users
                    .filter((u) => u.status === 'Aktif')
                    .map((u) => (
                      <option key={u.user_id} value={u.user_id}>
                        {u.full_name} ({u.email})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Jabatan Tujuan</label>
                <select
                  required
                  value={assignPositionId}
                  onChange={(e) => setAssignPositionId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                >
                  {positions
                    .filter((p) => p.status === 'Aktif' && (isSuperAdmin || p.unit_id === session.user?.unit_id))
                    .map((p) => (
                      <option key={p.position_id} value={p.position_id}>
                        {p.position_name} ({unitMap.get(p.unit_id)?.unit_code || p.unit_id})
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Jenis Penugasan</label>
                  <select
                    value={assignType}
                    onChange={(e) => setAssignType(e.target.value === 'Tambahan' ? 'Tambahan' : 'Utama')}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="Utama">Jabatan Utama</option>
                    {isSuperAdmin && <option value="Tambahan">Penugasan Tambahan</option>}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Tanggal Efektif</label>
                  <input
                    type="date"
                    required
                    value={assignStartDate}
                    onChange={(e) => setAssignStartDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Catatan Penempatan</label>
                <input
                  type="text"
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="Contoh: Rotasi tahun ajaran baru"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Tetapkan Jabatan'}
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
        tone={confirmState?.tone || 'primary'}
        confirmLabel={confirmState?.confirmLabel || 'Ya, Lanjutkan'}
        loading={confirmLoading}
        onCancel={() => {
          if (!confirmLoading) setConfirmState(null);
        }}
        onConfirm={() => {
          const fn = confirmState?.onConfirm;
          if (!fn) {
            setConfirmState(null);
            return;
          }
          setConfirmLoading(true);
          void fn()
            .then(() => {
              setConfirmState(null);
            })
            .catch((err) => {
              onToast(err instanceof Error ? err.message : 'Operasi gagal diproses.', 'error');
              setConfirmState(null);
            })
            .finally(() => {
              setConfirmLoading(false);
            });
        }}
      />
    </div>
  );
};

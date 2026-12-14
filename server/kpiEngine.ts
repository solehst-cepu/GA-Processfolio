import type {
  ChecklistSubmissionRecord,
  EvidenceRecord,
  KpiAssignmentRecord,
  KpiIndicatorRecord,
  KpiPackageSummaryPayload,
  KpiRealizationRecord,
  KpiScoringConfigRecord,
  PerformanceSummaryRecord,
  WorkAssignmentMemberRecord,
  WorkAssignmentRecord,
  WorkLogRecord,
  WorkOrderRecord,
  WorkVerificationRecord,
} from '../shared/schema.ts';

export interface KpiAchievementResult {
  is_na: boolean;
  achievement_percentage: number | null;
  kpi_score: number | null;
  formula_note: string;
  status_band: 'achieved' | 'warning' | 'missed' | 'na';
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function normalizePeriodKey(raw: string): string {
  return String(raw || '').trim().toUpperCase();
}

export function getPeriodMode(period: string): 'month' | 'quarter' | 'semester' | 'year' | 'all' {
  const p = normalizePeriodKey(period);
  if (!p || p === 'ALL') return 'all';
  if (/^\d{4}-\d{2}$/.test(p)) return 'month';
  if (/^\d{4}-Q[1-4]$/.test(p)) return 'quarter';
  if (/^\d{4}-S[12]$/.test(p)) return 'semester';
  if (/^\d{4}$/.test(p)) return 'year';
  return 'month';
}

export function matchesPeriod(dateOrPeriod: string, filterPeriod: string): boolean {
  const target = normalizePeriodKey(filterPeriod);
  if (!target || target === 'ALL') return true;
  const raw = normalizePeriodKey(dateOrPeriod);
  if (!raw) return false;

  // Direct equality (e.g. both '2026-Q4' or '2026-12')
  if (raw === target) return true;

  // Extract YYYY-MM if input is an ISO date or YYYY-MM
  const ymMatch = /^(\d{4})-(\d{2})/.exec(raw);
  if (ymMatch) {
    const year = ymMatch[1];
    const monthNum = parseInt(ymMatch[2], 10);
    if (/^\d{4}$/.test(target)) return year === target;
    if (/^\d{4}-\d{2}$/.test(target)) return `${year}-${ymMatch[2]}` === target;
    const qMatch = /^(\d{4})-Q([1-4])$/.exec(target);
    if (qMatch) {
      const q = Math.ceil(monthNum / 3);
      return year === qMatch[1] && String(q) === qMatch[2];
    }
    const sMatch = /^(\d{4})-S([12])$/.exec(target);
    if (sMatch) {
      const s = monthNum <= 6 ? '1' : '2';
      return year === sMatch[1] && s === sMatch[2];
    }
  }

  // Quarter matching against Year / Semester
  const rqMatch = /^(\d{4})-Q([1-4])$/.exec(raw);
  if (rqMatch) {
    if (/^\d{4}$/.test(target)) return rqMatch[1] === target;
    const sMatch = /^(\d{4})-S([12])$/.exec(target);
    if (sMatch) {
      const qNum = parseInt(rqMatch[2], 10);
      const s = qNum <= 2 ? '1' : '2';
      return rqMatch[1] === sMatch[1] && s === sMatch[2];
    }
  }

  // Semester matching against Year
  const rsMatch = /^(\d{4})-S([12])$/.exec(raw);
  if (rsMatch && /^\d{4}$/.test(target)) {
    return rsMatch[1] === target;
  }

  return false;
}

export function determineStatusBand(
  kpiScore: number | null,
  isNa: boolean
): 'achieved' | 'warning' | 'missed' | 'na' {
  if (isNa || kpiScore === null || Number.isNaN(kpiScore)) return 'na';
  if (kpiScore >= 90) return 'achieved';
  if (kpiScore >= 70) return 'warning';
  return 'missed';
}

export function parseBooleanActual(raw: string | number): boolean | null {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s || s === 'n/a' || s === 'na' || s === 'tidak berlaku') return null;
  if (['sesuai', 'ya', 'yes', 'true', '1', 'tercapai', 'pass'].includes(s)) return true;
  if (['tidak sesuai', 'tidak', 'no', 'false', '0', 'gagal', 'fail'].includes(s)) return false;
  const num = Number(s);
  if (!Number.isNaN(num)) return num > 0;
  return null;
}

export function computeKpiAchievement(params: {
  measurementType: string;
  direction: string;
  targetRaw: string | number;
  actualRaw: string | number;
  maxCapPct?: number;
  ratingScaleMax?: number;
  zeroActualPolicy?: string;
  explicitNa?: boolean;
}): KpiAchievementResult {
  const mType = String(params.measurementType || 'Percentage').trim();
  const direction = String(params.direction || 'Higher is Better').trim();
  const maxCap = Math.max(10, Math.min(200, Number(params.maxCapPct || 100) || 100));
  const zeroPolicy = String(params.zeroActualPolicy || 'na').trim();

  const actualStr = String(params.actualRaw ?? '').trim();
  if (params.explicitNa || actualStr === '' || actualStr.toUpperCase() === 'N/A') {
    return {
      is_na: true,
      achievement_percentage: null,
      kpi_score: null,
      formula_note: 'Indikator berstatus N/A (tidak berlaku atau belum tersedia).',
      status_band: 'na',
    };
  }

  if (mType === 'Boolean') {
    const boolVal = parseBooleanActual(params.actualRaw);
    if (boolVal === null) {
      return {
        is_na: true,
        achievement_percentage: null,
        kpi_score: null,
        formula_note: 'Indikator Boolean tidak valid atau N/A.',
        status_band: 'na',
      };
    }
    const rawPct = boolVal ? 100 : 0;
    const capped = round2(Math.min(maxCap, Math.max(0, rawPct)));
    return {
      is_na: false,
      achievement_percentage: rawPct,
      kpi_score: capped,
      formula_note: `Boolean (${boolVal ? 'Sesuai = 100%' : 'Tidak Sesuai = 0%'})`,
      status_band: determineStatusBand(capped, false),
    };
  }

  const target = parseFloat(String(params.targetRaw ?? '').trim());
  const actual = parseFloat(actualStr);

  if (!Number.isFinite(actual)) {
    return {
      is_na: true,
      achievement_percentage: null,
      kpi_score: null,
      formula_note: 'Nilai realisasi tidak berupa angka valid (N/A).',
      status_band: 'na',
    };
  }

  let effectiveTarget = target;
  if (mType === 'Rating') {
    const scaleMax = Math.max(1, Number(params.ratingScaleMax || 5) || 5);
    if (!Number.isFinite(effectiveTarget) || effectiveTarget <= 0) {
      effectiveTarget = scaleMax;
    }
  }

  if (!Number.isFinite(effectiveTarget) || effectiveTarget <= 0) {
    return {
      is_na: true,
      achievement_percentage: null,
      kpi_score: null,
      formula_note: 'Target harus lebih besar dari 0 untuk menghitung pencapaian.',
      status_band: 'na',
    };
  }

  if (direction === 'Lower is Better') {
    if (actual < 0) {
      return {
        is_na: true,
        achievement_percentage: null,
        kpi_score: null,
        formula_note: 'Nilai aktual negatif tidak valid untuk arah Lower is Better.',
        status_band: 'na',
      };
    }
    if (actual === 0) {
      if (zeroPolicy === 'allow_100') {
        const score = round2(Math.min(maxCap, 100));
        return {
          is_na: false,
          achievement_percentage: 100,
          kpi_score: score,
          formula_note: `Lower is Better: Aktual = 0 diizinkan kebijakan indikator (= 100%, cap ${maxCap}%).`,
          status_band: determineStatusBand(score, false),
        };
      }
      return {
        is_na: true,
        achievement_percentage: null,
        kpi_score: null,
        formula_note: 'Lower is Better dengan aktual = 0 menghasilkan N/A (menghindari pembagian nol).',
        status_band: 'na',
      };
    }
    const rawAch = round2((effectiveTarget / actual) * 100);
    const capped = round2(Math.min(maxCap, Math.max(0, rawAch)));
    return {
      is_na: false,
      achievement_percentage: rawAch,
      kpi_score: capped,
      formula_note: `Lower is Better: (${effectiveTarget} / ${actual}) × 100% = ${rawAch}% (skor ${capped}%, cap ${maxCap}%)`,
      status_band: determineStatusBand(capped, false),
    };
  }

  // Higher is Better
  const rawAch = round2((actual / effectiveTarget) * 100);
  const capped = round2(Math.min(maxCap, Math.max(0, rawAch)));
  return {
    is_na: false,
    achievement_percentage: rawAch,
    kpi_score: capped,
    formula_note: `Higher is Better: (${actual} / ${effectiveTarget}) × 100% = ${rawAch}% (skor ${capped}%, cap ${maxCap}%)`,
    status_band: determineStatusBand(capped, false),
  };
}

export function resolveScoringCategory(
  score: number,
  configs: KpiScoringConfigRecord[],
  hasEvaluatedKpi: boolean
): { category_name: string; color_token: string } {
  if (!hasEvaluatedKpi) {
    return { category_name: 'Belum Dinilai', color_token: 'slate' };
  }
  const active = configs
    .filter((c) => c.is_active !== 'false')
    .map((c) => ({
      category_name: c.category_name,
      min: parseFloat(c.minimum_score) || 0,
      max: parseFloat(c.maximum_score) || 100,
      color_token: c.color_token || 'slate',
    }))
    .sort((a, b) => b.min - a.min);

  const clamped = Math.max(0, Math.min(200, score));
  for (const tier of active) {
    if (clamped >= tier.min && clamped <= tier.max + 0.009) {
      return { category_name: tier.category_name, color_token: tier.color_token };
    }
  }
  // Fallback if score exceeds configured max (e.g. >100 with cap > 100)
  if (active.length > 0 && clamped > active[0].max) {
    return { category_name: active[0].category_name, color_token: active[0].color_token };
  }
  return { category_name: 'Poor', color_token: 'red' };
}

export function computePackagePerformance(params: {
  assignmentLevel: 'UNIT' | 'INDIVIDUAL';
  unitId: string;
  userId: string;
  period: string;
  assignments: KpiAssignmentRecord[];
  realizations: KpiRealizationRecord[];
  indicatorsById: Map<string, KpiIndicatorRecord>;
  scoringConfigs: KpiScoringConfigRecord[];
  summaryRecord?: PerformanceSummaryRecord | null;
  onlyVerifiedRealizations?: boolean;
}): KpiPackageSummaryPayload {
  const {
    assignmentLevel,
    unitId,
    userId,
    period,
    assignments,
    realizations,
    indicatorsById,
    scoringConfigs,
    summaryRecord = null,
    onlyVerifiedRealizations = false,
  } = params;

  const totalAssignedWeight = round2(
    assignments.reduce((sum, a) => sum + (parseFloat(a.weight) || 0), 0)
  );
  const weightValid = assignments.length > 0 && Math.abs(totalAssignedWeight - 100) <= 0.01;
  const weightWarning =
    assignments.length === 0
      ? 'Belum ada indikator KPI yang ditetapkan pada paket ini.'
      : !weightValid
        ? `Total bobot KPI saat ini ${totalAssignedWeight}% (harus tepat 100% sebelum finalisasi).`
        : null;

  // Map latest/best realization per assignment_id for the requested period
  const realByAssignment = new Map<string, KpiRealizationRecord>();
  for (const r of realizations) {
    const rPeriod = r.period || r.period_month;
    if (period && period !== 'ALL' && !matchesPeriod(rPeriod, period)) continue;
    if (onlyVerifiedRealizations && !['Verified', 'Approved', 'Finalized'].includes(r.verification_status || r.status)) {
      continue;
    }
    const prev = realByAssignment.get(r.kpi_assignment_id);
    if (!prev || (r.updated_at || r.created_at) >= (prev.updated_at || prev.created_at)) {
      realByAssignment.set(r.kpi_assignment_id, r);
    }
  }

  let activeWeightSum = 0;
  let achievedCount = 0;
  let notAchievedCount = 0;
  let notApplicableCount = 0;
  const achValues: number[] = [];

  const preliminary = assignments.map((a) => {
    const ind = indicatorsById.get(a.kpi_id);
    const r = realByAssignment.get(a.kpi_assignment_id);
    const origWeight = parseFloat(a.weight) || 0;
    const isExplicitNa =
      !r ||
      r.is_na === 'true' ||
      String(r.kpi_score || r.achievement_pct || '').trim().toUpperCase() === 'N/A';

    if (isExplicitNa) {
      notApplicableCount++;
      return {
        kpi_assignment_id: a.kpi_assignment_id,
        kpi_id: a.kpi_id,
        kpi_name: ind?.indicator_name || a.kpi_id,
        original_weight: origWeight,
        is_na: true,
        kpi_score: null as number | null,
        achievement_pct: null as number | null,
      };
    }

    const scoreNum = parseFloat(r.kpi_score || r.achievement_pct || '0');
    const achNum = parseFloat(r.achievement_percentage || r.achievement_pct || String(scoreNum));
    if (!Number.isFinite(scoreNum)) {
      notApplicableCount++;
      return {
        kpi_assignment_id: a.kpi_assignment_id,
        kpi_id: a.kpi_id,
        kpi_name: ind?.indicator_name || a.kpi_id,
        original_weight: origWeight,
        is_na: true,
        kpi_score: null as number | null,
        achievement_pct: null as number | null,
      };
    }

    activeWeightSum += origWeight;
    achValues.push(Number.isFinite(achNum) ? achNum : scoreNum);
    if (scoreNum >= 90) achievedCount++;
    else notAchievedCount++;

    return {
      kpi_assignment_id: a.kpi_assignment_id,
      kpi_id: a.kpi_id,
      kpi_name: ind?.indicator_name || a.kpi_id,
      original_weight: origWeight,
      is_na: false,
      kpi_score: round2(scoreNum),
      achievement_pct: Number.isFinite(achNum) ? round2(achNum) : round2(scoreNum),
    };
  });

  // Transparent weight normalization when one or more KPIs are N/A
  let totalScore = 0;
  const normalizationNotes = preliminary.map((item) => {
    if (item.is_na || item.kpi_score === null || activeWeightSum <= 0) {
      return {
        kpi_assignment_id: item.kpi_assignment_id,
        kpi_id: item.kpi_id,
        kpi_name: item.kpi_name,
        original_weight: item.original_weight,
        effective_weight: 0,
        is_na: item.is_na,
        kpi_score: item.kpi_score,
        weighted_score: 0,
      };
    }
    const effectiveWeight =
      Math.abs(activeWeightSum - 100) <= 0.01
        ? item.original_weight
        : round2((item.original_weight / activeWeightSum) * 100);
    const weighted = round2((item.kpi_score * effectiveWeight) / 100);
    totalScore += weighted;
    return {
      kpi_assignment_id: item.kpi_assignment_id,
      kpi_id: item.kpi_id,
      kpi_name: item.kpi_name,
      original_weight: item.original_weight,
      effective_weight: effectiveWeight,
      is_na: false,
      kpi_score: item.kpi_score,
      weighted_score: weighted,
    };
  });

  totalScore = round2(totalScore);
  const hasEvaluated = achievedCount + notAchievedCount > 0;
  const tier = resolveScoringCategory(totalScore, scoringConfigs, hasEvaluated);
  const avgAch =
    achValues.length > 0
      ? round2(achValues.reduce((s, v) => s + v, 0) / achValues.length)
      : 0;

  return {
    assignment_level: assignmentLevel,
    unit_id: unitId,
    user_id: userId,
    period,
    total_assigned_weight: totalAssignedWeight,
    active_weight_sum: round2(activeWeightSum),
    weight_valid: weightValid,
    weight_warning: weightWarning,
    total_score: totalScore,
    performance_category: tier.category_name,
    color_token: tier.color_token,
    achieved_count: achievedCount,
    not_achieved_count: notAchievedCount,
    not_applicable_count: notApplicableCount,
    indicator_count: assignments.length,
    avg_achievement_pct: avgAch,
    normalization_notes: normalizationNotes,
    summary_record: summaryRecord,
  };
}

export interface Phase4AutoPullResult {
  data_source: string;
  actual_value: string;
  sample_size: number;
  verified_count: number;
  evidence_reference: string;
  evidence_id: string;
  source_ids: string[];
  summary_note: string;
}

export function calculatePhase4AutoRealization(params: {
  indicator: KpiIndicatorRecord;
  unitId: string;
  userId?: string;
  period: string;
  workAssignments: WorkAssignmentRecord[];
  workMembers: WorkAssignmentMemberRecord[];
  workVerifications: WorkVerificationRecord[];
  workOrders: WorkOrderRecord[];
  workLogs: WorkLogRecord[];
  checklistSubmissions: ChecklistSubmissionRecord[];
  evidences: EvidenceRecord[];
}): Phase4AutoPullResult {
  const {
    indicator,
    unitId,
    userId,
    period,
    workAssignments,
    workMembers,
    workVerifications,
    workOrders,
    workLogs,
    checklistSubmissions,
    evidences,
  } = params;

  const dataSource = indicator.data_source || 'Manual Input';
  const mType = indicator.measurement_type || 'Percentage';
  const mUnit = (indicator.measurement_unit || indicator.unit_measure || '').toLowerCase();

  // Helper: map user membership on work assignments
  const memberWorkIds = new Set<string>();
  if (userId) {
    for (const m of workMembers) {
      if (m.user_id === userId && m.status !== 'Removed') {
        memberWorkIds.add(m.work_id);
      }
    }
  }

  // Deduplicate approved verifications by work_id
  const approvedWorkIds = new Set<string>();
  const latestVerificationByWork = new Map<string, WorkVerificationRecord>();
  for (const v of workVerifications) {
    if (v.result === 'Approved') {
      approvedWorkIds.add(v.work_id);
      latestVerificationByWork.set(v.work_id, v);
    }
  }

  if (dataSource === 'Work Assignments' || dataSource === 'Work Verifications') {
    const seenWorkIds = new Set<string>();
    const scoped: WorkAssignmentRecord[] = [];
    for (const w of workAssignments) {
      if (seenWorkIds.has(w.work_id)) continue;
      if (w.status === 'Cancelled' || w.status === 'Draft') continue;
      if (unitId && w.unit_id !== unitId) continue;
      if (userId && w.responsible_user_id !== userId && !memberWorkIds.has(w.work_id)) continue;
      const dateRef = w.due_date || w.start_date || w.created_at;
      if (!matchesPeriod(dateRef, period)) continue;
      seenWorkIds.add(w.work_id);
      scoped.push(w);
    }

    // Strict non-unverified rule: only count assignments that are Completed AND Approved in WORK_VERIFICATIONS
    const verifiedCompleted = scoped.filter(
      (w) => w.status === 'Completed' && approvedWorkIds.has(w.work_id)
    );
    const linkedEv = evidences.find(
      (ev) => ev.status !== 'Archived' && verifiedCompleted.some((w) => w.work_id === ev.work_id)
    );
    const ids = verifiedCompleted.map((w) => w.work_number || w.work_id).slice(0, 15);
    const evidenceRef =
      verifiedCompleted.length > 0
        ? `Phase 4 (${dataSource}): ${verifiedCompleted.length}/${scoped.length} terverifikasi [${ids.join(', ')}]`
        : `Phase 4 (${dataSource}): 0 dari ${scoped.length} penugasan terverifikasi pada periode ${period}`;

    if (scoped.length === 0) {
      return {
        data_source: dataSource,
        actual_value: 'N/A',
        sample_size: 0,
        verified_count: 0,
        evidence_reference: evidenceRef,
        evidence_id: '',
        source_ids: [],
        summary_note: 'Belum ada penugasan pada periode & cakupan ini.',
      };
    }

    const val =
      mType === 'Quantity' || mType === 'Numeric'
        ? String(verifiedCompleted.length)
        : String(round2((verifiedCompleted.length / scoped.length) * 100));

    return {
      data_source: dataSource,
      actual_value: val,
      sample_size: scoped.length,
      verified_count: verifiedCompleted.length,
      evidence_reference: evidenceRef,
      evidence_id: linkedEv?.evidence_id || '',
      source_ids: verifiedCompleted.map((w) => w.work_id),
      summary_note: `${verifiedCompleted.length} pekerjaan selesai & terverifikasi dari ${scoped.length} penugasan.`,
    };
  }

  if (dataSource === 'Checklist Submissions') {
    const seenSubIds = new Set<string>();
    const verifiedSubs: ChecklistSubmissionRecord[] = [];
    for (const s of checklistSubmissions) {
      if (seenSubIds.has(s.submission_id)) continue;
      if (unitId && s.unit_id !== unitId) continue;
      if (userId && s.user_id !== userId) continue;
      if (!matchesPeriod(s.scheduled_date || s.submitted_at, period)) continue;
      if (s.status !== 'Verified') continue;
      seenSubIds.add(s.submission_id);
      verifiedSubs.push(s);
    }

    const numericCompliance = verifiedSubs
      .map((s) => parseFloat(s.compliance_percentage))
      .filter((n) => Number.isFinite(n));

    const linkedEv = evidences.find(
      (ev) => ev.status !== 'Archived' && verifiedSubs.some((s) => s.submission_id === ev.checklist_submission_id)
    );
    const ids = verifiedSubs.map((s) => s.submission_id).slice(0, 15);
    const evidenceRef =
      verifiedSubs.length > 0
        ? `Checklist Terverifikasi (${verifiedSubs.length} form): [${ids.join(', ')}]`
        : `Belum ada Checklist Submissions berstatus Verified pada periode ${period}`;

    if (verifiedSubs.length === 0 || (mType === 'Percentage' && numericCompliance.length === 0)) {
      return {
        data_source: dataSource,
        actual_value: 'N/A',
        sample_size: 0,
        verified_count: 0,
        evidence_reference: evidenceRef,
        evidence_id: '',
        source_ids: [],
        summary_note: 'Belum ada hasil checklist terverifikasi untuk periode ini.',
      };
    }

    const val =
      mType === 'Quantity' || mType === 'Numeric'
        ? String(verifiedSubs.length)
        : String(round2(numericCompliance.reduce((a, b) => a + b, 0) / numericCompliance.length));

    return {
      data_source: dataSource,
      actual_value: val,
      sample_size: verifiedSubs.length,
      verified_count: verifiedSubs.length,
      evidence_reference: evidenceRef,
      evidence_id: linkedEv?.evidence_id || '',
      source_ids: verifiedSubs.map((s) => s.submission_id),
      summary_note: `Dihitung dari ${verifiedSubs.length} checklist terverifikasi (rata-rata ${val}%).`,
    };
  }

  if (dataSource === 'Work Orders') {
    const seenWoIds = new Set<string>();
    const scoped: WorkOrderRecord[] = [];
    for (const o of workOrders) {
      if (seenWoIds.has(o.work_order_id)) continue;
      if (unitId && o.unit_id !== unitId) continue;
      if (userId && o.assigned_user_id !== userId) continue;
      if (!matchesPeriod(o.report_date || o.created_at, period)) continue;
      seenWoIds.add(o.work_order_id);
      scoped.push(o);
    }

    const resolved = scoped.filter((o) => ['Verified', 'Closed'].includes(o.status));
    const linkedEv = evidences.find(
      (ev) => ev.status !== 'Archived' && resolved.some((o) => o.work_order_id === ev.work_order_id)
    );
    const ids = resolved.map((o) => o.ticket_number || o.work_order_id).slice(0, 15);
    const evidenceRef =
      resolved.length > 0
        ? `Work Orders Terverifikasi (${resolved.length}/${scoped.length}): [${ids.join(', ')}]`
        : `Work Orders periode ${period}: ${resolved.length}/${scoped.length} selesai & terverifikasi`;

    if (scoped.length === 0) {
      return {
        data_source: dataSource,
        actual_value: 'N/A',
        sample_size: 0,
        verified_count: 0,
        evidence_reference: evidenceRef,
        evidence_id: '',
        source_ids: [],
        summary_note: 'Belum ada Work Order pada periode ini.',
      };
    }

    if (mType === 'Duration') {
      const durations: number[] = [];
      for (const o of resolved) {
        const startMs = Date.parse(o.created_at || o.report_date);
        const endMs = Date.parse(o.completion_date || o.updated_at);
        if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
          const diffHours = (endMs - startMs) / 3_600_000;
          durations.push(mUnit.includes('menit') ? diffHours * 60 : diffHours);
        }
      }
      if (durations.length === 0) {
        return {
          data_source: dataSource,
          actual_value: 'N/A',
          sample_size: scoped.length,
          verified_count: resolved.length,
          evidence_reference: evidenceRef,
          evidence_id: linkedEv?.evidence_id || '',
          source_ids: resolved.map((o) => o.work_order_id),
          summary_note: 'Belum ada tiket selesai terverifikasi untuk menghitung durasi.',
        };
      }
      const avgDur = round2(durations.reduce((a, b) => a + b, 0) / durations.length);
      return {
        data_source: dataSource,
        actual_value: String(avgDur),
        sample_size: scoped.length,
        verified_count: resolved.length,
        evidence_reference: evidenceRef,
        evidence_id: linkedEv?.evidence_id || '',
        source_ids: resolved.map((o) => o.work_order_id),
        summary_note: `Rata-rata waktu penyelesaian ${avgDur} ${mUnit.includes('menit') ? 'menit' : 'jam'} dari ${resolved.length} tiket.`,
      };
    }

    const val =
      mType === 'Quantity' || mType === 'Numeric'
        ? String(resolved.length)
        : String(round2((resolved.length / scoped.length) * 100));

    return {
      data_source: dataSource,
      actual_value: val,
      sample_size: scoped.length,
      verified_count: resolved.length,
      evidence_reference: evidenceRef,
      evidence_id: linkedEv?.evidence_id || '',
      source_ids: resolved.map((o) => o.work_order_id),
      summary_note: `${resolved.length} tiket selesai & terverifikasi dari ${scoped.length} Work Order.`,
    };
  }

  if (dataSource === 'Work Logs') {
    const seenLogIds = new Set<string>();
    const scoped: WorkLogRecord[] = [];
    for (const l of workLogs) {
      if (seenLogIds.has(l.work_log_id)) continue;
      if (unitId && l.unit_id !== unitId) continue;
      const ownerId = l.user_id || l.staff_user_id;
      if (userId && ownerId !== userId) continue;
      if (!matchesPeriod(l.work_date || l.created_at, period)) continue;
      seenLogIds.add(l.work_log_id);
      scoped.push(l);
    }

    const verifiedLogs = scoped.filter((l) => l.status === 'Verified');
    const linkedEv = evidences.find(
      (ev) => ev.status !== 'Archived' && verifiedLogs.some((l) => l.work_log_id === ev.work_log_id || l.evidence_id === ev.evidence_id)
    );
    const ids = verifiedLogs.map((l) => l.work_log_id).slice(0, 15);
    const evidenceRef =
      verifiedLogs.length > 0
        ? `Work Logs Terverifikasi (${verifiedLogs.length}/${scoped.length}): [${ids.join(', ')}]`
        : `Work Logs periode ${period}: ${verifiedLogs.length}/${scoped.length} terverifikasi`;

    if (scoped.length === 0) {
      return {
        data_source: dataSource,
        actual_value: 'N/A',
        sample_size: 0,
        verified_count: 0,
        evidence_reference: evidenceRef,
        evidence_id: '',
        source_ids: [],
        summary_note: 'Belum ada Work Log pada periode ini.',
      };
    }

    const val =
      mType === 'Quantity' || mType === 'Numeric'
        ? String(verifiedLogs.length)
        : mType === 'Duration'
          ? String(
              round2(
                verifiedLogs.reduce((acc, l) => acc + (parseFloat(l.duration_minutes) || 0), 0) /
                  (mUnit.includes('jam') ? 60 : 1)
              )
            )
          : String(round2((verifiedLogs.length / scoped.length) * 100));

    return {
      data_source: dataSource,
      actual_value: val,
      sample_size: scoped.length,
      verified_count: verifiedLogs.length,
      evidence_reference: evidenceRef,
      evidence_id: linkedEv?.evidence_id || '',
      source_ids: verifiedLogs.map((l) => l.work_log_id),
      summary_note: `${verifiedLogs.length} Work Logs terverifikasi dari ${scoped.length} catatan kerja.`,
    };
  }

  return {
    data_source: dataSource,
    actual_value: '',
    sample_size: 0,
    verified_count: 0,
    evidence_reference: '',
    evidence_id: '',
    source_ids: [],
    summary_note: 'Sumber data manual: masukkan realisasi dan unggah bukti pendukung.',
  };
}

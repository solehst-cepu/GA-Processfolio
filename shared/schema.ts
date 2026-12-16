export type RoleCode = 'SUPER_ADMIN' | 'GA_MANAGER' | 'UNIT_HEAD' | 'STAFF';

export type RecordStatus = 'Aktif' | 'Nonaktif' | 'Archived';

export interface SheetDefinition {
  name: string;
  headers: string[];
  description: string;
  phase: number;
}

export const SPREADSHEET_TITLE = 'LAZUARDI_GA_PROCESSFOLIO_DATABASE';
export const DRIVE_ROOT_FOLDER_NAME = 'LAZUARDI_GA_PROCESSFOLIO';
export const GA_MANAGER_EMAIL = 'soleh.st@lazuardi.sch.id';

export const DRIVE_SUBFOLDERS = [
  { key: 'SECURITY', folderName: 'SECURITY', unitCode: 'SEC', unitName: 'Security' },
  { key: 'RESOURCES', folderName: 'RESOURCES', unitCode: 'RES', unitName: 'Resources' },
  { key: 'DRIVER_TRANSPORTATION', folderName: 'DRIVER_TRANSPORTATION', unitCode: 'DRV', unitName: 'Driver & Transportation' },
  { key: 'IT', folderName: 'IT', unitCode: 'IT', unitName: 'Information Technology' },
  { key: 'KANTIN_LAZMART', folderName: 'KANTIN_LAZMART', unitCode: 'KLM', unitName: 'Kantin & Lazmart' },
  { key: 'ANTAR_JEMPUT', folderName: 'ANTAR_JEMPUT', unitCode: 'AJS', unitName: 'Antar Jemput Sekolah' },
  { key: 'GENERAL_DOCUMENTS', folderName: 'GENERAL_DOCUMENTS', unitCode: 'GEN', unitName: 'General Documents' },
] as const;

export const UNIT_DRIVE_SUBFOLDERS = [
  'SOP',
  'WORK_INSTRUCTIONS',
  'FORMS',
  'SUPPORTING_DOCUMENTS',
  'ARCHIVED',
] as const;

export type UnitDriveSubfolder = (typeof UNIT_DRIVE_SUBFOLDERS)[number];

export const DOCUMENT_CATEGORIES = [
  'SOP',
  'Instruksi Kerja',
  'Formulir',
  'Checklist',
  'Kebijakan',
  'Pedoman',
  'Manual',
  'Dokumen Pendukung',
  'Dokumen Lainnya',
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const ALLOWED_UPLOAD_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'jpg',
  'jpeg',
  'png',
] as const;

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png',
]);

export const MAX_UPLOAD_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB

export const WORK_EVIDENCE_ROOT_SUBFOLDER = 'WORK_EVIDENCE';

export const WORK_EVIDENCE_UNIT_FOLDERS = [
  'SECURITY',
  'RESOURCES',
  'DRIVER_TRANSPORTATION',
  'IT',
  'KANTIN_LAZMART',
  'ANTAR_JEMPUT',
  'GENERAL_DOCUMENTS',
] as const;

export const ALLOWED_EVIDENCE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'pdf'] as const;

export const ALLOWED_EVIDENCE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'application/pdf',
]);

export const WORK_CATEGORIES = [
  'Daily Routine',
  'Weekly Routine',
  'Monthly Routine',
  'Periodic Maintenance',
  'Corrective Work',
  'Project',
  'Incident Handling',
  'Ad Hoc Request',
] as const;
export type WorkCategory = (typeof WORK_CATEGORIES)[number];

export const WORK_PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'] as const;
export type WorkPriority = (typeof WORK_PRIORITIES)[number];

export const WORK_ASSIGNMENT_STATUSES = [
  'Draft',
  'Assigned',
  'Accepted',
  'In Progress',
  'Pending',
  'Submitted',
  'Under Verification',
  'Completed',
  'Rejected',
  'Cancelled',
] as const;
export type WorkAssignmentStatus = (typeof WORK_ASSIGNMENT_STATUSES)[number];

export const WORK_ORDER_STATUSES = [
  'Reported',
  'Reviewed',
  'Assigned',
  'In Progress',
  'Pending',
  'Submitted',
  'Verified',
  'Closed',
] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

export const WORK_ORDER_ISSUE_CATEGORIES = [
  'Perbaikan Sarana & AC',
  'Kendaraan & Transportasi',
  'Jaringan, Wi-Fi & IT',
  'Permintaan ATK & Logistik',
  'Kebersihan & Lingkungan',
  'Keamanan & Pengamanan',
  'Layanan Antar Jemput',
  'Kantin & Konsumsi',
  'Lainnya',
] as const;

export const CHECKLIST_FREQUENCIES = [
  'Harian',
  'Mingguan',
  'Bulanan',
  'Semesteran',
  'Tahunan',
  'Custom',
] as const;
export type ChecklistFrequency = (typeof CHECKLIST_FREQUENCIES)[number];

export const CHECKLIST_ANSWER_TYPES = [
  'Sesuai',
  'Tidak Sesuai',
  'Tidak Berlaku',
  'Angka atau Kuantitas',
  'Catatan Teks',
] as const;

export const EVIDENCE_TYPES = [
  'Foto Sebelum Pekerjaan',
  'Foto Selama Pekerjaan',
  'Foto Setelah Pekerjaan',
  'Dokumen',
  'Formulir',
  'Berita Acara',
  'Checklist',
  'Bukti Serah Terima',
  'Bukti Lainnya',
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export const VERIFICATION_RESULTS = [
  'Approved',
  'Rejected',
  'Revision Required',
] as const;
export type VerificationResult = (typeof VERIFICATION_RESULTS)[number];

export const SOP_STATUSES = [
  'Draft',
  'Submitted for Review',
  'Under Review',
  'Revision Required',
  'Approved',
  'Published',
  'Obsolete',
  'Archived',
] as const;

export type SopStatus = (typeof SOP_STATUSES)[number];

export const KPI_CATEGORIES = [
  'Service Performance',
  'Operational Performance',
  'Compliance Performance',
  'Improvement Performance',
] as const;
export type KpiCategory = (typeof KPI_CATEGORIES)[number];

export const KPI_MEASUREMENT_TYPES = [
  'Percentage',
  'Numeric',
  'Duration',
  'Quantity',
  'Rating',
  'Boolean',
] as const;
export type KpiMeasurementType = (typeof KPI_MEASUREMENT_TYPES)[number];

export const KPI_DATA_SOURCES = [
  'Manual Input',
  'Work Assignments',
  'Work Logs',
  'Work Orders',
  'Checklist Submissions',
  'Work Verifications',
  'Other Approved Data Sources',
] as const;
export type KpiDataSource = (typeof KPI_DATA_SOURCES)[number];

export const KPI_DIRECTIONS = ['Higher is Better', 'Lower is Better'] as const;
export type KpiDirection = (typeof KPI_DIRECTIONS)[number];

export const KPI_PERIOD_FREQUENCIES = [
  'Bulanan',
  'Kuartalan',
  'Semesteran',
  'Tahunan',
] as const;
export type KpiPeriodFrequency = (typeof KPI_PERIOD_FREQUENCIES)[number];

export const KPI_REVIEW_STATUSES = [
  'Draft',
  'In Progress',
  'Submitted',
  'Under Review',
  'Revision Required',
  'Approved',
  'Finalized',
] as const;
export type KpiReviewStatus = (typeof KPI_REVIEW_STATUSES)[number];

export const ACHIEVEMENT_CATEGORIES = [
  'Surat Penghargaan',
  'Sertifikat Training',
] as const;
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

export const STAFF_PORTFOLIO_PLATFORMS = [
  'Canva Portfolio',
  'Google Sites',
  'Google Drive',
  'Web / Vercel',
  'LinkedIn / CV',
  'Lainnya',
] as const;
export type StaffPortfolioPlatform = (typeof STAFF_PORTFOLIO_PLATFORMS)[number];

export const STAFF_PORTFOLIO_UNITS = [
  'GA Manager',
  'LAZMART',
  'DRIVER',
  'RESOURCES',
  'IT',
  'SECURITY',
] as const;
export type StaffPortfolioUnit = (typeof STAFF_PORTFOLIO_UNITS)[number];

export const CURRENT_ACHIEVEMENT_SEMESTER = 'TA 2026/2027 · Semester 1';

export const ACHIEVEMENT_SEMESTERS = [
  'TA 2026/2027 · Semester 1',
  'TA 2026/2027 · Semester 2',
  'TA 2025/2026 · Semester 2',
  'TA 2025/2026 · Semester 1',
] as const;

export type AchievementUploadMethod = 'UPLOAD_FILE_DRIVE' | 'EXTERNAL_URL' | 'LOCAL_BROWSER';

export const WORKSHEET_SCHEMAS: SheetDefinition[] = [
  {
    name: 'USERS',
    phase: 1,
    description: 'Data pengguna, akun Google Workspace, peran, unit, dan jabatan.',
    headers: [
      'user_id',
      'email',
      'full_name',
      'role_id',
      'role_code',
      'unit_id',
      'position_id',
      'phone',
      'status',
      'last_login',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'ROLES',
    phase: 1,
    description: 'Definisi 4 role utama sistem beserta matriks kewenangan.',
    headers: [
      'role_id',
      'role_code',
      'role_name',
      'description',
      'permissions_json',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'UNITS',
    phase: 1,
    description: 'Unit kerja General Affairs Lazuardi (6 unit utama dan dinamis).',
    headers: [
      'unit_id',
      'unit_code',
      'unit_name',
      'head_user_id',
      'drive_folder_id',
      'description',
      'hierarchy_order',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'POSITIONS',
    phase: 1,
    description: 'Struktur jabatan per unit dan garis pelaporan.',
    headers: [
      'position_id',
      'unit_id',
      'position_code',
      'position_name',
      'level',
      'reports_to_position_id',
      'hierarchy_order',
      'purpose',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'JOB_DESCRIPTIONS',
    phase: 2,
    description: 'Uraian tugas, wewenang, hubungan kerja, dan output tiap jabatan.',
    headers: [
      'jd_id',
      'position_id',
      'unit_id',
      'title',
      'purpose',
      'responsibilities',
      'activities',
      'authority',
      'coordination',
      'outputs',
      'routine_duties',
      'periodic_duties',
      'incidental_duties',
      'decision_limits',
      'coordination_authority',
      'superior_relation',
      'subordinate_relation',
      'internal_relation',
      'external_relation',
      'quality_standards',
      'work_frequency',
      'version',
      'approved_by',
      'approved_at',
      'history_json',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'BUSINESS_PROCESSES',
    phase: 2,
    description: 'Daftar proses bisnis per unit dan relasinya ke Job Description & Position.',
    headers: [
      'process_id',
      'process_code',
      'process_name',
      'unit_id',
      'owner_user_id',
      'position_id',
      'jd_id',
      'category',
      'objective',
      'scope',
      'input',
      'output',
      'frequency',
      'stakeholders',
      'tools_resources',
      'risk',
      'performance_indicator',
      'status',
      'version',
      'approved_by',
      'approved_at',
      'history_json',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'PROCESS_STEPS',
    phase: 2,
    description: 'Tahapan detail proses bisnis dan kontrol risiko per aktivitas.',
    headers: [
      'step_id',
      'process_id',
      'step_order',
      'node_type',
      'label',
      'description',
      'role_responsible',
      'input',
      'output',
      'tools',
      'duration',
      'decision',
      'next_step_id',
      'risk_control',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'SOP_DOCUMENTS',
    phase: 3,
    description: 'Dokumen SOP standar Lazuardi terintegrasi ke Unit, Jabatan, JD, dan Business Process.',
    headers: [
      'sop_id',
      'sop_code',
      'process_id',
      'unit_id',
      'title',
      'version',
      'effective_date',
      'review_date',
      'drive_file_id',
      'drive_url',
      'status',
      'approved_by',
      'approved_at',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
      'document_number',
      'position_id',
      'jd_id',
      'purpose',
      'scope',
      'definitions',
      'references',
      'responsible_parties',
      'tools_documents',
      'procedure_summary',
      'service_time_standard',
      'success_indicators',
      'risk_control',
      'created_date',
      'reviewed_by',
      'reviewed_at',
      'published_by',
      'published_at',
      'review_notes',
    ],
  },
  {
    name: 'SOP_STEPS',
    phase: 3,
    description: 'Langkah kerja prosedur terurut pada setiap dokumen SOP.',
    headers: [
      'step_id',
      'sop_id',
      'step_number',
      'activity',
      'responsible_role',
      'description',
      'document_used',
      'output',
      'time_standard',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'WORK_INSTRUCTIONS',
    phase: 3,
    description: 'Instruksi kerja teknis pendukung SOP dan Business Process.',
    headers: [
      'wi_id',
      'sop_id',
      'unit_id',
      'title',
      'steps_summary',
      'drive_file_id',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
      'ik_number',
      'process_id',
      'position_id',
      'responsible_role',
      'purpose',
      'scope',
      'tools_materials',
      'safety_warnings',
      'expected_result',
      'reference',
      'version',
      'effective_date',
      'review_date',
      'drive_url',
      'reviewed_by',
      'reviewed_at',
      'approved_by',
      'approved_at',
      'published_by',
      'published_at',
      'review_notes',
    ],
  },
  {
    name: 'WORK_INSTRUCTION_STEPS',
    phase: 3,
    description: 'Langkah detail Instruksi Kerja beserta foto/ilustrasi di Google Drive.',
    headers: [
      'step_id',
      'wi_id',
      'step_number',
      'title',
      'instruction',
      'warning_note',
      'standard_time',
      'image_drive_file_id',
      'image_drive_url',
      'expected_output',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'DOCUMENTS',
    phase: 3,
    description: 'Metadata dokumen operasional Document Center yang tersimpan di Google Drive.',
    headers: [
      'doc_id',
      'unit_id',
      'doc_type',
      'title',
      'drive_file_id',
      'drive_folder_id',
      'drive_url',
      'mime_type',
      'version',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
      'document_number',
      'category',
      'process_id',
      'sop_id',
      'wi_id',
      'description',
      'tags',
      'file_name',
      'file_size',
      'effective_date',
      'review_date',
      'owner_user_id',
      'uploaded_by',
      'uploaded_at',
    ],
  },
  {
    name: 'DOCUMENT_REVISIONS',
    phase: 3,
    description: 'Riwayat revisi dan kontrol versi untuk SOP, Instruksi Kerja, dan Dokumen.',
    headers: [
      'revision_id',
      'document_type',
      'document_id',
      'document_number',
      'unit_id',
      'version',
      'previous_version',
      'change_summary',
      'reason',
      'drive_file_id',
      'drive_url',
      'status',
      'requested_by',
      'requested_at',
      'reviewed_by',
      'reviewed_at',
      'approved_by',
      'approved_at',
      'published_by',
      'published_at',
      'review_notes',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'DOCUMENT_APPROVALS',
    phase: 3,
    description: 'Catatan persetujuan, pemeriksaan, permintaan revisi, dan penerbitan dokumen.',
    headers: [
      'approval_id',
      'document_type',
      'document_id',
      'document_number',
      'unit_id',
      'version',
      'action',
      'from_status',
      'to_status',
      'actor_user_id',
      'actor_email',
      'actor_role',
      'notes',
      'timestamp',
    ],
  },
  {
    name: 'DOCUMENT_SETTINGS',
    phase: 3,
    description: 'Konfigurasi penomoran dokumen dan kategori aktif oleh Super Admin.',
    headers: [
      'setting_id',
      'setting_key',
      'setting_value',
      'description',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'KPI_INDICATORS',
    phase: 5,
    description: 'Katalog Master Indikator KPI beserta definisi, rumus, sumber data, dan relasi JD/BP/SOP.',
    headers: [
      'kpi_id',
      'unit_id',
      'process_id',
      'jd_id',
      'indicator_name',
      'definition',
      'category',
      'direction',
      'target_value',
      'unit_measure',
      'weight_pct',
      'frequency',
      'measurement_method',
      'pic_user_id',
      'max_cap_pct',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
      'kpi_code',
      'kpi_description',
      'measurement_unit',
      'measurement_type',
      'formula',
      'data_source',
      'position_id',
      'sop_id',
      'rating_scale_max',
      'zero_actual_policy',
    ],
  },
  {
    name: 'KPI_REALIZATIONS',
    phase: 5,
    description: 'Realisasi capaian KPI per periode, skor otomatis, bukti dukung, dan status verifikasi.',
    headers: [
      'realization_id',
      'kpi_id',
      'unit_id',
      'period_month',
      'actual_value',
      'achievement_pct',
      'weighted_score',
      'notes',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
      'kpi_assignment_id',
      'user_id',
      'period',
      'target_snapshot',
      'achievement_percentage',
      'kpi_score',
      'evidence_reference',
      'evidence_id',
      'data_source',
      'submitted_by',
      'submitted_at',
      'verification_status',
      'verified_by',
      'verified_at',
      'is_na',
      'excluded_reason',
      'calculation_snapshot_json',
      'is_test_data',
    ],
  },
  {
    name: 'WORK_LOGS',
    phase: 4,
    description: 'Catatan pelaksanaan pekerjaan harian staf (waktu, durasi, hasil, kendala, evidence, verifikasi).',
    headers: [
      'work_log_id',
      'unit_id',
      'process_id',
      'sop_id',
      'staff_user_id',
      'work_date',
      'title',
      'checklist_json',
      'result_summary',
      'issues',
      'status',
      'verified_by',
      'verified_at',
      'verifier_notes',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
      'work_id',
      'work_order_id',
      'user_id',
      'work_type',
      'start_time',
      'end_time',
      'duration_minutes',
      'activity_description',
      'result',
      'obstacles',
      'follow_up',
      'evidence_id',
      'submitted_at',
    ],
  },
  {
    name: 'EVIDENCE',
    phase: 4,
    description: 'Bukti foto, form, berita acara, atau dokumen hasil pelaksanaan kerja di Google Drive.',
    headers: [
      'evidence_id',
      'work_log_id',
      'unit_id',
      'file_name',
      'drive_file_id',
      'drive_url',
      'mime_type',
      'uploaded_by',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
      'work_id',
      'work_order_id',
      'checklist_submission_id',
      'evidence_type',
      'file_size',
      'drive_file_url',
      'description',
      'uploaded_at',
    ],
  },
  {
    name: 'EVALUATIONS',
    phase: 6,
    description: 'Evaluasi berkala efektivitas proses, kepatuhan SOP, dan kualitas layanan.',
    headers: [
      'evaluation_id',
      'unit_id',
      'period_month',
      'process_effectiveness',
      'sop_compliance_pct',
      'kpi_score_pct',
      'findings',
      'risks',
      'service_quality',
      'evaluator_user_id',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'IMPROVEMENT_ACTIONS',
    phase: 6,
    description: 'Tindak lanjut perbaikan PDCA (RCA, CAPA, PIC, tenggat, dan status).',
    headers: [
      'action_id',
      'evaluation_id',
      'unit_id',
      'finding',
      'root_cause',
      'corrective_action',
      'preventive_action',
      'pic_user_id',
      'due_date',
      'completion_status',
      'evidence_drive_url',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'AUDIT_LOGS',
    phase: 1,
    description: 'Jejak audit seluruh aktivitas penting dan mutasi data sistem.',
    headers: [
      'log_id',
      'timestamp',
      'actor_user_id',
      'actor_email',
      'actor_role',
      'action',
      'entity_type',
      'entity_id',
      'unit_id',
      'summary',
      'details_json',
    ],
  },
  {
    name: 'EMPLOYEE_ASSIGNMENTS',
    phase: 2,
    description: 'Riwayat dan penempatan aktif pegawai ke jabatan serta penugasan tambahan.',
    headers: [
      'assignment_id',
      'user_id',
      'position_id',
      'unit_id',
      'assignment_type',
      'is_primary',
      'start_date',
      'end_date',
      'notes',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'PROCESS_FLOWCHARTS',
    phase: 2,
    description: 'Konfigurasi diagram alur visual (node & edge JSON) terhubung ke Process ID.',
    headers: [
      'flowchart_id',
      'process_id',
      'unit_id',
      'nodes_json',
      'edges_json',
      'viewport_json',
      'version',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'PROCESS_STAKEHOLDERS',
    phase: 2,
    description: 'Daftar pemangku kepentingan terkait pada tiap Business Process.',
    headers: [
      'stakeholder_id',
      'process_id',
      'unit_id',
      'stakeholder_name',
      'stakeholder_role',
      'interaction_type',
      'status',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'WORK_ASSIGNMENTS',
    phase: 4,
    description: 'Penugasan pekerjaan operasional terintegrasi ke Unit, BP, SOP, dan Instruksi Kerja.',
    headers: [
      'work_id',
      'work_number',
      'title',
      'description',
      'unit_id',
      'business_process_id',
      'sop_id',
      'ik_id',
      'work_category',
      'priority',
      'start_date',
      'due_date',
      'responsible_user_id',
      'assigned_by',
      'target_result',
      'notes',
      'status',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'WORK_ASSIGNMENT_MEMBERS',
    phase: 4,
    description: 'Anggota tim pelaksana pada setiap penugasan pekerjaan.',
    headers: [
      'assignment_member_id',
      'work_id',
      'user_id',
      'member_role',
      'assigned_at',
      'status',
    ],
  },
  {
    name: 'WORK_ORDERS',
    phase: 4,
    description: 'Tiket permintaan dan penanganan pekerjaan operasional dari pengguna/unit.',
    headers: [
      'work_order_id',
      'ticket_number',
      'report_date',
      'reporter_id',
      'unit_id',
      'location',
      'issue_category',
      'description',
      'initial_evidence_id',
      'priority',
      'assigned_user_id',
      'target_date',
      'status',
      'resolution_notes',
      'after_evidence_id',
      'pending_reason',
      'follow_up_notes',
      'completion_date',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'CHECKLIST_TEMPLATES',
    phase: 4,
    description: 'Template checklist pemeriksaan rutin dan berkala yang terhubung dengan Unit dan SOP.',
    headers: [
      'template_id',
      'title',
      'unit_id',
      'sop_id',
      'frequency',
      'assigned_user_id',
      'scheduled_info',
      'description',
      'is_active',
      'created_by',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'CHECKLIST_ITEMS',
    phase: 4,
    description: 'Butir item pemeriksaan terurut beserta standar yang diharapkan pada tiap template checklist.',
    headers: [
      'item_id',
      'template_id',
      'item_name',
      'description',
      'expected_standard',
      'answer_type',
      'is_required',
      'sequence_number',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'CHECKLIST_SUBMISSIONS',
    phase: 4,
    description: 'Hasil pengisian checklist berkala lengkap dengan skor kepatuhan dan status verifikasi.',
    headers: [
      'submission_id',
      'template_id',
      'work_id',
      'user_id',
      'unit_id',
      'scheduled_date',
      'submitted_at',
      'compliance_percentage',
      'total_items',
      'compliant_count',
      'non_compliant_count',
      'na_count',
      'needs_action',
      'status',
      'verified_by',
      'verified_at',
      'verifier_notes',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'CHECKLIST_RESPONSES',
    phase: 4,
    description: 'Jawaban per item checklist, catatan temuan, bukti foto, dan tautan tindak lanjut Work Order.',
    headers: [
      'response_id',
      'submission_id',
      'item_id',
      'answer_value',
      'numeric_value',
      'text_value',
      'notes',
      'evidence_id',
      'follow_up_work_order_id',
      'needs_action',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'WORK_VERIFICATIONS',
    phase: 4,
    description: 'Rekaman keputusan verifikasi, catatan perbaikan, dan persetujuan hasil pekerjaan.',
    headers: [
      'verification_id',
      'work_id',
      'verifier_id',
      'verification_date',
      'result',
      'notes',
      'required_correction',
      'status',
      'created_at',
    ],
  },
  {
    name: 'WORK_STATUS_HISTORY',
    phase: 4,
    description: 'Riwayat perubahan status seluruh entitas pelaksanaan kerja (Work Assignment, Order, Log, Checklist).',
    headers: [
      'history_id',
      'entity_type',
      'entity_id',
      'previous_status',
      'new_status',
      'changed_by',
      'change_notes',
      'changed_at',
    ],
  },
  {
    name: 'KPI_ASSIGNMENTS',
    phase: 5,
    description: 'Penetapan KPI tingkat Unit dan Individu lengkap dengan target, bobot, batas skor, dan persetujuan.',
    headers: [
      'kpi_assignment_id',
      'kpi_id',
      'assignment_level',
      'unit_id',
      'user_id',
      'position_id',
      'job_description_id',
      'target',
      'weight',
      'measurement_period',
      'direction',
      'max_cap_pct',
      'minimum_standard',
      'maximum_standard',
      'effective_date',
      'expiry_date',
      'approval_status',
      'approved_by',
      'approved_at',
      'revision_notes',
      'is_test_data',
      'created_by',
      'created_at',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'KPI_REVIEWS',
    phase: 5,
    description: 'Catatan penilaian berjenjang Unit Head dan GA Manager beserta kekuatan, perbaikan, dan rekomendasi.',
    headers: [
      'review_id',
      'realization_id',
      'summary_id',
      'assignment_level',
      'unit_id',
      'user_id',
      'period',
      'reviewer_id',
      'review_stage',
      'review_status',
      'comments',
      'strengths',
      'improvement_areas',
      'recommendation',
      'reviewed_at',
      'created_at',
    ],
  },
  {
    name: 'PERFORMANCE_SUMMARIES',
    phase: 5,
    description: 'Ringkasan skor akhir terhitung, kategori kinerja, normalisasi bobot, dan status finalisasi.',
    headers: [
      'summary_id',
      'assignment_level',
      'unit_id',
      'user_id',
      'period',
      'total_weight',
      'normalized_weight_json',
      'total_score',
      'performance_category',
      'achieved_count',
      'not_achieved_count',
      'not_applicable_count',
      'indicator_count',
      'calculation_version',
      'review_status',
      'finalized_by',
      'finalized_at',
      'correction_notes',
      'is_test_data',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'KPI_SCORING_CONFIG',
    phase: 5,
    description: 'Konfigurasi rentang skor dan kategori penilaian kinerja yang dapat disesuaikan Super Admin / GA Manager.',
    headers: [
      'config_id',
      'category_name',
      'minimum_score',
      'maximum_score',
      'description',
      'color_token',
      'is_active',
      'created_by',
      'updated_at',
    ],
  },
  {
    name: 'KPI_TEMPLATES',
    phase: 5,
    description: 'Template rekomendasi awal indikator KPI per unit dan jabatan sebelum ditetapkan GA Manager.',
    headers: [
      'template_id',
      'template_name',
      'unit_id',
      'position_id',
      'kpi_id',
      'default_target',
      'default_weight',
      'measurement_period',
      'description',
      'is_active',
      'created_by',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'ACHIEVEMENTS',
    phase: 5,
    description: 'Catatan surat penghargaan dan sertifikat training personel serta unit General Affairs.',
    headers: [
      'achievement_id',
      'category',
      'title',
      'issuer',
      'recipient_name',
      'recipient_user_id',
      'unit_id',
      'unit_name',
      'semester',
      'issued_date',
      'expiry_date',
      'certificate_number',
      'upload_method',
      'file_name',
      'mime_type',
      'file_size',
      'drive_file_id',
      'drive_url',
      'description',
      'status',
      'uploaded_by',
      'created_at',
      'updated_at',
      'updated_by',
    ],
  },
  {
    name: 'STAFF_PORTFOLIOS',
    phase: 5,
    description: 'Tautan portal portofolio masing-masing staff General Affairs Lazuardi.',
    headers: [
      'portfolio_id',
      'staff_key',
      'staff_name',
      'unit_name',
      'position_title',
      'portfolio_title',
      'platform',
      'portfolio_url',
      'bio',
      'status',
      'uploaded_by',
      'created_at',
      'updated_at',
      'updated_by',
    ],
  },
];

export interface UserRecord {
  user_id: string;
  email: string;
  full_name: string;
  role_id: string;
  role_code: RoleCode;
  unit_id: string;
  position_id: string;
  phone: string;
  status: string;
  last_login: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface RoleRecord {
  role_id: string;
  role_code: RoleCode;
  role_name: string;
  description: string;
  permissions_json: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export const POSITION_LEVELS = [
  'Direktur',
  'Deputy General Manager',
  'Manager',
  'Unit Head',
  'Koordinator',
  'Staff',
] as const;

export type PositionLevel = (typeof POSITION_LEVELS)[number];

export interface UnitRecord {
  unit_id: string;
  unit_code: string;
  unit_name: string;
  head_user_id: string;
  drive_folder_id: string;
  description: string;
  hierarchy_order?: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface PositionRecord {
  position_id: string;
  unit_id: string;
  position_code: string;
  position_name: string;
  level: string;
  reports_to_position_id: string;
  hierarchy_order?: string;
  purpose: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface EmployeeAssignmentRecord {
  assignment_id: string;
  user_id: string;
  position_id: string;
  unit_id: string;
  assignment_type: string;
  is_primary: string;
  start_date: string;
  end_date: string;
  notes: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export type DocumentWorkflowStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Active'
  | 'Inactive'
  | 'Archived';

export interface JobDescriptionRecord {
  jd_id: string;
  position_id: string;
  unit_id: string;
  title: string;
  purpose: string;
  responsibilities: string;
  activities: string;
  authority: string;
  coordination: string;
  outputs: string;
  routine_duties: string;
  periodic_duties: string;
  incidental_duties: string;
  decision_limits: string;
  coordination_authority: string;
  superior_relation: string;
  subordinate_relation: string;
  internal_relation: string;
  external_relation: string;
  quality_standards: string;
  work_frequency: string;
  version: string;
  approved_by: string;
  approved_at: string;
  history_json: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export type ProcessCategory =
  | 'Management Process'
  | 'Core Operational Process'
  | 'Supporting Process'
  | 'Monitoring & Evaluation Process';

export type ProcessFrequency =
  | 'Daily'
  | 'Weekly'
  | 'Monthly'
  | 'Quarterly'
  | 'Annually'
  | 'Incident Based'
  | 'As Required';

export interface BusinessProcessRecord {
  process_id: string;
  process_code: string;
  process_name: string;
  unit_id: string;
  owner_user_id: string;
  position_id: string;
  jd_id: string;
  category: string;
  objective: string;
  scope: string;
  input: string;
  output: string;
  frequency: string;
  stakeholders: string;
  tools_resources: string;
  risk: string;
  performance_indicator: string;
  status: string;
  version: string;
  approved_by: string;
  approved_at: string;
  history_json: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export type FlowNodeKind =
  | 'START'
  | 'ACTIVITY'
  | 'DECISION'
  | 'INPUT_OUTPUT'
  | 'DOCUMENT'
  | 'END';

export interface ProcessStepRecord {
  step_id: string;
  process_id: string;
  step_order: string;
  node_type: FlowNodeKind | string;
  label: string;
  description: string;
  role_responsible: string;
  input: string;
  output: string;
  tools: string;
  duration: string;
  decision: string;
  next_step_id: string;
  risk_control: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface ProcessFlowchartRecord {
  flowchart_id: string;
  process_id: string;
  unit_id: string;
  nodes_json: string;
  edges_json: string;
  viewport_json: string;
  version: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface ProcessStakeholderRecord {
  stakeholder_id: string;
  process_id: string;
  unit_id: string;
  stakeholder_name: string;
  stakeholder_role: string;
  interaction_type: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface SopDocumentRecord {
  sop_id: string;
  sop_code: string;
  document_number: string;
  process_id: string;
  unit_id: string;
  position_id: string;
  jd_id: string;
  title: string;
  purpose: string;
  scope: string;
  definitions: string;
  references: string;
  responsible_parties: string;
  tools_documents: string;
  procedure_summary: string;
  service_time_standard: string;
  success_indicators: string;
  risk_control: string;
  version: string;
  created_date: string;
  effective_date: string;
  review_date: string;
  drive_file_id: string;
  drive_url: string;
  status: string;
  reviewed_by: string;
  reviewed_at: string;
  approved_by: string;
  approved_at: string;
  published_by: string;
  published_at: string;
  review_notes: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface SopStepRecord {
  step_id: string;
  sop_id: string;
  step_number: string;
  activity: string;
  responsible_role: string;
  description: string;
  document_used: string;
  output: string;
  time_standard: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface WorkInstructionRecord {
  wi_id: string;
  ik_number: string;
  sop_id: string;
  process_id: string;
  unit_id: string;
  position_id: string;
  responsible_role: string;
  title: string;
  purpose: string;
  scope: string;
  tools_materials: string;
  safety_warnings: string;
  expected_result: string;
  reference: string;
  steps_summary: string;
  version: string;
  effective_date: string;
  review_date: string;
  drive_file_id: string;
  drive_url: string;
  status: string;
  reviewed_by: string;
  reviewed_at: string;
  approved_by: string;
  approved_at: string;
  published_by: string;
  published_at: string;
  review_notes: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface WorkInstructionStepRecord {
  step_id: string;
  wi_id: string;
  step_number: string;
  title: string;
  instruction: string;
  warning_note: string;
  standard_time: string;
  image_drive_file_id: string;
  image_drive_url: string;
  expected_output: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface DocumentRecord {
  doc_id: string;
  document_number: string;
  unit_id: string;
  doc_type: string;
  category: string;
  process_id: string;
  sop_id: string;
  wi_id: string;
  title: string;
  description: string;
  tags: string;
  file_name: string;
  file_size: string;
  drive_file_id: string;
  drive_folder_id: string;
  drive_url: string;
  mime_type: string;
  version: string;
  effective_date: string;
  review_date: string;
  owner_user_id: string;
  uploaded_by: string;
  uploaded_at: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface DocumentRevisionRecord {
  revision_id: string;
  document_type: 'SOP' | 'WORK_INSTRUCTION' | 'DOCUMENT' | string;
  document_id: string;
  document_number: string;
  unit_id: string;
  version: string;
  previous_version: string;
  change_summary: string;
  reason: string;
  drive_file_id: string;
  drive_url: string;
  status: string;
  requested_by: string;
  requested_at: string;
  reviewed_by: string;
  reviewed_at: string;
  approved_by: string;
  approved_at: string;
  published_by: string;
  published_at: string;
  review_notes: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentApprovalRecord {
  approval_id: string;
  document_type: 'SOP' | 'WORK_INSTRUCTION' | 'DOCUMENT' | 'REVISION' | string;
  document_id: string;
  document_number: string;
  unit_id: string;
  version: string;
  action: string;
  from_status: string;
  to_status: string;
  actor_user_id: string;
  actor_email: string;
  actor_role: string;
  notes: string;
  timestamp: string;
}

export interface DocumentSettingRecord {
  setting_id: string;
  setting_key: string;
  setting_value: string;
  description: string;
  updated_at: string;
  updated_by: string;
}

export interface AuditLogRecord {
  log_id: string;
  timestamp: string;
  actor_user_id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  unit_id: string;
  summary: string;
  details_json: string;
}

export interface SessionInfo {
  authenticated: boolean;
  email: string;
  name: string;
  picture?: string;
  spreadsheetId: string | null;
  spreadsheetUrl?: string | null;
  driveRootFolderId?: string | null;
  needsSetup: boolean;
  canInitialize: boolean;
  canonicalDatabaseOwnerEmail?: string;
  isCanonicalDatabaseLocked?: boolean;
  user: UserRecord | null;
  unit: UnitRecord | null;
  position: PositionRecord | null;
  allowedDomain: string;
  allowlistEmails: string[];
}

export interface UnitSummaryMetric {
  unit_id: string;
  unit_code: string;
  unit_name: string;
  head_name: string;
  staff_count: number;
  position_count: number;
  process_count: number;
  sop_count: number;
  sop_approved_count: number;
  sop_published_count: number;
  wi_count: number;
  doc_count: number;
  kpi_avg_pct: number;
  work_open_count: number;
  work_pending_verify_count: number;
  drive_folder_id: string;
}

export interface DashboardPayload {
  role: RoleCode;
  generated_at: string;
  metrics: {
    total_units: number;
    total_employees: number;
    total_processes: number;
    total_active_sops: number;
    sop_approved_pct: number;
    doc_completeness_pct: number;
    pending_approvals: number;
    overdue_tasks: number;
    open_improvements: number;
    avg_kpi_pct: number;
    total_sops: number;
    sops_published: number;
    sops_draft: number;
    sops_pending_approval: number;
    total_work_instructions: number;
    total_documents: number;
    docs_due_review: number;
    docs_overdue_review: number;
  };
  unit_breakdown: UnitSummaryMetric[];
  monthly_kpi_trend: Array<{
    month: string;
    target: number;
    actual: number;
  }>;
  work_status_distribution: Array<{
    status: string;
    count: number;
  }>;
  recent_work_logs: Array<{
    work_log_id: string;
    unit_id: string;
    unit_name: string;
    title: string;
    staff_name: string;
    work_date: string;
    status: string;
    result_summary: string;
  }>;
  recent_audit_logs: AuditLogRecord[];
}

export interface PublicUnitSummaryMetric {
  unit_id: string;
  unit_code: string;
  unit_name: string;
  staff_count: number;
  process_count: number;
  sop_count: number;
  sop_approved_count: number;
  sop_published_count: number;
  wi_count: number;
  doc_count: number;
  kpi_avg_pct: number;
  work_open_count: number;
}

export interface PublicPortalSummary {
  source: 'live' | 'baseline';
  updated_at: string;
  metrics: DashboardPayload['metrics'];
  unit_breakdown: PublicUnitSummaryMetric[];
  monthly_kpi_trend: DashboardPayload['monthly_kpi_trend'];
}

export const PUBLIC_SUMMARY_STORAGE_KEY = 'lazuardi_ga_public_summary_v1';

export function toPublicPortalSummary(
  payload: DashboardPayload,
  source: 'live' | 'baseline' = 'live'
): PublicPortalSummary {
  return {
    source,
    updated_at: payload.generated_at || new Date().toISOString(),
    metrics: { ...payload.metrics },
    unit_breakdown: payload.unit_breakdown.map((u) => ({
      unit_id: u.unit_id,
      unit_code: u.unit_code,
      unit_name: u.unit_name,
      staff_count: u.staff_count,
      process_count: u.process_count,
      sop_count: u.sop_count,
      sop_approved_count: u.sop_approved_count,
      sop_published_count: u.sop_published_count,
      wi_count: u.wi_count,
      doc_count: u.doc_count,
      kpi_avg_pct: u.kpi_avg_pct,
      work_open_count: u.work_open_count,
    })),
    monthly_kpi_trend: payload.monthly_kpi_trend.map((pt) => ({ ...pt })),
  };
}

export const BASELINE_PORTAL_SUMMARY: PublicPortalSummary = {
  source: 'baseline',
  updated_at: '',
  metrics: {
    total_units: 6,
    total_employees: 14,
    total_processes: 6,
    total_active_sops: 1,
    sop_approved_pct: 0,
    doc_completeness_pct: 17,
    pending_approvals: 0,
    overdue_tasks: 0,
    open_improvements: 0,
    avg_kpi_pct: 0,
    total_sops: 1,
    sops_published: 0,
    sops_draft: 1,
    sops_pending_approval: 0,
    total_work_instructions: 1,
    total_documents: 0,
    docs_due_review: 0,
    docs_overdue_review: 0,
  },
  unit_breakdown: [
    {
      unit_id: 'UNT-0001',
      unit_code: 'SEC',
      unit_name: 'Security',
      staff_count: 2,
      process_count: 1,
      sop_count: 1,
      sop_approved_count: 0,
      sop_published_count: 0,
      wi_count: 1,
      doc_count: 0,
      kpi_avg_pct: 0,
      work_open_count: 0,
    },
    {
      unit_id: 'UNT-0002',
      unit_code: 'RES',
      unit_name: 'Resources',
      staff_count: 3,
      process_count: 1,
      sop_count: 0,
      sop_approved_count: 0,
      sop_published_count: 0,
      wi_count: 0,
      doc_count: 0,
      kpi_avg_pct: 0,
      work_open_count: 0,
    },
    {
      unit_id: 'UNT-0003',
      unit_code: 'DRV',
      unit_name: 'Driver & Transportation',
      staff_count: 2,
      process_count: 1,
      sop_count: 0,
      sop_approved_count: 0,
      sop_published_count: 0,
      wi_count: 0,
      doc_count: 0,
      kpi_avg_pct: 0,
      work_open_count: 0,
    },
    {
      unit_id: 'UNT-0004',
      unit_code: 'IT',
      unit_name: 'Information Technology',
      staff_count: 3,
      process_count: 1,
      sop_count: 0,
      sop_approved_count: 0,
      sop_published_count: 0,
      wi_count: 0,
      doc_count: 0,
      kpi_avg_pct: 0,
      work_open_count: 0,
    },
    {
      unit_id: 'UNT-0005',
      unit_code: 'KLM',
      unit_name: 'Kantin & Lazmart',
      staff_count: 2,
      process_count: 1,
      sop_count: 0,
      sop_approved_count: 0,
      sop_published_count: 0,
      wi_count: 0,
      doc_count: 0,
      kpi_avg_pct: 0,
      work_open_count: 0,
    },
    {
      unit_id: 'UNT-0006',
      unit_code: 'AJS',
      unit_name: 'Antar Jemput Sekolah',
      staff_count: 2,
      process_count: 1,
      sop_count: 0,
      sop_approved_count: 0,
      sop_published_count: 0,
      wi_count: 0,
      doc_count: 0,
      kpi_avg_pct: 0,
      work_open_count: 0,
    },
  ],
  monthly_kpi_trend: [],
};

// ==========================================
// PHASE 4 RECORDS & MONITORING INTERFACES
// ==========================================

export interface WorkAssignmentRecord {
  work_id: string;
  work_number: string;
  title: string;
  description: string;
  unit_id: string;
  business_process_id: string;
  sop_id: string;
  ik_id: string;
  work_category: string;
  priority: string;
  start_date: string;
  due_date: string;
  responsible_user_id: string;
  assigned_by: string;
  target_result: string;
  notes: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface WorkAssignmentMemberRecord {
  assignment_member_id: string;
  work_id: string;
  user_id: string;
  member_role: string;
  assigned_at: string;
  status: string;
}

export interface WorkOrderRecord {
  work_order_id: string;
  ticket_number: string;
  report_date: string;
  reporter_id: string;
  unit_id: string;
  location: string;
  issue_category: string;
  description: string;
  initial_evidence_id: string;
  priority: string;
  assigned_user_id: string;
  target_date: string;
  status: string;
  resolution_notes: string;
  after_evidence_id: string;
  pending_reason: string;
  follow_up_notes: string;
  completion_date: string;
  created_at: string;
  updated_at: string;
}

export interface WorkLogRecord {
  work_log_id: string;
  work_id: string;
  work_order_id: string;
  user_id: string;
  staff_user_id: string;
  unit_id: string;
  process_id: string;
  sop_id: string;
  work_type: string;
  work_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: string;
  title: string;
  activity_description: string;
  result: string;
  result_summary: string;
  obstacles: string;
  issues: string;
  follow_up: string;
  evidence_id: string;
  status: string;
  verified_by: string;
  verified_at: string;
  verifier_notes: string;
  submitted_at: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface ChecklistTemplateRecord {
  template_id: string;
  title: string;
  unit_id: string;
  sop_id: string;
  frequency: string;
  assigned_user_id: string;
  scheduled_info: string;
  description: string;
  is_active: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ChecklistItemRecord {
  item_id: string;
  template_id: string;
  item_name: string;
  description: string;
  expected_standard: string;
  answer_type: string;
  is_required: string;
  sequence_number: string;
  created_at: string;
  updated_at: string;
}

export interface ChecklistSubmissionRecord {
  submission_id: string;
  template_id: string;
  work_id: string;
  user_id: string;
  unit_id: string;
  scheduled_date: string;
  submitted_at: string;
  compliance_percentage: string;
  total_items: string;
  compliant_count: string;
  non_compliant_count: string;
  na_count: string;
  needs_action: string;
  status: string;
  verified_by: string;
  verified_at: string;
  verifier_notes: string;
  created_at: string;
  updated_at: string;
}

export interface ChecklistResponseRecord {
  response_id: string;
  submission_id: string;
  item_id: string;
  answer_value: string;
  numeric_value: string;
  text_value: string;
  notes: string;
  evidence_id: string;
  follow_up_work_order_id: string;
  needs_action: string;
  created_at: string;
  updated_at: string;
}

export interface EvidenceRecord {
  evidence_id: string;
  work_id: string;
  work_order_id: string;
  work_log_id: string;
  checklist_submission_id: string;
  file_name: string;
  evidence_type: string;
  description: string;
  drive_file_id: string;
  drive_file_url: string;
  drive_url: string;
  mime_type: string;
  file_size: string;
  uploaded_by: string;
  uploaded_at: string;
  unit_id: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface WorkVerificationRecord {
  verification_id: string;
  work_id: string;
  verifier_id: string;
  verification_date: string;
  result: string;
  notes: string;
  required_correction: string;
  status: string;
  created_at: string;
}

export interface WorkStatusHistoryRecord {
  history_id: string;
  entity_type: string;
  entity_id: string;
  previous_status: string;
  new_status: string;
  changed_by: string;
  change_notes: string;
  changed_at: string;
}

export interface WorkNotificationItem {
  id: string;
  kind:
    | 'new_assignment'
    | 'due_soon'
    | 'overdue'
    | 'rejected'
    | 'revision_required'
    | 'verified_completed'
    | 'pending_verification';
  title: string;
  description: string;
  entity_type: 'WORK_ASSIGNMENT' | 'WORK_ORDER' | 'CHECKLIST';
  entity_id: string;
  unit_id: string;
  date: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
}

export interface WorkMonitoringDashboardPayload {
  role: RoleCode;
  generated_at: string;
  kpis: {
    total_assignments: number;
    not_started: number;
    in_progress: number;
    pending: number;
    awaiting_verification: number;
    completed: number;
    overdue: number;
    completion_pct: number;
    total_work_orders: number;
    open_work_orders: number;
    total_work_logs: number;
    avg_checklist_compliance_pct: number | null;
  };
  charts: {
    by_status: Array<{ status: string; count: number }>;
    by_unit: Array<{ unit_id: string; unit_code: string; unit_name: string; total: number; completed: number; overdue: number }>;
    completed_by_period: Array<{ period: string; count: number }>;
    overdue_by_unit: Array<{ unit_code: string; unit_name: string; count: number }>;
    checklist_compliance_by_unit: Array<{ unit_code: string; unit_name: string; compliance_pct: number | null; submissions: number }>;
    work_orders_by_category: Array<{ category: string; count: number }>;
  };
  overdue_works: WorkAssignmentRecord[];
  notifications: WorkNotificationItem[];
}

// ==========================================
// PHASE 5 KPI & PERFORMANCE INTERFACES
// ==========================================

export interface KpiIndicatorRecord {
  kpi_id: string;
  kpi_code: string;
  indicator_name: string;
  kpi_description: string;
  definition: string;
  category: string;
  measurement_unit: string;
  unit_measure: string;
  measurement_type: string;
  formula: string;
  data_source: string;
  direction: string;
  target_value: string;
  weight_pct: string;
  frequency: string;
  measurement_method: string;
  unit_id: string;
  position_id: string;
  jd_id: string;
  process_id: string;
  sop_id: string;
  pic_user_id: string;
  max_cap_pct: string;
  rating_scale_max: string;
  zero_actual_policy: string;
  status: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface KpiAssignmentRecord {
  kpi_assignment_id: string;
  kpi_id: string;
  assignment_level: 'UNIT' | 'INDIVIDUAL' | string;
  unit_id: string;
  user_id: string;
  position_id: string;
  job_description_id: string;
  target: string;
  weight: string;
  measurement_period: string;
  direction: string;
  max_cap_pct: string;
  minimum_standard: string;
  maximum_standard: string;
  effective_date: string;
  expiry_date: string;
  approval_status: string;
  approved_by: string;
  approved_at: string;
  revision_notes: string;
  is_test_data: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  updated_by: string;
}

export interface KpiRealizationRecord {
  realization_id: string;
  kpi_assignment_id: string;
  kpi_id: string;
  unit_id: string;
  user_id: string;
  period: string;
  period_month: string;
  target_snapshot: string;
  actual_value: string;
  achievement_percentage: string;
  achievement_pct: string;
  kpi_score: string;
  weighted_score: string;
  evidence_reference: string;
  evidence_id: string;
  data_source: string;
  notes: string;
  submitted_by: string;
  submitted_at: string;
  verification_status: string;
  status: string;
  verified_by: string;
  verified_at: string;
  is_na: string;
  excluded_reason: string;
  calculation_snapshot_json: string;
  is_test_data: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface KpiReviewRecord {
  review_id: string;
  realization_id: string;
  summary_id: string;
  assignment_level: string;
  unit_id: string;
  user_id: string;
  period: string;
  reviewer_id: string;
  review_stage: string;
  review_status: string;
  comments: string;
  strengths: string;
  improvement_areas: string;
  recommendation: string;
  reviewed_at: string;
  created_at: string;
}

export interface PerformanceSummaryRecord {
  summary_id: string;
  assignment_level: 'UNIT' | 'INDIVIDUAL' | string;
  unit_id: string;
  user_id: string;
  period: string;
  total_weight: string;
  normalized_weight_json: string;
  total_score: string;
  performance_category: string;
  achieved_count: string;
  not_achieved_count: string;
  not_applicable_count: string;
  indicator_count: string;
  calculation_version: string;
  review_status: string;
  finalized_by: string;
  finalized_at: string;
  correction_notes: string;
  is_test_data: string;
  created_at: string;
  updated_at: string;
}

export interface KpiScoringConfigRecord {
  config_id: string;
  category_name: string;
  minimum_score: string;
  maximum_score: string;
  description: string;
  color_token: string;
  is_active: string;
  created_by: string;
  updated_at: string;
}

export interface KpiTemplateRecord {
  template_id: string;
  template_name: string;
  unit_id: string;
  position_id: string;
  kpi_id: string;
  default_target: string;
  default_weight: string;
  measurement_period: string;
  description: string;
  is_active: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface KpiPackageSummaryPayload {
  assignment_level: 'UNIT' | 'INDIVIDUAL';
  unit_id: string;
  user_id: string;
  period: string;
  total_assigned_weight: number;
  active_weight_sum: number;
  weight_valid: boolean;
  weight_warning: string | null;
  total_score: number;
  performance_category: string;
  color_token: string;
  achieved_count: number;
  not_achieved_count: number;
  not_applicable_count: number;
  indicator_count: number;
  avg_achievement_pct: number;
  normalization_notes: Array<{
    kpi_assignment_id: string;
    kpi_id: string;
    kpi_name: string;
    original_weight: number;
    effective_weight: number;
    is_na: boolean;
    kpi_score: number | null;
    weighted_score: number;
  }>;
  summary_record: PerformanceSummaryRecord | null;
}

export interface UnitPerformanceDashboardPayload {
  role: RoleCode;
  period: string;
  period_mode: 'month' | 'quarter' | 'semester' | 'year' | 'all';
  generated_at: string;
  overall: {
    avg_unit_score: number;
    total_units: number;
    total_kpis: number;
    achieved_kpis: number;
    not_achieved_kpis: number;
    na_kpis: number;
    target_achievement_pct: number;
    operational_compliance_pct: number | null;
    work_completion_pct: number | null;
    service_performance_score: number | null;
    improvement_performance_score: number | null;
  };
  unit_cards: Array<{
    unit_id: string;
    unit_code: string;
    unit_name: string;
    total_score: number;
    performance_category: string;
    color_token: string;
    target_achievement_pct: number;
    kpi_count: number;
    achieved_count: number;
    not_achieved_count: number;
    na_count: number;
    total_weight: number;
    weight_valid: boolean;
    operational_compliance_pct: number | null;
    work_completion_pct: number | null;
    service_performance_score: number | null;
    improvement_performance_score: number | null;
    review_status: string;
  }>;
  charts: {
    unit_comparison: Array<{
      unit_id: string;
      unit_code: string;
      unit_name: string;
      score: number;
      category: string;
    }>;
    monthly_trend: Array<{
      period: string;
      score: number;
      target: number;
    }>;
    target_vs_actual: Array<{
      kpi_code: string;
      kpi_name: string;
      unit_code: string;
      target: number;
      actual: number;
      achievement_pct: number | null;
      kpi_score: number | null;
      direction: string;
      status_band: 'achieved' | 'warning' | 'missed' | 'na';
    }>;
    top_kpis: Array<{
      kpi_code: string;
      kpi_name: string;
      unit_name: string;
      kpi_score: number;
      achievement_pct: number;
    }>;
    underperforming_kpis: Array<{
      kpi_code: string;
      kpi_name: string;
      unit_name: string;
      kpi_score: number;
      target: number;
      actual: number;
    }>;
    category_distribution: Array<{
      category_name: string;
      count: number;
      color_token: string;
    }>;
  };
}

export interface IndividualPerformanceDashboardPayload {
  role: RoleCode;
  period: string;
  generated_at: string;
  profiles: Array<{
    user_id: string;
    full_name: string;
    email: string;
    unit_id: string;
    unit_name: string;
    position_id: string;
    position_name: string;
    jd_id: string;
    period: string;
    total_weight: number;
    weight_valid: boolean;
    total_score: number;
    performance_category: string;
    color_token: string;
    achieved_count: number;
    not_achieved_count: number;
    not_applicable_count: number;
    indicator_count: number;
    review_status: string;
    summary_id: string;
    items: Array<{
      kpi_assignment_id: string;
      kpi_id: string;
      kpi_code: string;
      kpi_name: string;
      category: string;
      measurement_type: string;
      measurement_unit: string;
      direction: string;
      target: string;
      weight: number;
      effective_weight: number;
      actual_value: string;
      achievement_percentage: string;
      kpi_score: string;
      weighted_score: string;
      is_na: boolean;
      verification_status: string;
      evidence_reference: string;
      evidence_id: string;
      realization_id: string;
      status_band: 'achieved' | 'warning' | 'missed' | 'na';
    }>;
    reviews: KpiReviewRecord[];
  }>;
}

export interface AchievementRecord {
  achievement_id: string;
  category: AchievementCategory | string;
  title: string;
  issuer: string;
  recipient_name: string;
  recipient_user_id: string;
  unit_id: string;
  unit_name: string;
  semester: string;
  issued_date: string;
  expiry_date: string;
  certificate_number: string;
  upload_method: AchievementUploadMethod | string;
  file_name: string;
  mime_type: string;
  file_size: string;
  drive_file_id: string;
  drive_url: string;
  description: string;
  status: string;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
  updated_by: string;
}

export interface PublicAchievementItem {
  achievement_id: string;
  category: AchievementCategory | string;
  title: string;
  issuer: string;
  recipient_name: string;
  unit_id: string;
  unit_name: string;
  semester: string;
  issued_date: string;
  expiry_date: string;
  certificate_number: string;
  upload_method: AchievementUploadMethod | string;
  file_name: string;
  mime_type: string;
  file_size: string;
  drive_url: string;
  preview_data_url?: string;
  description: string;
  created_at: string;
  storage_scope?: 'drive_synced' | 'local_browser';
}

export interface StaffPortfolioRecord {
  portfolio_id: string;
  staff_key: string;
  staff_name: string;
  unit_name: string;
  position_title: string;
  portfolio_title: string;
  platform: StaffPortfolioPlatform | string;
  portfolio_url: string;
  bio: string;
  status: string;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
  updated_by: string;
}

export interface PublicStaffPortfolioItem {
  portfolio_id: string;
  staff_key: string;
  staff_name: string;
  unit_name: string;
  position_title: string;
  portfolio_title: string;
  platform: StaffPortfolioPlatform | string;
  portfolio_url: string;
  bio: string;
  updated_at: string;
  storage_scope?: 'sheets_synced' | 'public_portal' | 'local_browser' | 'seed';
}




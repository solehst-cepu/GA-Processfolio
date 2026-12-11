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
    description: 'Indikator KPI unit dan individu beserta target, bobot, dan arah ukur.',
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
    ],
  },
  {
    name: 'KPI_REALIZATIONS',
    phase: 5,
    description: 'Realisasi capaian KPI bulanan dan skor tertimbang.',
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
    ],
  },
  {
    name: 'WORK_LOGS',
    phase: 4,
    description: 'Catatan pelaksanaan pekerjaan harian staf dan verifikasi Unit Head.',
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
    ],
  },
  {
    name: 'EVIDENCE',
    phase: 4,
    description: 'Bukti foto, form, atau dokumen hasil pelaksanaan kerja di Google Drive.',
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

export interface UnitRecord {
  unit_id: string;
  unit_code: string;
  unit_name: string;
  head_user_id: string;
  drive_folder_id: string;
  description: string;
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


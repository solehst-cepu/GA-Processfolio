/**
 * LAZUARDI GA PROCESSFOLIO — Google Sheets 40-Worksheet Initializer (Phase 1, 2, 3, 4 & 5)
 * Jalankan fungsi initDatabase() di Google Apps Script Editor.
 * Bersifat idempoten & non-destruktif: menambahkan worksheet baru serta kolom Phase 2, 3, 4 & 5 yang belum ada.
 */

function initDatabase() {
  var SPREADSHEET_NAME = 'LAZUARDI_GA_PROCESSFOLIO_DATABASE';
  var SCHEMAS = [
    { name: 'USERS', headers: ['user_id','email','full_name','role_id','role_code','unit_id','position_id','phone','status','last_login','created_at','created_by','updated_at','updated_by'] },
    { name: 'ROLES', headers: ['role_id','role_code','role_name','description','permissions_json','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'UNITS', headers: ['unit_id','unit_code','unit_name','head_user_id','drive_folder_id','description','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'POSITIONS', headers: ['position_id','unit_id','position_code','position_name','level','reports_to_position_id','purpose','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'JOB_DESCRIPTIONS', headers: ['jd_id','position_id','unit_id','title','purpose','responsibilities','activities','authority','coordination','outputs','routine_duties','periodic_duties','incidental_duties','decision_limits','coordination_authority','superior_relation','subordinate_relation','internal_relation','external_relation','quality_standards','work_frequency','version','approved_by','approved_at','history_json','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'BUSINESS_PROCESSES', headers: ['process_id','process_code','process_name','unit_id','owner_user_id','position_id','jd_id','category','objective','scope','input','output','frequency','stakeholders','tools_resources','risk','performance_indicator','status','version','approved_by','approved_at','history_json','created_at','created_by','updated_at','updated_by'] },
    { name: 'PROCESS_STEPS', headers: ['step_id','process_id','step_order','node_type','label','description','role_responsible','input','output','tools','duration','decision','next_step_id','risk_control','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'SOP_DOCUMENTS', headers: ['sop_id','sop_code','process_id','unit_id','title','version','effective_date','review_date','drive_file_id','drive_url','status','approved_by','approved_at','created_at','created_by','updated_at','updated_by','document_number','position_id','jd_id','purpose','scope','definitions','references','responsible_parties','tools_documents','procedure_summary','service_time_standard','success_indicators','risk_control','created_date','reviewed_by','reviewed_at','published_by','published_at','review_notes'] },
    { name: 'SOP_STEPS', headers: ['step_id','sop_id','step_number','activity','responsible_role','description','document_used','output','time_standard','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'WORK_INSTRUCTIONS', headers: ['wi_id','sop_id','unit_id','title','steps_summary','drive_file_id','status','created_at','created_by','updated_at','updated_by','ik_number','process_id','position_id','responsible_role','purpose','scope','tools_materials','safety_warnings','expected_result','reference','version','effective_date','review_date','drive_url','reviewed_by','reviewed_at','approved_by','approved_at','published_by','published_at','review_notes'] },
    { name: 'WORK_INSTRUCTION_STEPS', headers: ['step_id','wi_id','step_number','title','instruction','warning_note','standard_time','image_drive_file_id','image_drive_url','expected_output','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'DOCUMENTS', headers: ['doc_id','unit_id','doc_type','title','drive_file_id','drive_folder_id','drive_url','mime_type','version','status','created_at','created_by','updated_at','updated_by','document_number','category','process_id','sop_id','wi_id','description','tags','file_name','file_size','effective_date','review_date','owner_user_id','uploaded_by','uploaded_at'] },
    { name: 'DOCUMENT_REVISIONS', headers: ['revision_id','document_type','document_id','document_number','unit_id','version','previous_version','change_summary','reason','drive_file_id','drive_url','status','requested_by','requested_at','reviewed_by','reviewed_at','approved_by','approved_at','published_by','published_at','review_notes','created_at','updated_at'] },
    { name: 'DOCUMENT_APPROVALS', headers: ['approval_id','document_type','document_id','document_number','unit_id','version','action','from_status','to_status','actor_user_id','actor_email','actor_role','notes','timestamp'] },
    { name: 'DOCUMENT_SETTINGS', headers: ['setting_id','setting_key','setting_value','description','updated_at','updated_by'] },
    { name: 'KPI_INDICATORS', headers: ['kpi_id','unit_id','process_id','jd_id','indicator_name','definition','category','direction','target_value','unit_measure','weight_pct','frequency','measurement_method','pic_user_id','max_cap_pct','status','created_at','created_by','updated_at','updated_by','kpi_code','kpi_description','measurement_unit','measurement_type','formula','data_source','position_id','sop_id','rating_scale_max','zero_actual_policy'] },
    { name: 'KPI_REALIZATIONS', headers: ['realization_id','kpi_id','unit_id','period_month','actual_value','achievement_pct','weighted_score','notes','status','created_at','created_by','updated_at','updated_by','kpi_assignment_id','user_id','period','target_snapshot','achievement_percentage','kpi_score','evidence_reference','evidence_id','data_source','submitted_by','submitted_at','verification_status','verified_by','verified_at','is_na','excluded_reason','calculation_snapshot_json','is_test_data'] },
    { name: 'WORK_LOGS', headers: ['work_log_id','unit_id','process_id','sop_id','staff_user_id','work_date','title','checklist_json','result_summary','issues','status','verified_by','verified_at','verifier_notes','created_at','created_by','updated_at','updated_by','work_id','work_order_id','user_id','work_type','start_time','end_time','duration_minutes','activity_description','result','obstacles','follow_up','evidence_id','submitted_at'] },
    { name: 'EVIDENCE', headers: ['evidence_id','work_log_id','unit_id','file_name','drive_file_id','drive_url','mime_type','uploaded_by','status','created_at','created_by','updated_at','updated_by','work_id','work_order_id','checklist_submission_id','evidence_type','file_size','drive_file_url','description','uploaded_at'] },
    { name: 'EVALUATIONS', headers: ['evaluation_id','unit_id','period_month','process_effectiveness','sop_compliance_pct','kpi_score_pct','findings','risks','service_quality','evaluator_user_id','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'IMPROVEMENT_ACTIONS', headers: ['action_id','evaluation_id','unit_id','finding','root_cause','corrective_action','preventive_action','pic_user_id','due_date','completion_status','evidence_drive_url','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'AUDIT_LOGS', headers: ['log_id','timestamp','actor_user_id','actor_email','actor_role','action','entity_type','entity_id','unit_id','summary','details_json'] },
    { name: 'EMPLOYEE_ASSIGNMENTS', headers: ['assignment_id','user_id','position_id','unit_id','assignment_type','is_primary','start_date','end_date','notes','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'PROCESS_FLOWCHARTS', headers: ['flowchart_id','process_id','unit_id','nodes_json','edges_json','viewport_json','version','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'PROCESS_STAKEHOLDERS', headers: ['stakeholder_id','process_id','unit_id','stakeholder_name','stakeholder_role','interaction_type','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'WORK_ASSIGNMENTS', headers: ['work_id','work_number','title','description','unit_id','business_process_id','sop_id','ik_id','work_category','priority','start_date','due_date','responsible_user_id','assigned_by','target_result','notes','status','created_at','updated_at'] },
    { name: 'WORK_ASSIGNMENT_MEMBERS', headers: ['assignment_member_id','work_id','user_id','member_role','assigned_at','status'] },
    { name: 'WORK_ORDERS', headers: ['work_order_id','ticket_number','report_date','reporter_id','unit_id','location','issue_category','description','initial_evidence_id','priority','assigned_user_id','target_date','status','resolution_notes','after_evidence_id','pending_reason','follow_up_notes','completion_date','created_at','updated_at'] },
    { name: 'CHECKLIST_TEMPLATES', headers: ['template_id','title','unit_id','sop_id','frequency','assigned_user_id','scheduled_info','description','is_active','created_by','created_at','updated_at'] },
    { name: 'CHECKLIST_ITEMS', headers: ['item_id','template_id','item_name','description','expected_standard','answer_type','is_required','sequence_number','created_at','updated_at'] },
    { name: 'CHECKLIST_SUBMISSIONS', headers: ['submission_id','template_id','work_id','user_id','unit_id','scheduled_date','submitted_at','compliance_percentage','total_items','compliant_count','non_compliant_count','na_count','needs_action','status','verified_by','verified_at','verifier_notes','created_at','updated_at'] },
    { name: 'CHECKLIST_RESPONSES', headers: ['response_id','submission_id','item_id','answer_value','numeric_value','text_value','notes','evidence_id','follow_up_work_order_id','needs_action','created_at','updated_at'] },
    { name: 'WORK_VERIFICATIONS', headers: ['verification_id','work_id','verifier_id','verification_date','result','notes','required_correction','status','created_at'] },
    { name: 'WORK_STATUS_HISTORY', headers: ['history_id','entity_type','entity_id','previous_status','new_status','changed_by','change_notes','changed_at'] },
    { name: 'KPI_ASSIGNMENTS', headers: ['kpi_assignment_id','kpi_id','assignment_level','unit_id','user_id','position_id','job_description_id','target','weight','measurement_period','direction','max_cap_pct','minimum_standard','maximum_standard','effective_date','expiry_date','approval_status','approved_by','approved_at','revision_notes','is_test_data','created_by','created_at','updated_at','updated_by'] },
    { name: 'KPI_REVIEWS', headers: ['review_id','realization_id','summary_id','assignment_level','unit_id','user_id','period','reviewer_id','review_stage','review_status','comments','strengths','improvement_areas','recommendation','reviewed_at','created_at'] },
    { name: 'PERFORMANCE_SUMMARIES', headers: ['summary_id','assignment_level','unit_id','user_id','period','total_weight','normalized_weight_json','total_score','performance_category','achieved_count','not_achieved_count','not_applicable_count','indicator_count','calculation_version','review_status','finalized_by','finalized_at','correction_notes','is_test_data','created_at','updated_at'] },
    { name: 'KPI_SCORING_CONFIG', headers: ['config_id','category_name','minimum_score','maximum_score','description','color_token','is_active','created_by','updated_at'] },
    { name: 'KPI_TEMPLATES', headers: ['template_id','template_name','unit_id','position_id','kpi_id','default_target','default_weight','measurement_period','description','is_active','created_by','created_at','updated_at'] },
    { name: 'ACHIEVEMENTS', headers: ['achievement_id','category','title','issuer','recipient_name','recipient_user_id','unit_id','unit_name','semester','issued_date','expiry_date','certificate_number','upload_method','file_name','mime_type','file_size','drive_file_id','drive_url','description','status','uploaded_by','created_at','updated_at','updated_by'] },
    { name: 'STAFF_PORTFOLIOS', headers: ['portfolio_id','staff_key','staff_name','unit_name','position_title','portfolio_title','platform','portfolio_url','bio','status','uploaded_by','created_at','updated_at','updated_by'] }
  ];

  var files = DriveApp.getFilesByName(SPREADSHEET_NAME);
  var ss = files.hasNext() ? SpreadsheetApp.open(files.next()) : SpreadsheetApp.create(SPREADSHEET_NAME);
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());

  SCHEMAS.forEach(function (schema) {
    var sheet = ss.getSheetByName(schema.name);
    if (!sheet) {
      sheet = ss.insertSheet(schema.name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, schema.headers.length).setValues([schema.headers]);
      sheet.getRange(1, 1, 1, schema.headers.length)
        .setBackground('#14532D')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
      sheet.setFrozenRows(1);
    } else {
      var currentHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].filter(Boolean);
      var missing = schema.headers.filter(function (h) {
        return currentHeaders.indexOf(h) === -1;
      });
      if (missing.length > 0) {
        var merged = currentHeaders.concat(missing);
        sheet.getRange(1, 1, 1, merged.length).setValues([merged]);
        sheet.getRange(1, 1, 1, merged.length)
          .setBackground('#14532D')
          .setFontColor('#FFFFFF')
          .setFontWeight('bold');
      }
    }
  });

  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  Logger.log('Database siap (40 worksheet): ' + ss.getUrl());
  return ss.getId();
}

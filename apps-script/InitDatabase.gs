/**
 * LAZUARDI GA PROCESSFOLIO — Google Sheets 20-Worksheet Initializer (Phase 1 & Phase 2)
 * Jalankan fungsi initDatabase() di Google Apps Script Editor.
 * Bersifat idempoten & non-destruktif: menambahkan worksheet baru serta kolom Phase 2 yang belum ada.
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
    { name: 'SOP_DOCUMENTS', headers: ['sop_id','sop_code','process_id','unit_id','title','version','effective_date','review_date','drive_file_id','drive_url','status','approved_by','approved_at','created_at','created_by','updated_at','updated_by'] },
    { name: 'WORK_INSTRUCTIONS', headers: ['wi_id','sop_id','unit_id','title','steps_summary','drive_file_id','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'DOCUMENTS', headers: ['doc_id','unit_id','doc_type','title','drive_file_id','drive_folder_id','drive_url','mime_type','version','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'KPI_INDICATORS', headers: ['kpi_id','unit_id','process_id','jd_id','indicator_name','definition','category','direction','target_value','unit_measure','weight_pct','frequency','measurement_method','pic_user_id','max_cap_pct','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'KPI_REALIZATIONS', headers: ['realization_id','kpi_id','unit_id','period_month','actual_value','achievement_pct','weighted_score','notes','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'WORK_LOGS', headers: ['work_log_id','unit_id','process_id','sop_id','staff_user_id','work_date','title','checklist_json','result_summary','issues','status','verified_by','verified_at','verifier_notes','created_at','created_by','updated_at','updated_by'] },
    { name: 'EVIDENCE', headers: ['evidence_id','work_log_id','unit_id','file_name','drive_file_id','drive_url','mime_type','uploaded_by','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'EVALUATIONS', headers: ['evaluation_id','unit_id','period_month','process_effectiveness','sop_compliance_pct','kpi_score_pct','findings','risks','service_quality','evaluator_user_id','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'IMPROVEMENT_ACTIONS', headers: ['action_id','evaluation_id','unit_id','finding','root_cause','corrective_action','preventive_action','pic_user_id','due_date','completion_status','evidence_drive_url','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'AUDIT_LOGS', headers: ['log_id','timestamp','actor_user_id','actor_email','actor_role','action','entity_type','entity_id','unit_id','summary','details_json'] },
    { name: 'EMPLOYEE_ASSIGNMENTS', headers: ['assignment_id','user_id','position_id','unit_id','assignment_type','is_primary','start_date','end_date','notes','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'PROCESS_FLOWCHARTS', headers: ['flowchart_id','process_id','unit_id','nodes_json','edges_json','viewport_json','version','status','created_at','created_by','updated_at','updated_by'] },
    { name: 'PROCESS_STAKEHOLDERS', headers: ['stakeholder_id','process_id','unit_id','stakeholder_name','stakeholder_role','interaction_type','status','created_at','created_by','updated_at','updated_by'] }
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
      }
    }
  });

  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  Logger.log('Database siap (20 worksheet): ' + ss.getUrl());
  return ss.getId();
}

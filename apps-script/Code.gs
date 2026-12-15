/**
 * LAZUARDI GA PROCESSFOLIO — Google Apps Script Web App API
 * Backend API lengkap dengan verifikasi token Google, RBAC per role & unit,
 * LockService untuk operasi tulis bersamaan, CacheService, dan AUDIT_LOGS.
 */

var ALLOWED_DOMAIN = 'lazuardi.sch.id';
var ADMIN_ALLOWLIST = ['soleh.st@lazuardi.sch.id'];
var CACHE_TTL_SECONDS = 60;

function getSpreadsheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  var files = DriveApp.getFilesByName('LAZUARDI_GA_PROCESSFOLIO_DATABASE');
  if (!files.hasNext()) {
    throw new Error('Spreadsheet LAZUARDI_GA_PROCESSFOLIO_DATABASE belum ditemukan. Jalankan initDatabase() terlebih dahulu.');
  }
  var ss = SpreadsheetApp.open(files.next());
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
  return ss;
}

function jsonResponse_(payload, status) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifyCaller_(token) {
  if (!token) throw new Error('Token Google Workspace wajib dikirimkan.');
  var res = UrlFetchApp.fetch('https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=' + encodeURIComponent(token), {
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    throw new Error('Token Google tidak valid atau kedaluwarsa.');
  }
  var info = JSON.parse(res.getContentText());
  var email = String(info.email || '').toLowerCase();
  if (!email || info.email_verified === 'false') {
    throw new Error('Email Google belum terverifikasi.');
  }

  var domain = email.split('@')[1];
  var users = readSheetAsObjects_('USERS');
  var userRow = null;
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].email).toLowerCase() === email) {
      userRow = users[i];
      break;
    }
  }

  var allowed = domain === ALLOWED_DOMAIN || ADMIN_ALLOWLIST.indexOf(email) !== -1;
  if (!allowed && (!userRow || userRow.status !== 'Aktif')) {
    throw new Error('Domain akun tidak diizinkan mengakses sistem Lazuardi.');
  }
  if (!userRow || userRow.status !== 'Aktif') {
    throw new Error('Pengguna belum terdaftar aktif pada worksheet USERS.');
  }

  return {
    email: email,
    user: userRow,
    role: userRow.role_code,
    unitId: userRow.unit_id,
  };
}

function sanitizeCell_(val) {
  if (val === null || val === undefined) return '';
  var s = String(val);
  if (/^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) {
    return "'" + s;
  }
  return s;
}

function readSheetAsObjects_(sheetName, useCache) {
  var cache = CacheService.getScriptCache();
  var cacheKey = 'SHEET_' + sheetName;
  if (useCache) {
    var cached = cache.get(cacheKey);
    if (cached) return JSON.parse(cached);
  }
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  var headers = values[0];
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var obj = {};
    var empty = true;
    for (var c = 0; c < headers.length; c++) {
      var val = values[r][c];
      if (val !== '' && val !== null && val !== undefined) empty = false;
      obj[headers[c]] = val instanceof Date ? val.toISOString() : String(val);
    }
    if (!empty) rows.push(obj);
  }
  if (useCache) {
    cache.put(cacheKey, JSON.stringify(rows), CACHE_TTL_SECONDS);
  }
  return rows;
}

function appendObject_(sheetName, obj) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(sheetName);
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var row = headers.map(function (h) {
      return sanitizeCell_(obj[h]);
    });
    sheet.appendRow(row);
    CacheService.getScriptCache().remove('SHEET_' + sheetName);
  } finally {
    lock.releaseLock();
  }
}

function updateObjectById_(sheetName, idField, idVal, patch) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(sheetName);
    var values = sheet.getDataRange().getValues();
    var headers = values[0];
    var idCol = headers.indexOf(idField);
    for (var r = 1; r < values.length; r++) {
      if (String(values[r][idCol]) === String(idVal)) {
        var updated = {};
        var rowArr = [];
        for (var c = 0; c < headers.length; c++) {
          var key = headers[c];
          var nextVal = patch[key] !== undefined ? patch[key] : values[r][c];
          updated[key] = nextVal;
          rowArr.push(sanitizeCell_(nextVal));
        }
        sheet.getRange(r + 1, 1, 1, headers.length).setValues([rowArr]);
        CacheService.getScriptCache().remove('SHEET_' + sheetName);
        return updated;
      }
    }
    throw new Error('Record ' + idVal + ' tidak ditemukan di ' + sheetName);
  } finally {
    lock.releaseLock();
  }
}

function writeAudit_(caller, action, entityType, entityId, unitId, summary, details) {
  appendObject_('AUDIT_LOGS', {
    log_id: 'LOG-' + Date.now(),
    timestamp: new Date().toISOString(),
    actor_user_id: caller.user.user_id,
    actor_email: caller.email,
    actor_role: caller.role,
    action: action,
    entity_type: entityType,
    entity_id: entityId,
    unit_id: unitId || '',
    summary: summary,
    details_json: JSON.stringify(details || {}),
  });
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents || '{}');
    var action = req.action;
    var caller = verifyCaller_(req.accessToken);
    var payload = req.payload || {};

    switch (action) {
      case 'getDashboard':
        return jsonResponse_({ ok: true, data: getDashboard(caller, payload) });
      case 'getUsers':
        return jsonResponse_({ ok: true, data: getUsers(caller) });
      case 'createUser':
        return jsonResponse_({ ok: true, data: createUser(caller, payload) });
      case 'updateUser':
        return jsonResponse_({ ok: true, data: updateUser(caller, payload) });
      case 'deleteUser':
        return jsonResponse_({ ok: true, data: deleteUser(caller, payload) });
      case 'getUnits':
        return jsonResponse_({ ok: true, data: getUnits(caller) });
      case 'getOrganizationStructure':
        return jsonResponse_({ ok: true, data: getOrganizationStructure(caller) });
      case 'getPositions':
        return jsonResponse_({ ok: true, data: getPositions(caller) });
      case 'createPosition':
        return jsonResponse_({ ok: true, data: createPosition(caller, payload) });
      case 'updatePosition':
        return jsonResponse_({ ok: true, data: updatePosition(caller, payload) });
      case 'assignEmployee':
        return jsonResponse_({ ok: true, data: assignEmployee(caller, payload) });
      case 'getEmployeeAssignments':
        return jsonResponse_({ ok: true, data: getEmployeeAssignments(caller) });
      case 'getJobDescriptions':
        return jsonResponse_({ ok: true, data: getJobDescriptions(caller) });
      case 'getJobDescriptionById':
        return jsonResponse_({ ok: true, data: getJobDescriptionById(caller, payload) });
      case 'createJobDescription':
        return jsonResponse_({ ok: true, data: createJobDescription(caller, payload) });
      case 'updateJobDescription':
        return jsonResponse_({ ok: true, data: updateJobDescription(caller, payload) });
      case 'submitJobDescription':
        return jsonResponse_({ ok: true, data: submitJobDescription(caller, payload) });
      case 'approveJobDescription':
        return jsonResponse_({ ok: true, data: approveJobDescription(caller, payload) });
      case 'getBusinessProcesses':
        return jsonResponse_({ ok: true, data: getBusinessProcesses(caller, payload) });
      case 'getBusinessProcessById':
        return jsonResponse_({ ok: true, data: getBusinessProcessById(caller, payload) });
      case 'createBusinessProcess':
        return jsonResponse_({ ok: true, data: createBusinessProcess(caller, payload) });
      case 'updateBusinessProcess':
        return jsonResponse_({ ok: true, data: updateBusinessProcess(caller, payload) });
      case 'submitBusinessProcess':
        return jsonResponse_({ ok: true, data: submitBusinessProcess(caller, payload) });
      case 'approveBusinessProcess':
        return jsonResponse_({ ok: true, data: approveBusinessProcess(caller, payload) });
      case 'archiveBusinessProcess':
        return jsonResponse_({ ok: true, data: archiveBusinessProcess(caller, payload) });
      case 'getProcessSteps':
        return jsonResponse_({ ok: true, data: getProcessSteps(caller, payload) });
      case 'saveProcessSteps':
        return jsonResponse_({ ok: true, data: saveProcessSteps(caller, payload) });
      case 'updateProcessStep':
        return jsonResponse_({ ok: true, data: updateProcessStep(caller, payload) });
      case 'deleteProcessStep':
        return jsonResponse_({ ok: true, data: deleteProcessStep(caller, payload) });
      case 'getProcessFlowchart':
        return jsonResponse_({ ok: true, data: getProcessFlowchart(caller, payload) });
      case 'saveProcessFlowchart':
        return jsonResponse_({ ok: true, data: saveProcessFlowchart(caller, payload) });
      case 'exportProcessFlowchart':
        return jsonResponse_({ ok: true, data: exportProcessFlowchart(caller, payload) });
      case 'getSOP':
      case 'getSOPList':
        return jsonResponse_({ ok: true, data: getSOPList(caller, payload) });
      case 'getSOPDetail':
        return jsonResponse_({ ok: true, data: getSOPDetail(caller, payload) });
      case 'createSOP':
        return jsonResponse_({ ok: true, data: createSOP(caller, payload) });
      case 'updateSOP':
        return jsonResponse_({ ok: true, data: updateSOP(caller, payload) });
      case 'submitSOPForReview':
        return jsonResponse_({ ok: true, data: submitSOPForReview(caller, payload) });
      case 'reviewSOP':
        return jsonResponse_({ ok: true, data: reviewSOP(caller, payload) });
      case 'approveSOP':
        return jsonResponse_({ ok: true, data: approveSOP(caller, payload) });
      case 'publishSOP':
        return jsonResponse_({ ok: true, data: publishSOP(caller, payload) });
      case 'reviseSOP':
        return jsonResponse_({ ok: true, data: reviseSOP(caller, payload) });
      case 'archiveSOP':
        return jsonResponse_({ ok: true, data: archiveSOP(caller, payload) });
      case 'getSOPRevisionHistory':
        return jsonResponse_({ ok: true, data: getSOPRevisionHistory(caller, payload) });
      case 'getSOPSteps':
        return jsonResponse_({ ok: true, data: getSOPSteps(caller, payload) });
      case 'createSOPStep':
        return jsonResponse_({ ok: true, data: createSOPStep(caller, payload) });
      case 'updateSOPStep':
        return jsonResponse_({ ok: true, data: updateSOPStep(caller, payload) });
      case 'deleteSOPStep':
        return jsonResponse_({ ok: true, data: deleteSOPStep(caller, payload) });
      case 'reorderSOPSteps':
        return jsonResponse_({ ok: true, data: reorderSOPSteps(caller, payload) });
      case 'getWorkInstructionList':
        return jsonResponse_({ ok: true, data: getWorkInstructionList(caller, payload) });
      case 'getWorkInstructionDetail':
        return jsonResponse_({ ok: true, data: getWorkInstructionDetail(caller, payload) });
      case 'createWorkInstruction':
        return jsonResponse_({ ok: true, data: createWorkInstruction(caller, payload) });
      case 'updateWorkInstruction':
        return jsonResponse_({ ok: true, data: updateWorkInstruction(caller, payload) });
      case 'submitWorkInstructionForReview':
        return jsonResponse_({ ok: true, data: submitWorkInstructionForReview(caller, payload) });
      case 'approveWorkInstruction':
        return jsonResponse_({ ok: true, data: approveWorkInstruction(caller, payload) });
      case 'publishWorkInstruction':
        return jsonResponse_({ ok: true, data: publishWorkInstruction(caller, payload) });
      case 'archiveWorkInstruction':
        return jsonResponse_({ ok: true, data: archiveWorkInstruction(caller, payload) });
      case 'getWorkInstructionSteps':
        return jsonResponse_({ ok: true, data: getWorkInstructionSteps(caller, payload) });
      case 'createWorkInstructionStep':
        return jsonResponse_({ ok: true, data: createWorkInstructionStep(caller, payload) });
      case 'updateWorkInstructionStep':
        return jsonResponse_({ ok: true, data: updateWorkInstructionStep(caller, payload) });
      case 'deleteWorkInstructionStep':
        return jsonResponse_({ ok: true, data: deleteWorkInstructionStep(caller, payload) });
      case 'getDocumentList':
        return jsonResponse_({ ok: true, data: getDocumentList(caller, payload) });
      case 'getDocumentDetail':
        return jsonResponse_({ ok: true, data: getDocumentDetail(caller, payload) });
      case 'uploadDocument':
        return jsonResponse_({ ok: true, data: uploadDocument(caller, payload) });
      case 'updateDocumentMetadata':
        return jsonResponse_({ ok: true, data: updateDocumentMetadata(caller, payload) });
      case 'downloadDocument':
        return jsonResponse_({ ok: true, data: downloadDocument(caller, payload) });
      case 'archiveDocument':
        return jsonResponse_({ ok: true, data: archiveDocument(caller, payload) });
      case 'getDocumentCategories':
        return jsonResponse_({ ok: true, data: getDocumentCategories() });
      case 'getDocumentRevisionHistory':
        return jsonResponse_({ ok: true, data: getDocumentRevisionHistory(caller, payload) });
      case 'createDocumentRevision':
        return jsonResponse_({ ok: true, data: createDocumentRevision(caller, payload) });
      case 'submitDocumentRevision':
        return jsonResponse_({ ok: true, data: submitDocumentRevision(caller, payload) });
      case 'reviewDocumentRevision':
        return jsonResponse_({ ok: true, data: reviewDocumentRevision(caller, payload) });
      case 'approveDocumentRevision':
        return jsonResponse_({ ok: true, data: approveDocumentRevision(caller, payload) });
      case 'publishDocumentRevision':
        return jsonResponse_({ ok: true, data: publishDocumentRevision(caller, payload) });
      case 'getPendingApprovals':
        return jsonResponse_({ ok: true, data: getPendingApprovals(caller) });
      case 'getDocumentsDueForReview':
        return jsonResponse_({ ok: true, data: getDocumentsDueForReview(caller) });
      case 'getKPI':
        return jsonResponse_({ ok: true, data: getKPI(caller, payload) });
      case 'saveKPIRealization':
        return jsonResponse_({ ok: true, data: saveKPIRealization(caller, payload) });
      case 'getWorkLogs':
        return jsonResponse_({ ok: true, data: getWorkLogs(caller, payload) });
      case 'createWorkLog':
        return jsonResponse_({ ok: true, data: createWorkLog(caller, payload) });
      case 'submitWorkLog':
        return jsonResponse_({ ok: true, data: submitWorkLog(caller, payload) });
      case 'verifyWorkLog':
        return jsonResponse_({ ok: true, data: verifyWorkLog(caller, payload) });
      case 'uploadEvidence':
        return jsonResponse_({ ok: true, data: uploadEvidence(caller, payload) });
      case 'createWorkAssignment':
        return jsonResponse_({ ok: true, data: createWorkAssignment(caller, payload) });
      case 'updateWorkAssignment':
        return jsonResponse_({ ok: true, data: updateWorkAssignment(caller, payload) });
      case 'acceptWorkAssignment':
        return jsonResponse_({ ok: true, data: acceptWorkAssignment(caller, payload) });
      case 'submitWorkAssignment':
        return jsonResponse_({ ok: true, data: submitWorkAssignment(caller, payload) });
      case 'createWorkOrder':
        return jsonResponse_({ ok: true, data: createWorkOrder(caller, payload) });
      case 'updateWorkOrder':
        return jsonResponse_({ ok: true, data: updateWorkOrder(caller, payload) });
      case 'createChecklistTemplate':
        return jsonResponse_({ ok: true, data: createChecklistTemplate(caller, payload) });
      case 'submitChecklist':
        return jsonResponse_({ ok: true, data: submitChecklist(caller, payload) });
      case 'verifyWorkAssignment':
        return jsonResponse_({ ok: true, data: verifyWorkAssignment(caller, payload) });
      case 'rejectWorkAssignment':
        return jsonResponse_({ ok: true, data: rejectWorkAssignment(caller, payload) });
      case 'getWorkMonitoringSummary':
        return jsonResponse_({ ok: true, data: getWorkMonitoringSummary(caller, payload) });
      case 'createEvaluation':
        return jsonResponse_({ ok: true, data: createEvaluation(caller, payload) });
      case 'createImprovementAction':
        return jsonResponse_({ ok: true, data: createImprovementAction(caller, payload) });
      case 'getReports':
        return jsonResponse_({ ok: true, data: getReports(caller, payload) });
      // Phase 5: KPI & Performance Management
      case 'getKPIIndicators':
        return jsonResponse_({ ok: true, data: getKPIIndicators(caller, payload) });
      case 'createKPIIndicator':
        return jsonResponse_({ ok: true, data: createKPIIndicator(caller, payload) });
      case 'updateKPIIndicator':
        return jsonResponse_({ ok: true, data: updateKPIIndicator(caller, payload) });
      case 'deactivateKPIIndicator':
        return jsonResponse_({ ok: true, data: deactivateKPIIndicator(caller, payload) });
      case 'getKPITemplates':
        return jsonResponse_({ ok: true, data: getKPITemplates(caller, payload) });
      case 'createKPITemplate':
        return jsonResponse_({ ok: true, data: createKPITemplate(caller, payload) });
      case 'getKPIAssignments':
        return jsonResponse_({ ok: true, data: getKPIAssignments(caller, payload) });
      case 'createKPIAssignment':
        return jsonResponse_({ ok: true, data: createKPIAssignment(caller, payload) });
      case 'updateKPIAssignment':
        return jsonResponse_({ ok: true, data: updateKPIAssignment(caller, payload) });
      case 'approveKPIAssignment':
        return jsonResponse_({ ok: true, data: approveKPIAssignment(caller, payload) });
      case 'reviseKPIAssignment':
        return jsonResponse_({ ok: true, data: reviseKPIAssignment(caller, payload) });
      case 'getUnitKPI':
        return jsonResponse_({ ok: true, data: getUnitKPI(caller, payload) });
      case 'getIndividualKPI':
        return jsonResponse_({ ok: true, data: getIndividualKPI(caller, payload) });
      case 'getKPIRealizations':
        return jsonResponse_({ ok: true, data: getKPIRealizations(caller, payload) });
      case 'submitKPIRealization':
        return jsonResponse_({ ok: true, data: submitKPIRealization(caller, payload) });
      case 'updateKPIRealization':
        return jsonResponse_({ ok: true, data: updateKPIRealization(caller, payload) });
      case 'verifyKPIRealization':
        return jsonResponse_({ ok: true, data: verifyKPIRealization(caller, payload) });
      case 'getKPIRealizationHistory':
        return jsonResponse_({ ok: true, data: getKPIRealizationHistory(caller, payload) });
      case 'calculateKPIAchievement':
        return jsonResponse_({ ok: true, data: calculateKPIAchievement(caller, payload) });
      case 'calculatePerformanceScore':
        return jsonResponse_({ ok: true, data: calculatePerformanceScore(caller, payload) });
      case 'getUnitPerformanceDashboard':
        return jsonResponse_({ ok: true, data: getUnitPerformanceDashboard(caller, payload) });
      case 'getIndividualPerformanceDashboard':
        return jsonResponse_({ ok: true, data: getIndividualPerformanceDashboard(caller, payload) });
      case 'getPerformanceSummary':
        return jsonResponse_({ ok: true, data: getPerformanceSummary(caller, payload) });
      case 'getPerformanceComparison':
        return jsonResponse_({ ok: true, data: getPerformanceComparison(caller, payload) });
      case 'getPerformanceTrends':
        return jsonResponse_({ ok: true, data: getPerformanceTrends(caller, payload) });
      case 'submitPerformanceReview':
        return jsonResponse_({ ok: true, data: submitPerformanceReview(caller, payload) });
      case 'reviewPerformance':
        return jsonResponse_({ ok: true, data: reviewPerformance(caller, payload) });
      case 'requestPerformanceRevision':
        return jsonResponse_({ ok: true, data: requestPerformanceRevision(caller, payload) });
      case 'finalizePerformanceReview':
        return jsonResponse_({ ok: true, data: finalizePerformanceReview(caller, payload) });
      case 'getPendingPerformanceReviews':
        return jsonResponse_({ ok: true, data: getPendingPerformanceReviews(caller, payload) });
      case 'generateUnitKPIReport':
        return jsonResponse_({ ok: true, data: generateUnitKPIReport(caller, payload) });
      case 'generateIndividualKPIReport':
        return jsonResponse_({ ok: true, data: generateIndividualKPIReport(caller, payload) });
      case 'generatePerformanceReport':
        return jsonResponse_({ ok: true, data: generatePerformanceReport(caller, payload) });
      // Achievement (Surat Penghargaan & Sertifikat Training)
      case 'getAchievements':
        return jsonResponse_({ ok: true, data: getAchievements(caller, payload) });
      case 'uploadAchievement':
        return jsonResponse_({ ok: true, data: uploadAchievement(caller, payload) });
      case 'archiveAchievement':
        return jsonResponse_({ ok: true, data: archiveAchievement(caller, payload) });
      case 'deleteAchievement':
        return jsonResponse_({ ok: true, data: deleteAchievement(caller, payload) });
      default:
        return jsonResponse_({ ok: false, error: 'Action tidak dikenal: ' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

function getDashboard(caller) {
  var isCross = caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER';
  var units = readSheetAsObjects_('UNITS', true).filter(function (u) {
    return isCross || u.unit_id === caller.unitId;
  });
  var users = readSheetAsObjects_('USERS').filter(function (u) {
    return u.status === 'Aktif' && (isCross || u.unit_id === caller.unitId);
  });
  return { role: caller.role, total_units: units.length, total_employees: users.length };
}

function getUsers(caller) {
  var all = readSheetAsObjects_('USERS');
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return all;
  if (caller.role === 'UNIT_HEAD') {
    return all.filter(function (u) { return u.unit_id === caller.unitId; });
  }
  return all.filter(function (u) { return u.user_id === caller.user.user_id; });
}

function createUser(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN') throw new Error('Hanya Super Admin yang berhak.');
  var now = new Date().toISOString();
  var userId = 'USR-' + Date.now();
  var record = Object.assign({}, payload, {
    user_id: userId,
    status: 'Aktif',
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  appendObject_('USERS', record);
  writeAudit_(caller, 'CREATE_USER', 'USER', userId, payload.unit_id, 'Tambah pengguna ' + payload.email);
  return record;
}

function deleteRowsByField_(sheetName, fieldName, matchValue) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) return 0;
    var values = sheet.getDataRange().getValues();
    if (values.length <= 1) return 0;
    var headers = values[0];
    var colIdx = headers.indexOf(fieldName);
    if (colIdx === -1) return 0;
    var deleted = 0;
    for (var r = values.length - 1; r >= 1; r--) {
      if (String(values[r][colIdx]).trim() === String(matchValue).trim()) {
        sheet.deleteRow(r + 1);
        deleted++;
      }
    }
    if (deleted > 0) {
      CacheService.getScriptCache().remove('SHEET_' + sheetName);
    }
    return deleted;
  } finally {
    lock.releaseLock();
  }
}

function updateUser(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') {
    throw new Error('Anda tidak memiliki hak untuk mengubah data pengguna.');
  }
  var targetId = String(payload.user_id || '').trim();
  if (!targetId) throw new Error('User ID wajib diisi.');

  var allUsers = readSheetAsObjects_('USERS');
  var target = null;
  for (var i = 0; i < allUsers.length; i++) {
    if (allUsers[i].user_id === targetId) {
      target = allUsers[i];
      break;
    }
  }
  if (!target) throw new Error('Pengguna tidak ditemukan.');

  if (caller.role === 'UNIT_HEAD' && (target.unit_id !== caller.unitId || target.role_code !== 'STAFF')) {
    throw new Error('Unit Head hanya dapat mengelola staf di unitnya sendiri.');
  }

  var isSelf = targetId === caller.user.user_id;
  var patch = {
    updated_at: new Date().toISOString(),
    updated_by: caller.email,
  };

  if (payload.full_name !== undefined) {
    var cleanName = String(payload.full_name || '').trim();
    if (!cleanName) throw new Error('Nama lengkap wajib diisi.');
    patch.full_name = cleanName;
  }
  if (payload.phone !== undefined) patch.phone = String(payload.phone || '').trim();
  if (payload.position_id !== undefined) patch.position_id = String(payload.position_id || '').trim();
  if (payload.status !== undefined) {
    var s = String(payload.status || '').trim();
    if (['Aktif', 'Nonaktif', 'Archived'].indexOf(s) === -1) throw new Error('Status akun tidak valid.');
    if (isSelf && s !== 'Aktif') throw new Error('Tidak dapat menonaktifkan akun sendiri.');
    patch.status = s;
  }

  if (caller.role === 'SUPER_ADMIN') {
    if (payload.email !== undefined) {
      var nextEmail = String(payload.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) throw new Error('Format email tidak valid.');
      if (isSelf && nextEmail !== String(target.email || '').trim().toLowerCase()) {
        throw new Error('Tidak dapat mengubah email akun sendiri.');
      }
      for (var j = 0; j < allUsers.length; j++) {
        if (allUsers[j].user_id !== targetId && String(allUsers[j].email || '').trim().toLowerCase() === nextEmail) {
          throw new Error('Email ' + nextEmail + ' sudah digunakan akun lain.');
        }
      }
      patch.email = nextEmail;
    }
    if (payload.unit_id !== undefined) patch.unit_id = String(payload.unit_id || '').trim();
    if (payload.role_code !== undefined) {
      var rc = String(payload.role_code || '').trim();
      var roles = readSheetAsObjects_('ROLES', true);
      var rObj = null;
      for (var k = 0; k < roles.length; k++) {
        if (roles[k].role_code === rc) {
          rObj = roles[k];
          break;
        }
      }
      if (!rObj) throw new Error('Role ' + rc + ' tidak valid.');
      if (isSelf && rc !== 'SUPER_ADMIN') throw new Error('Tidak dapat menurunkan role akun sendiri.');
      patch.role_code = rObj.role_code;
      patch.role_id = rObj.role_id;
    }
  }

  var updated = updateObjectById_('USERS', 'user_id', targetId, patch);
  writeAudit_(caller, patch.status === 'Archived' ? 'ARCHIVE_USER' : 'UPDATE_USER', 'USER', targetId, updated.unit_id, 'Ubah pengguna ' + updated.email);
  return updated;
}

function deleteUser(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN') throw new Error('Hanya Super Admin yang berhak menghapus akun pengguna.');
  var targetId = String(payload.user_id || '').trim();
  if (!targetId) throw new Error('User ID wajib diisi.');
  if (targetId === caller.user.user_id) throw new Error('Tidak dapat menghapus akun sendiri.');

  var allUsers = readSheetAsObjects_('USERS');
  var target = null;
  var otherSuperAdmins = 0;
  for (var i = 0; i < allUsers.length; i++) {
    if (allUsers[i].user_id === targetId) {
      target = allUsers[i];
    } else if (allUsers[i].role_code === 'SUPER_ADMIN' && allUsers[i].status === 'Aktif') {
      otherSuperAdmins++;
    }
  }
  if (!target) throw new Error('Pengguna tidak ditemukan.');
  if (target.role_code === 'SUPER_ADMIN' && otherSuperAdmins === 0) {
    throw new Error('Minimal harus terdapat satu akun Super Admin aktif.');
  }

  deleteRowsByField_('USERS', 'user_id', targetId);
  deleteRowsByField_('EMPLOYEE_ASSIGNMENTS', 'user_id', targetId);

  var units = readSheetAsObjects_('UNITS', true);
  for (var u = 0; u < units.length; u++) {
    if (units[u].head_user_id === targetId) {
      updateObjectById_('UNITS', 'unit_id', units[u].unit_id, {
        head_user_id: '',
        updated_at: new Date().toISOString(),
        updated_by: caller.email,
      });
    }
  }

  writeAudit_(caller, 'DELETE_USER', 'USER', targetId, target.unit_id, 'Hapus permanen pengguna ' + target.full_name + ' (' + target.email + ')');
  return { ok: true, user_id: targetId };
}

function getUnits(caller) {
  var units = readSheetAsObjects_('UNITS', true);
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return units;
  return units.filter(function (u) { return u.unit_id === caller.unitId; });
}

function getOrganizationStructure(caller) {
  var isCross = caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER';
  return {
    units: getUnits(caller),
    positions: getPositions(caller),
    users: getUsers(caller),
    assignments: getEmployeeAssignments(caller),
    jobDescriptions: getJobDescriptions(caller),
    businessProcesses: getBusinessProcesses(caller),
  };
}

function getPositions(caller) {
  var rows = readSheetAsObjects_('POSITIONS');
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return rows;
  return rows.filter(function (p) { return p.unit_id === caller.unitId || p.position_id === 'POS-0001'; });
}

function createPosition(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  var id = 'POS-' + Date.now();
  var unitId = caller.role === 'UNIT_HEAD' ? caller.unitId : payload.unit_id;
  var rec = Object.assign({}, payload, { position_id: id, unit_id: unitId, status: 'Aktif', created_at: now, created_by: caller.email, updated_at: now, updated_by: caller.email });
  appendObject_('POSITIONS', rec);
  writeAudit_(caller, 'CREATE_POSITION', 'POSITION', id, unitId, 'Tambah jabatan ' + payload.position_name);
  return rec;
}

function updatePosition(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  var updated = updateObjectById_('POSITIONS', 'position_id', payload.position_id, payload);
  writeAudit_(caller, 'UPDATE_POSITION', 'POSITION', payload.position_id, updated.unit_id, 'Ubah jabatan ' + payload.position_id);
  return updated;
}

function getEmployeeAssignments(caller) {
  var rows = readSheetAsObjects_('EMPLOYEE_ASSIGNMENTS');
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return rows;
  return rows.filter(function (a) { return a.unit_id === caller.unitId; });
}

function assignEmployee(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  var id = 'ASG-' + Date.now();
  var unitId = caller.role === 'UNIT_HEAD' ? caller.unitId : payload.unit_id;
  var rec = Object.assign({}, payload, { assignment_id: id, unit_id: unitId, status: 'Aktif', created_at: now, created_by: caller.email, updated_at: now, updated_by: caller.email });
  appendObject_('EMPLOYEE_ASSIGNMENTS', rec);
  if (String(payload.is_primary) === 'true' || payload.assignment_type === 'Utama') {
    updateObjectById_('USERS', 'user_id', payload.user_id, { unit_id: unitId, position_id: payload.position_id, updated_at: now, updated_by: caller.email });
  }
  writeAudit_(caller, 'ASSIGN_EMPLOYEE', 'ASSIGNMENT', id, unitId, 'Penempatan user ' + payload.user_id);
  return rec;
}

function getJobDescriptions(caller) {
  var rows = readSheetAsObjects_('JOB_DESCRIPTIONS');
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return rows;
  return rows.filter(function (j) { return j.unit_id === caller.unitId; });
}

function getJobDescriptionById(caller, payload) {
  var rows = getJobDescriptions(caller);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].jd_id === payload.jd_id) return rows[i];
  }
  throw new Error('Job Description tidak ditemukan.');
}

function createJobDescription(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  var id = 'JD-' + Date.now();
  var unitId = caller.role === 'UNIT_HEAD' ? caller.unitId : payload.unit_id;
  var rec = Object.assign({}, payload, { jd_id: id, unit_id: unitId, version: '1.0', status: 'Draft', created_at: now, created_by: caller.email, updated_at: now, updated_by: caller.email });
  appendObject_('JOB_DESCRIPTIONS', rec);
  writeAudit_(caller, 'CREATE_JD', 'JOB_DESCRIPTION', id, unitId, 'Buat JD ' + payload.title);
  return rec;
}

function updateJobDescription(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  var updated = updateObjectById_('JOB_DESCRIPTIONS', 'jd_id', payload.jd_id, payload);
  writeAudit_(caller, 'UPDATE_JD', 'JOB_DESCRIPTION', payload.jd_id, updated.unit_id, 'Ubah JD ' + payload.jd_id);
  return updated;
}

function submitJobDescription(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  return updateObjectById_('JOB_DESCRIPTIONS', 'jd_id', payload.jd_id, { status: 'Submitted', updated_at: new Date().toISOString(), updated_by: caller.email });
}

function approveJobDescription(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') throw new Error('Hanya GA Manager / Super Admin yang berhak menyetujui.');
  var now = new Date().toISOString();
  return updateObjectById_('JOB_DESCRIPTIONS', 'jd_id', payload.jd_id, { status: 'Approved', approved_by: caller.user.user_id, approved_at: now, updated_at: now, updated_by: caller.email });
}

function getBusinessProcesses(caller) {
  var rows = readSheetAsObjects_('BUSINESS_PROCESSES');
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return rows;
  return rows.filter(function (r) { return r.unit_id === caller.unitId; });
}

function getBusinessProcessById(caller, payload) {
  var rows = getBusinessProcesses(caller);
  var bp = null;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].process_id === payload.process_id) { bp = rows[i]; break; }
  }
  if (!bp) throw new Error('Business Process tidak ditemukan.');
  return {
    process: bp,
    steps: getProcessSteps(caller, payload),
    flowchart: getProcessFlowchart(caller, payload),
  };
}

function createBusinessProcess(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  var id = 'BP-' + Date.now();
  var unitId = caller.role === 'UNIT_HEAD' ? caller.unitId : payload.unit_id;
  var rec = Object.assign({}, payload, { process_id: id, unit_id: unitId, version: '1.0', status: 'Draft', created_at: now, created_by: caller.email, updated_at: now, updated_by: caller.email });
  appendObject_('BUSINESS_PROCESSES', rec);
  writeAudit_(caller, 'CREATE_BP', 'BUSINESS_PROCESS', id, unitId, 'Buat proses ' + payload.process_name);
  return rec;
}

function updateBusinessProcess(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  return updateObjectById_('BUSINESS_PROCESSES', 'process_id', payload.process_id, payload);
}

function submitBusinessProcess(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  return updateObjectById_('BUSINESS_PROCESSES', 'process_id', payload.process_id, { status: 'Submitted', updated_at: new Date().toISOString(), updated_by: caller.email });
}

function approveBusinessProcess(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') throw new Error('Hanya GA Manager / Super Admin yang berhak menyetujui.');
  var now = new Date().toISOString();
  return updateObjectById_('BUSINESS_PROCESSES', 'process_id', payload.process_id, { status: payload.status || 'Active', approved_by: caller.user.user_id, approved_at: now, updated_at: now, updated_by: caller.email });
}

function archiveBusinessProcess(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Akses ditolak.');
  return updateObjectById_('BUSINESS_PROCESSES', 'process_id', payload.process_id, { status: payload.status || 'Archived', updated_at: new Date().toISOString(), updated_by: caller.email });
}

function getProcessSteps(caller, payload) {
  return readSheetAsObjects_('PROCESS_STEPS').filter(function (s) {
    return s.process_id === payload.process_id && s.status !== 'Archived';
  }).sort(function (a, b) {
    return (parseInt(a.step_order, 10) || 0) - (parseInt(b.step_order, 10) || 0);
  });
}

function saveProcessSteps(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('PROCESS_STEPS');
    var values = sheet.getDataRange().getValues();
    var headers = values[0];
    var pidCol = headers.indexOf('process_id');
    var kept = [headers];
    for (var r = 1; r < values.length; r++) {
      if (String(values[r][pidCol]) !== String(payload.process_id)) {
        kept.push(values[r]);
      }
    }
    var now = new Date().toISOString();
    var incoming = payload.steps || [];
    for (var i = 0; i < incoming.length; i++) {
      var st = Object.assign({}, incoming[i], {
        step_id: incoming[i].step_id || ('STP-' + Date.now() + '-' + i),
        process_id: payload.process_id,
        step_order: String(i + 1),
        status: 'Aktif',
        updated_at: now,
        updated_by: caller.email,
      });
      kept.push(headers.map(function (h) { return sanitizeCell_(st[h]); }));
    }
    sheet.clearContents();
    sheet.getRange(1, 1, kept.length, headers.length).setValues(kept);
    CacheService.getScriptCache().remove('SHEET_PROCESS_STEPS');
    return getProcessSteps(caller, payload);
  } finally {
    lock.releaseLock();
  }
}

function updateProcessStep(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  return updateObjectById_('PROCESS_STEPS', 'step_id', payload.step_id, payload);
}

function deleteProcessStep(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  return updateObjectById_('PROCESS_STEPS', 'step_id', payload.step_id, { status: 'Archived', updated_at: new Date().toISOString(), updated_by: caller.email });
}

function getProcessFlowchart(caller, payload) {
  var rows = readSheetAsObjects_('PROCESS_FLOWCHARTS');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].process_id === payload.process_id) return rows[i];
  }
  return null;
}

function saveProcessFlowchart(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  var existing = getProcessFlowchart(caller, payload);
  var now = new Date().toISOString();
  if (existing) {
    return updateObjectById_('PROCESS_FLOWCHARTS', 'flowchart_id', existing.flowchart_id, {
      nodes_json: JSON.stringify(payload.nodes || []),
      edges_json: JSON.stringify(payload.edges || []),
      viewport_json: JSON.stringify(payload.viewport || { x: 0, y: 0, zoom: 1 }),
      updated_at: now,
      updated_by: caller.email,
    });
  }
  var id = 'FLW-' + Date.now();
  var rec = {
    flowchart_id: id,
    process_id: payload.process_id,
    unit_id: payload.unit_id || caller.unitId,
    nodes_json: JSON.stringify(payload.nodes || []),
    edges_json: JSON.stringify(payload.edges || []),
    viewport_json: JSON.stringify(payload.viewport || { x: 0, y: 0, zoom: 1 }),
    version: '1.0',
    status: 'Aktif',
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  };
  appendObject_('PROCESS_FLOWCHARTS', rec);
  return rec;
}

function exportProcessFlowchart(caller, payload) {
  return getBusinessProcessById(caller, payload);
}

function assertUnitWrite_(caller, targetUnitId) {
  if (caller.role === 'SUPER_ADMIN') return;
  if (caller.role === 'GA_MANAGER') throw new Error('GA Manager hanya memiliki akses review dan persetujuan.');
  if (targetUnitId !== caller.unitId) throw new Error('Anda tidak berhak mengubah dokumen unit lain.');
}

function assertStaffCannotReadDraft_(caller, status) {
  if (caller.role === 'STAFF' && status !== 'Published' && status !== 'Aktif') {
    throw new Error('Staff hanya dapat melihat dokumen berstatus Published.');
  }
}

function writeDocApproval_(caller, docType, docId, docNum, unitId, version, action, fromStatus, toStatus, notes) {
  appendObject_('DOCUMENT_APPROVALS', {
    approval_id: 'APR-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    document_type: docType,
    document_id: docId,
    document_number: docNum || docId,
    unit_id: unitId || '',
    version: version || '1.0',
    action: action,
    from_status: fromStatus || '',
    to_status: toStatus || '',
    actor_user_id: caller.user.user_id,
    actor_email: caller.email,
    actor_role: caller.role,
    notes: notes || '',
    timestamp: new Date().toISOString(),
  });
}

function bumpDocVersion_(current, mode) {
  var parts = String(current || '1.0').split('.');
  var maj = parseInt(parts[0], 10) || 1;
  var min = parseInt(parts[1], 10) || 0;
  return mode === 'major' ? (maj + 1) + '.0' : maj + '.' + (min + 1);
}

function sanitizeDriveFileName_(name) {
  var safe = String(name || 'document').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim();
  return safe || ('doc_' + Date.now());
}

function ensureUnitSubfolder_(unitId, subfolderName) {
  var units = readSheetAsObjects_('UNITS', true);
  var unitFolderId = '';
  for (var i = 0; i < units.length; i++) {
    if (units[i].unit_id === unitId) {
      unitFolderId = units[i].drive_folder_id;
      break;
    }
  }
  var parentFolder = unitFolderId ? DriveApp.getFolderById(unitFolderId) : DriveApp.getRootFolder();
  var iter = parentFolder.getFoldersByName(subfolderName);
  return iter.hasNext() ? iter.next() : parentFolder.createFolder(subfolderName);
}

function getSOP(caller, payload) {
  return getSOPList(caller, payload);
}

function getSOPList(caller, payload) {
  var rows = readSheetAsObjects_('SOP_DOCUMENTS');
  var isCross = caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER';
  return rows.filter(function (r) {
    if (!isCross && r.unit_id !== caller.unitId) return false;
    if (caller.role === 'STAFF' && r.status !== 'Published') return false;
    if (payload && payload.unit_id && r.unit_id !== payload.unit_id) return false;
    if (payload && payload.status && r.status !== payload.status) return false;
    return true;
  });
}

function getSOPDetail(caller, payload) {
  var rows = readSheetAsObjects_('SOP_DOCUMENTS');
  var sop = null;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].sop_id === payload.sop_id) { sop = rows[i]; break; }
  }
  if (!sop) throw new Error('SOP tidak ditemukan.');
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER' && sop.unit_id !== caller.unitId) {
    throw new Error('Akses SOP unit lain ditolak.');
  }
  assertStaffCannotReadDraft_(caller, sop.status);
  return {
    sop: sop,
    steps: getSOPSteps(caller, { sop_id: sop.sop_id }),
    revisions: getDocumentRevisionHistory(caller, { document_type: 'SOP', document_id: sop.sop_id }),
    approvals: readSheetAsObjects_('DOCUMENT_APPROVALS').filter(function (a) { return a.document_id === sop.sop_id; }),
  };
}

function createSOP(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'UNIT_HEAD' && caller.role !== 'STAFF') {
    throw new Error('Akses ditolak.');
  }
  var unitId = caller.role === 'SUPER_ADMIN' ? (payload.unit_id || caller.unitId) : caller.unitId;
  var now = new Date().toISOString();
  var id = 'SOP-' + Date.now();
  var docNum = payload.document_number || ('SOP-LAZ-GA-' + id.slice(-4));
  var rec = Object.assign({}, payload, {
    sop_id: id,
    sop_code: payload.sop_code || docNum,
    document_number: docNum,
    unit_id: unitId,
    version: '1.0',
    status: 'Draft',
    created_date: now.slice(0, 10),
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  appendObject_('SOP_DOCUMENTS', rec);
  if (payload.steps && payload.steps.length) {
    saveSopStepsBulk_(caller, id, payload.steps);
  }
  writeDocApproval_(caller, 'SOP', id, docNum, unitId, '1.0', 'CREATE_DRAFT', '', 'Draft', 'Draft SOP dibuat');
  writeAudit_(caller, 'CREATE_SOP', 'SOP', id, unitId, 'Buat SOP ' + rec.title);
  return rec;
}

function updateSOP(caller, payload) {
  var rows = readSheetAsObjects_('SOP_DOCUMENTS');
  var existing = null;
  for (var i = 0; i < rows.length; i++) { if (rows[i].sop_id === payload.sop_id) { existing = rows[i]; break; } }
  if (!existing) throw new Error('SOP tidak ditemukan.');
  assertUnitWrite_(caller, existing.unit_id);
  if (['Draft', 'Revision Required'].indexOf(existing.status) === -1) {
    throw new Error('SOP dengan status ' + existing.status + ' tidak dapat diedit langsung. Gunakan fitur Revisi.');
  }
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  var updated = updateObjectById_('SOP_DOCUMENTS', 'sop_id', payload.sop_id, payload);
  if (payload.steps) saveSopStepsBulk_(caller, payload.sop_id, payload.steps);
  writeAudit_(caller, 'UPDATE_SOP', 'SOP', payload.sop_id, existing.unit_id, 'Ubah SOP ' + existing.document_number);
  return updated;
}

function transitionSOP_(caller, sopId, allowedFrom, toStatus, action, patch, notes) {
  var rows = readSheetAsObjects_('SOP_DOCUMENTS');
  var existing = null;
  for (var i = 0; i < rows.length; i++) { if (rows[i].sop_id === sopId) { existing = rows[i]; break; } }
  if (!existing) throw new Error('SOP tidak ditemukan.');
  if (allowedFrom.indexOf(existing.status) === -1) {
    throw new Error('Transisi status tidak valid dari ' + existing.status + ' ke ' + toStatus);
  }
  var now = new Date().toISOString();
  var updated = updateObjectById_('SOP_DOCUMENTS', 'sop_id', sopId, Object.assign({ status: toStatus, updated_at: now, updated_by: caller.email }, patch || {}));
  writeDocApproval_(caller, 'SOP', sopId, existing.document_number, existing.unit_id, existing.version, action, existing.status, toStatus, notes || '');
  writeAudit_(caller, action, 'SOP', sopId, existing.unit_id, action + ' SOP ' + existing.document_number);
  return updated;
}

function submitSOPForReview(caller, payload) {
  var rows = readSheetAsObjects_('SOP_DOCUMENTS');
  var existing = rows.filter(function (r) { return r.sop_id === payload.sop_id; })[0];
  if (!existing) throw new Error('SOP tidak ditemukan.');
  if (caller.role !== 'SUPER_ADMIN' && existing.unit_id !== caller.unitId) throw new Error('Akses ditolak.');
  return transitionSOP_(caller, payload.sop_id, ['Draft', 'Revision Required'], 'Submitted for Review', 'SUBMIT_REVIEW', {}, payload.notes);
}

function reviewSOP(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER' && caller.role !== 'UNIT_HEAD') {
    throw new Error('Akses review ditolak.');
  }
  var decision = payload.decision || 'under_review';
  var toStatus = decision === 'revision_required' ? 'Revision Required' : 'Under Review';
  return transitionSOP_(caller, payload.sop_id, ['Submitted for Review', 'Under Review'], toStatus, decision === 'revision_required' ? 'REQUEST_REVISION' : 'REVIEW', {
    reviewed_by: caller.user.user_id,
    reviewed_at: new Date().toISOString(),
    review_notes: payload.notes || '',
  }, payload.notes);
}

function approveSOP(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') throw new Error('Hanya GA Manager / Super Admin yang berhak menyetujui SOP.');
  return transitionSOP_(caller, payload.sop_id, ['Submitted for Review', 'Under Review'], 'Approved', 'APPROVE', {
    approved_by: caller.user.user_id,
    approved_at: new Date().toISOString(),
    review_notes: payload.notes || '',
  }, payload.notes);
}

function publishSOP(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') throw new Error('Hanya GA Manager / Super Admin yang berhak menerbitkan SOP.');
  var now = new Date().toISOString();
  return transitionSOP_(caller, payload.sop_id, ['Approved'], 'Published', 'PUBLISH', {
    published_by: caller.user.user_id,
    published_at: now,
    effective_date: payload.effective_date || now.slice(0, 10),
  }, payload.notes || 'Diterbitkan');
}

function reviseSOP(caller, payload) {
  var rows = readSheetAsObjects_('SOP_DOCUMENTS');
  var existing = rows.filter(function (r) { return r.sop_id === payload.sop_id; })[0];
  if (!existing) throw new Error('SOP tidak ditemukan.');
  assertUnitWrite_(caller, existing.unit_id);
  var nextVer = bumpDocVersion_(existing.version, payload.bump_type || 'minor');
  var revId = 'REV-' + Date.now();
  var now = new Date().toISOString();
  appendObject_('DOCUMENT_REVISIONS', {
    revision_id: revId,
    document_type: 'SOP',
    document_id: existing.sop_id,
    document_number: existing.document_number,
    unit_id: existing.unit_id,
    version: nextVer,
    previous_version: existing.version,
    change_summary: payload.change_summary || '',
    reason: payload.reason || '',
    status: 'Draft',
    requested_by: caller.user.user_id,
    requested_at: now,
    created_at: now,
    updated_at: now,
  });
  return transitionSOP_(caller, existing.sop_id, ['Published', 'Approved', 'Obsolete'], 'Draft', 'REVISE', { version: nextVer }, payload.change_summary || 'Revisi baru v' + nextVer);
}

function archiveSOP(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') throw new Error('Hanya GA Manager / Super Admin yang berhak mengarsipkan SOP.');
  var toStatus = payload.status === 'Obsolete' ? 'Obsolete' : 'Archived';
  return transitionSOP_(caller, payload.sop_id, ['Draft', 'Revision Required', 'Approved', 'Published', 'Obsolete'], toStatus, 'ARCHIVE', {}, payload.notes || 'Diarsipkan');
}

function getSOPRevisionHistory(caller, payload) {
  return getDocumentRevisionHistory(caller, { document_type: 'SOP', document_id: payload.sop_id });
}

function getSOPSteps(caller, payload) {
  return readSheetAsObjects_('SOP_STEPS').filter(function (s) {
    return s.sop_id === payload.sop_id && s.status !== 'Archived';
  }).sort(function (a, b) { return (parseInt(a.step_number, 10) || 0) - (parseInt(b.step_number, 10) || 0); });
}

function saveSopStepsBulk_(caller, sopId, steps) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('SOP_STEPS');
    var values = sheet.getDataRange().getValues();
    var headers = values[0];
    var sopCol = headers.indexOf('sop_id');
    var kept = [headers];
    for (var r = 1; r < values.length; r++) {
      if (String(values[r][sopCol]) !== String(sopId)) kept.push(values[r]);
    }
    var now = new Date().toISOString();
    for (var i = 0; i < steps.length; i++) {
      var rec = Object.assign({}, steps[i], {
        step_id: steps[i].step_id || ('SST-' + Date.now() + '-' + i),
        sop_id: sopId,
        step_number: String(i + 1),
        status: 'Aktif',
        created_at: steps[i].created_at || now,
        created_by: steps[i].created_by || caller.email,
        updated_at: now,
        updated_by: caller.email,
      });
      kept.push(headers.map(function (h) { return sanitizeCell_(rec[h]); }));
    }
    sheet.clearContents();
    sheet.getRange(1, 1, kept.length, headers.length).setValues(kept);
    CacheService.getScriptCache().remove('SHEET_SOP_STEPS');
  } finally {
    lock.releaseLock();
  }
}

function createSOPStep(caller, payload) {
  if (caller.role === 'GA_MANAGER') throw new Error('Akses ditolak.');
  var existing = getSOPSteps(caller, payload);
  var now = new Date().toISOString();
  var rec = Object.assign({}, payload, {
    step_id: 'SST-' + Date.now(),
    step_number: String(existing.length + 1),
    status: 'Aktif',
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  appendObject_('SOP_STEPS', rec);
  return rec;
}

function updateSOPStep(caller, payload) {
  if (caller.role === 'GA_MANAGER') throw new Error('Akses ditolak.');
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  return updateObjectById_('SOP_STEPS', 'step_id', payload.step_id, payload);
}

function deleteSOPStep(caller, payload) {
  if (caller.role === 'GA_MANAGER') throw new Error('Akses ditolak.');
  return updateObjectById_('SOP_STEPS', 'step_id', payload.step_id, { status: 'Archived', updated_at: new Date().toISOString(), updated_by: caller.email });
}

function reorderSOPSteps(caller, payload) {
  if (caller.role === 'GA_MANAGER') throw new Error('Akses ditolak.');
  saveSopStepsBulk_(caller, payload.sop_id, payload.steps || []);
  return getSOPSteps(caller, { sop_id: payload.sop_id });
}

function getWorkInstructionList(caller, payload) {
  var rows = readSheetAsObjects_('WORK_INSTRUCTIONS');
  var isCross = caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER';
  return rows.filter(function (r) {
    if (!isCross && r.unit_id !== caller.unitId) return false;
    if (caller.role === 'STAFF' && r.status !== 'Published') return false;
    if (payload && payload.unit_id && r.unit_id !== payload.unit_id) return false;
    if (payload && payload.sop_id && r.sop_id !== payload.sop_id) return false;
    return true;
  });
}

function getWorkInstructionDetail(caller, payload) {
  var rows = readSheetAsObjects_('WORK_INSTRUCTIONS');
  var wi = rows.filter(function (r) { return r.wi_id === payload.wi_id; })[0];
  if (!wi) throw new Error('Instruksi Kerja tidak ditemukan.');
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER' && wi.unit_id !== caller.unitId) {
    throw new Error('Akses unit lain ditolak.');
  }
  assertStaffCannotReadDraft_(caller, wi.status);
  return {
    workInstruction: wi,
    steps: getWorkInstructionSteps(caller, { wi_id: wi.wi_id }),
    revisions: getDocumentRevisionHistory(caller, { document_type: 'WORK_INSTRUCTION', document_id: wi.wi_id }),
    approvals: readSheetAsObjects_('DOCUMENT_APPROVALS').filter(function (a) { return a.document_id === wi.wi_id; }),
  };
}

function createWorkInstruction(caller, payload) {
  if (caller.role === 'GA_MANAGER') throw new Error('Akses ditolak.');
  var unitId = caller.role === 'SUPER_ADMIN' ? (payload.unit_id || caller.unitId) : caller.unitId;
  var now = new Date().toISOString();
  var id = 'WI-' + Date.now();
  var ikNum = payload.ik_number || ('IK-LAZ-GA-' + id.slice(-4));
  var rec = Object.assign({}, payload, {
    wi_id: id,
    ik_number: ikNum,
    unit_id: unitId,
    version: '1.0',
    status: 'Draft',
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  appendObject_('WORK_INSTRUCTIONS', rec);
  writeDocApproval_(caller, 'WORK_INSTRUCTION', id, ikNum, unitId, '1.0', 'CREATE_DRAFT', '', 'Draft', 'Draft IK dibuat');
  writeAudit_(caller, 'CREATE_WI', 'WORK_INSTRUCTION', id, unitId, 'Buat IK ' + rec.title);
  return rec;
}

function updateWorkInstruction(caller, payload) {
  var existing = readSheetAsObjects_('WORK_INSTRUCTIONS').filter(function (r) { return r.wi_id === payload.wi_id; })[0];
  if (!existing) throw new Error('Instruksi Kerja tidak ditemukan.');
  assertUnitWrite_(caller, existing.unit_id);
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  return updateObjectById_('WORK_INSTRUCTIONS', 'wi_id', payload.wi_id, payload);
}

function submitWorkInstructionForReview(caller, payload) {
  var existing = readSheetAsObjects_('WORK_INSTRUCTIONS').filter(function (r) { return r.wi_id === payload.wi_id; })[0];
  if (!existing) throw new Error('Instruksi Kerja tidak ditemukan.');
  if (caller.role !== 'SUPER_ADMIN' && existing.unit_id !== caller.unitId) throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  writeDocApproval_(caller, 'WORK_INSTRUCTION', existing.wi_id, existing.ik_number, existing.unit_id, existing.version, 'SUBMIT_REVIEW', existing.status, 'Submitted for Review', payload.notes || '');
  return updateObjectById_('WORK_INSTRUCTIONS', 'wi_id', payload.wi_id, { status: 'Submitted for Review', updated_at: now, updated_by: caller.email });
}

function approveWorkInstruction(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') throw new Error('Hanya GA Manager / Super Admin yang berhak menyetujui IK.');
  var existing = readSheetAsObjects_('WORK_INSTRUCTIONS').filter(function (r) { return r.wi_id === payload.wi_id; })[0];
  if (!existing) throw new Error('Instruksi Kerja tidak ditemukan.');
  var now = new Date().toISOString();
  writeDocApproval_(caller, 'WORK_INSTRUCTION', existing.wi_id, existing.ik_number, existing.unit_id, existing.version, 'APPROVE', existing.status, 'Approved', payload.notes || '');
  return updateObjectById_('WORK_INSTRUCTIONS', 'wi_id', payload.wi_id, { status: 'Approved', approved_by: caller.user.user_id, approved_at: now, updated_at: now, updated_by: caller.email });
}

function publishWorkInstruction(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') throw new Error('Hanya GA Manager / Super Admin yang berhak menerbitkan IK.');
  var existing = readSheetAsObjects_('WORK_INSTRUCTIONS').filter(function (r) { return r.wi_id === payload.wi_id; })[0];
  if (!existing) throw new Error('Instruksi Kerja tidak ditemukan.');
  var now = new Date().toISOString();
  writeDocApproval_(caller, 'WORK_INSTRUCTION', existing.wi_id, existing.ik_number, existing.unit_id, existing.version, 'PUBLISH', existing.status, 'Published', payload.notes || '');
  return updateObjectById_('WORK_INSTRUCTIONS', 'wi_id', payload.wi_id, { status: 'Published', published_by: caller.user.user_id, published_at: now, effective_date: payload.effective_date || now.slice(0, 10), updated_at: now, updated_by: caller.email });
}

function archiveWorkInstruction(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') throw new Error('Hanya GA Manager / Super Admin yang berhak mengarsipkan IK.');
  return updateObjectById_('WORK_INSTRUCTIONS', 'wi_id', payload.wi_id, { status: 'Archived', updated_at: new Date().toISOString(), updated_by: caller.email });
}

function getWorkInstructionSteps(caller, payload) {
  return readSheetAsObjects_('WORK_INSTRUCTION_STEPS').filter(function (s) {
    return s.wi_id === payload.wi_id && s.status !== 'Archived';
  }).sort(function (a, b) { return (parseInt(a.step_number, 10) || 0) - (parseInt(b.step_number, 10) || 0); });
}

function createWorkInstructionStep(caller, payload) {
  if (caller.role === 'GA_MANAGER') throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  var rec = Object.assign({}, payload, {
    step_id: 'WIS-' + Date.now(),
    step_number: String(getWorkInstructionSteps(caller, payload).length + 1),
    status: 'Aktif',
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  appendObject_('WORK_INSTRUCTION_STEPS', rec);
  return rec;
}

function updateWorkInstructionStep(caller, payload) {
  if (caller.role === 'GA_MANAGER') throw new Error('Akses ditolak.');
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  return updateObjectById_('WORK_INSTRUCTION_STEPS', 'step_id', payload.step_id, payload);
}

function deleteWorkInstructionStep(caller, payload) {
  if (caller.role === 'GA_MANAGER') throw new Error('Akses ditolak.');
  return updateObjectById_('WORK_INSTRUCTION_STEPS', 'step_id', payload.step_id, { status: 'Archived', updated_at: new Date().toISOString(), updated_by: caller.email });
}

function getDocumentList(caller, payload) {
  var rows = readSheetAsObjects_('DOCUMENTS');
  var isCross = caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER';
  return rows.filter(function (d) {
    if (!isCross && d.unit_id !== caller.unitId) return false;
    if (caller.role === 'STAFF' && d.status === 'Archived') return false;
    if (payload && payload.unit_id && d.unit_id !== payload.unit_id) return false;
    if (payload && payload.category && d.category !== payload.category) return false;
    return true;
  });
}

function getDocumentDetail(caller, payload) {
  var doc = readSheetAsObjects_('DOCUMENTS').filter(function (d) { return d.doc_id === payload.doc_id; })[0];
  if (!doc) throw new Error('Dokumen tidak ditemukan.');
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER' && doc.unit_id !== caller.unitId) {
    throw new Error('Akses dokumen unit lain ditolak.');
  }
  return {
    document: doc,
    revisions: getDocumentRevisionHistory(caller, { document_type: 'DOCUMENT', document_id: doc.doc_id }),
    approvals: readSheetAsObjects_('DOCUMENT_APPROVALS').filter(function (a) { return a.document_id === doc.doc_id; }),
  };
}

function resolveDriveSubfolderByCategory_(category) {
  if (category === 'SOP') return 'SOP';
  if (category === 'Instruksi Kerja') return 'WORK_INSTRUCTIONS';
  if (category === 'Formulir' || category === 'Checklist') return 'FORMS';
  return 'SUPPORTING_DOCUMENTS';
}

function uploadDocument(caller, payload) {
  if (caller.role === 'GA_MANAGER') throw new Error('Akses unggah hanya untuk Super Admin, Unit Head, dan Staff unit terkait.');
  var unitId = caller.role === 'SUPER_ADMIN' ? (payload.unit_id || caller.unitId) : caller.unitId;
  var subfolderName = resolveDriveSubfolderByCategory_(payload.category || 'Dokumen Pendukung');
  var folder = ensureUnitSubfolder_(unitId, subfolderName);
  var safeName = sanitizeDriveFileName_(payload.file_name);
  var bytes = Utilities.base64Decode(payload.file_base64 || '');
  if (bytes.length > 4 * 1024 * 1024) throw new Error('Ukuran file maksimal 4 MB.');
  var blob = Utilities.newBlob(bytes, payload.mime_type || 'application/octet-stream', safeName);
  var file = folder.createFile(blob);
  var now = new Date().toISOString();
  var docId = 'DOC-' + Date.now();
  var docNum = payload.document_number || ('DOC-LAZ-GA-' + docId.slice(-4));
  var rec = Object.assign({}, payload, {
    doc_id: docId,
    document_number: docNum,
    unit_id: unitId,
    doc_type: payload.category || 'Dokumen Pendukung',
    file_name: safeName,
    file_size: String(bytes.length),
    drive_file_id: file.getId(),
    drive_folder_id: folder.getId(),
    drive_url: file.getUrl(),
    version: '1.0',
    owner_user_id: caller.user.user_id,
    uploaded_by: caller.email,
    uploaded_at: now,
    status: 'Aktif',
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  delete rec.file_base64;
  appendObject_('DOCUMENTS', rec);
  writeAudit_(caller, 'UPLOAD_DOCUMENT', 'DOCUMENT', docId, unitId, 'Unggah dokumen ' + safeName);
  return rec;
}

function updateDocumentMetadata(caller, payload) {
  var existing = readSheetAsObjects_('DOCUMENTS').filter(function (d) { return d.doc_id === payload.doc_id; })[0];
  if (!existing) throw new Error('Dokumen tidak ditemukan.');
  assertUnitWrite_(caller, existing.unit_id);
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  return updateObjectById_('DOCUMENTS', 'doc_id', payload.doc_id, payload);
}

function downloadDocument(caller, payload) {
  var doc = readSheetAsObjects_('DOCUMENTS').filter(function (d) { return d.doc_id === payload.doc_id; })[0];
  if (!doc) throw new Error('Dokumen tidak ditemukan.');
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER' && doc.unit_id !== caller.unitId) {
    throw new Error('Akses dokumen unit lain ditolak.');
  }
  var file = DriveApp.getFileById(doc.drive_file_id);
  return {
    file_name: doc.file_name,
    mime_type: doc.mime_type,
    file_base64: Utilities.base64Encode(file.getBlob().getBytes()),
  };
}

function archiveDocument(caller, payload) {
  var existing = readSheetAsObjects_('DOCUMENTS').filter(function (d) { return d.doc_id === payload.doc_id; })[0];
  if (!existing) throw new Error('Dokumen tidak ditemukan.');
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER' && existing.unit_id !== caller.unitId) {
    throw new Error('Akses ditolak.');
  }
  if (existing.drive_file_id) {
    var archFolder = ensureUnitSubfolder_(existing.unit_id, 'ARCHIVED');
    var file = DriveApp.getFileById(existing.drive_file_id);
    file.moveTo(archFolder);
  }
  return updateObjectById_('DOCUMENTS', 'doc_id', payload.doc_id, { status: 'Archived', updated_at: new Date().toISOString(), updated_by: caller.email });
}

function getDocumentCategories() {
  return ['SOP', 'Instruksi Kerja', 'Formulir', 'Checklist', 'Kebijakan', 'Pedoman', 'Manual', 'Dokumen Pendukung', 'Dokumen Lainnya'];
}

function getDocumentRevisionHistory(caller, payload) {
  return readSheetAsObjects_('DOCUMENT_REVISIONS').filter(function (r) {
    if (payload && payload.document_id && r.document_id !== payload.document_id) return false;
    if (payload && payload.document_type && r.document_type !== payload.document_type) return false;
    return true;
  });
}

function createDocumentRevision(caller, payload) {
  var now = new Date().toISOString();
  var revId = 'REV-' + Date.now();
  var rec = Object.assign({}, payload, {
    revision_id: revId,
    status: 'Draft',
    requested_by: caller.user.user_id,
    requested_at: now,
    created_at: now,
    updated_at: now,
  });
  appendObject_('DOCUMENT_REVISIONS', rec);
  return rec;
}

function submitDocumentRevision(caller, payload) {
  return updateObjectById_('DOCUMENT_REVISIONS', 'revision_id', payload.revision_id, { status: 'Submitted for Review', updated_at: new Date().toISOString() });
}

function reviewDocumentRevision(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER' && caller.role !== 'UNIT_HEAD') throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  return updateObjectById_('DOCUMENT_REVISIONS', 'revision_id', payload.revision_id, {
    status: payload.decision === 'revision_required' ? 'Revision Required' : 'Under Review',
    reviewed_by: caller.user.user_id,
    reviewed_at: now,
    review_notes: payload.notes || '',
    updated_at: now,
  });
}

function approveDocumentRevision(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') throw new Error('Hanya GA Manager / Super Admin yang berhak menyetujui revisi.');
  var now = new Date().toISOString();
  return updateObjectById_('DOCUMENT_REVISIONS', 'revision_id', payload.revision_id, { status: 'Approved', approved_by: caller.user.user_id, approved_at: now, updated_at: now });
}

function publishDocumentRevision(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') throw new Error('Hanya GA Manager / Super Admin yang berhak menerbitkan revisi.');
  var now = new Date().toISOString();
  return updateObjectById_('DOCUMENT_REVISIONS', 'revision_id', payload.revision_id, { status: 'Published', published_by: caller.user.user_id, published_at: now, updated_at: now });
}

function getPendingApprovals(caller) {
  var isCross = caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER';
  var sops = readSheetAsObjects_('SOP_DOCUMENTS').filter(function (s) {
    return (isCross || s.unit_id === caller.unitId) && ['Submitted for Review', 'Under Review'].indexOf(s.status) !== -1;
  });
  var wis = readSheetAsObjects_('WORK_INSTRUCTIONS').filter(function (w) {
    return (isCross || w.unit_id === caller.unitId) && ['Submitted for Review', 'Under Review'].indexOf(w.status) !== -1;
  });
  return { sops: sops, workInstructions: wis };
}

function getDocumentsDueForReview(caller) {
  var isCross = caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER';
  var today = new Date().toISOString().slice(0, 10);
  var limit = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  return readSheetAsObjects_('SOP_DOCUMENTS').filter(function (s) {
    if (!isCross && s.unit_id !== caller.unitId) return false;
    if (!s.review_date || s.status === 'Archived' || s.status === 'Obsolete') return false;
    return s.review_date.slice(0, 10) <= limit && s.review_date.slice(0, 10) >= today;
  });
}

function getKPI(caller) {
  var rows = readSheetAsObjects_('KPI_INDICATORS');
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return rows;
  return rows.filter(function (r) { return r.unit_id === caller.unitId; });
}

function saveKPIRealization(caller, payload) {
  var now = new Date().toISOString();
  var id = 'KPR-' + Date.now();
  var rec = Object.assign({}, payload, { realization_id: id, created_at: now, created_by: caller.email, updated_at: now, updated_by: caller.email });
  appendObject_('KPI_REALIZATIONS', rec);
  writeAudit_(caller, 'SAVE_KPI_REALIZATION', 'KPI', id, rec.unit_id, 'Simpan realisasi KPI ' + rec.kpi_id);
  return rec;
}

function calcWorkDurationMinutes_(startStr, endStr) {
  if (!startStr || !endStr) return '0';
  var sm = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(startStr).trim());
  var em = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(endStr).trim());
  if (!sm || !em) throw new Error('Format waktu harus HH:mm.');
  var sMin = parseInt(sm[1], 10) * 60 + parseInt(sm[2], 10);
  var eMin = parseInt(em[1], 10) * 60 + parseInt(em[2], 10);
  if (eMin < sMin) throw new Error('Waktu selesai tidak boleh lebih awal dari waktu mulai.');
  return String(eMin - sMin);
}

function getWorkLogs(caller) {
  var rows = readSheetAsObjects_('WORK_LOGS');
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return rows;
  if (caller.role === 'UNIT_HEAD') return rows.filter(function (r) { return r.unit_id === caller.unitId; });
  return rows.filter(function (r) {
    return r.staff_user_id === caller.user.user_id || r.user_id === caller.user.user_id;
  });
}

function createWorkLog(caller, payload) {
  var now = new Date().toISOString();
  var id = 'WRK-' + Date.now();
  var unitId = (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER')
    ? (payload.unit_id || caller.unitId)
    : caller.unitId;
  var durationMinutes = (payload.start_time && payload.end_time)
    ? calcWorkDurationMinutes_(payload.start_time, payload.end_time)
    : String(payload.duration_minutes || '0');
  var rec = Object.assign({}, payload, {
    work_log_id: id,
    unit_id: unitId,
    user_id: caller.user.user_id,
    staff_user_id: caller.user.user_id,
    duration_minutes: durationMinutes,
    status: payload.submit ? 'Submitted' : (payload.status || 'Draft'),
    submitted_at: payload.submit ? now : '',
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  appendObject_('WORK_LOGS', rec);
  writeAudit_(caller, 'CREATE_WORK_LOG', 'WORK_LOG', id, unitId, 'Buat work log ' + rec.title);
  return rec;
}

function submitWorkLog(caller, payload) {
  var existing = readSheetAsObjects_('WORK_LOGS').filter(function (r) {
    return r.work_log_id === payload.work_log_id;
  })[0];
  if (!existing) throw new Error('Work Log tidak ditemukan.');
  if (existing.user_id !== caller.user.user_id && existing.staff_user_id !== caller.user.user_id && caller.role === 'STAFF') {
    throw new Error('Akses ditolak.');
  }
  var now = new Date().toISOString();
  return updateObjectById_('WORK_LOGS', 'work_log_id', payload.work_log_id, {
    status: 'Submitted',
    submitted_at: now,
    updated_at: now,
    updated_by: caller.email,
  });
}

function verifyWorkLog(caller, payload) {
  if (caller.role !== 'UNIT_HEAD' && caller.role !== 'GA_MANAGER' && caller.role !== 'SUPER_ADMIN') {
    throw new Error('Hanya Unit Head, GA Manager, atau Super Admin yang dapat memverifikasi.');
  }
  var now = new Date().toISOString();
  return updateObjectById_('WORK_LOGS', 'work_log_id', payload.work_log_id, {
    status: payload.status || 'Verified',
    verified_by: caller.user.user_id,
    verified_at: now,
    verifier_notes: payload.verifier_notes || '',
    updated_at: now,
    updated_by: caller.email,
  });
}

function resolveWorkEvidenceUnitFolder_(unitId) {
  var unitMap = { SEC: 'SECURITY', RES: 'RESOURCES', DRV: 'DRIVER_TRANSPORTATION', IT: 'IT', KLM: 'KANTIN_LAZMART', AJS: 'ANTAR_JEMPUT' };
  var units = readSheetAsObjects_('UNITS', true);
  var unitCode = 'GEN';
  for (var i = 0; i < units.length; i++) {
    if (units[i].unit_id === unitId) { unitCode = units[i].unit_code || 'GEN'; break; }
  }
  var folderName = unitMap[unitCode] || 'GENERAL_DOCUMENTS';
  var rootIter = DriveApp.getFoldersByName('LAZUARDI_GA_PROCESSFOLIO');
  var root = rootIter.hasNext() ? rootIter.next() : DriveApp.createFolder('LAZUARDI_GA_PROCESSFOLIO');
  var weIter = root.getFoldersByName('WORK_EVIDENCE');
  var weRoot = weIter.hasNext() ? weIter.next() : root.createFolder('WORK_EVIDENCE');
  var uIter = weRoot.getFoldersByName(folderName);
  return uIter.hasNext() ? uIter.next() : weRoot.createFolder(folderName);
}

function uploadEvidence(caller, payload) {
  var unitId = (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER')
    ? (payload.unit_id || caller.unitId)
    : caller.unitId;
  var now = new Date().toISOString();
  var id = 'EVD-' + Date.now();
  var driveFileId = payload.drive_file_id || '';
  var driveUrl = payload.drive_url || '';
  var safeName = sanitizeDriveFileName_(payload.file_name);
  var fileSize = String(payload.file_size || '0');

  if (payload.file_base64) {
    var b64 = String(payload.file_base64).replace(/^data:[^;]+;base64,/, '');
    var bytes = Utilities.base64Decode(b64);
    if (bytes.length > 4 * 1024 * 1024) throw new Error('Ukuran file bukti maksimal 4 MB.');
    var folder = resolveWorkEvidenceUnitFolder_(unitId);
    var blob = Utilities.newBlob(bytes, payload.mime_type || 'application/octet-stream', safeName);
    var file = folder.createFile(blob);
    driveFileId = file.getId();
    driveUrl = file.getUrl();
    fileSize = String(bytes.length);
  }

  var rec = Object.assign({}, payload, {
    evidence_id: id,
    unit_id: unitId,
    file_name: safeName,
    file_size: fileSize,
    drive_file_id: driveFileId,
    drive_file_url: driveUrl,
    drive_url: driveUrl,
    uploaded_by: caller.user.user_id,
    uploaded_at: now,
    status: 'Aktif',
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  delete rec.file_base64;
  appendObject_('EVIDENCE', rec);
  writeAudit_(caller, 'UPLOAD_EVIDENCE', 'EVIDENCE', id, unitId, 'Unggah evidence ' + safeName);
  return rec;
}

function canManageUnitWork_(caller, unitId) {
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return true;
  return caller.role === 'UNIT_HEAD' && caller.unitId === unitId;
}

function appendWorkHistory_(caller, entityType, entityId, prevStatus, newStatus, notes) {
  appendObject_('WORK_STATUS_HISTORY', {
    history_id: 'WHST-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    entity_type: entityType,
    entity_id: entityId,
    previous_status: prevStatus || '-',
    new_status: newStatus,
    changed_by: caller.user.user_id,
    change_notes: notes || '',
    changed_at: new Date().toISOString(),
  });
}

function createWorkAssignment(caller, payload) {
  var unitId = (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER')
    ? (payload.unit_id || caller.unitId)
    : caller.unitId;
  if (!canManageUnitWork_(caller, unitId)) throw new Error('Hanya Unit Head, GA Manager, atau Super Admin yang berhak membuat penugasan.');
  var now = new Date().toISOString();
  var workId = 'WRK-' + Date.now();
  var workNum = payload.work_number || ('TASK-' + now.slice(0, 7).replace('-', '') + '-' + workId.slice(-4));
  var rec = Object.assign({}, payload, {
    work_id: workId,
    work_number: workNum,
    unit_id: unitId,
    assigned_by: caller.user.user_id,
    status: payload.status === 'Draft' ? 'Draft' : 'Assigned',
    created_at: now,
    updated_at: now,
  });
  appendObject_('WORK_ASSIGNMENTS', rec);
  appendWorkHistory_(caller, 'WORK_ASSIGNMENT', workId, '-', rec.status, 'Penugasan dibuat');
  writeAudit_(caller, 'CREATE_WORK_ASSIGNMENT', 'WORK_ASSIGNMENT', workId, unitId, 'Buat penugasan ' + rec.title);
  return rec;
}

function updateWorkAssignment(caller, payload) {
  var existing = readSheetAsObjects_('WORK_ASSIGNMENTS').filter(function (w) { return w.work_id === payload.work_id; })[0];
  if (!existing) throw new Error('Penugasan tidak ditemukan.');
  if (!canManageUnitWork_(caller, existing.unit_id)) throw new Error('Akses ditolak.');
  payload.updated_at = new Date().toISOString();
  return updateObjectById_('WORK_ASSIGNMENTS', 'work_id', payload.work_id, payload);
}

function acceptWorkAssignment(caller, payload) {
  var existing = readSheetAsObjects_('WORK_ASSIGNMENTS').filter(function (w) { return w.work_id === payload.work_id; })[0];
  if (!existing) throw new Error('Penugasan tidak ditemukan.');
  var updated = updateObjectById_('WORK_ASSIGNMENTS', 'work_id', payload.work_id, {
    status: 'Accepted',
    updated_at: new Date().toISOString(),
  });
  appendWorkHistory_(caller, 'WORK_ASSIGNMENT', existing.work_id, existing.status, 'Accepted', payload.notes || 'Diterima');
  return updated;
}

function submitWorkAssignment(caller, payload) {
  var existing = readSheetAsObjects_('WORK_ASSIGNMENTS').filter(function (w) { return w.work_id === payload.work_id; })[0];
  if (!existing) throw new Error('Penugasan tidak ditemukan.');
  var updated = updateObjectById_('WORK_ASSIGNMENTS', 'work_id', payload.work_id, {
    status: 'Submitted',
    updated_at: new Date().toISOString(),
  });
  appendWorkHistory_(caller, 'WORK_ASSIGNMENT', existing.work_id, existing.status, 'Submitted', payload.notes || 'Diajukan untuk verifikasi');
  writeAudit_(caller, 'SUBMIT_WORK_ASSIGNMENT', 'WORK_ASSIGNMENT', existing.work_id, existing.unit_id, 'Ajukan verifikasi ' + existing.work_number);
  return updated;
}

function createWorkOrder(caller, payload) {
  var now = new Date().toISOString();
  var woId = 'WO-' + Date.now();
  var ticket = payload.ticket_number || ('WO-' + now.slice(0, 7).replace('-', '') + '-' + woId.slice(-4));
  var rec = Object.assign({}, payload, {
    work_order_id: woId,
    ticket_number: ticket,
    report_date: payload.report_date || now.slice(0, 10),
    reporter_id: caller.user.user_id,
    unit_id: payload.unit_id || caller.unitId,
    status: 'Reported',
    created_at: now,
    updated_at: now,
  });
  appendObject_('WORK_ORDERS', rec);
  appendWorkHistory_(caller, 'WORK_ORDER', woId, '-', 'Reported', 'Tiket ' + ticket + ' dibuat');
  writeAudit_(caller, 'CREATE_WORK_ORDER', 'WORK_ORDER', woId, rec.unit_id, 'Buat Work Order ' + ticket);
  return rec;
}

function updateWorkOrder(caller, payload) {
  var existing = readSheetAsObjects_('WORK_ORDERS').filter(function (w) { return w.work_order_id === payload.work_order_id; })[0];
  if (!existing) throw new Error('Work Order tidak ditemukan.');
  if (payload.status === 'Pending' && !payload.pending_reason) {
    throw new Error('Alasan penundaan wajib diisi untuk status Pending.');
  }
  payload.updated_at = new Date().toISOString();
  var updated = updateObjectById_('WORK_ORDERS', 'work_order_id', payload.work_order_id, payload);
  if (payload.status && payload.status !== existing.status) {
    appendWorkHistory_(caller, 'WORK_ORDER', existing.work_order_id, existing.status, payload.status, payload.pending_reason || payload.resolution_notes || '');
  }
  return updated;
}

function createChecklistTemplate(caller, payload) {
  var unitId = (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER')
    ? (payload.unit_id || caller.unitId)
    : caller.unitId;
  if (!canManageUnitWork_(caller, unitId)) throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  var tplId = 'CHK-' + Date.now();
  var rec = Object.assign({}, payload, {
    template_id: tplId,
    unit_id: unitId,
    is_active: 'true',
    created_by: caller.user.user_id,
    created_at: now,
    updated_at: now,
  });
  appendObject_('CHECKLIST_TEMPLATES', rec);
  return rec;
}

function submitChecklist(caller, payload) {
  var responses = payload.responses || [];
  var c = 0; var nc = 0; var na = 0;
  for (var i = 0; i < responses.length; i++) {
    if (responses[i].answer_value === 'Sesuai') c++;
    else if (responses[i].answer_value === 'Tidak Sesuai') {
      if (!responses[i].notes) throw new Error('Catatan temuan wajib diisi untuk item Tidak Sesuai.');
      nc++;
    } else if (responses[i].answer_value === 'Tidak Berlaku') na++;
  }
  var pct = (c + nc) > 0 ? String(Math.round((c / (c + nc)) * 1000) / 10) : 'N/A';
  var now = new Date().toISOString();
  var subId = 'CHKS-' + Date.now();
  var sub = {
    submission_id: subId,
    template_id: payload.template_id,
    work_id: payload.work_id || '',
    user_id: caller.user.user_id,
    unit_id: payload.unit_id || caller.unitId,
    scheduled_date: payload.scheduled_date || now.slice(0, 10),
    submitted_at: now,
    compliance_percentage: pct,
    total_items: String(responses.length),
    compliant_count: String(c),
    non_compliant_count: String(nc),
    na_count: String(na),
    needs_action: nc > 0 ? 'true' : 'false',
    status: 'Submitted',
    created_at: now,
    updated_at: now,
  };
  appendObject_('CHECKLIST_SUBMISSIONS', sub);
  responses.forEach(function (r, idx) {
    appendObject_('CHECKLIST_RESPONSES', Object.assign({}, r, {
      response_id: 'CHKR-' + Date.now() + '-' + idx,
      submission_id: subId,
      needs_action: r.answer_value === 'Tidak Sesuai' ? 'true' : 'false',
      created_at: now,
      updated_at: now,
    }));
  });
  appendWorkHistory_(caller, 'CHECKLIST', subId, '-', 'Submitted', 'Kepatuhan: ' + pct);
  return sub;
}

function verifyWorkAssignment(caller, payload) {
  var existing = readSheetAsObjects_('WORK_ASSIGNMENTS').filter(function (w) { return w.work_id === payload.work_id; })[0];
  if (!existing) throw new Error('Penugasan tidak ditemukan.');
  if (!canManageUnitWork_(caller, existing.unit_id)) throw new Error('Akses verifikasi ditolak.');
  if (existing.responsible_user_id === caller.user.user_id && caller.role !== 'SUPER_ADMIN') {
    throw new Error('Penanggung jawab tidak dapat memverifikasi pekerjaannya sendiri.');
  }
  var now = new Date().toISOString();
  appendObject_('WORK_VERIFICATIONS', {
    verification_id: 'VER-' + Date.now(),
    work_id: existing.work_id,
    verifier_id: caller.user.user_id,
    verification_date: now,
    result: 'Approved',
    notes: payload.notes || '',
    required_correction: '',
    status: 'Aktif',
    created_at: now,
  });
  var updated = updateObjectById_('WORK_ASSIGNMENTS', 'work_id', existing.work_id, { status: 'Completed', updated_at: now });
  appendWorkHistory_(caller, 'WORK_ASSIGNMENT', existing.work_id, existing.status, 'Completed', payload.notes || 'Diverifikasi');
  writeAudit_(caller, 'VERIFY_WORK_APPROVED', 'WORK_ASSIGNMENT', existing.work_id, existing.unit_id, 'Verifikasi selesai ' + existing.work_number);
  return updated;
}

function rejectWorkAssignment(caller, payload) {
  var existing = readSheetAsObjects_('WORK_ASSIGNMENTS').filter(function (w) { return w.work_id === payload.work_id; })[0];
  if (!existing) throw new Error('Penugasan tidak ditemukan.');
  if (!canManageUnitWork_(caller, existing.unit_id)) throw new Error('Akses verifikasi ditolak.');
  if (!payload.notes && !payload.required_correction) throw new Error('Catatan atau instruksi perbaikan wajib diisi.');
  var now = new Date().toISOString();
  var isRevision = payload.result === 'Revision Required';
  var nextStatus = isRevision ? 'In Progress' : 'Rejected';
  appendObject_('WORK_VERIFICATIONS', {
    verification_id: 'VER-' + Date.now(),
    work_id: existing.work_id,
    verifier_id: caller.user.user_id,
    verification_date: now,
    result: isRevision ? 'Revision Required' : 'Rejected',
    notes: payload.notes || '',
    required_correction: payload.required_correction || '',
    status: 'Aktif',
    created_at: now,
  });
  var updated = updateObjectById_('WORK_ASSIGNMENTS', 'work_id', existing.work_id, { status: nextStatus, updated_at: now });
  appendWorkHistory_(caller, 'WORK_ASSIGNMENT', existing.work_id, existing.status, nextStatus, payload.required_correction || payload.notes);
  return updated;
}

function getWorkMonitoringSummary(caller) {
  var isCross = caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER';
  var works = readSheetAsObjects_('WORK_ASSIGNMENTS').filter(function (w) {
    if (isCross) return true;
    if (caller.role === 'UNIT_HEAD') return w.unit_id === caller.unitId;
    return w.responsible_user_id === caller.user.user_id;
  });
  var orders = readSheetAsObjects_('WORK_ORDERS').filter(function (o) {
    return isCross || o.unit_id === caller.unitId;
  });
  return {
    total_assignments: works.length,
    completed: works.filter(function (w) { return w.status === 'Completed'; }).length,
    in_progress: works.filter(function (w) { return w.status === 'In Progress'; }).length,
    open_work_orders: orders.filter(function (o) { return o.status !== 'Closed' && o.status !== 'Verified'; }).length,
  };
}

function createEvaluation(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  var id = 'EVL-' + Date.now();
  var rec = Object.assign({}, payload, { evaluation_id: id, evaluator_user_id: caller.user.user_id, created_at: now, created_by: caller.email, updated_at: now, updated_by: caller.email });
  appendObject_('EVALUATIONS', rec);
  writeAudit_(caller, 'CREATE_EVALUATION', 'EVALUATION', id, rec.unit_id, 'Buat evaluasi unit');
  return rec;
}

function createImprovementAction(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  var id = 'IMP-' + Date.now();
  var rec = Object.assign({}, payload, { action_id: id, created_at: now, created_by: caller.email, updated_at: now, updated_by: caller.email });
  appendObject_('IMPROVEMENT_ACTIONS', rec);
  writeAudit_(caller, 'CREATE_IMPROVEMENT', 'IMPROVEMENT', id, rec.unit_id, 'Buat tindak lanjut PDCA');
  return rec;
}

function getReports(caller) {
  return {
    units: getUnits(caller),
    processes: getBusinessProcesses(caller),
    sops: getSOP(caller),
    kpis: getKPI(caller),
    workLogs: getWorkLogs(caller),
  };
}

// ============================================================================
// PHASE 5 — KPI & PERFORMANCE MANAGEMENT FUNCTIONS
// ============================================================================

function computeKpiAchievement_(params) {
  var mType = String(params.measurementType || 'Percentage');
  var direction = String(params.direction || 'Higher is Better');
  var target = parseFloat(params.targetRaw);
  var actualStr = String(params.actualRaw || '').trim();
  var maxCap = parseFloat(params.maxCapPct || 100);
  if (isNaN(maxCap) || maxCap <= 0) maxCap = 100;

  if (params.explicitNa || actualStr === '' || actualStr.toUpperCase() === 'N/A') {
    return { is_na: true, achievement_percentage: 'N/A', kpi_score: 'N/A' };
  }

  if (mType === 'Boolean') {
    var lower = actualStr.toLowerCase();
    var ok = lower === 'sesuai' || lower === 'ya' || lower === 'true' || lower === '1' || lower === '100';
    var sc = ok ? 100 : 0;
    return { is_na: false, achievement_percentage: String(sc), kpi_score: String(sc) };
  }

  var actual = parseFloat(actualStr);
  if (isNaN(target) || target <= 0 || isNaN(actual)) {
    return { is_na: true, achievement_percentage: 'N/A', kpi_score: 'N/A' };
  }

  var ach = 0;
  if (direction === 'Lower is Better') {
    if (actual === 0) {
      if (params.zeroActualPolicy === 'allow_100') {
        ach = 100;
      } else {
        return { is_na: true, achievement_percentage: 'N/A', kpi_score: 'N/A' };
      }
    } else {
      ach = (target / actual) * 100;
    }
  } else {
    ach = (actual / target) * 100;
  }

  var achRounded = Math.round(ach * 100) / 100;
  var scoreCapped = Math.round(Math.max(0, Math.min(ach, maxCap)) * 100) / 100;
  return { is_na: false, achievement_percentage: String(achRounded), kpi_score: String(scoreCapped) };
}

function getKPIIndicators(caller, payload) {
  var rows = readSheetAsObjects_('KPI_INDICATORS', false);
  if (payload && payload.unit_id) {
    rows = rows.filter(function (r) { return r.unit_id === payload.unit_id; });
  }
  return rows;
}

function createKPIIndicator(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') {
    throw new Error('Hanya Super Admin atau GA Manager yang berwenang membuat KPI Master.');
  }
  var existing = readSheetAsObjects_('KPI_INDICATORS', false);
  var code = String(payload.kpi_code || '').trim().toUpperCase();
  var name = String(payload.indicator_name || payload.kpi_name || '').trim();
  if (!code || !name) throw new Error('Kode KPI dan Nama KPI wajib diisi.');
  var dup = existing.filter(function (i) {
    return String(i.kpi_code || '').toUpperCase() === code || String(i.indicator_name || '').toLowerCase() === name.toLowerCase();
  });
  if (dup.length > 0) throw new Error('Kode atau Nama KPI Master sudah terdaftar.');

  var now = new Date().toISOString();
  var kpiId = 'KPI-' + String(existing.length + 1).padStart(4, '0') + '-' + String(Date.now()).slice(-4);
  var rec = Object.assign({}, payload, {
    kpi_id: kpiId,
    kpi_code: code,
    indicator_name: name,
    status: payload.status || 'Aktif',
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  appendObject_('KPI_INDICATORS', rec);
  writeAudit_(caller, 'CREATE_KPI_INDICATOR', 'KPI_INDICATOR', kpiId, rec.unit_id, 'Buat KPI Master ' + code);
  return rec;
}

function updateKPIIndicator(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') {
    throw new Error('Hanya Super Admin atau GA Manager yang dapat mengubah KPI Master.');
  }
  var now = new Date().toISOString();
  var patch = Object.assign({}, payload, { updated_at: now, updated_by: caller.email });
  var updated = updateObjectById_('KPI_INDICATORS', 'kpi_id', payload.kpi_id, patch);
  writeAudit_(caller, 'UPDATE_KPI_INDICATOR', 'KPI_INDICATOR', payload.kpi_id, updated.unit_id, 'Perbarui KPI Master ' + payload.kpi_id);
  return updated;
}

function deactivateKPIIndicator(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') {
    throw new Error('Hanya Super Admin atau GA Manager yang dapat menonaktifkan KPI.');
  }
  var nextStatus = payload.status === 'Aktif' ? 'Aktif' : 'Nonaktif';
  var updated = updateObjectById_('KPI_INDICATORS', 'kpi_id', payload.kpi_id, {
    status: nextStatus,
    updated_at: new Date().toISOString(),
    updated_by: caller.email,
  });
  writeAudit_(caller, 'DEACTIVATE_KPI_INDICATOR', 'KPI_INDICATOR', payload.kpi_id, updated.unit_id, 'Status KPI ' + payload.kpi_id + ': ' + nextStatus);
  return updated;
}

function getKPITemplates(caller, payload) {
  var rows = readSheetAsObjects_('KPI_TEMPLATES', false);
  if (payload && payload.unit_id) {
    rows = rows.filter(function (t) { return t.unit_id === payload.unit_id; });
  }
  return rows;
}

function createKPITemplate(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') {
    throw new Error('Hanya Super Admin atau GA Manager yang dapat menambah template KPI.');
  }
  var now = new Date().toISOString();
  var id = 'KPT-' + String(Date.now()).slice(-6);
  var rec = Object.assign({}, payload, {
    template_id: id,
    is_active: 'true',
    created_by: caller.email,
    created_at: now,
    updated_at: now,
  });
  appendObject_('KPI_TEMPLATES', rec);
  return rec;
}

function getKPIAssignments(caller, payload) {
  var rows = readSheetAsObjects_('KPI_ASSIGNMENTS', false);
  var includeTest = payload && payload.include_test === true;
  rows = rows.filter(function (a) {
    if (!includeTest && a.is_test_data === 'true') return false;
    if (caller.role === 'STAFF') return a.assignment_level === 'INDIVIDUAL' && a.user_id === caller.user.user_id;
    if (caller.role === 'UNIT_HEAD') return a.unit_id === caller.unitId;
    if (payload && payload.unit_id && a.unit_id !== payload.unit_id) return false;
    return true;
  });
  if (payload && payload.assignment_level) {
    rows = rows.filter(function (a) { return a.assignment_level === payload.assignment_level; });
  }
  return rows;
}

function getUnitKPI(caller, payload) {
  return getKPIAssignments(caller, Object.assign({}, payload || {}, { assignment_level: 'UNIT' }));
}

function getIndividualKPI(caller, payload) {
  return getKPIAssignments(caller, Object.assign({}, payload || {}, { assignment_level: 'INDIVIDUAL' }));
}

function createKPIAssignment(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Staff tidak dapat menetapkan KPI.');
  var isMgr = caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER';
  var unitId = isMgr ? (payload.unit_id || caller.unitId) : caller.unitId;
  var now = new Date().toISOString();
  var id = 'KPA-' + String(Date.now()).slice(-6);
  var approveNow = isMgr && payload.approve_now === true;
  var rec = Object.assign({}, payload, {
    kpi_assignment_id: id,
    unit_id: unitId,
    approval_status: approveNow ? 'Approved' : 'Pending Approval',
    approved_by: approveNow ? caller.user.user_id : '',
    approved_at: approveNow ? now : '',
    is_test_data: payload.is_test_data ? 'true' : 'false',
    created_by: caller.user.user_id,
    created_at: now,
    updated_at: now,
    updated_by: caller.email,
  });
  appendObject_('KPI_ASSIGNMENTS', rec);
  writeAudit_(caller, 'CREATE_KPI_ASSIGNMENT', 'KPI_ASSIGNMENT', id, unitId, 'Penetapan KPI ' + rec.kpi_id);
  return rec;
}

function updateKPIAssignment(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Staff tidak dapat mengubah target KPI.');
  var existing = readSheetAsObjects_('KPI_ASSIGNMENTS', false).filter(function (a) {
    return a.kpi_assignment_id === payload.kpi_assignment_id;
  })[0];
  if (!existing) throw new Error('Penetapan KPI tidak ditemukan.');
  if (existing.approval_status === 'Approved') {
    throw new Error('Target & bobot KPI yang sudah Approved tidak dapat diubah langsung. Ajukan revisi terlebih dahulu.');
  }
  if (caller.role === 'UNIT_HEAD' && existing.unit_id !== caller.unitId) {
    throw new Error('Tidak dapat mengubah KPI unit lain.');
  }
  var patch = Object.assign({}, payload, { updated_at: new Date().toISOString(), updated_by: caller.email });
  return updateObjectById_('KPI_ASSIGNMENTS', 'kpi_assignment_id', existing.kpi_assignment_id, patch);
}

function approveKPIAssignment(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') {
    throw new Error('Hanya GA Manager atau Super Admin yang berwenang menyetujui KPI.');
  }
  var now = new Date().toISOString();
  var updated = updateObjectById_('KPI_ASSIGNMENTS', 'kpi_assignment_id', payload.kpi_assignment_id, {
    approval_status: 'Approved',
    approved_by: caller.user.user_id,
    approved_at: now,
    updated_at: now,
    updated_by: caller.email,
  });
  writeAudit_(caller, 'APPROVE_KPI_ASSIGNMENT', 'KPI_ASSIGNMENT', payload.kpi_assignment_id, updated.unit_id, 'Approve KPI Assignment');
  return updated;
}

function reviseKPIAssignment(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Akses revisi ditolak.');
  if (!payload.revision_notes) throw new Error('Catatan revisi wajib diisi.');
  var now = new Date().toISOString();
  return updateObjectById_('KPI_ASSIGNMENTS', 'kpi_assignment_id', payload.kpi_assignment_id, {
    target: payload.target,
    weight: payload.weight,
    approval_status: 'Revision Requested',
    approved_by: '',
    approved_at: '',
    revision_notes: payload.revision_notes,
    updated_at: now,
    updated_by: caller.email,
  });
}

function getKPIRealizations(caller, payload) {
  var rows = readSheetAsObjects_('KPI_REALIZATIONS', false);
  var includeTest = payload && payload.include_test === true;
  return rows.filter(function (r) {
    if (!includeTest && r.is_test_data === 'true') return false;
    if (caller.role === 'STAFF') return r.user_id === caller.user.user_id;
    if (caller.role === 'UNIT_HEAD') return r.unit_id === caller.unitId;
    if (payload && payload.unit_id && r.unit_id !== payload.unit_id) return false;
    return true;
  });
}

function submitKPIRealization(caller, payload) {
  var assignments = readSheetAsObjects_('KPI_ASSIGNMENTS', false);
  var asg = assignments.filter(function (a) { return a.kpi_assignment_id === payload.kpi_assignment_id; })[0];
  if (!asg) throw new Error('Penetapan KPI tidak ditemukan.');
  if (asg.approval_status !== 'Approved' && asg.is_test_data !== 'true') {
    throw new Error('Realisasi hanya dapat dicatat pada KPI yang sudah disetujui (Approved).');
  }
  var indicators = readSheetAsObjects_('KPI_INDICATORS', false);
  var ind = indicators.filter(function (i) { return i.kpi_id === asg.kpi_id; })[0] || {};
  var calc = computeKpiAchievement_({
    measurementType: ind.measurement_type || 'Percentage',
    direction: asg.direction || ind.direction,
    targetRaw: asg.target,
    actualRaw: payload.actual_value,
    maxCapPct: asg.max_cap_pct || ind.max_cap_pct || 100,
    zeroActualPolicy: ind.zero_actual_policy,
    explicitNa: payload.is_na === true,
  });
  var weight = parseFloat(asg.weight) || 0;
  var wScore = calc.is_na ? 0 : Math.round((parseFloat(calc.kpi_score) * weight / 100) * 100) / 100;
  var now = new Date().toISOString();
  var id = 'KPR-' + String(Date.now()).slice(-6);
  var rec = {
    realization_id: id,
    kpi_assignment_id: asg.kpi_assignment_id,
    kpi_id: asg.kpi_id,
    unit_id: asg.unit_id,
    user_id: asg.user_id || '',
    period: payload.period,
    period_month: payload.period,
    target_snapshot: asg.target,
    actual_value: calc.is_na ? 'N/A' : String(payload.actual_value),
    achievement_percentage: calc.achievement_percentage,
    achievement_pct: calc.kpi_score,
    kpi_score: calc.kpi_score,
    weighted_score: String(wScore),
    evidence_reference: payload.evidence_reference || '',
    evidence_id: payload.evidence_id || '',
    data_source: payload.data_source || ind.data_source || 'Manual Input',
    notes: payload.notes || '',
    submitted_by: caller.user.user_id,
    submitted_at: payload.submit_now ? now : '',
    verification_status: payload.submit_now ? 'Submitted' : 'Draft',
    status: payload.submit_now ? 'Submitted' : 'Draft',
    verified_by: '',
    verified_at: '',
    is_na: calc.is_na ? 'true' : 'false',
    excluded_reason: payload.excluded_reason || '',
    calculation_snapshot_json: JSON.stringify(calc),
    is_test_data: asg.is_test_data === 'true' ? 'true' : 'false',
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  };
  appendObject_('KPI_REALIZATIONS', rec);
  writeAudit_(caller, 'SUBMIT_KPI_REALIZATION', 'KPI_REALIZATION', id, asg.unit_id, 'Catat realisasi KPI ' + asg.kpi_id);
  return rec;
}

function updateKPIRealization(caller, payload) {
  var existing = readSheetAsObjects_('KPI_REALIZATIONS', false).filter(function (r) {
    return r.realization_id === payload.realization_id;
  })[0];
  if (!existing) throw new Error('Realisasi KPI tidak ditemukan.');
  if (existing.verification_status !== 'Draft' && existing.verification_status !== 'Revision Required') {
    throw new Error('Realisasi yang sudah disubmit/diverifikasi tidak dapat diedit langsung.');
  }
  return updateObjectById_('KPI_REALIZATIONS', 'realization_id', existing.realization_id, Object.assign({}, payload, {
    updated_at: new Date().toISOString(),
    updated_by: caller.email,
  }));
}

function verifyKPIRealization(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Staff tidak berwenang memverifikasi realisasi KPI.');
  var existing = readSheetAsObjects_('KPI_REALIZATIONS', false).filter(function (r) {
    return r.realization_id === payload.realization_id;
  })[0];
  if (!existing) throw new Error('Realisasi KPI tidak ditemukan.');
  if ((existing.submitted_by === caller.user.user_id || existing.user_id === caller.user.user_id) && caller.role !== 'SUPER_ADMIN') {
    throw new Error('Pengirim atau pemilik KPI tidak boleh memverifikasi realisasinya sendiri.');
  }
  var decision = payload.decision === 'Revision Required' ? 'Revision Required' : 'Verified';
  var now = new Date().toISOString();
  var updated = updateObjectById_('KPI_REALIZATIONS', 'realization_id', existing.realization_id, {
    verification_status: decision,
    status: decision,
    verified_by: caller.user.user_id,
    verified_at: now,
    updated_at: now,
    updated_by: caller.email,
  });
  writeAudit_(caller, 'VERIFY_KPI_REALIZATION', 'KPI_REALIZATION', existing.realization_id, existing.unit_id, 'Verifikasi KPI: ' + decision);
  return updated;
}

function getKPIRealizationHistory(caller, payload) {
  return readSheetAsObjects_('AUDIT_LOGS', false).filter(function (l) {
    return l.entity_type === 'KPI_REALIZATION' && (!payload.realization_id || l.entity_id === payload.realization_id);
  });
}

function calculateKPIAchievement(caller, payload) {
  return computeKpiAchievement_(payload || {});
}

function calculatePerformanceScore(caller, payload) {
  var assignments = getKPIAssignments(caller, payload);
  var realizations = getKPIRealizations(caller, payload);
  var activeWeight = 0;
  var weightedSum = 0;
  assignments.forEach(function (a) {
    var rel = realizations.filter(function (r) {
      return r.kpi_assignment_id === a.kpi_assignment_id && (!payload.period || r.period === payload.period);
    })[0];
    if (rel && rel.is_na === 'true') return;
    var w = parseFloat(a.weight) || 0;
    activeWeight += w;
    if (rel && rel.kpi_score !== 'N/A' && !isNaN(parseFloat(rel.kpi_score))) {
      weightedSum += parseFloat(rel.kpi_score) * w;
    }
  });
  var totalScore = activeWeight > 0 ? Math.round((weightedSum / activeWeight) * 100) / 100 : 0;
  return { total_score: totalScore, active_weight: activeWeight };
}

function getUnitPerformanceDashboard(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Staff tidak memiliki akses ke Unit Performance Dashboard.');
  return {
    role: caller.role,
    assignments: getUnitKPI(caller, payload),
    realizations: getKPIRealizations(caller, payload),
  };
}

function getIndividualPerformanceDashboard(caller, payload) {
  return {
    role: caller.role,
    assignments: getIndividualKPI(caller, payload),
    realizations: getKPIRealizations(caller, payload),
  };
}

function getPerformanceSummary(caller, payload) {
  var rows = readSheetAsObjects_('PERFORMANCE_SUMMARIES', false);
  return rows.filter(function (s) {
    if (caller.role === 'STAFF') return s.assignment_level === 'INDIVIDUAL' && s.user_id === caller.user.user_id;
    if (caller.role === 'UNIT_HEAD') return s.unit_id === caller.unitId;
    if (payload && payload.unit_id && s.unit_id !== payload.unit_id) return false;
    return true;
  });
}

function getPerformanceComparison(caller, payload) {
  return {
    current: getPerformanceSummary(caller, { period: payload && payload.period }),
    compare: getPerformanceSummary(caller, { period: payload && payload.compare_period }),
  };
}

function getPerformanceTrends(caller, payload) {
  return getPerformanceSummary(caller, payload);
}

function submitPerformanceReview(caller, payload) {
  var now = new Date().toISOString();
  var revId = 'KRV-' + String(Date.now()).slice(-6);
  appendObject_('KPI_REVIEWS', {
    review_id: revId,
    summary_id: payload.summary_id || '',
    assignment_level: payload.assignment_level || 'UNIT',
    unit_id: payload.unit_id || caller.unitId,
    user_id: payload.user_id || '',
    period: payload.period,
    reviewer_id: caller.user.user_id,
    review_stage: 'Submission',
    review_status: 'Submitted',
    comments: payload.comments || '',
    reviewed_at: now,
    created_at: now,
  });
  return { review_id: revId, review_status: 'Submitted' };
}

function reviewPerformance(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Staff tidak dapat melakukan Performance Review.');
  var now = new Date().toISOString();
  var revId = 'KRV-' + String(Date.now()).slice(-6);
  appendObject_('KPI_REVIEWS', {
    review_id: revId,
    summary_id: payload.summary_id || '',
    assignment_level: payload.assignment_level || 'UNIT',
    unit_id: payload.unit_id || caller.unitId,
    user_id: payload.user_id || '',
    period: payload.period,
    reviewer_id: caller.user.user_id,
    review_stage: 'Unit Head Review',
    review_status: payload.decision || 'Under Review',
    comments: payload.comments || '',
    strengths: payload.strengths || '',
    improvement_areas: payload.improvement_areas || '',
    recommendation: payload.recommendation || '',
    reviewed_at: now,
    created_at: now,
  });
  return { review_id: revId, review_status: payload.decision || 'Under Review' };
}

function requestPerformanceRevision(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Akses ditolak.');
  if (!payload.comments) throw new Error('Catatan perbaikan wajib diisi.');
  return reviewPerformance(caller, Object.assign({}, payload, { decision: 'Revision Required' }));
}

function finalizePerformanceReview(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER') {
    throw new Error('Hanya GA Manager atau Super Admin yang dapat memfinalisasi penilaian kinerja.');
  }
  var now = new Date().toISOString();
  if (payload.summary_id) {
    updateObjectById_('PERFORMANCE_SUMMARIES', 'summary_id', payload.summary_id, {
      review_status: 'Finalized',
      finalized_by: caller.user.user_id,
      finalized_at: now,
      updated_at: now,
    });
  }
  writeAudit_(caller, 'FINALIZE_PERFORMANCE_REVIEW', 'PERFORMANCE_SUMMARY', payload.summary_id || '', payload.unit_id, 'Finalisasi penilaian KPI');
  return { status: 'Finalized', finalized_at: now };
}

function getPendingPerformanceReviews(caller) {
  return readSheetAsObjects_('PERFORMANCE_SUMMARIES', false).filter(function (s) {
    if (s.review_status === 'Finalized') return false;
    if (caller.role === 'UNIT_HEAD') return s.unit_id === caller.unitId;
    return caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER';
  });
}

function generateUnitKPIReport(caller, payload) {
  return generatePerformanceReport(caller, Object.assign({}, payload || {}, { report_type: 'unit_kpi' }));
}

function generateIndividualKPIReport(caller, payload) {
  return generatePerformanceReport(caller, Object.assign({}, payload || {}, { report_type: 'individual_kpi' }));
}

function generatePerformanceReport(caller, payload) {
  return {
    report_type: (payload && payload.report_type) || 'unit_kpi',
    generated_at: new Date().toISOString(),
    assignments: getKPIAssignments(caller, payload),
    realizations: getKPIRealizations(caller, payload),
    summaries: getPerformanceSummary(caller, payload),
  };
}

function resolveAchievementFolder_(unitCode) {
  var unitMap = { SEC: 'SECURITY', RES: 'RESOURCES', DRV: 'DRIVER_TRANSPORTATION', IT: 'IT', KLM: 'KANTIN_LAZMART', AJS: 'ANTAR_JEMPUT' };
  var folderName = unitMap[unitCode] || 'GENERAL_DOCUMENTS';
  var rootIter = DriveApp.getFoldersByName('LAZUARDI_GA_PROCESSFOLIO');
  var root = rootIter.hasNext() ? rootIter.next() : DriveApp.createFolder('LAZUARDI_GA_PROCESSFOLIO');
  var uIter = root.getFoldersByName(folderName);
  var unitFolder = uIter.hasNext() ? uIter.next() : root.createFolder(folderName);
  var supIter = unitFolder.getFoldersByName('SUPPORTING_DOCUMENTS');
  return supIter.hasNext() ? supIter.next() : unitFolder.createFolder('SUPPORTING_DOCUMENTS');
}

function getAchievements(caller, payload) {
  var rows = readSheetAsObjects_('ACHIEVEMENTS', false).filter(function (a) {
    return a.status !== 'Deleted';
  });
  if (payload && payload.semester) {
    rows = rows.filter(function (a) { return a.semester === payload.semester; });
  }
  return rows;
}

function uploadAchievement(caller, payload) {
  var now = new Date().toISOString();
  var id = 'ACH-' + Date.now();
  var unitId = (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER')
    ? (payload.unit_id || caller.unitId)
    : caller.unitId;
  var units = readSheetAsObjects_('UNITS', true);
  var matchedUnit = units.filter(function (u) { return u.unit_id === unitId; })[0];
  var driveFileId = '';
  var driveUrl = payload.drive_url || '';
  var fileName = payload.file_name || '';
  var fileSize = String(payload.file_size || '0');
  var mimeType = payload.mime_type || '';

  if (payload.upload_method !== 'EXTERNAL_URL' && payload.file_base64) {
    var b64 = String(payload.file_base64).replace(/^data:[^;]+;base64,/, '');
    var bytes = Utilities.base64Decode(b64);
    if (bytes.length > 4 * 1024 * 1024) throw new Error('Ukuran file sertifikat maksimal 4 MB.');
    var folder = resolveAchievementFolder_(matchedUnit ? matchedUnit.unit_code : 'GEN');
    var safeName = sanitizeDriveFileName_(fileName || 'sertifikat.pdf');
    var blob = Utilities.newBlob(bytes, mimeType || 'application/octet-stream', safeName);
    var file = folder.createFile(blob);
    driveFileId = file.getId();
    driveUrl = file.getUrl();
    fileSize = String(bytes.length);
  }

  var rec = Object.assign({}, payload, {
    achievement_id: id,
    unit_id: unitId,
    unit_name: payload.unit_name || (matchedUnit ? matchedUnit.unit_name : 'General Affairs'),
    file_name: fileName,
    mime_type: mimeType,
    file_size: fileSize,
    drive_file_id: driveFileId,
    drive_url: driveUrl,
    status: 'Aktif',
    uploaded_by: caller.user.user_id,
    created_at: now,
    updated_at: now,
    updated_by: caller.email,
  });
  delete rec.file_base64;
  appendObject_('ACHIEVEMENTS', rec);
  writeAudit_(caller, 'UPLOAD_ACHIEVEMENT', 'ACHIEVEMENT', id, unitId, 'Unggah sertifikat ' + rec.title);
  return rec;
}

function archiveAchievement(caller, payload) {
  var id = payload.achievement_id;
  var existing = readSheetAsObjects_('ACHIEVEMENTS', false).filter(function (a) { return a.achievement_id === id; })[0];
  if (!existing || existing.status === 'Deleted') throw new Error('Data sertifikat tidak ditemukan.');
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER' && existing.uploaded_by !== caller.user.user_id) {
    throw new Error('Akses ditolak.');
  }
  updateObjectById_('ACHIEVEMENTS', 'achievement_id', id, {
    status: 'Archived',
    updated_at: new Date().toISOString(),
    updated_by: caller.email,
  });
  return { achievement_id: id, status: 'Archived' };
}

function deleteAchievement(caller, payload) {
  var id = payload.achievement_id;
  var existing = readSheetAsObjects_('ACHIEVEMENTS', false).filter(function (a) { return a.achievement_id === id; })[0];
  if (!existing || existing.status === 'Deleted') throw new Error('Data sertifikat tidak ditemukan.');
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'GA_MANAGER' && existing.uploaded_by !== caller.user.user_id) {
    throw new Error('Akses ditolak.');
  }
  if (existing.drive_file_id) {
    try { DriveApp.getFileById(existing.drive_file_id).setTrashed(true); } catch (e) {}
  }
  updateObjectById_('ACHIEVEMENTS', 'achievement_id', id, {
    status: 'Deleted',
    updated_at: new Date().toISOString(),
    updated_by: caller.email,
  });
  writeAudit_(caller, 'DELETE_ACHIEVEMENT', 'ACHIEVEMENT', id, existing.unit_id, 'Hapus sertifikat ' + existing.title);
  return { ok: true, achievement_id: id };
}



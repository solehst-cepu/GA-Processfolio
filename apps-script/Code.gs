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
        return jsonResponse_({ ok: true, data: getSOP(caller, payload) });
      case 'createSOP':
        return jsonResponse_({ ok: true, data: createSOP(caller, payload) });
      case 'updateSOP':
        return jsonResponse_({ ok: true, data: updateSOP(caller, payload) });
      case 'getKPI':
        return jsonResponse_({ ok: true, data: getKPI(caller, payload) });
      case 'saveKPIRealization':
        return jsonResponse_({ ok: true, data: saveKPIRealization(caller, payload) });
      case 'getWorkLogs':
        return jsonResponse_({ ok: true, data: getWorkLogs(caller, payload) });
      case 'createWorkLog':
        return jsonResponse_({ ok: true, data: createWorkLog(caller, payload) });
      case 'verifyWorkLog':
        return jsonResponse_({ ok: true, data: verifyWorkLog(caller, payload) });
      case 'uploadEvidence':
        return jsonResponse_({ ok: true, data: uploadEvidence(caller, payload) });
      case 'createEvaluation':
        return jsonResponse_({ ok: true, data: createEvaluation(caller, payload) });
      case 'createImprovementAction':
        return jsonResponse_({ ok: true, data: createImprovementAction(caller, payload) });
      case 'getReports':
        return jsonResponse_({ ok: true, data: getReports(caller, payload) });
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

function updateUser(caller, payload) {
  if (caller.role !== 'SUPER_ADMIN') throw new Error('Hanya Super Admin yang berhak.');
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  var updated = updateObjectById_('USERS', 'user_id', payload.user_id, payload);
  writeAudit_(caller, 'UPDATE_USER', 'USER', payload.user_id, updated.unit_id, 'Ubah pengguna ' + payload.user_id);
  return updated;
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

function getSOP(caller) {
  var rows = readSheetAsObjects_('SOP_DOCUMENTS');
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return rows;
  return rows.filter(function (r) { return r.unit_id === caller.unitId; });
}

function createSOP(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Akses ditolak.');
  var now = new Date().toISOString();
  var id = 'SOP-' + Date.now();
  var rec = Object.assign({}, payload, { sop_id: id, created_at: now, created_by: caller.email, updated_at: now, updated_by: caller.email });
  appendObject_('SOP_DOCUMENTS', rec);
  writeAudit_(caller, 'CREATE_SOP', 'SOP', id, rec.unit_id, 'Buat SOP ' + rec.title);
  return rec;
}

function updateSOP(caller, payload) {
  if (caller.role === 'STAFF') throw new Error('Akses ditolak.');
  payload.updated_at = new Date().toISOString();
  payload.updated_by = caller.email;
  return updateObjectById_('SOP_DOCUMENTS', 'sop_id', payload.sop_id, payload);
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

function getWorkLogs(caller) {
  var rows = readSheetAsObjects_('WORK_LOGS');
  if (caller.role === 'SUPER_ADMIN' || caller.role === 'GA_MANAGER') return rows;
  if (caller.role === 'UNIT_HEAD') return rows.filter(function (r) { return r.unit_id === caller.unitId; });
  return rows.filter(function (r) { return r.staff_user_id === caller.user.user_id; });
}

function createWorkLog(caller, payload) {
  var now = new Date().toISOString();
  var id = 'WRK-' + Date.now();
  var rec = Object.assign({}, payload, {
    work_log_id: id,
    unit_id: caller.unitId,
    staff_user_id: caller.user.user_id,
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  appendObject_('WORK_LOGS', rec);
  writeAudit_(caller, 'CREATE_WORK_LOG', 'WORK_LOG', id, caller.unitId, 'Buat work log ' + rec.title);
  return rec;
}

function verifyWorkLog(caller, payload) {
  if (caller.role !== 'UNIT_HEAD' && caller.role !== 'SUPER_ADMIN') {
    throw new Error('Hanya Unit Head atau Super Admin yang dapat memverifikasi.');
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

function uploadEvidence(caller, payload) {
  var now = new Date().toISOString();
  var id = 'EVD-' + Date.now();
  var rec = Object.assign({}, payload, {
    evidence_id: id,
    unit_id: caller.unitId,
    uploaded_by: caller.user.user_id,
    created_at: now,
    created_by: caller.email,
    updated_at: now,
    updated_by: caller.email,
  });
  appendObject_('EVIDENCE', rec);
  writeAudit_(caller, 'UPLOAD_EVIDENCE', 'EVIDENCE', id, caller.unitId, 'Unggah evidence ' + rec.file_name);
  return rec;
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

/**
 * LAZUARDI GA PROCESSFOLIO — Google Drive Folder Structure Initializer (Phase 1–4)
 * Membuat folder root LAZUARDI_GA_PROCESSFOLIO, 7 folder unit kerja,
 * 5 subfolder terstruktur (SOP, WORK_INSTRUCTIONS, FORMS, SUPPORTING_DOCUMENTS, ARCHIVED),
 * serta folder WORK_EVIDENCE/<UNIT>/ untuk bukti pekerjaan Phase 4.
 */

function initDriveFolders() {
  var ROOT_NAME = 'LAZUARDI_GA_PROCESSFOLIO';
  var UNIT_FOLDERS = [
    'SECURITY',
    'RESOURCES',
    'DRIVER_TRANSPORTATION',
    'IT',
    'KANTIN_LAZMART',
    'ANTAR_JEMPUT',
    'GENERAL_DOCUMENTS'
  ];
  var NESTED_SUBFOLDERS = [
    'SOP',
    'WORK_INSTRUCTIONS',
    'FORMS',
    'SUPPORTING_DOCUMENTS',
    'ARCHIVED'
  ];

  var iter = DriveApp.getFoldersByName(ROOT_NAME);
  var root = iter.hasNext() ? iter.next() : DriveApp.createFolder(ROOT_NAME);
  var result = { rootId: root.getId(), folders: {}, subfolders: {}, workEvidenceRootId: '', workEvidenceUnits: {} };

  UNIT_FOLDERS.forEach(function (name) {
    var subIter = root.getFoldersByName(name);
    var unitFolder = subIter.hasNext() ? subIter.next() : root.createFolder(name);
    result.folders[name] = unitFolder.getId();
    result.subfolders[name] = {};

    NESTED_SUBFOLDERS.forEach(function (nestedName) {
      var nestedIter = unitFolder.getFoldersByName(nestedName);
      var nestedFolder = nestedIter.hasNext() ? nestedIter.next() : unitFolder.createFolder(nestedName);
      result.subfolders[name][nestedName] = nestedFolder.getId();
    });
  });

  var weIter = root.getFoldersByName('WORK_EVIDENCE');
  var weRoot = weIter.hasNext() ? weIter.next() : root.createFolder('WORK_EVIDENCE');
  result.workEvidenceRootId = weRoot.getId();

  UNIT_FOLDERS.forEach(function (name) {
    var evUnitIter = weRoot.getFoldersByName(name);
    var evUnitFolder = evUnitIter.hasNext() ? evUnitIter.next() : weRoot.createFolder(name);
    result.workEvidenceUnits[name] = evUnitFolder.getId();
  });

  PropertiesService.getScriptProperties().setProperty('DRIVE_ROOT_FOLDER_ID', result.rootId);
  PropertiesService.getScriptProperties().setProperty('WORK_EVIDENCE_ROOT_ID', result.workEvidenceRootId);
  Logger.log(JSON.stringify(result));
  return result;
}

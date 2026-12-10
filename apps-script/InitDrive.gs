/**
 * LAZUARDI GA PROCESSFOLIO — Google Drive Folder Structure Initializer
 * Membuat folder root LAZUARDI_GA_PROCESSFOLIO dan 7 subfolder unit kerja.
 */

function initDriveFolders() {
  var ROOT_NAME = 'LAZUARDI_GA_PROCESSFOLIO';
  var SUBFOLDERS = [
    'SECURITY',
    'RESOURCES',
    'DRIVER_TRANSPORTATION',
    'IT',
    'KANTIN_LAZMART',
    'ANTAR_JEMPUT',
    'GENERAL_DOCUMENTS'
  ];

  var iter = DriveApp.getFoldersByName(ROOT_NAME);
  var root = iter.hasNext() ? iter.next() : DriveApp.createFolder(ROOT_NAME);
  var result = { rootId: root.getId(), folders: {} };

  SUBFOLDERS.forEach(function (name) {
    var subIter = root.getFoldersByName(name);
    var folder = subIter.hasNext() ? subIter.next() : root.createFolder(name);
    result.folders[name] = folder.getId();
  });

  PropertiesService.getScriptProperties().setProperty('DRIVE_ROOT_FOLDER_ID', result.rootId);
  Logger.log(JSON.stringify(result));
  return result;
}

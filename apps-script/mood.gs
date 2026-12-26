// Script Google Apps Script lié au Google Sheet « humeur » (voir tâche DSH45).
// À coller dans Extensions > Apps Script du Sheet, puis Déployer > Application web avec :
//   - Exécuter en tant que : moi
//   - Qui a accès : Tout le monde
// (sinon Google redirige vers une page de connexion et, en no-cors, les notes sont perdues sans signal).
// Après chaque modification du script : Déployer > Gérer les déploiements > Nouvelle version.
// Ligne d'en-tête à mettre dans le Sheet : Date | Note | Malade.
// Reçoit {date, note, malade} et ajoute une ligne. Une seule ligne par jour : si la date existe, elle est remplacée.
function dateValide(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var p = s.split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2]; // refuse 2026-13-45
}

function doPost(e) {
  var d = JSON.parse(e.postData.contents);
  var note = Number(d.note);
  if (!dateValide(d.date) || !(note % 1 === 0 && note >= 1 && note <= 5)) {
    return ContentService.createTextOutput('refusé');
  }
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var classeur = SpreadsheetApp.getActiveSpreadsheet();
    var feuille = classeur.getSheets()[0];
    var fuseau = classeur.getSpreadsheetTimeZone();
    var ligne = [d.date, note, d.malade === true ? 'oui' : 'non'];
    var dates = feuille.getRange(1, 1, Math.max(feuille.getLastRow(), 1), 1).getValues();
    for (var i = 0; i < dates.length; i++) {
      var v = dates[i][0];
      var texte = v instanceof Date ? Utilities.formatDate(v, fuseau, 'yyyy-MM-dd') : String(v);
      if (texte === d.date) {
        feuille.getRange(i + 1, 1, 1, 3).setValues([ligne]);
        return ContentService.createTextOutput('ok');
      }
    }
    feuille.appendRow(ligne);
    return ContentService.createTextOutput('ok');
  } finally {
    verrou.releaseLock();
  }
}

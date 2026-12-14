/**
 * Agabus Fotoz – online storage for bookings. Paste into Google Apps Script (see SETUP-AGABUS.md).
 */
var OWNER_EMAIL = 'Agabusfotoz@gmail.com';   // gets an email for every new booking
var PIN = '1234';                              // must match DASHBOARD_PIN in agabus-config.js
var SHEET_NAME = 'Bookings';
var HEADERS = ['id', 'submittedAt', 'updatedAt', 'status', 'name', 'phone', 'email', 'service', 'package',
               'date', 'time', 'express', 'details', 'channel', 'depositPaid', 'notes'];
var EDITABLE = ['status', 'depositPaid', 'notes'];

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS); sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sh;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function findRow_(sh, id) {
  var last = sh.getLastRow(); if (last < 2) return -1;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function doGet(e) {
  if (String((e.parameter && e.parameter.pin) || '') !== PIN) return out_({ ok: false, error: 'unauthorized' });
  var sh = sheet_(), last = sh.getLastRow(), items = [];
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, HEADERS.length).getValues().forEach(function (r) {
      var o = {}; HEADERS.forEach(function (h, i) { o[h] = r[i] === null ? '' : String(r[i]); }); items.push(o);
    });
  }
  return out_({ ok: true, items: items });
}

function doPost(e) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var d = JSON.parse(e.postData.contents), sh = sheet_();

    if (d.action === 'save') {                       // customers can save a booking (no PIN)
      var r = d.record || {};
      if (!r.id) return out_({ ok: false, error: 'missing id' });
      var now = new Date().toISOString(), row = findRow_(sh, r.id), isNew = row < 0;
      var old = isNew ? null : sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      var rec = {
        id: r.id, submittedAt: isNew ? (r.submittedAt || now) : old[1], updatedAt: now,
        status: isNew ? 'New' : old[3], name: r.name, phone: r.phone, email: r.email, service: r.service, package: r.package,
        date: r.date, time: r.time, express: r.express, details: r.details, channel: r.channel,
        depositPaid: isNew ? '' : old[14], notes: isNew ? '' : old[15]
      };
      var arr = HEADERS.map(function (h) { return rec[h] == null ? '' : String(rec[h]); });
      if (isNew) row = sh.getLastRow() + 1;
      var rg = sh.getRange(row, 1, 1, HEADERS.length); rg.setNumberFormat('@'); rg.setValues([arr]);

      if (isNew && OWNER_EMAIL) {
        try {
          MailApp.sendEmail(OWNER_EMAIL, 'New booking - ' + (r.name || r.id) + (/^yes/i.test(r.express || '') ? ' (EXPRESS)' : ''),
            'You have a new booking request.\n\n' +
            'Ref: ' + r.id + '\nName: ' + (r.name || '-') + '\nPhone: ' + (r.phone || '-') + '\nEmail: ' + (r.email || '-') + '\n' +
            'Service: ' + (r.service || '-') + '\nPackage: ' + (r.package || '-') + '\n' +
            'Date: ' + (r.date || '-') + '  Time: ' + (r.time || '-') + '\nDelivery: ' + (r.express || 'Standard') + '\n' +
            'Details: ' + (r.details || '-') + '\n\nOpen your bookings dashboard to reply and confirm.');
        } catch (m) { /* never block the save */ }
      }
      return out_({ ok: true });
    }

    if (String(d.pin || '') !== PIN) return out_({ ok: false, error: 'unauthorized' });   // everything below needs the PIN
    var target = findRow_(sh, d.id);
    if (target < 0) return out_({ ok: false, error: 'not found' });

    if (d.action === 'update') {
      var patch = d.patch || {};
      sh.getRange(target, 3).setNumberFormat('@').setValue(new Date().toISOString());
      EDITABLE.forEach(function (k) {
        if (patch[k] === undefined) return;
        sh.getRange(target, HEADERS.indexOf(k) + 1).setNumberFormat('@').setValue(String(patch[k]));
      });
      return out_({ ok: true });
    }
    if (d.action === 'delete') { sh.deleteRow(target); return out_({ ok: true }); }
    return out_({ ok: false, error: 'unknown action' });
  } catch (err) { return out_({ ok: false, error: String(err) }); }
  finally { lock.releaseLock(); }
}

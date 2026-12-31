// Apps Script file for Design Vault. Kept as text; "__KEY__" is filled in per hook.
export const APPS_SCRIPT = String.raw`/**
 * OrvexaPath → Design Vault: keeps the development milestones of Maisarah's projects
 * up to date in your plans, straight in your records sheet.
 *
 * Add this as a NEW file ("orvexa") in the Design Vault Apps Script project. It only adds
 * doPost, so your doGet (the app) keeps working. If you already have a doPost, call
 * orvexaHandle_(e) from it instead of adding a second doPost.
 * Then: Deploy > Manage deployments > Edit > Version: New version > Deploy (same URL).
 *
 * What it does, and doesn't do:
 * - Finds your records sheet by itself (A1 "ID", B1 "Record JSON").
 * - Adds Maisarah's new milestones to the matching plan (by version, or the plan she
 *   picked), or makes a new plan for the version if there is none.
 * - Updates YOUR existing milestones only when she linked one (status, dates, completedAt).
 * - Never deletes or renames your milestones. Hers are marked with ids starting "orvexa-".
 * - Skips a record YOU saved in the last 10 seconds, so it won't clash with an edit you
 *   just made; her next update brings it in.
 */
var ORVEXA_SECRET = "__KEY__";
var ORVEXA_TZ = "Asia/Kuala_Lumpur";
var ORVEXA_SHEET_NAME = ""; // leave empty to find it by its header

function doPost(e) {
  return orvexaHandle_(e);
}

function orvexaHandle_(e) {
  if (!e || !e.parameter || e.parameter.key !== ORVEXA_SECRET) return orvexaOut_({ ok: false, error: "wrong key" });
  var body;
  try {
    body = JSON.parse((e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return orvexaOut_({ ok: false, error: "not JSON" });
  }
  var sh = orvexaSheet_();
  if (!sh) return orvexaOut_({ ok: false, error: "records sheet not found (A1 ID, B1 Record JSON)" });
  if (body.action === "plans") return orvexaOut_(orvexaPlans_(sh, body.theirProject || ""));
  if (!body.theirProject || !Array.isArray(body.milestones)) return orvexaOut_({ ok: false, error: "missing theirProject or milestones" });
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return orvexaOut_(orvexaSync_(sh, body));
  } finally {
    lock.releaseLock();
  }
}

function orvexaSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ORVEXA_SHEET_NAME) return ss.getSheetByName(ORVEXA_SHEET_NAME);
  var all = ss.getSheets();
  for (var i = 0; i < all.length; i++) {
    var h = all[i].getRange(1, 1, 1, 2).getValues()[0];
    if (String(h[0]).trim() === "ID" && String(h[1]).trim() === "Record JSON") {
      var v = all[i].getLastRow() > 1 ? String(all[i].getRange(2, 2).getValue()) : "";
      if (!v || v.indexOf('"milestones"') >= 0) return all[i];
    }
  }
  return null;
}

function orvexaRead_(sh) {
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var vals = sh.getRange(2, 1, n, 2).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    try {
      var rec = JSON.parse(vals[i][1]);
      if (rec && Array.isArray(rec.milestones)) out.push({ row: i + 2, rec: rec });
    } catch (err) {}
  }
  return out;
}

function orvexaSame_(a, b) {
  return String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
}

function orvexaVer_(v) {
  var m = String(v || "").match(/\d+(\.\d+)+/);
  return m ? m[0] : String(v || "").trim();
}

function orvexaPlans_(sh, project) {
  var recs = orvexaRead_(sh);
  var projects = [];
  var plans = [];
  recs.forEach(function (r) {
    if (r.rec.archived) return;
    if (projects.indexOf(r.rec.project) < 0) projects.push(r.rec.project);
    if (!orvexaSame_(r.rec.project, project)) return;
    plans.push({
      id: r.rec.id,
      name: r.rec.name || "",
      version: r.rec.version || "",
      milestones: r.rec.milestones.map(function (m) {
        return { id: m.id, name: m.name, category: m.category, status: m.status, mine: String(m.id).indexOf("orvexa-") === 0 };
      }),
    });
  });
  return { ok: true, data: { plans: plans, projects: projects } };
}

function orvexaNow_() {
  return Utilities.formatDate(new Date(), ORVEXA_TZ, "yyyy-MM-dd HH:mm:ss");
}

function orvexaSync_(sh, body) {
  var recs = orvexaRead_(sh).filter(function (r) {
    return !r.rec.archived && orvexaSame_(r.rec.project, body.theirProject);
  });
  var now = new Date().getTime();
  var touched = {};
  var added = 0, updated = 0, skipped = 0, created = 0;
  var sentIds = {};
  body.milestones.forEach(function (m) { sentIds["orvexa-" + m.id] = true; });

  // revs this script wrote last time: a record still on one of them was last saved by us
  var props = PropertiesService.getScriptProperties();
  var ours = JSON.parse(props.getProperty("orvexaRevs") || "{}");
  function busy(r) {
    if (touched[r.rec.id] || ours[r.rec.id] === r.rec.rev) return false;
    var t = r.rec.updated ? new Date(String(r.rec.updated).replace(" ", "T") + "+08:00").getTime() : 0;
    return now - t < 10000;
  }
  function planFor(m) {
    if (m.planId) {
      for (var i = 0; i < recs.length; i++) if (recs[i].rec.id === m.planId) return recs[i];
    }
    if (m.version) {
      for (var j = 0; j < recs.length; j++) if (orvexaVer_(recs[j].rec.version) === orvexaVer_(m.version)) return recs[j];
    }
    // no plan for this version yet: make one, copying company/group from the latest plan
    var last = recs.slice().sort(function (a, b) { return String(b.rec.created).localeCompare(String(a.rec.created)); })[0];
    var label = m.version ? "Version " + m.version : body.project;
    var rec = {
      id: Utilities.getUuid(), milestones: [], archived: false, created: orvexaNow_(),
      group: last ? last.rec.group : "", company: last ? last.rec.company : "",
      project: last ? last.rec.project : body.theirProject, name: label, version: m.version ? "Version " + m.version : "",
      description: "From OrvexaPath", start: m.start || "", end: m.due || "", rev: Utilities.getUuid(), updated: orvexaNow_(),
    };
    var r = { row: 0, rec: rec };
    recs.push(r);
    touched[rec.id] = true;
    created++;
    return r;
  }
  function apply(target, m) {
    target.status = m.status;
    if (m.start) target.start = m.start;
    if (m.due) target.end = m.due;
    target.completedAt = m.status === "Completed" ? (target.completedAt || m.completedAt || orvexaNow_()) : "";
  }

  body.milestones.forEach(function (m) {
    // 1. linked to one of yours: update it where it is
    if (m.linkTo) {
      for (var i = 0; i < recs.length; i++) {
        var list = recs[i].rec.milestones;
        for (var k = 0; k < list.length; k++) {
          if (list[k].id === m.linkTo) {
            if (busy(recs[i])) { skipped++; return; }
            apply(list[k], m);
            touched[recs[i].rec.id] = true;
            updated++;
            return;
          }
        }
      }
      return; // their milestone is gone: leave it
    }
    // 2. one of hers: update it, or add it to the right plan
    var id = "orvexa-" + m.id;
    for (var a = 0; a < recs.length; a++) {
      var ms = recs[a].rec.milestones;
      for (var b = 0; b < ms.length; b++) {
        if (ms[b].id === id) {
          if (busy(recs[a])) { skipped++; return; }
          ms[b].name = m.title;
          ms[b].category = m.category;
          ms[b].description = m.notes || "";
          apply(ms[b], m);
          touched[recs[a].rec.id] = true;
          updated++;
          return;
        }
      }
    }
    var plan = planFor(m);
    if (busy(plan)) { skipped++; return; }
    var nm = { id: id, name: m.title, category: m.category, start: m.start || "", end: m.due || "", status: m.status,
      description: m.notes || "", pics: [], resources: [], remarks: "From OrvexaPath", completedAt: "" };
    apply(nm, m);
    plan.rec.milestones.push(nm);
    touched[plan.rec.id] = true;
    added++;
  });

  // 3. hers that she deleted: take them out (yours are never removed)
  var removed = 0;
  recs.forEach(function (r) {
    var before = r.rec.milestones.length;
    r.rec.milestones = r.rec.milestones.filter(function (x) {
      return String(x.id).indexOf("orvexa-") !== 0 || sentIds[x.id];
    });
    if (r.rec.milestones.length !== before) {
      removed += before - r.rec.milestones.length;
      touched[r.rec.id] = true;
    }
  });

  // write back only the records that changed
  recs.forEach(function (r) {
    if (!touched[r.rec.id]) return;
    r.rec.milestones.sort(function (x, y) { return String(x.start || "").localeCompare(String(y.start || "")); });
    r.rec.rev = Utilities.getUuid();
    r.rec.updated = orvexaNow_();
    if (r.row) sh.getRange(r.row, 2).setValue(JSON.stringify(r.rec));
    else sh.appendRow([r.rec.id, JSON.stringify(r.rec)]);
    ours[r.rec.id] = r.rec.rev;
  });
  props.setProperty("orvexaRevs", JSON.stringify(ours));
  return { ok: true, milestones: body.milestones.length, added: added, updated: updated, removed: removed, newPlans: created, skipped: skipped };
}

function orvexaOut_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
`;

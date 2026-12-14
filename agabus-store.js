/* Shared storage layer: used by the booking form (capture) and the dashboard. */
window.AG = (function () {
  "use strict";
  var KEY = "agabus-bookings-v1";
  var cfg = window.AG_CONFIG || {};

  function listLocal() { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { return []; } }
  function writeLocal(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch (e) { return false; } }
  function cloudEnabled() { return !!(cfg.CLOUD_URL && cfg.CLOUD_URL.trim()); }

  function post(payload) {
    if (!cloudEnabled()) return Promise.resolve(false);
    return fetch(cfg.CLOUD_URL, {
      method: "POST", mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    }).then(function () { return true; }, function () { return false; });
  }

  function save(rec) {
    var list = listLocal();
    var i = list.findIndex(function (x) { return x.id === rec.id; });
    if (i >= 0) {
      rec.submittedAt = list[i].submittedAt;
      rec.status = list[i].status || "New";
      rec.depositPaid = list[i].depositPaid || "";
      rec.notes = list[i].notes || "";
      list[i] = rec;
    } else { list.unshift(rec); }
    var ok = writeLocal(list);
    return post({ action: "save", record: rec }).then(function (c) { return { local: ok, cloud: c, isNew: i < 0 }; });
  }

  function update(id, patch, pin) {
    var list = listLocal();
    list.forEach(function (x) { if (x.id === id) { Object.assign(x, patch); x.updatedAt = new Date().toISOString(); } });
    writeLocal(list);
    return post({ action: "update", id: id, patch: patch, pin: pin || "" });
  }
  function remove(id, pin) {
    writeLocal(listLocal().filter(function (x) { return x.id !== id; }));
    return post({ action: "delete", id: id, pin: pin || "" });
  }
  function fetchCloud(pin) {
    if (!cloudEnabled()) return Promise.resolve([]);
    var url = cfg.CLOUD_URL + (cfg.CLOUD_URL.indexOf("?") >= 0 ? "&" : "?") + "pin=" + encodeURIComponent(pin || "") + "&t=" + Date.now();
    return fetch(url).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) throw new Error(j.error || "failed");
      return j.items || [];
    });
  }
  return { config: cfg, cloudEnabled: cloudEnabled, listLocal: listLocal, save: save, update: update, remove: remove, fetchCloud: fetchCloud };
})();

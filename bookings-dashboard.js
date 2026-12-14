(function () {
  "use strict";
  var cfg = window.AG_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  var STATUSES = ["New", "Contacted", "Deposit paid", "Confirmed", "Completed", "Cancelled"];
  var items = [], pin = "", timer, toastTimer;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(m, err) { var t = $("toast"); t.textContent = m; t.classList.toggle("error", !!err); t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3000); }
  function cls(s) { return "b-" + String(s || "New").replace(/\s+/g, "-"); }
  function fmtStamp(iso) { var d = new Date(iso); return isNaN(d) ? "-" : d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); }
  function parseDate(v) { if (!v) return null; var d = new Date(String(v).slice(0, 10) + "T00:00:00"); return isNaN(d) ? null : d; }
  function fmtDay(v) { var d = parseDate(v); return d ? d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : (v || "Not set"); }
  function fmtTime(t) {
    if (!t) return ""; var m = String(t).match(/^(\d{1,2}):(\d{2})/); if (!m) return t;
    var h = +m[1], ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; return h + ":" + m[2] + " " + ap;
  }
  function waNumber(n) { var d = String(n || "").replace(/\D/g, ""); if (!d) return ""; if (d.indexOf("233") === 0) return d; if (d.charAt(0) === "0") return "233" + d.slice(1); return d; }
  function isExpress(x) { return /^yes/i.test(x.express || ""); }
  function startToday() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }

  /* ---------- login ---------- */
  function showApp() {
    $("gate").hidden = true; $("app").hidden = false;
    $("modeLine").textContent = AG.cloudEnabled()
      ? "Live from your online sheet · updates every 20 seconds"
      : "Showing bookings saved on this device only. Connect Google Sheets so bookings from customers' phones appear here (see SETUP-AGABUS.md).";
    load(); clearInterval(timer); timer = setInterval(load, 20000);
  }
  function tryLogin(p, silent) {
    $("gateErr").textContent = "";
    if (AG.cloudEnabled()) {
      return AG.fetchCloud(p).then(function () { pin = p; sessionStorage.setItem("ag-pin", p); showApp(); })
        .catch(function (e) { if (!silent) $("gateErr").textContent = e && e.message === "unauthorized" ? "Wrong PIN." : "Could not reach the online sheet."; });
    }
    if (p === String(cfg.DASHBOARD_PIN)) { pin = p; sessionStorage.setItem("ag-pin", p); showApp(); }
    else if (!silent) $("gateErr").textContent = "Wrong PIN.";
    return Promise.resolve();
  }
  $("gateForm").addEventListener("submit", function (e) { e.preventDefault(); tryLogin($("pinInput").value.trim()); });
  $("lockBtn").addEventListener("click", function () {
    sessionStorage.removeItem("ag-pin"); clearInterval(timer); pin = ""; $("app").hidden = true; $("gate").hidden = false; $("pinInput").value = ""; $("pinInput").focus();
  });
  var saved = sessionStorage.getItem("ag-pin"); if (saved) tryLogin(saved, true);

  /* ---------- data ---------- */
  function merge(local, cloud) {
    var map = {};
    cloud.forEach(function (c) { map[c.id] = c; });
    local.forEach(function (l) {
      var c = map[l.id];
      if (!c) { map[l.id] = l; return; }
      map[l.id] = Object.assign({}, c, (l.updatedAt || l.submittedAt || "") > (c.updatedAt || c.submittedAt || "") ? l : c);
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return (b.submittedAt || "") > (a.submittedAt || "") ? 1 : -1; });
  }
  function load() {
    var local = AG.listLocal();
    if (!AG.cloudEnabled()) { items = merge(local, []); render(); return; }
    AG.fetchCloud(pin).then(function (cloud) { items = merge(local, cloud); render(); })
      .catch(function () { items = merge(local, []); render(); toast("Couldn't reach the online sheet – showing saved copy.", true); });
  }
  $("refreshBtn").addEventListener("click", function () { load(); toast("Refreshed."); });
  window.addEventListener("storage", function (e) { if (e.key === "agabus-bookings-v1" && pin) load(); });

  /* ---------- helpers for render ---------- */
  function counts(list, get) {
    var m = {}; list.forEach(function (x) { var k = get(x); if (k) m[k] = (m[k] || 0) + 1; });
    return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  }
  function bars(el, data) {
    if (!data.length) { el.innerHTML = '<p class="muted">No data yet.</p>'; return; }
    var max = data[0][1];
    el.innerHTML = data.map(function (d) { return '<div class="bar-row"><span>' + esc(d[0]) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + Math.max(4, d[1] / max * 100) + '%"></div></div><em>' + d[1] + "</em></div>"; }).join("");
  }
  function clashSet(list) {
    var m = {};
    list.forEach(function (x) { if (x.status === "Cancelled" || !x.date || !x.time) return; var k = x.date + "|" + x.time; (m[k] = m[k] || []).push(x.id); });
    var s = {}; Object.keys(m).forEach(function (k) { if (m[k].length > 1) m[k].forEach(function (id) { s[id] = true; }); });
    return s;
  }
  function fill(sel, values) { var cur = sel.value; sel.innerHTML = sel.options[0].outerHTML + values.map(function (v) { return "<option>" + esc(v) + "</option>"; }).join(""); sel.value = cur; }
  (function () { fill($("statusFilter"), STATUSES); })();

  function filtered() {
    var q = $("search").value.trim().toLowerCase(), st = $("statusFilter").value, sv = $("serviceFilter").value, up = $("upcomingOnly").checked, t0 = startToday();
    return items.filter(function (x) {
      if (st && (x.status || "New") !== st) return false;
      if (sv && x.service !== sv) return false;
      if (up) { var d = parseDate(x.date); if (!d || d < t0 || x.status === "Cancelled" || x.status === "Completed") return false; }
      if (!q) return true;
      return [x.name, x.phone, x.id, x.email, x.service].join(" ").toLowerCase().indexOf(q) >= 0;
    });
  }

  function render() {
    var t0 = startToday(), weekEnd = new Date(t0.getTime() + 7 * 86400000);
    var fresh = 0, upcoming = 0, thisWeek = 0, deposits = 0;
    items.forEach(function (x) {
      var st = x.status || "New", d = parseDate(x.date), active = st !== "Cancelled" && st !== "Completed";
      if (st === "New") fresh++;
      if (active && d && d >= t0) { upcoming++; if (d < weekEnd) thisWeek++; }
      if (+x.depositPaid > 0) deposits += +x.depositPaid;
    });
    $("stats").innerHTML =
      '<div class="stat"><b>' + items.length + "</b><span>Total bookings</span></div>" +
      '<div class="stat warn"><b>' + fresh + "</b><span>New · need a reply</span></div>" +
      '<div class="stat info"><b>' + upcoming + "</b><span>Upcoming shoots · " + thisWeek + " in next 7 days</span></div>" +
      '<div class="stat ok"><b>GH₵ ' + deposits.toLocaleString("en-GB") + "</b><span>Deposits recorded</span></div>";

    var ups = items.filter(function (x) { var d = parseDate(x.date); return d && d >= t0 && x.status !== "Cancelled" && x.status !== "Completed"; })
      .sort(function (a, b) { return (a.date + (a.time || "")) > (b.date + (b.time || "")) ? 1 : -1; }).slice(0, 6);
    $("upcoming").innerHTML = ups.length ? ups.map(function (x) {
      var d = parseDate(x.date);
      return '<div class="up" data-id="' + esc(x.id) + '"><div class="datebox"><b>' + d.getDate() + "</b><span>" + d.toLocaleDateString("en-GB", { month: "short" }) + "</span></div>" +
        '<div><div class="who">' + esc(x.name || "-") + (isExpress(x) ? ' <span class="exp">· Express</span>' : "") + "</div><small>" + esc(x.service || "-") + (x.time ? " · " + esc(fmtTime(x.time)) : "") + " · " + esc(x.status || "New") + "</small></div></div>";
    }).join("") : '<p class="muted">No upcoming shoots yet.</p>';

    bars($("chartService"), counts(items, function (x) { return x.service; }));
    bars($("chartStatus"), counts(items, function (x) { return x.status || "New"; }));
    fill($("serviceFilter"), counts(items, function (x) { return x.service; }).map(function (d) { return d[0]; }));

    var clashes = clashSet(items), rows = filtered();
    $("empty").hidden = rows.length > 0;
    $("empty").textContent = items.length ? "No bookings match your search." : "No bookings yet. They will appear here as soon as a customer presses Send on the booking form.";
    $("rows").innerHTML = rows.map(function (x) {
      var st = x.status || "New";
      return '<tr data-id="' + esc(x.id) + '"><td class="ref">' + esc(x.id) + "</td>" +
        "<td>" + esc(x.name || "-") + "<small>" + esc(x.email || "") + "</small></td>" +
        "<td>" + esc(x.phone || "-") + "</td>" +
        "<td>" + esc(x.service || "-") + "<small>" + esc(x.package || "") + "</small></td>" +
        "<td>" + esc(fmtDay(x.date)) + (clashes[x.id] ? '<span class="clash">CLASH</span>' : "") + "<small>" + esc(fmtTime(x.time)) + "</small></td>" +
        "<td>" + (isExpress(x) ? '<span class="exp">Express</span>' : "–") + "</td>" +
        '<td><span class="badge ' + cls(st) + '">' + esc(st) + "</span></td>" +
        "<td>" + esc(fmtStamp(x.submittedAt)) + "<small>" + esc(x.channel || "") + "</small></td></tr>";
    }).join("");
  }
  ["search", "statusFilter", "serviceFilter", "upcomingOnly"].forEach(function (id) { $(id).addEventListener("input", render); });

  /* ---------- details ---------- */
  var dlg = $("detail");
  function open(e) { var el = e.target.closest("[data-id]"); if (el) openDetail(el.getAttribute("data-id")); }
  $("rows").addEventListener("click", open);
  $("upcoming").addEventListener("click", open);
  dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });

  function openDetail(id) {
    var x = items.filter(function (i) { return i.id === id; })[0]; if (!x) return;
    var st = x.status || "New", wa = waNumber(x.phone);
    var msg = "Hello " + (x.name || "") + ", thank you for booking with " + (cfg.BUSINESS_NAME || "us") + "! We received your request for " + (x.service || "a session") + (x.date ? " on " + fmtDay(x.date) : "") + (x.time ? " at " + fmtTime(x.time) : "") + ". ";
    $("dlgBody").innerHTML =
      "<h3>" + esc(x.name || "-") + '</h3><div class="fno">Ref ' + esc(x.id) + " · booked " + esc(fmtStamp(x.submittedAt)) + (x.channel ? " via " + esc(x.channel) : "") + "</div>" +
      '<span class="badge ' + cls(st) + '">' + esc(st) + "</span>" +
      "<h4>Booking</h4><dl class=\"kv\">" +
      "<dt>Service</dt><dd>" + esc(x.service || "-") + "</dd><dt>Package</dt><dd>" + esc(x.package || "-") + "</dd>" +
      "<dt>Date</dt><dd>" + esc(fmtDay(x.date)) + "</dd><dt>Time</dt><dd>" + esc(fmtTime(x.time) || "-") + "</dd>" +
      "<dt>Delivery</dt><dd>" + (isExpress(x) ? '<span class="exp">' + esc(x.express) + "</span>" : "Standard") + "</dd>" +
      "<dt>Extra details</dt><dd>" + esc(x.details || "-") + "</dd></dl>" +
      "<h4>Client</h4><dl class=\"kv\"><dt>Phone</dt><dd>" + esc(x.phone || "-") + "</dd><dt>Email</dt><dd>" + esc(x.email || "-") + "</dd></dl>" +
      '<h4>Manage</h4><div class="edit">' +
      '<label>Status<select id="eStatus">' + STATUSES.map(function (s) { return "<option" + (s === st ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></label>" +
      '<label>Deposit received (GH₵)<input id="eDep" type="number" min="0" step="1" value="' + esc(x.depositPaid || "") + '" placeholder="0"></label>' +
      '<label>Private notes<textarea id="eNotes" rows="3" placeholder="Only you can see this">' + esc(x.notes || "") + "</textarea></label></div>" +
      '<div class="dlg-actions"><button class="btn primary" id="dSave" type="button">Save changes</button>' +
      (wa ? '<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/' + wa + "?text=" + encodeURIComponent(msg) + '">WhatsApp client</a>' : "") +
      (x.phone ? '<a class="btn ghost" href="tel:' + esc(String(x.phone).replace(/[^\d+]/g, "")) + '">Call</a>' : "") +
      '<span class="spacer"></span><button class="btn danger" id="dDel" type="button">Delete</button><button class="btn ghost" id="dClose" type="button">Close</button></div>';
    dlg.showModal();
    $("dClose").onclick = function () { dlg.close(); };
    $("dSave").onclick = function () {
      var patch = { status: $("eStatus").value, depositPaid: $("eDep").value, notes: $("eNotes").value.trim() };
      AG.update(id, patch, pin); Object.assign(x, patch, { updatedAt: new Date().toISOString() });
      dlg.close(); render(); toast("Saved.");
    };
    $("dDel").onclick = function () {
      if (!confirm("Delete the booking of " + (x.name || id) + "? This cannot be undone.")) return;
      AG.remove(id, pin); items = items.filter(function (i) { return i.id !== id; }); dlg.close(); render(); toast("Deleted.");
    };
  }

  /* ---------- export / print ---------- */
  $("printBtn").addEventListener("click", function () { window.print(); });
  $("csvBtn").addEventListener("click", function () {
    var cols = [["id", "Ref"], ["submittedAt", "Booked"], ["status", "Status"], ["name", "Name"], ["phone", "Phone"], ["email", "Email"], ["service", "Service"], ["package", "Package"], ["date", "Date"], ["time", "Time"], ["express", "Express"], ["details", "Details"], ["channel", "Channel"], ["depositPaid", "Deposit GHS"], ["notes", "Notes"]];
    var q = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
    var lines = [cols.map(function (c) { return q(c[1]); }).join(",")];
    filtered().forEach(function (x) { lines.push(cols.map(function (c) { return q(c[0] === "status" ? x.status || "New" : x[c[0]]); }).join(",")); });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = "bookings.csv"; document.body.appendChild(a); a.click(); a.remove();
  });
})();

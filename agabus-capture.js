/* Add to the booking page (index.html), after agabus-config.js and agabus-store.js.
   It records a booking when the customer presses "Send via WhatsApp" / "Send via Email".
   It runs first and never blocks or changes what your existing buttons do. */
(function () {
  "use strict";
  if (!window.AG) return;

  function text(el) { return (el && (el.textContent || el.value) || "").replace(/\s+/g, " ").trim(); }

  function labelFor(el) {
    var t = "";
    if (el.id) { var l = document.querySelector('label[for="' + el.id.replace(/"/g, '\\"') + '"]'); if (l) t += " " + text(l); }
    var p = el.closest("label"); if (p) t += " " + text(p);
    var prev = el.previousElementSibling; if (prev && /^(LABEL|SPAN|P|DIV)$/.test(prev.tagName)) t += " " + text(prev);
    var grp = el.closest(".field, .form-group, .form-field, .input-group, fieldset, div");
    if (grp) { var lab = grp.querySelector("label, legend"); if (lab && !grp.contains(lab.querySelector && lab.querySelector("input,select,textarea"))) t += " " + text(lab); }
    return t.toLowerCase();
  }

  function collect(root) {
    var r = { name: "", phone: "", email: "", service: "", package: "", date: "", time: "", express: "", details: "" };
    var firstText = null;
    root.querySelectorAll("input, select, textarea").forEach(function (el) {
      var type = (el.type || "").toLowerCase();
      if (/^(hidden|button|submit|reset|file|password|checkbox)$/.test(type)) return;
      var hint = (labelFor(el) + " " + (el.name || "") + " " + (el.id || "") + " " + (el.placeholder || "")).toLowerCase();

      if (type === "radio") {
        if (!el.checked) return;
        var lbl = text(el.closest("label")) || labelFor(el) || el.value;
        if (/express|urgent|rush|1.?3 days|within|timing|deliver/.test(hint + " " + lbl.toLowerCase())) r.express = /yes|within|1.?3/i.test(lbl) ? lbl : "No";
        return;
      }
      var val = el.tagName === "SELECT" ? (el.selectedIndex > 0 || el.value ? text(el.options[el.selectedIndex]) : "") : (el.value || "").trim();
      if (el.tagName === "SELECT" && /^(select|choose|-+)/i.test(val)) val = "";
      if (!val) return;

      if (type === "email" || /e-?mail/.test(hint)) r.email = val;
      else if (type === "tel" || /phone|whatsapp|mobile|contact no/.test(hint)) r.phone = val;
      else if (type === "date" || /\bdate\b/.test(hint)) r.date = val;
      else if (type === "time" || /\btime\b/.test(hint)) r.time = val;
      else if (/package/.test(hint)) r.package = val;
      else if (/service|session type|shoot type/.test(hint)) r.service = val;
      else if (el.tagName === "TEXTAREA" || /detail|note|message|comment|extra|request/.test(hint)) r.details = val;
      else if (/name/.test(hint)) r.name = val;
      else if (el.tagName === "INPUT" && !firstText) firstText = val;
    });
    if (!r.name && firstText) r.name = firstText;
    return r;
  }

  function newId() {
    var d = new Date(), pad = function (n) { return (n < 10 ? "0" : "") + n; };
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = "", b = new Uint8Array(4);
    (window.crypto || window.msCrypto).getRandomValues(b);
    for (var i = 0; i < 4; i++) s += chars[b[i] % chars.length];
    return "AG-" + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + s;
  }

  function record(root, channel) {
    var c = collect(root);
    if (!c.name && !c.phone) return;               // nothing usable – ignore
    var sig = [c.name, c.phone, c.date, c.time, c.service].join("|").toLowerCase();
    var id, last;
    try { last = JSON.parse(sessionStorage.getItem("ag-last") || "null"); } catch (e) {}
    id = last && last.sig === sig ? last.id : newId();   // pressing both buttons = one booking
    try { sessionStorage.setItem("ag-last", JSON.stringify({ sig: sig, id: id })); } catch (e) {}
    c.id = id; c.channel = channel; c.status = "New"; c.depositPaid = ""; c.notes = "";
    c.submittedAt = new Date().toISOString();
    AG.save(c);
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("button, a, input[type=button], input[type=submit]");
    if (!b) return;
    var t = text(b).toLowerCase();
    var m = t.match(/send via (whatsapp|email)/);
    if (!m) return;
    var root = b.closest("form") || document.getElementById("booking") || document.body;
    try { record(root, m[1] === "whatsapp" ? "WhatsApp" : "Email"); } catch (err) { console.warn("Booking capture:", err); }
  }, true);

  document.addEventListener("submit", function (e) {
    try { record(e.target, "Form"); } catch (err) { console.warn("Booking capture:", err); }
  }, true);
})();

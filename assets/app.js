/* DOM wiring only. The arithmetic and the checks are in label.js; the label arrangement is
   in layout.js and nowhere else — this file just paints the blocks that file returns. */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var set = null;              // the loaded wording set, or null
  var setErrors = [];
  var badSelects = [];         // <select> values this page does not recognise

  /* A <select> value is form input: never trusted, always mapped through an allow-list.
     An unrecognised value falls back to the safe default AND is reported in the checks. */
  function pick(map, node, dflt, label) {
    var raw = node ? node.value : "";
    if (Object.prototype.hasOwnProperty.call(map, raw)) return map[raw];
    badSelects.push(label + ' received an unrecognised value "' + raw + '" — using the default.');
    return dflt;
  }
  var DP = { "2": 2, "1": 1, "0": 0 };
  var ORDER = { desc: true, entry: false };
  var PCTPOS = { before: true, after: false };
  var ONOFF = { on: true, off: false };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* ---------------- fibre rows (DOM is the store, so typing never loses focus) ---------------- */

  function addRow(name, pct) {
    var row = document.createElement("div");
    row.className = "fibre-row";
    row.innerHTML =
      '<input type="text" class="f-name" list="fibrenames" autocomplete="off" placeholder="fibre name from the loaded set">' +
      '<div class="inp has-suf"><input type="text" class="f-pct" inputmode="decimal" autocomplete="off" placeholder="0.00"><span class="suf">%</span></div>' +
      '<button type="button" class="x" aria-label="Remove this fibre">×</button>';
    row.querySelector(".f-name").value = name || "";
    row.querySelector(".f-pct").value = pct || "";
    row.querySelector(".x").addEventListener("click", function () {
      row.remove();
      if (!$("fibres").querySelector(".fibre-row")) addRow("", "");
      render();
    });
    $("fibres").appendChild(row);
  }

  function readParts() {
    var rows = $("fibres").querySelectorAll(".fibre-row");
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      out.push({ name: rows[i].querySelector(".f-name").value, pctInput: rows[i].querySelector(".f-pct").value });
    }
    return out;
  }

  /* ---------------- the wording set ---------------- */

  function renderSetInfo() {
    var box = $("setinfo");
    var errHtml = setErrors.length
      ? '<div class="seterr"><strong>This file cannot be used:</strong><ul>' +
        setErrors.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul></div>"
      : "";
    if (!set) {
      box.className = "setinfo none";
      box.innerHTML = "<strong>No wording set loaded.</strong> This tool ships no fibre names and no care phrases — load the wording for the destination market." + errHtml;
    } else {
      box.className = "setinfo";
      box.innerHTML =
        "<dl>" +
        "<dt>Market</dt><dd>" + esc(set.market) + "</dd>" +
        "<dt>Instrument</dt><dd>" + esc(set.instrument) + "</dd>" +
        "<dt>Source</dt><dd>" + esc(set.sourceTitle) + (set.sourceUrl ? " — " + esc(set.sourceUrl) : "") + "</dd>" +
        "<dt>Version</dt><dd>" + esc(set.sourceVersion) + "</dd>" +
        "<dt>Retrieved</dt><dd>" + esc(set.retrieved) + "</dd>" +
        "<dt>Contains</dt><dd>" + set.fibreNames.length + " fibre name(s), " + set.carePhrases.length + " care phrase(s)</dd>" +
        (set.notes ? "<dt>Notes</dt><dd>" + esc(set.notes) + "</dd>" : "") +
        "</dl>" + errHtml;
    }
    $("verified-label").textContent = set
      ? "I have checked every fibre name and care phrase in this set against the current text of " + set.instrument + "."
      : "I have checked every fibre name and care phrase in this set against the current text of the instrument it names.";

    var dl = $("fibrenames-holder");
    dl.innerHTML = '<datalist id="fibrenames">' +
      (set ? set.fibreNames.map(function (f) { return '<option value="' + esc(f.name) + '"></option>'; }).join("") : "") +
      "</datalist>";
  }

  function renderCare() {
    var host = $("care");
    if (!set || !set.carePhrases.length) {
      host.innerHTML = '<div class="emptylist">' +
        (set ? "This wording set contains no care phrases, so the label will carry no care wording."
             : "Load a wording set to pick care instructions.") + "</div>";
      return;
    }
    var groups = {}, order = [];
    set.carePhrases.forEach(function (p) {
      if (!groups[p.category]) { groups[p.category] = []; order.push(p.category); }
      groups[p.category].push(p);
    });
    host.innerHTML = order.map(function (cat) {
      return '<div class="care-group"><h4>' + esc(cat) + "</h4>" + groups[cat].map(function (p) {
        return '<div class="care-item">' +
          '<label><input type="checkbox" class="c-pick" value="' + esc(p.id) + '">' +
          "<span>" + esc(p.text) + '<span class="cite">source: ' + esc(p.cite || LBL.setStamp(set)) + "</span></span></label>" +
          '<div class="symref"><label for="sym-' + esc(p.id) + '">Your own licensed symbol artwork reference (optional — no symbol is drawn by this tool)</label>' +
          '<input type="text" id="sym-' + esc(p.id) + '" class="c-sym" data-for="' + esc(p.id) + '" autocomplete="off" placeholder="e.g. BUYER-SYM-WASH30.ai"></div>' +
          "</div>";
      }).join("") + "</div>";
    }).join("");
    host.querySelectorAll(".c-pick, .c-sym").forEach(function (n) { n.addEventListener("input", render); });
  }

  function loadSetText(text, label) {
    var r = LBL.parseWordingSet(text);
    setErrors = r.errors;
    set = r.ok ? r.set : null;
    if (!r.ok && r.set) setErrors = setErrors.concat(["Read from: " + label]);
    $("verified").checked = false;        // a file can never assert its own verification
    renderSetInfo();
    renderCare();
    render();
  }

  /* ---------------- model, checks, label ---------------- */

  function readModel() {
    badSelects = [];
    var syms = {};
    document.querySelectorAll(".c-sym").forEach(function (n) { syms[n.getAttribute("data-for")] = n.value; });
    var careIds = [];
    document.querySelectorAll(".c-pick").forEach(function (n) { if (n.checked) careIds.push(n.value); });
    var tolPts = LBL.parsePct($("tol").value);     // same two-decimal discipline as a share
    return {
      parts: readParts(),
      displayDp: pick(DP, $("dp"), 2, "Decimals printed"),
      sortDescending: pick(ORDER, $("order"), true, "Order on the label"),
      pctFirst: pick(PCTPOS, $("pctpos"), true, "Percentage position"),
      toleranceHundredths: tolPts == null ? 0 : tolPts,
      toleranceBasis: $("tolbasis").value,
      careIds: careIds,
      symbolRefs: syms,
      wordingVerified: $("verified").checked,
      brand: $("brand").value,
      style: $("style").value,
      sizeDesignation: $("size").value,
      origin: $("origin").value,
      extraLines: $("extra").value,
      widthMm: Number($("w").value),
      heightMm: Number($("h").value)
    };
  }

  function renderChecks(result, model) {
    var items = [];
    if ($("tol").value.trim() !== "" && LBL.parsePct($("tol").value) == null) {
      items.push('<li class="error"><span class="lv">error</span>The tolerance "' + esc($("tol").value) +
        '" is not a figure this tool will accept — use 0 to 10 with at most two decimals.</li>');
    }
    badSelects.forEach(function (b) {
      items.push('<li class="error"><span class="lv">error</span>' + esc(b) + "</li>");
    });
    result.issues.forEach(function (i) {
      items.push('<li class="' + i.level + '"><span class="lv">' + i.level + "</span>" + esc(i.msg) +
        (i.source ? '<span class="src">source: ' + esc(i.source) + "</span>" : "") + "</li>");
    });
    if (!items.length) {
      items.push('<li class="clean"><span class="lv">checked</span>Every structural check this tool can make has passed: the shares total exactly ' +
        LBL.pctStr(result.sum, 2) + '%, they still total that when printed at ' + result.dp +
        ' decimal place' + (result.dp === 1 ? "" : "s") + ', and every name and phrase came from the loaded wording set.' +
        '<span class="src">Compliance is still not established. Confirm the wording, the arrangement and the symbols against ' +
        esc(set && set.market ? set.market + "'s" : "the destination market's") +
        ' current rules, and with your buyer and label supplier.</span></li>');
    }
    $("checks").innerHTML = items.join("");

    var mm = Math.round(model.widthMm) + " × " + Math.round(model.heightMm) + " mm";
    $("sizebar").textContent = "Draft label at printed size — " + mm + " (print at 100% scale, no fit-to-page)";
  }

  function renderLabel(label, showSrc) {
    var host = $("label");
    host.style.setProperty("--lw", label.widthMm + "mm");
    host.style.setProperty("--lh", label.heightMm + "mm");
    host.className = "label" + (showSrc ? " showsrc" : "");
    host.innerHTML = label.blocks.map(function (b) {
      return '<div class="b-' + b.kind + " " + b.cls + '">' + esc(b.text) +
        (b.source ? '<span class="srcmark">' + esc(b.source) + "</span>" : "") + "</div>";
    }).join("");
    // The label is a physical object. Content that outgrows the stock is a defect you can
    // only see once it is rendered, so it is measured here rather than computed in label.js.
    var probe = $("mmprobe").getBoundingClientRect().height / 100;
    var tallMm = probe > 0 ? host.getBoundingClientRect().height / probe : 0;
    $("overflow").textContent = tallMm > label.heightMm + 0.5
      ? "This content needs about " + Math.ceil(tallMm) + " mm of height — more than the " + label.heightMm +
        " mm you specified. It will print taller than that label stock. Cut lines, turn source annotations off, or order a taller label."
      : "";

    $("printnote").textContent = label.status.headline + " — " + label.status.detail +
      ". Layout " + label.layoutId + " is this tool's own working arrangement, not a prescribed format. Care symbols are not included.";
  }

  function render() {
    var model = readModel();
    var result = LBL.checkLabel(model, set);
    var label = LAYOUT.buildLabel(model, set, result);
    renderChecks(result, model);
    renderLabel(label, pick(ONOFF, $("showsrc"), false, "Source annotations"));

    var sum = result.sum;
    var rt = $("runtot");
    rt.className = "runtot" + (sum == null ? "" : sum === LBL.TOTAL ? " ok" : " bad");
    rt.innerHTML = sum == null
      ? "Total <b>—</b> (a row could not be read)"
      : "Total <b>" + LBL.pctStr(sum, 2) + "%</b> of 100.00%" +
        (result.printed !== sum ? " · prints as <b>" + LBL.pctStr(result.printed, 2) + "%</b>" : "");
  }

  /* ---------------- wiring ---------------- */

  var holder = document.createElement("div");
  holder.id = "fibrenames-holder";
  document.body.appendChild(holder);

  $("setfile").addEventListener("change", function (ev) {
    var f = ev.target.files && ev.target.files[0];
    if (!f) return;
    var fr = new FileReader();
    fr.onload = function () { loadSetText(String(fr.result), f.name); };
    fr.onerror = function () { setErrors = ["Could not read " + f.name + "."]; set = null; renderSetInfo(); renderCare(); render(); };
    fr.readAsText(f);
  });
  $("setload").addEventListener("click", function () { loadSetText($("setpaste").value, "pasted text"); });
  $("setclear").addEventListener("click", function () {
    set = null; setErrors = []; $("setpaste").value = ""; $("setfile").value = "";
    renderSetInfo(); renderCare(); render();
  });

  $("addfibre").addEventListener("click", function () { addRow("", ""); render(); });
  $("fibres").addEventListener("input", render);

  ["dp", "order", "pctpos", "tol", "tolbasis", "verified", "brand", "style", "size", "origin", "extra", "w", "h", "showsrc"]
    .forEach(function (id) {
      var n = $(id);
      n.addEventListener("input", render);
      n.addEventListener("change", render);
    });

  $("print").addEventListener("click", function () { window.print(); });

  $("copy").addEventListener("click", function (ev) {
    var model = readModel();
    var text = LAYOUT.labelToText(LAYOUT.buildLabel(model, set, LBL.checkLabel(model, set)));
    var btn = ev.currentTarget;
    function done(msg) { btn.textContent = msg; setTimeout(function () { btn.textContent = "Copy as text"; }, 2000); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done("Copied"); }, function () { done("Copy failed"); });
    } else {
      done("Clipboard unavailable");
    }
  });

  $("reset").addEventListener("click", function () {
    ["brand", "style", "size", "origin", "tolbasis"].forEach(function (id) { $(id).value = ""; });
    $("extra").value = "";
    $("tol").value = "0";
    $("dp").value = "2"; $("order").value = "desc"; $("pctpos").value = "before"; $("showsrc").value = "off";
    $("w").value = "40"; $("h").value = "60";
    $("fibres").innerHTML = "";
    addRow("", "");
    document.querySelectorAll(".c-pick").forEach(function (n) { n.checked = false; });
    document.querySelectorAll(".c-sym").forEach(function (n) { n.value = ""; });
    render();
  });

  addRow("", "");
  renderSetInfo();
  render();
})();

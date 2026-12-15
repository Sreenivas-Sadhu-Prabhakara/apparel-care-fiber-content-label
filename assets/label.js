/* Apparel care & fibre-content label — pure logic. No DOM, no network, no shipped wording.

   Two things this file is careful about:

   1. PERCENTAGES ARE INTEGER HUNDREDTHS OF A PERCENT (0..10000). A fibre content
      statement is reconciled by a customs officer against a test report, so 33.33 + 33.33
      + 33.34 has to be *exactly* 100.00, not 99.99999999999999. Nothing here is a binary
      float: input with more than two decimals is REFUSED rather than rounded, and the
      printed string at the chosen precision is summed again, because a label that prints
      "33.3 / 33.3 / 33.3" has printed 99.9 whatever the internal total was.

   2. NO FIBRE NAME AND NO CARE PHRASE IS DEFINED HERE. Permitted fibre names and required
      care terminology are enumerated in the regulations (EU Regulation 1007/2011; the US
      FTC Care Labeling Rule, 16 CFR 423, and the Textile Fiber Products Identification
      Act; BIS IS 15351 in India). Approximating them is how a label gets rejected, so the
      exporter loads a wording set for each destination market and that file carries its
      own source and version. This file only validates the shape of that file and reports
      what is NOT in it.

   Works as a browser global (window.LBL) and as a CommonJS module for `node --test`. */
(function (root) {
  "use strict";

  var TOTAL = 10000;              // 100.00% in hundredths of a percent
  var SET_FORMAT = "openmsme-wording-set-v1";

  var SET_REQUIRED = ["market", "instrument", "sourceTitle", "sourceVersion", "retrieved"];

  function str(v) { return v == null ? "" : String(v); }
  function trim(v) { return str(v).trim(); }

  /* ---------------- percentages as integer hundredths ---------------- */

  // "33.33" -> 3333. Blank, negative, >100, >2 decimals, or non-numeric -> null.
  // Over-precision is refused, never rounded: the operator must decide what to declare.
  function parsePct(v) {
    var s = trim(v).replace(/%/g, "").replace(/\s+/g, "");
    if (s === "") return null;
    var m = /^(\d*)(?:\.(\d{1,2}))?$/.exec(s);
    if (!m) return null;
    if (m[1] === "" && m[2] == null) return null;        // "." alone
    var whole = m[1] === "" ? 0 : parseInt(m[1], 10);
    var frac = m[2] == null ? 0 : parseInt((m[2] + "00").slice(0, 2), 10);
    var h = whole * 100 + frac;
    if (h > TOTAL) return null;
    return h;
  }

  // Step in hundredths for a display precision of dp decimal places.
  function stepFor(dp) { return dp === 2 ? 1 : dp === 1 ? 10 : 100; }

  // Half-up rounding (values here are never negative), done in integers.
  function roundTo(h, dp) {
    var step = stepFor(dp);
    if (step === 1) return h;
    return Math.floor((h + step / 2) / step) * step;
  }

  // 3333 -> "33.33" (dp 2) / "33.3" (dp 1) / "33" (dp 0). Exact string, no float formatting.
  function pctStr(h, dp) {
    var r = roundTo(h, dp);
    var whole = Math.floor(r / 100);
    if (dp === 0) return String(whole);
    var frac = String(r % 100 + 100).slice(1);           // zero-pad to 2
    return whole + "." + (dp === 1 ? frac.slice(0, 1) : frac);
  }

  function sumHundredths(parts) {
    var t = 0;
    for (var i = 0; i < parts.length; i++) t += parts[i].hundredths | 0;
    return t;
  }

  // Sum of what the label will actually PRINT at this precision.
  function printedSum(parts, dp) {
    var t = 0;
    for (var i = 0; i < parts.length; i++) t += roundTo(parts[i].hundredths | 0, dp);
    return t;
  }

  function emptyPart() { return { name: "", pctInput: "", hundredths: null }; }

  // Attach parsed hundredths to each part; keeps the raw input for the error message.
  function evalParts(rows) {
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {};
      var name = trim(r.name);
      var raw = trim(r.pctInput);
      if (name === "" && raw === "") continue;           // blank row: ignore entirely
      out.push({ name: name, pctInput: raw, hundredths: parsePct(raw) });
    }
    return out;
  }

  function byDescending(parts) {
    return parts.slice().sort(function (a, b) {
      var ah = a.hundredths == null ? -1 : a.hundredths;
      var bh = b.hundredths == null ? -1 : b.hundredths;
      if (bh !== ah) return bh - ah;
      return a.name.localeCompare(b.name);
    });
  }

  /* ---------------- the wording set the operator loads ---------------- */

  // Returns { ok, set, errors }. `set` is normalised even when errors exist, so the UI can
  // show what was read; `ok` false means it must not be used to compose a label.
  function parseWordingSet(text) {
    var errors = [];
    var raw;
    try { raw = JSON.parse(text); } catch (e) {
      return { ok: false, set: null, errors: ["Not valid JSON: " + e.message] };
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ok: false, set: null, errors: ["Top level of the file must be a JSON object."] };
    }
    if (trim(raw.format) !== SET_FORMAT) {
      errors.push('"format" must be "' + SET_FORMAT + '" — this file says "' + trim(raw.format) + '".');
    }
    for (var i = 0; i < SET_REQUIRED.length; i++) {
      var k = SET_REQUIRED[i];
      if (trim(raw[k]) === "") errors.push('"' + k + '" is empty — a wording set must say where it came from.');
    }

    var set = {
      format: trim(raw.format),
      market: trim(raw.market),
      instrument: trim(raw.instrument),
      sourceTitle: trim(raw.sourceTitle),
      sourceUrl: trim(raw.sourceUrl),
      sourceVersion: trim(raw.sourceVersion),
      retrieved: trim(raw.retrieved),
      notes: trim(raw.notes),
      toleranceHundredths: 0,
      toleranceBasis: trim(raw.tolerance && raw.tolerance.basis),
      fibreNames: [],
      carePhrases: []
    };

    if (raw.tolerance && raw.tolerance.hundredths != null) {
      var th = raw.tolerance.hundredths;
      if (typeof th !== "number" || !isFinite(th) || th < 0 || th !== Math.floor(th)) {
        errors.push('"tolerance.hundredths" must be a whole number of hundredths of a percent.');
      } else set.toleranceHundredths = th;
    }

    var seenName = {}, seenId = {};
    var fn = raw.fibreNames;
    if (fn != null && !Array.isArray(fn)) errors.push('"fibreNames" must be an array.');
    else if (Array.isArray(fn)) {
      for (var a = 0; a < fn.length; a++) {
        var e = fn[a] || {};
        var nm = trim(e.name);
        if (nm === "") { errors.push("fibreNames[" + a + "] has no name."); continue; }
        var key = nm.toLowerCase();
        if (seenName[key]) { errors.push('fibreNames: "' + nm + '" appears more than once.'); continue; }
        seenName[key] = true;
        set.fibreNames.push({ name: nm, cite: trim(e.cite) });
      }
    }

    var cp = raw.carePhrases;
    if (cp != null && !Array.isArray(cp)) errors.push('"carePhrases" must be an array.');
    else if (Array.isArray(cp)) {
      for (var b = 0; b < cp.length; b++) {
        var c = cp[b] || {};
        var id = trim(c.id), tx = trim(c.text);
        if (id === "") { errors.push("carePhrases[" + b + "] has no id."); continue; }
        if (tx === "") { errors.push('carePhrases "' + id + '" has no text.'); continue; }
        if (seenId[id]) { errors.push('carePhrases: id "' + id + '" appears more than once.'); continue; }
        seenId[id] = true;
        set.carePhrases.push({ id: id, text: tx, category: trim(c.category) || "Other", cite: trim(c.cite) });
      }
    }

    return { ok: errors.length === 0, set: set, errors: errors };
  }

  // Where a loaded value came from, for the "source" column the UI and the label show.
  function setStamp(set) {
    if (!set) return "no wording set loaded";
    var bits = [set.sourceTitle, set.sourceVersion].filter(function (x) { return x; });
    var s = bits.join(" · ");
    if (set.retrieved) s += " (retrieved " + set.retrieved + ")";
    return s || "wording set with no stated source";
  }

  function fibreCite(set, name) {
    if (!set) return null;
    var key = trim(name).toLowerCase();
    for (var i = 0; i < set.fibreNames.length; i++) {
      if (set.fibreNames[i].name.toLowerCase() === key) {
        return set.fibreNames[i].cite || setStamp(set);
      }
    }
    return null;                                          // not in the loaded set
  }

  function phraseById(set, id) {
    if (!set) return null;
    for (var i = 0; i < set.carePhrases.length; i++) if (set.carePhrases[i].id === id) return set.carePhrases[i];
    return null;
  }

  /* ---------------- the check engine ---------------- */

  function issue(level, code, msg, source) {
    return { level: level, code: code, msg: msg, source: source || null };
  }

  function emptyModel() {
    return {
      parts: [emptyPart()],
      displayDp: 2,
      sortDescending: true,
      pctFirst: true,
      toleranceHundredths: 0,
      toleranceBasis: "",
      careIds: [],
      symbolRefs: {},            // care phrase id -> operator's own artwork reference
      wordingVerified: false,
      brand: "",
      style: "",
      sizeDesignation: "",
      origin: "",
      extraLines: "",
      widthMm: 40,
      heightMm: 60
    };
  }

  // The whole verdict for one label. Every issue carries the rule or file it came from.
  // `blocking` true means the label may only print as a BLOCKED draft.
  function checkLabel(model, set) {
    var m = model || emptyModel();
    var parts = evalParts(m.parts);
    var out = [];
    var dp = (m.displayDp === 0 || m.displayDp === 1) ? m.displayDp : 2;

    /* -- the wording set itself -- */
    if (!set) {
      out.push(issue("error", "no-set",
        "No wording set loaded. This tool ships no fibre names and no care phrases — load the wording for the destination market before composing a label.", null));
    } else {
      if (!set.fibreNames.length) out.push(issue("error", "set-no-fibres", "The loaded wording set contains no fibre names.", setStamp(set)));
      if (!set.carePhrases.length) out.push(issue("warn", "set-no-care", "The loaded wording set contains no care phrases, so the label will carry no care wording.", setStamp(set)));
      if (!m.wordingVerified) {
        out.push(issue("error", "set-unverified",
          "This wording set has not been confirmed against the current text of " + (set.instrument || "the instrument it names") +
          ". Until it is confirmed, output stays a blocked draft.", setStamp(set)));
      }
    }

    /* -- composition arithmetic -- */
    if (!parts.length) {
      out.push(issue("error", "no-fibre", "No fibre entered.", null));
    }
    var seen = {};
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.name === "") {
        out.push(issue("error", "part-no-name", "Row " + (i + 1) + ": a percentage with no fibre name.", null));
      } else {
        var dupKey = p.name.toLowerCase();
        if (seen[dupKey]) out.push(issue("error", "part-dup", '"' + p.name + '" is entered twice — combine the rows.', null));
        seen[dupKey] = true;
        var cite = fibreCite(set, p.name);
        if (cite == null) {
          out.push(issue("error", "fibre-not-in-set",
            '"' + p.name + '" is not in the loaded wording set — this tool cannot confirm it is a permitted fibre name for this market.',
            set ? setStamp(set) : null));
        }
      }
      if (p.hundredths == null) {
        out.push(issue("error", "part-bad-pct",
          "Row " + (i + 1) + ': "' + p.pctInput + '" is not a percentage this tool will accept. Use 0–100 with at most two decimals; it refuses to round a third decimal for you.', null));
      } else if (p.hundredths === 0) {
        out.push(issue("error", "part-zero", "Row " + (i + 1) + ": 0% — remove the row or enter the real share.", null));
      }
    }

    var allParsed = parts.length > 0 && parts.every(function (x) { return x.hundredths != null; });
    var sum = allParsed ? sumHundredths(parts) : null;
    var printed = allParsed ? printedSum(parts, dp) : null;
    var tol = Math.max(0, m.toleranceHundredths | 0);
    var basis = trim(m.toleranceBasis);

    if (tol > 0 && basis === "") {
      out.push(issue("error", "tol-no-basis",
        "A tolerance of " + pctStr(tol, 2) + " percentage points is set with no stated basis. Tolerances exist in the regulations but are rule-specific — name the rule and edition you are relying on, or set the tolerance to zero.", null));
    }

    if (allParsed) {
      var delta = sum - TOTAL;
      if (delta !== 0) {
        var over = delta > 0;
        var gap = Math.abs(delta);
        if (gap <= tol && basis !== "") {
          out.push(issue("warn", "sum-in-tolerance",
            "Fibre percentages total " + pctStr(sum, 2) + "%, which is " + pctStr(gap, 2) +
            " point" + (gap === 100 ? "" : "s") + (over ? " over" : " under") + " 100.00% and inside the tolerance you entered.",
            "tolerance basis as entered: " + basis));
        } else {
          out.push(issue("error", "sum-not-100",
            "Fibre percentages total " + pctStr(sum, 2) + "% — " + pctStr(gap, 2) + " point" + (gap === 100 ? "" : "s") +
            (over ? " over" : " short of") + " 100.00%." + (tol > 0 ? " Outside the tolerance entered." : ""), null));
        }
      }
      // The printed label is the artifact. Rounding each share to the chosen display
      // precision can print a set that does not add up to what was declared — the stored
      // figures can total exactly 100.00 while the label reads 99.9. Compared against the
      // stored total, not against 100, so a shortfall is reported once (above) and not twice.
      if (printed !== sum) {
        out.push(issue("error", "printed-not-100",
          "At " + dp + " decimal place" + (dp === 1 ? "" : "s") + " the label would PRINT shares totalling " +
          pctStr(printed, 2) + "%, not the " + pctStr(sum, 2) + "% entered. Show more decimals, or restate the shares so they add up at the precision you print.", null));
      }
      for (var z = 0; z < parts.length; z++) {
        if (roundTo(parts[z].hundredths, dp) === 0) {
          out.push(issue("error", "printed-zero",
            '"' + parts[z].name + '" at ' + pctStr(parts[z].hundredths, 2) + "% would print as 0% at " + dp +
            " decimal place" + (dp === 1 ? "" : "s") + ". Show more decimals.", null));
        }
      }
    }

    /* -- care wording -- */
    var ids = Array.isArray(m.careIds) ? m.careIds : [];
    for (var c = 0; c < ids.length; c++) {
      if (!phraseById(set, ids[c])) {
        out.push(issue("error", "care-not-in-set",
          'Care instruction "' + ids[c] + '" is not in the loaded wording set. It may be left over from a different market\'s set — re-pick it.',
          set ? setStamp(set) : null));
      }
    }
    if (!ids.length) {
      out.push(issue("warn", "no-care", "No care instruction selected.", null));
    }

    /* -- operator-entered fields that have no source but must not be silently blank -- */
    if (trim(m.origin) === "") out.push(issue("warn", "no-origin", "Country of origin is blank.", null));
    if (trim(m.sizeDesignation) === "") out.push(issue("warn", "no-size", "Size designation is blank.", null));

    var blocking = out.some(function (x) { return x.level === "error"; });
    return {
      parts: m.sortDescending ? byDescending(parts) : parts,
      dp: dp,
      sum: sum, printed: printed, tolerance: tol, toleranceBasis: basis,
      issues: out,
      blocking: blocking,
      errors: out.filter(function (x) { return x.level === "error"; }).length,
      warnings: out.filter(function (x) { return x.level === "warn"; }).length
    };
  }

  var api = {
    TOTAL: TOTAL, SET_FORMAT: SET_FORMAT, SET_REQUIRED: SET_REQUIRED,
    parsePct: parsePct, pctStr: pctStr, roundTo: roundTo, stepFor: stepFor,
    sumHundredths: sumHundredths, printedSum: printedSum,
    emptyPart: emptyPart, evalParts: evalParts, byDescending: byDescending,
    parseWordingSet: parseWordingSet, setStamp: setStamp, fibreCite: fibreCite, phraseById: phraseById,
    emptyModel: emptyModel, checkLabel: checkLabel
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LBL = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

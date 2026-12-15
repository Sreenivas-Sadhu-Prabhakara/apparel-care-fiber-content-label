/* ============================================================================
   THE LABEL LAYOUT LIVES ONLY IN THIS FILE.

   What this layout is: this tool's OWN working arrangement of the lines a care and
   fibre-content label usually carries. It is NOT a reproduction of any prescribed or
   published label format. No regulator, standards body or buyer has approved it.
   Before artwork goes to a label supplier, the arrangement, the wording and the order of
   the lines must be checked against the destination market's current rules and, in
   practice, agreed with the buyer and the label supplier.

   If you change how a label is arranged, change it HERE and nowhere else — the renderer
   in app.js only paints the blocks this file returns, and the tests in test/ read them.

   Care symbols are deliberately absent. The GINETEX care symbols are trademarked and
   their use is licensed; this tool ships no reproduction of them. Where a symbol belongs,
   the layout emits a placeholder carrying whatever reference the exporter typed for their
   own licensed artwork.
   ============================================================================ */
(function (root) {
  "use strict";

  var LBL = (typeof module !== "undefined" && module.exports) ? require("./label.js") : root.LBL;

  var LAYOUT_ID = "openmsme-care-label-layout-v1";

  function trim(v) { return v == null ? "" : String(v).trim(); }

  function block(kind, text, source, cls) {
    return { kind: kind, text: text, source: source || null, cls: cls || "" };
  }

  // One fibre line, e.g. "55% Linen" or "Linen 55%".
  function fibreLine(part, dp, pctFirst) {
    var pct = part.hundredths == null ? "??" : LBL.pctStr(part.hundredths, dp) + "%";
    return pctFirst ? pct + " " + part.name : part.name + " " + pct;
  }

  /* Returns { layoutId, widthMm, heightMm, status, blocks[] }.
     `status` is always a draft — this tool never states that a label is compliant.
     blocks[].source names the loaded wording set or "operator-entered" for every field. */
  function buildLabel(model, set, result) {
    var m = model, r = result;
    var blocks = [];
    var stamp = set ? LBL.setStamp(set) : "no wording set loaded";
    var OP = "operator-entered";

    var status = r.blocking
      ? { state: "blocked", headline: "DRAFT — NOT FOR PRODUCTION",
          detail: r.errors + " blocking issue" + (r.errors === 1 ? "" : "s") + " — see the checks panel" }
      : { state: "checked", headline: "DRAFT — structural checks passed",
          detail: "Wording and layout still to be confirmed against " +
                  (set && set.market ? set.market + "'s" : "the destination market's") +
                  " current rules, and with the buyer and label supplier" };

    blocks.push(block("stamp", status.headline, null, status.state));
    blocks.push(block("stampnote", status.detail, null, status.state));

    var head = [trim(m.brand), trim(m.style)].filter(Boolean).join(" · ");
    if (head) blocks.push(block("brand", head, OP));

    if (trim(m.sizeDesignation)) blocks.push(block("size", trim(m.sizeDesignation), OP));

    blocks.push(block("heading", "Fibre content", null));
    if (!r.parts.length) {
      blocks.push(block("missing", "no fibre entered", null, "bad"));
    } else {
      for (var i = 0; i < r.parts.length; i++) {
        var p = r.parts[i];
        var cite = LBL.fibreCite(set, p.name);
        blocks.push(block("fibre", fibreLine(p, r.dp, m.pctFirst !== false),
          cite || "NOT IN THE LOADED WORDING SET", cite ? "" : "bad"));
      }
      if (r.sum != null) {
        blocks.push(block("total", "Total " + LBL.pctStr(r.sum, 2) + "%", "computed by this tool",
          r.sum === LBL.TOTAL ? "ok" : "bad"));
        if (r.printed != null && r.printed !== r.sum) {
          blocks.push(block("total", "As printed at " + r.dp + " dp: " + LBL.pctStr(r.printed, 2) + "%",
            "computed by this tool", r.printed === LBL.TOTAL ? "ok" : "bad"));
        }
      }
    }

    var ids = Array.isArray(m.careIds) ? m.careIds : [];
    if (ids.length) {
      blocks.push(block("heading", "Care", null));
      for (var c = 0; c < ids.length; c++) {
        var ph = LBL.phraseById(set, ids[c]);
        if (!ph) {
          blocks.push(block("care", ids[c] + " — not in the loaded wording set", "NOT IN THE LOADED WORDING SET", "bad"));
          continue;
        }
        blocks.push(block("care", ph.text, ph.cite || stamp));
        var ref = trim(m.symbolRefs && m.symbolRefs[ids[c]]);
        blocks.push(block("symbol", ref || "symbol artwork not supplied",
          ref ? "exporter's own licensed artwork reference" : null, ref ? "" : "muted"));
      }
    }

    if (trim(m.origin)) blocks.push(block("origin", trim(m.origin), OP));

    var extra = trim(m.extraLines);
    if (extra) {
      var lines = extra.split(/\r?\n/);
      for (var e = 0; e < lines.length; e++) if (trim(lines[e])) blocks.push(block("extra", trim(lines[e]), OP));
    }

    blocks.push(block("foot", "Draft · layout is this tool's own, not a prescribed format · symbols not included", null));

    return {
      layoutId: LAYOUT_ID,
      widthMm: Math.max(20, Math.min(200, Number(m.widthMm) || 40)),
      heightMm: Math.max(20, Math.min(300, Number(m.heightMm) || 60)),
      status: status,
      blocks: blocks
    };
  }

  // Plain-text version for the email to the label supplier. Same blocks, same order.
  function labelToText(label) {
    var out = [];
    for (var i = 0; i < label.blocks.length; i++) {
      var b = label.blocks[i];
      if (b.kind === "heading") out.push("", b.text.toUpperCase());
      else if (b.kind === "symbol") out.push("    [symbol: " + b.text + "]");
      else if (b.kind === "stampnote" || b.kind === "foot") out.push("(" + b.text + ")");
      else out.push(b.text);
    }
    return out.join("\n").replace(/^\n+/, "") + "\n";
  }

  var api = { LAYOUT_ID: LAYOUT_ID, buildLabel: buildLabel, labelToText: labelToText, fibreLine: fibreLine };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LAYOUT = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

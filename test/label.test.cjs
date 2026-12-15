"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../assets/label.js");
const LAY = require("../assets/layout.js");

/* The fixture wording set uses deliberately fake fibre names ("Fibre-A"). The tool ships no
   real prescribed terminology and neither do its tests — a test fixture is exactly the kind
   of authoritative-looking wrong value that ends up on a label. */
function fixtureSet(over) {
  const base = {
    format: L.SET_FORMAT,
    market: "Testland",
    instrument: "Testland Textile Labelling Order",
    sourceTitle: "Testland Gazette",
    sourceUrl: "",
    sourceVersion: "2026 ed.",
    retrieved: "2026-12-15",
    tolerance: { hundredths: 0, basis: "" },
    fibreNames: [
      { name: "Fibre-A", cite: "fixture entry A" },
      { name: "Fibre-B", cite: "" },
      { name: "Fibre-C", cite: "" },
      { name: "Fibre-D", cite: "" },
      { name: "Fibre-E", cite: "" },
      { name: "Fibre-F", cite: "" }
    ],
    carePhrases: [
      { id: "c1", text: "Care phrase one", category: "Washing", cite: "fixture entry c1" },
      { id: "c2", text: "Care phrase two", category: "Ironing", cite: "" }
    ]
  };
  return Object.assign(base, over || {});
}

function loadFixture(over) {
  const r = L.parseWordingSet(JSON.stringify(fixtureSet(over)));
  assert.deepEqual(r.errors, [], "fixture set should parse clean");
  return r.set;
}

function model(over) {
  return Object.assign(L.emptyModel(), { wordingVerified: true, careIds: ["c1"], origin: "Made in Testland", sizeDesignation: "M" }, over || {});
}

function parts(pairs) {
  return pairs.map(([name, pctInput]) => ({ name, pctInput }));
}

function codes(result) {
  return result.issues.map((i) => i.code);
}

/* ---------------- percentages are integers, never floats ---------------- */

test("parsePct reads at most two decimals and refuses to round a third", () => {
  assert.equal(L.parsePct("100"), 10000);
  assert.equal(L.parsePct("33.33"), 3333);
  assert.equal(L.parsePct("33.3"), 3330);
  assert.equal(L.parsePct(" 55 % "), 5500);
  assert.equal(L.parsePct("0.01"), 1);
  assert.equal(L.parsePct(".5"), 50);
  assert.equal(L.parsePct("33.333"), null);   // refuse, do not round
  assert.equal(L.parsePct("100.01"), null);   // over 100
  assert.equal(L.parsePct("-5"), null);
  assert.equal(L.parsePct("1e2"), null);
  assert.equal(L.parsePct("abc"), null);
  assert.equal(L.parsePct("."), null);
  assert.equal(L.parsePct(""), null);
  assert.equal(L.parsePct(null), null);
});

test("pctStr renders exactly, with no binary-float artefacts", () => {
  assert.equal(L.pctStr(3333, 2), "33.33");
  assert.equal(L.pctStr(3333, 1), "33.3");
  assert.equal(L.pctStr(3333, 0), "33");
  assert.equal(L.pctStr(3335, 1), "33.4");   // half up
  assert.equal(L.pctStr(3350, 0), "34");     // half up
  assert.equal(L.pctStr(10000, 2), "100.00");
  assert.equal(L.pctStr(1, 2), "0.01");
  assert.equal(L.pctStr(0, 2), "0.00");
  // 0.1 + 0.2 in float is 0.30000000000000004; in hundredths it is 30.
  assert.equal(L.sumHundredths(parts([["x", "0.1"], ["y", "0.2"]]).map((p) => ({ hundredths: L.parsePct(p.pctInput) }))), 30);
});

test("roundTo works in whole hundredths for each display precision", () => {
  assert.equal(L.roundTo(3333, 2), 3333);
  assert.equal(L.roundTo(3333, 1), 3330);
  assert.equal(L.roundTo(3335, 1), 3340);
  assert.equal(L.roundTo(3333, 0), 3300);
  assert.equal(L.roundTo(3350, 0), 3400);
  assert.equal(L.stepFor(2), 1);
  assert.equal(L.stepFor(1), 10);
  assert.equal(L.stepFor(0), 100);
});

/* ---------------- the boundary cases a label is rejected on ---------------- */

test("a single fibre at 100 passes", () => {
  const r = L.checkLabel(model({ parts: parts([["Fibre-A", "100"]]) }), loadFixture());
  assert.equal(r.sum, 10000);
  assert.equal(r.blocking, false);
  assert.ok(!codes(r).includes("sum-not-100"));
});

test("99.9 is blocked as short of 100", () => {
  const r = L.checkLabel(model({ parts: parts([["Fibre-A", "99.9"]]) }), loadFixture());
  assert.equal(r.sum, 9990);
  assert.equal(r.blocking, true);
  const m = r.issues.find((i) => i.code === "sum-not-100");
  assert.match(m.msg, /99\.90% — 0\.10 points short of 100\.00%/);
});

test("100.1 is blocked as over 100", () => {
  const r = L.checkLabel(model({ parts: parts([["Fibre-A", "50"], ["Fibre-B", "50.1"]]) }), loadFixture());
  assert.equal(r.sum, 10010);
  assert.equal(r.blocking, true);
  assert.match(r.issues.find((i) => i.code === "sum-not-100").msg, /0\.10 points over 100\.00%/);
});

test("five fibres summing exactly to 100.00 pass", () => {
  const r = L.checkLabel(model({
    parts: parts([["Fibre-A", "62.5"], ["Fibre-B", "18.75"], ["Fibre-C", "12.5"], ["Fibre-D", "4.25"], ["Fibre-E", "2"]])
  }), loadFixture());
  assert.equal(r.sum, 10000);
  assert.equal(r.blocking, false);
});

test("a rounding chain that LOOKS like it sums is blocked: six shares of 16.67", () => {
  // Each prints as 16.7 at one decimal and the six add to 100.02 exactly — not 100.
  const six = parts([["Fibre-A", "16.67"], ["Fibre-B", "16.67"], ["Fibre-C", "16.67"],
    ["Fibre-D", "16.67"], ["Fibre-E", "16.67"], ["Fibre-F", "16.67"]]);
  const r = L.checkLabel(model({ parts: six }), loadFixture());
  assert.equal(r.sum, 10002);
  assert.equal(r.blocking, true);
  assert.ok(codes(r).includes("sum-not-100"));
});

test("stored figures sum to 100 but the PRINTED label would not — blocked", () => {
  // 33.33 + 33.33 + 33.34 = 100.00 stored, but at one decimal it prints 33.3+33.3+33.3 = 99.9.
  const thirds = parts([["Fibre-A", "33.33"], ["Fibre-B", "33.33"], ["Fibre-C", "33.34"]]);
  const ok = L.checkLabel(model({ parts: thirds, displayDp: 2 }), loadFixture());
  assert.equal(ok.sum, 10000);
  assert.equal(ok.printed, 10000);
  assert.equal(ok.blocking, false);

  const bad = L.checkLabel(model({ parts: thirds, displayDp: 1 }), loadFixture());
  assert.equal(bad.sum, 10000, "the stored total is still exactly 100");
  assert.equal(bad.printed, 9990, "but the label would print 99.90");
  assert.equal(bad.blocking, true);
  assert.match(bad.issues.find((i) => i.code === "printed-not-100").msg, /would PRINT shares totalling 99\.90%, not the 100\.00% entered/);

  const worse = L.checkLabel(model({ parts: thirds, displayDp: 0 }), loadFixture());
  assert.equal(worse.printed, 9900);
  assert.ok(codes(worse).includes("printed-not-100"));
});

test("a whole-number composition prints correctly at every precision", () => {
  const p = parts([["Fibre-A", "60"], ["Fibre-B", "40"]]);
  for (const dp of [0, 1, 2]) {
    const r = L.checkLabel(model({ parts: p, displayDp: dp }), loadFixture());
    assert.equal(r.printed, 10000, "dp " + dp);
    assert.equal(r.blocking, false, "dp " + dp);
  }
});

test("a share that would print as 0% at the chosen precision is blocked", () => {
  // 99.6 + 0.4 totals exactly 100 and PRINTS as 100 at zero decimals — but as "100% / 0%".
  const p = parts([["Fibre-A", "99.6"], ["Fibre-B", "0.4"]]);
  const fine = L.checkLabel(model({ parts: p, displayDp: 1 }), loadFixture());
  assert.equal(fine.blocking, false);

  const r = L.checkLabel(model({ parts: p, displayDp: 0 }), loadFixture());
  assert.equal(r.printed, 10000, "the printed shares still total 100, which is what makes this easy to miss");
  assert.equal(r.blocking, true);
  assert.match(r.issues.find((i) => i.code === "printed-zero").msg, /"Fibre-B" at 0\.40% would print as 0%/);
});

/* ---------------- tolerance is a parameter, never a guess ---------------- */

test("a tolerance with no stated basis blocks instead of being applied", () => {
  const r = L.checkLabel(model({ parts: parts([["Fibre-A", "99.9"]]), toleranceHundredths: 30, toleranceBasis: "" }), loadFixture());
  assert.equal(r.blocking, true);
  assert.ok(codes(r).includes("tol-no-basis"));
  assert.ok(codes(r).includes("sum-not-100"), "the shortfall is still reported, not swallowed by an unsourced tolerance");
});

test("a tolerance with a stated basis downgrades the shortfall to a warning that cites the basis", () => {
  const r = L.checkLabel(model({
    parts: parts([["Fibre-A", "99.9"]]), toleranceHundredths: 30, toleranceBasis: "Testland Order 2026, clause 9"
  }), loadFixture());
  assert.equal(r.blocking, false);
  const w = r.issues.find((i) => i.code === "sum-in-tolerance");
  assert.equal(w.level, "warn");
  assert.match(w.source, /Testland Order 2026, clause 9/);
});

test("a shortfall larger than the tolerance is still blocked", () => {
  const r = L.checkLabel(model({
    parts: parts([["Fibre-A", "99"]]), toleranceHundredths: 30, toleranceBasis: "Testland Order 2026, clause 9"
  }), loadFixture());
  assert.equal(r.blocking, true);
  assert.match(r.issues.find((i) => i.code === "sum-not-100").msg, /Outside the tolerance entered/);
});

/* ---------------- the wording set ---------------- */

test("parseWordingSet rejects a file that does not say where it came from", () => {
  const r = L.parseWordingSet(JSON.stringify({ format: L.SET_FORMAT, fibreNames: [], carePhrases: [] }));
  assert.equal(r.ok, false);
  for (const k of L.SET_REQUIRED) assert.ok(r.errors.some((e) => e.includes('"' + k + '"')), k);
});

test("parseWordingSet rejects a wrong or missing format tag, bad JSON and a non-object", () => {
  assert.equal(L.parseWordingSet("{nope").ok, false);
  assert.match(L.parseWordingSet("{nope").errors[0], /Not valid JSON/);
  assert.match(L.parseWordingSet("[]").errors[0], /must be a JSON object/);
  const r = L.parseWordingSet(JSON.stringify(fixtureSet({ format: "something-else" })));
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /"format" must be/);
});

test("parseWordingSet reports duplicates, nameless entries and wrong types instead of dropping them quietly", () => {
  const r = L.parseWordingSet(JSON.stringify(fixtureSet({
    fibreNames: [{ name: "Fibre-A" }, { name: "fibre-a" }, { name: "" }],
    carePhrases: [{ id: "c1", text: "one" }, { id: "c1", text: "two" }, { id: "c3", text: "" }],
    tolerance: { hundredths: 1.5, basis: "x" }
  })));
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => /appears more than once/.test(e) && /Fibre-A|fibre-a/.test(e)));
  assert.ok(r.errors.some((e) => /id "c1" appears more than once/.test(e)));
  assert.ok(r.errors.some((e) => /has no name/.test(e)));
  assert.ok(r.errors.some((e) => /has no text/.test(e)));
  assert.ok(r.errors.some((e) => /whole number of hundredths/.test(e)));
  assert.equal(r.set.fibreNames.length, 1, "what could be read is still shown");

  const arr = L.parseWordingSet(JSON.stringify(fixtureSet({ fibreNames: {}, carePhrases: 7 })));
  assert.ok(arr.errors.some((e) => /"fibreNames" must be an array/.test(e)));
  assert.ok(arr.errors.some((e) => /"carePhrases" must be an array/.test(e)));
});

test("an entry's own cite wins; otherwise the set's stamp is used; an unknown name has no source", () => {
  const set = loadFixture();
  assert.equal(L.fibreCite(set, "Fibre-A"), "fixture entry A");
  assert.equal(L.fibreCite(set, "fibre-b"), "Testland Gazette · 2026 ed. (retrieved 2026-12-15)");
  assert.equal(L.fibreCite(set, "Nylon"), null);
  assert.equal(L.fibreCite(null, "Fibre-A"), null);
  assert.equal(L.setStamp(null), "no wording set loaded");
});

/* ---------------- the blocking states (a failure must not read as a pass) ---------------- */

test("no wording set loaded is a blocking error, not an empty pass", () => {
  const r = L.checkLabel(model({ parts: parts([["Fibre-A", "100"]]) }), null);
  assert.equal(r.blocking, true);
  assert.ok(codes(r).includes("no-set"));
});

test("an unconfirmed wording set blocks even when every figure is right", () => {
  const r = L.checkLabel(model({ parts: parts([["Fibre-A", "100"]]), wordingVerified: false }), loadFixture());
  assert.equal(r.blocking, true);
  const i = r.issues.find((x) => x.code === "set-unverified");
  assert.match(i.msg, /Testland Textile Labelling Order/);
  assert.match(i.source, /Testland Gazette/);
});

test("a fibre name absent from the loaded set is named as unverifiable, never passed", () => {
  const r = L.checkLabel(model({ parts: parts([["Fibre-A", "60"], ["Viscose", "40"]]) }), loadFixture());
  assert.equal(r.blocking, true);
  assert.match(r.issues.find((i) => i.code === "fibre-not-in-set").msg, /not in the loaded wording set/);
});

test("a care id left over from another market's set is caught", () => {
  const r = L.checkLabel(model({ parts: parts([["Fibre-A", "100"]]), careIds: ["c1", "c9"] }), loadFixture());
  assert.equal(r.blocking, true);
  assert.match(r.issues.find((i) => i.code === "care-not-in-set").msg, /"c9" is not in the loaded wording set/);
});

test("an empty wording set blocks; no care phrase warns; blank origin and size warn", () => {
  const empty = L.parseWordingSet(JSON.stringify(fixtureSet({ fibreNames: [], carePhrases: [] }))).set;
  const r = L.checkLabel(model({ parts: parts([["Fibre-A", "100"]]), careIds: [], origin: "", sizeDesignation: "" }), empty);
  assert.ok(codes(r).includes("set-no-fibres"));
  assert.ok(codes(r).includes("set-no-care"));
  assert.ok(codes(r).includes("no-care"));
  assert.ok(codes(r).includes("no-origin"));
  assert.ok(codes(r).includes("no-size"));
  assert.equal(r.blocking, true);
});

test("structural row errors: unparsable percentage, zero share, duplicate fibre, name with no percentage", () => {
  const r = L.checkLabel(model({
    parts: parts([["Fibre-A", "33.333"], ["Fibre-B", "0"], ["Fibre-A", "20"], ["Fibre-C", ""]])
  }), loadFixture());
  assert.ok(codes(r).includes("part-bad-pct"));
  assert.ok(codes(r).includes("part-zero"));
  assert.ok(codes(r).includes("part-dup"));
  assert.equal(r.sum, null, "no total is claimed when a row could not be read");
  assert.equal(r.blocking, true);
});

test("a percentage with no fibre name is an error, and blank rows are ignored", () => {
  const r = L.checkLabel(model({ parts: parts([["Fibre-A", "100"], ["", "0.5"], ["", ""]]) }), loadFixture());
  assert.ok(codes(r).includes("part-no-name"));
  assert.equal(r.parts.length, 2, "the fully blank row is dropped, the half-filled row is not");
});

test("no fibre at all is an error", () => {
  const r = L.checkLabel(model({ parts: parts([["", ""]]) }), loadFixture());
  assert.ok(codes(r).includes("no-fibre"));
  assert.equal(r.blocking, true);
});

/* ---------------- the layout (one file, always a draft) ---------------- */

test("the label is stamped DRAFT when it passes and NOT FOR PRODUCTION when it does not", () => {
  const set = loadFixture();
  const good = model({ parts: parts([["Fibre-A", "60"], ["Fibre-B", "40"]]) });
  const okLabel = LAY.buildLabel(good, set, L.checkLabel(good, set));
  assert.equal(okLabel.status.state, "checked");
  assert.match(okLabel.status.headline, /^DRAFT/);
  assert.doesNotMatch(JSON.stringify(okLabel), /compliant/i, "the tool never states a label is compliant");
  assert.match(okLabel.status.detail, /buyer and label supplier/);

  const bad = model({ parts: parts([["Fibre-A", "99"]]) });
  const badLabel = LAY.buildLabel(bad, set, L.checkLabel(bad, set));
  assert.equal(badLabel.status.state, "blocked");
  assert.equal(badLabel.blocks[0].text, "DRAFT — NOT FOR PRODUCTION");
  assert.match(badLabel.blocks[1].text, /^1 blocking issue —/, "a shortfall is reported once, not once per check");
});

test("every fibre and care block names the source it came from, and an unknown name is marked bad", () => {
  const set = loadFixture();
  const m = model({ parts: parts([["Fibre-A", "60"], ["Viscose", "40"]]) });
  const lab = LAY.buildLabel(m, set, L.checkLabel(m, set));
  const fibres = lab.blocks.filter((b) => b.kind === "fibre");
  assert.equal(fibres.length, 2);
  assert.equal(fibres[0].source, "fixture entry A");
  assert.equal(fibres[1].source, "NOT IN THE LOADED WORDING SET");
  assert.equal(fibres[1].cls, "bad");
  const care = lab.blocks.find((b) => b.kind === "care");
  assert.equal(care.source, "fixture entry c1");
  assert.equal(lab.blocks.find((b) => b.kind === "origin").source, "operator-entered");
  assert.equal(lab.blocks.find((b) => b.kind === "size").source, "operator-entered");
});

test("no care symbol is ever drawn — only the exporter's own artwork reference or a plain gap", () => {
  const set = loadFixture();
  const none = model({ parts: parts([["Fibre-A", "100"]]) });
  const a = LAY.buildLabel(none, set, L.checkLabel(none, set));
  const sym = a.blocks.find((b) => b.kind === "symbol");
  assert.equal(sym.text, "symbol artwork not supplied");
  assert.equal(sym.source, null);

  const withRef = model({ parts: parts([["Fibre-A", "100"]]), symbolRefs: { c1: "ACME-SYM-30C.ai" } });
  const b = LAY.buildLabel(withRef, set, L.checkLabel(withRef, set));
  const sym2 = b.blocks.find((x) => x.kind === "symbol");
  assert.equal(sym2.text, "ACME-SYM-30C.ai");
  assert.match(sym2.source, /own licensed artwork/);
});

test("fibres print in descending share when asked, in entry order otherwise, with the percentage either side", () => {
  const set = loadFixture();
  const p = parts([["Fibre-A", "20"], ["Fibre-B", "80"]]);
  const desc = L.checkLabel(model({ parts: p, sortDescending: true }), set);
  assert.deepEqual(desc.parts.map((x) => x.name), ["Fibre-B", "Fibre-A"]);
  const asis = L.checkLabel(model({ parts: p, sortDescending: false }), set);
  assert.deepEqual(asis.parts.map((x) => x.name), ["Fibre-A", "Fibre-B"]);
  assert.equal(LAY.fibreLine({ name: "Fibre-A", hundredths: 2000 }, 2, true), "20.00% Fibre-A");
  assert.equal(LAY.fibreLine({ name: "Fibre-A", hundredths: 2000 }, 0, false), "Fibre-A 20%");
  assert.equal(LAY.fibreLine({ name: "Fibre-A", hundredths: null }, 2, true), "?? Fibre-A");
});

test("the physical size is clamped to something a label printer can take", () => {
  const set = loadFixture();
  const m = model({ parts: parts([["Fibre-A", "100"]]), widthMm: 5, heightMm: 9999 });
  const lab = LAY.buildLabel(m, set, L.checkLabel(m, set));
  assert.equal(lab.widthMm, 20);
  assert.equal(lab.heightMm, 300);
  assert.equal(lab.layoutId, "openmsme-care-label-layout-v1");
});

test("the plain-text version carries the same lines, the draft note and the symbol gap", () => {
  const set = loadFixture();
  const m = model({ parts: parts([["Fibre-A", "60"], ["Fibre-B", "40"]]), brand: "Acme", style: "ST-9", extraLines: "Lot 42\nRN-equivalent: see buyer" });
  const txt = LAY.labelToText(LAY.buildLabel(m, set, L.checkLabel(m, set)));
  assert.match(txt, /^DRAFT — structural checks passed/);
  assert.match(txt, /FIBRE CONTENT/);
  assert.match(txt, /60\.00% Fibre-A/);
  assert.match(txt, /\[symbol: symbol artwork not supplied\]/);
  assert.match(txt, /Lot 42/);
  assert.match(txt, /layout is this tool's own, not a prescribed format/);
});

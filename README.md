# Apparel Care & Fibre-Content Label Generator

Part of **[Open MSME](https://sreenivas-sadhu-prabhakara.github.io/openmsme/)** — free, open-source tools for micro and small businesses in India and the Philippines.

Live tool: https://sreenivas-sadhu-prabhakara.github.io/apparel-care-fiber-content-label/

> **This tool never states that a label is compliant, and it cannot.** Everything it produces is a **draft**. Wrong fibre wording or the wrong symbol set means a rejected or seized shipment, so the wording, the arrangement and the symbols have to be confirmed against the destination market's **current** rules and — in practice — agreed with your buyer and your label supplier before artwork is cut.

## What it does

A single-page tool that composes a **draft care and fibre-content label** for a garment, checks everything about it that is structurally checkable, and shows where every field on it came from.

- **Fibre percentages are held as integer hundredths of a percent.** 33.33% is the integer `3333`, never a binary float, so a composition either totals exactly 100.00 or it does not. An input with a third decimal is **refused**, not rounded for you.
- **It checks what the label would actually PRINT.** This is the one that bites. A composition stored as 33.33 / 33.33 / 33.34 totals exactly 100.00 — but printed at one decimal it reads `33.3 / 33.3 / 33.3`, which is 99.9 on the physical label. The tool re-sums the rounded strings at your chosen precision and blocks the mismatch. It also blocks a share that would round away to `0%`.
- **It checks every fibre name and care phrase against the wording set you loaded**, and reports anything that is *not* in it as unverifiable — never as acceptable.
- **It renders the label at its real printed size in millimetres**, and tells you when the content needs more height than the label stock you specified.
- **While anything is unresolved the label prints as `DRAFT — NOT FOR PRODUCTION`** with a black stamp band and the failing fields marked on the label itself. When everything passes it prints as `DRAFT — structural checks passed`. There is no third state.

Fields: brand, style, size designation, fibre composition, care instructions, country of origin, and your own extra lines. Output: print at physical size, or copy as plain text for the email to your label supplier.

## Who it's for

Garment exporters, D2C apparel brands and private-label makers who have to put a different care and fibre-content label on the same garment for each market they ship to.

## What this tool deliberately does NOT ship

Three things are missing on purpose, and each would be worse than useless if guessed at.

| Not shipped | Why | What you do instead |
|---|---|---|
| **Fibre names** | Permitted fibre names are enumerated in the regulations. An approximation is exactly how a label is rejected. | Load a wording set per market, transcribed from the instrument itself and stamped with its source and version. |
| **Care phrases** | Required care terminology is likewise enumerated, and differs by market. | Same wording set. The tool groups the phrases you loaded into a picker. |
| **Care symbols** | **The GINETEX care symbols are trademarked and their use is licensed.** This tool draws no reproduction of any of them. | Supply or reference your **own licensed** artwork — your buyer or label supplier normally provides the approved artwork, and symbol use may require a licence from the rights holder. The tool prints a placeholder carrying the reference you type. |

A fourth: **tolerances**. Tolerance allowances on the fibre total do exist in the regulations, but they are rule-specific and conditional. The tool invents none. The allowance is a labelled parameter that starts at zero, and a tolerance entered with no stated basis **blocks** the label instead of being applied.

## The named rules this is about

These are the real instruments that govern the wording you load. The tool names them so you know what to read; it reproduces **no article, section or permitted term** from any of them.

| Instrument | Market | What the tool does with it |
|---|---|---|
| **Regulation (EU) No 1007/2011** — fibre names and related labelling and marking of the fibre composition of textile products | EU | Named as the instrument a EU wording set must be transcribed from; the set records which edition you read |
| **FTC Care Labeling Rule, 16 CFR Part 423** | US | Named as the instrument a US care-wording set must be transcribed from |
| **Textile Fiber Products Identification Act** | US | Named as the instrument behind US fibre-content wording |
| **BIS IS 15351** — textile care labelling | India | Named as the instrument an Indian wording set must be transcribed from |
| GINETEX care symbols | — | Identified as trademarked and licensed; **no reproduction is shipped** |

**Check current rules:** every figure, term and ordering requirement sits in your wording set or in a labelled parameter, not in this tool's code. The percentage decimals printed, whether the largest share prints first, whether the percentage goes before or after the fibre name, and the tolerance on the total are all parameters you set, each marked in the UI.

## The wording set

One JSON file per destination market, yours to own and version. Start from [`wording/TEMPLATE.wording.json`](wording/TEMPLATE.wording.json).

```json
{
  "format": "openmsme-wording-set-v1",
  "market": "European Union",
  "instrument": "Regulation (EU) No 1007/2011",
  "sourceTitle": "…the text you transcribed from…",
  "sourceUrl": "…",
  "sourceVersion": "…the edition or consolidation date…",
  "retrieved": "2026-12-15",
  "tolerance": { "hundredths": 0, "basis": "" },
  "fibreNames": [ { "name": "…", "cite": "…" } ],
  "carePhrases": [ { "id": "…", "text": "…", "category": "…", "cite": "…" } ]
}
```

A set is rejected outright if it does not say which market, which instrument, which source, which version and when it was retrieved. Duplicate names or ids, nameless entries and wrong types are reported by name — never dropped quietly. Each entry's own `cite` is shown beside it in the picker and under the field on the label; where an entry has no `cite`, the set's source and version are shown instead.

**A file cannot assert its own verification.** A loaded set counts as unverified until you tick the confirmation in the UI, and that box is cleared on every load. Until it is ticked, output stays a blocked draft.

## Install and run

Static page, no build step, no dependencies, no network calls.

```sh
git clone https://github.com/Sreenivas-Sadhu-Prabhakara/apparel-care-fiber-content-label.git
cd apparel-care-fiber-content-label
python3 -m http.server 20616
```

Then open <http://localhost:20616/>. You can also open `index.html` directly, or just use the hosted page above.

Tests (Node 18+, no dependencies):

```sh
node --test
```

## Where the code is

| File | What it holds |
|---|---|
| `assets/label.js` | All the arithmetic and all the checks. Pure, no DOM, imported by the tests. |
| `assets/layout.js` | **The label layout, and nothing else.** Every arrangement of every line on every label is in this one file. |
| `assets/app.js` | DOM wiring only. It paints the blocks `layout.js` returns. |
| `test/label.test.cjs` | 32 tests, run by `node --test`. |
| `wording/TEMPLATE.wording.json` | The empty wording set you fill per market. |

**The layout in `assets/layout.js` is this tool's own working arrangement**, not a reproduction of any prescribed or published label format. No regulator, standards body or buyer has approved it. The UI, the printed label and this README all say so.

## Scope and accuracy

It does **not**:

- say that a label, a composition or a care statement is compliant, acceptable or approved — anywhere, under any input;
- ship, quote or suggest a fibre name, a care phrase, a required order of lines, a tolerance or a minimum type size;
- draw a care symbol, or tell you which symbols a market requires;
- decide which market's rules apply to a shipment, translate wording, or check language requirements;
- know your buyer's own labelling manual, which frequently goes further than the regulation;
- typeset artwork for a specific label stock, or validate any registered identifier against any register.

Everything stays in your browser: **no network calls, no analytics, no storage**. Reloading the page starts a blank label and the wording set has to be loaded again — nothing you type is written anywhere. Printing uses your browser's print dialogue; set the scale to 100% with no "fit to page", or the millimetres on paper will not be the millimetres on screen.

## Sister tool

Preparing the paperwork for the same shipment? **[Apparel Export Document Pack Generator](https://sreenivas-sadhu-prabhakara.github.io/apparel-export-document-pack-generator/)** builds the proforma invoice, commercial invoice and packing list from one order record. This tool owns the care and fibre-content label; that one owns the document pack.

MIT licensed.

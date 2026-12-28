// The pages of docs/features/screen-work.md (#1322) for test/unit/shot-breaks.test.js. Each case has its own box with
// its own first class, so no two cases are like siblings and each printed line names one case.
const page = (css, body) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:14px/20px sans-serif}
svg{display:block;fill:#000}summary{list-style:none;padding-left:10px}summary::-webkit-details-marker{display:none}
.rows>div{position:relative;height:30px}.rows>div>svg,.rows>div>.x{position:absolute;top:5px}.x{display:block;width:10px;height:14px}
.sq{display:block;box-sizing:border-box;width:14px;height:14px;border:1px solid}${css}</style>${body}`;
const svg = (size, style = "", more = "") => `<svg viewBox="0 0 9 9" style="width:${size}px;height:${size}px;${style}" ${more}><path d="M0 0h9v9z"/></svg>`;
// head signs of three stacked rows, centred on one axis
const heads = (id, sizes) => `<div id="${id}" class="${id}">${sizes.map((size) => `<details><summary>${svg(size, `margin-left:${(20 - size) / 2}px`)}Head</summary></details>`).join("")}</div>`;
// a trailing sign far behind each row's text
const trail = (id, lefts) => `<div id="${id}" class="${id} rows">${lefts.map((left) => `<div class="r"><span>Name</span><span class="x" style="left:${left}px">›</span></div>`).join("")}</div>`;
const role = (id, name, size, more = "", style = "") => `<div id="${id}" class="${id}">${svg(size, style, `data-part="${name}" ${more}`)}</div>`;
const deep = (id, size) => `<div id="${id}" class="${id}"><i><i><i>${svg(size, "", 'data-part="deep"')}</i></i></i></div>`;
const card = `<div class="card"><div class="ku3"><div class="fs">${svg(11, "margin-left:16px")}</div></div><div class="kev">${svg(12, "margin-left:18px")}</div></div>`;

/** Every fault once */
const FAULTS = page("", [
  heads("heads", [16, 18, 20]),
  `<div id="cards" class="cards">${card}${card}</div>`,
  trail("trail", [300, 304, 300]),
  role("s1", "star", 16), role("s2", "star", 18.5, "", "font-size:20px;padding:0"),
  role("p1", "pin", 16, 'data-intended="a hero pin"'), role("p2", "pin", 24, 'data-intended="a hero pin"'),
  deep("w1", 16), deep("w2", 20),
  `<div id="leg" class="leg" data-part="legend">${svg(14)}<span class="sq" style="margin-left:2.5px"></span></div>`,
  `<div id="col" class="col rows">${[[200, 16], [200, 16], [198, 20]].map(([left, size]) => `<div class="r"><b>Name</b>${svg(size, `left:${left}px`)}</div>`).join("")}</div>`,
].join(""));

const IMG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'%3E%3Crect width='24' height='24'/%3E%3C/svg%3E";
/** What looks like a fault and is none */
const CLEAN = page("@keyframes spin{to{transform:rotate(360deg)}}", [
  heads("near", [16, 17, 16]),
  trail("one", [300, 301, 300]),
  trail("far", [300, 309, 300]),
  `<div id="tree" class="tree rows">${[10, 26, 10].map((left) => `<div class="r">${svg(16, `left:${left}px`)}</div>`).join("")}</div>`,
  `<div id="other" class="other" data-part="legend">${svg(16)}<span style="display:inline-block;width:16px;margin-left:3px">New</span><br>
    <span style="margin-left:6px">•</span><br><span style="display:inline-block;width:10px;margin-left:6px">7</span>
    ${svg(16, "margin-left:3px;opacity:0")}${svg(40, "margin-left:3px")}</div>`,
  `<div id="text" class="text" data-part="note">Alpha ${svg(16, "display:inline")}<br>Alpha <span style="margin-left:4px"></span>${svg(16, "display:inline")}</div>`,
  `<div id="spin" class="spin rows">${["", "animation:spin 1s linear -125ms infinite paused", ""].map((style) => `<div class="r">${svg(16, `left:300px;${style}`)}</div>`).join("")}</div>`,
  role("m1", "pic", 16), `<div id="m2" class="m2"><img data-part="pic" src="${IMG}" width="24" height="24"></div>`,
  role("t1", "tag", 16), role("t2", "tag on", 20),
  role("z1", "dot", 16, "", "transform:scale(.88)"), role("z2", "dot", 14), // shrunk to 14 px to the eye
].join(""));

const rows = (id, ...inner) => `<div id="${id}" class="${id}">${inner.join("")}</div>`;
const row = (id, more = "", attrs = "") => `<details id="${id}" ${more}><summary ${attrs}>Row ${id}</summary><p>Body</p></details>`;
/** Rows to open; CLICKS clicks them one after another */
const JUMPS = page(`#r1[open]>summary,#r7[open]>summary{padding-left:18px}
#r2[open]{margin:8px;border-radius:8px;outline:1px solid red}
#r3[open]>summary{outline:2px solid red}
#g4:has(#r5[open]) #r4{margin-left:8px}
#r8[open]>summary{padding-left:10.5px}
@keyframes slide{from{margin-left:30px}}#r6[open]{animation:slide 1s}`, [
  rows("g1", row("r1"), row("x1")),
  rows("g2", row("r2"), row("x2")),
  rows("g3", row("r3"), row("x3")),
  rows("g4", row("r4"), row("r5")),
  rows("g5", row("a1", 'name="acc" open'), row("a2", 'name="acc"')),
  rows("g7", row("r7", "", 'data-intended="it steps in"'), row("x7")),
  rows("g8", row("r8"), row("x8")),
  rows("g9", '<button class="g" id="gone" onclick="this.remove()">Go</button><button class="g">Stay</button>'),
  rows("g6", row("r6"), row("x6")),
].join(""));
const CLICKS = ["#r1>summary", "#r2>summary", "#r3>summary", "#r4>summary", "#r5>summary", "#a2>summary", "#r7>summary", "#r8>summary", "#gone", "#r6>summary"].map((click) => ({ click }));

/** Animations nothing should wait for: one driven by scrolling never ends, a toast ends after a minute */
const ENDLESS = page(`@keyframes grow{to{width:100px}}.bar,.toast{height:4px;width:1px;background:#000}
.bar{animation:grow linear;animation-timeline:scroll()}.toast{animation:grow 60s}`,
  '<div class="bar"></div><div class="toast"></div><details id="e1"><summary>Row</summary><p style="height:3000px">Body</p></details>');

/** 8000 list rows, one sign larger than the others on the same axis */
const MANY = page("li{display:flex;gap:8px;height:20px}", `<ul>${Array.from({ length: 8000 }, (_, at) =>
  `<li>${at === 5000 ? svg(20, "margin:0 -2px") : svg(16)}<span>Name</span><a>open</a></li>`).join("")}</ul>`);

// #1228 Part 4: left edges under each other, off by 1 to 40 px, and what only looks so
const lines = (id, offs) => `<div id="${id}">${offs.map((off) => `<p style="margin-left:${off}px">Row</p>`).join("")}</div>`;
const boxes = (id, css, widths, more = "") => `<div id="${id}" style="width:300px;${more}">${widths.map((w) => `<div><span style="display:inline-block;width:${w}px;${css}">12</span></div>`).join("")}</div>`;
const EDGES = page("", [
  lines("e0", [0, 0]), lines("e1", [0, 1]), lines("e6", [0, 6]), lines("e7", [0, 0, 0, 7]), lines("e40", [0, 0, 0, 40]), lines("several", [0, 0, 3, 3]),
  '<div id="stack"><h3>Title</h3><p style="margin-left:3px">Text</p></div>',
  '<div id="bars"><div style="height:6px;width:100px;background:#000"></div><div style="height:6px;width:100px;background:#000;margin:4px 0 0 3px"></div></div>',
  '<div id="meant"><p>Row</p><p style="margin-left:3px" data-intended="an indented reply">Row</p></div>',
  boxes("numbers", "", [40, 43], "text-align:right"), boxes("centred", "", [40, 46], "text-align:center"),
].join(""));

/** `shot <page> --breaks` in one temp folder, removed after the file's tests; env: the real one, a real Chrome needs it
 * → { lines (finds and the count), stdout, stderr }; html null: a page that is not there */
function shooter(realEnv) {
  const test = require("node:test"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
  const { execFile } = require("node:child_process"), { pathToFileURL } = require("node:url");
  let work;
  test.after(() => { if (work) try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return (name, html, { steps, known } = {}) => {
    if (!work) work = fs.mkdtempSync(path.join(os.tmpdir(), "trickster align é "));
    const file = (ext, text) => { const at = path.join(work, `${name}.${ext}`); if (text !== null) fs.writeFileSync(at, text); return at; };
    const args = [path.join(__dirname, "..", "..", "bin", "trickster.js"), "shot", pathToFileURL(file("html", html)).href, `${name}.png`, "--breaks"];
    if (steps) args.push("--steps", file("json", JSON.stringify(steps)));
    if (known) args.push("--known", file("txt", known.join("\n")));
    const env = { ...realEnv, TEMP: work, TMP: work, TMPDIR: work };
    delete env.TRICKSTER_BROWSER;
    return new Promise((resolve) => {
      const child = execFile(process.execPath, args, { cwd: work, env, encoding: "utf8", windowsHide: true, timeout: 90000 }, (error, stdout, stderr) => {
        child.kill();
        resolve({ stdout, stderr, lines: stdout.split(/\r?\n/).filter((line) => /^(break|note|old|breaks):/.test(line)) });
      });
    });
  };
}

module.exports = { FAULTS, CLEAN, JUMPS, CLICKS, ENDLESS, MANY, EDGES, shooter };

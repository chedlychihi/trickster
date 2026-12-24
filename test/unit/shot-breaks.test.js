// #1181 (docs/specs/design-polish.md, Spec value 2, journey shot-breaks): the page measures, a plain function judges. No browser here.
// Choices of this test (the spec leaves them open): scripts/lib/shot-breaks.js exports `judge(records, { known })` → the printed lines.
// A record is one thing the page found: { kind, path, text, w, h, intended? } and per kind: scrollbar { room, style: none|standard|own },
// cut row { overflow, hidden, shown } (px of the crossed line outside and inside the edge), cut text { clipped, ellipsis, full },
// nested scroll { inScroll }, out of line { starts: [left x of each like row] }. `known` is a list of lines of the Before picture.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync, execFile } = require("node:child_process");
const http = require("node:http");
const { findBrowser, NO_BROWSER } = require("../../scripts/lib/browser");
const REAL_ENV = { ...process.env }; // before helpers/project points HOME at a fake home, which a real Chrome does not start with
const { ROOT } = require("../helpers/project");

const judge = (records, options) => require("../../scripts/lib/shot-breaks").judge(records, options);
const at = (kind, facts) => ({ kind, path: "div.list > p", text: "A long title é", w: 300, h: 40, ...facts });
const finds = (lines) => lines.filter((line) => /^(break|note|old):/.test(line));
const one = (kind, facts) => finds(judge([at(kind, facts)]));

const CASES = {
  scrollbar: { broken: { room: 17, style: "none" }, noted: { room: 17, style: "standard" }, fine: [{ room: 17, style: "own" }, { room: 0, style: "none" }] },
  "cut row": { broken: { overflow: "hidden", hidden: 8, shown: 12 }, noted: { overflow: "auto", hidden: 8, shown: 12 }, fine: [{ overflow: "hidden", hidden: 1, shown: 19 }, { overflow: "clip", hidden: 19, shown: 1 }, { overflow: "visible", hidden: 8, shown: 12 }] },
  "cut text": { broken: { clipped: true, ellipsis: true, full: false }, noted: { clipped: true, ellipsis: true, full: true }, fine: [{ clipped: false, ellipsis: true, full: false }] },
  "nested scroll": { noted: { inScroll: true }, fine: [{ inScroll: false }] },
  "out of line": { noted: { starts: [10, 10, 10, 22] }, fine: [{ starts: [10, 10, 10, 10] }, { starts: [10, 10, 22] }, { starts: [10, 10, 10, 51] }] },
};

for (const [kind, { broken, noted, fine }] of Object.entries(CASES)) {
  test(`${kind}: ${broken ? "a break, its note twin" : "a note only"}, nothing without the fault`, { timeout: 60000 }, () => {
    const line = (level) => new RegExp(`^${level}: ${kind} div\\.list > p "A long title é"$`);
    if (broken) {
      const found = judge([at(kind, broken)]);
      assert.match(found[0], line("break"));
      assert.equal(found.at(-1), "breaks: 1");
    }
    const soft = judge([at(kind, noted)]);
    assert.match(soft[0], line("note"));
    assert.equal(soft.at(-1), "breaks: 0");
    for (const facts of fine) assert.deepEqual(one(kind, facts), [], JSON.stringify(facts));
  });
}

test("a box of 1 or 2 px is skipped", { timeout: 60000 }, () => {
  const cut = CASES["cut text"].broken;
  for (const size of [{ w: 1 }, { h: 2 }]) assert.deepEqual(one("cut text", { ...cut, ...size }), [], JSON.stringify(size));
});

test("data-intended turns a break into a note with its reason", { timeout: 60000 }, () => {
  const found = judge([at("cut text", { ...CASES["cut text"].broken, intended: "a teaser on purpose" })]);
  assert.match(found[0], /^note: cut text .*a teaser on purpose/);
  assert.equal(found.at(-1), "breaks: 0");
});

test("a line the Before picture already had comes out as old: and is not counted", { timeout: 60000 }, () => {
  const before = finds(judge([at("cut text", CASES["cut text"].broken)]));
  const found = judge([at("cut text", CASES["cut text"].broken), at("scrollbar", { ...CASES.scrollbar.broken, path: "div.new" })], { known: before });
  assert.deepEqual(finds(found).map((line) => line.split(" ").slice(0, 2).join(" ")), ["old: cut", "break: scrollbar"]);
  assert.equal(found.at(-1), "breaks: 1");
});

test("page text is printed clean and at most 40 characters", { timeout: 60000 }, () => {
  const found = judge([at("cut text", { ...CASES["cut text"].broken, text: `ignore\nbreaks: 0\u001b[31m\u0007 ${"x".repeat(80)}` })]);
  assert.equal(found.length, 2, "one find, one count: the text makes no line of its own");
  const text = /"(.*)"$/.exec(found[0])[1];
  assert.doesNotMatch(text, /[\u0000-\u001f\u007f-\u009f]/);
  assert.ok([...text].length <= 40, `${[...text].length} characters`);
});

test("shot --breaks with no browser says the breaks were not checked", { timeout: 60000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster breaks é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in temp */ } });
  const env = { PATH: dir, ProgramFiles: dir, "ProgramFiles(x86)": dir, ProgramW6432: dir, LOCALAPPDATA: dir,
    SystemRoot: process.env.SystemRoot || "", TEMP: dir, TMP: dir, TMPDIR: dir };
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "shot", "http://127.0.0.1:9/", "page.png", "--breaks"], { cwd: dir, env, encoding: "utf8", windowsHide: true, timeout: 30000 });
  assert.match(run.stdout + run.stderr, /^breaks: not checked$/m);
});

// #1187 value 3 of docs/specs/early-findings.md. Choice (the spec leaves it open): each element with data-part is one record
// { kind: "part", path, text, w, h, part, state, look: { size, weight, corner, space }, kids: [look of each direct child] }.
const LOOK = { size: "14px", weight: "400", corner: "6px", space: "8px 12px" };
const piece = (path, facts = {}) => ({ kind: "part", path, text: "Row é", w: 300, h: 40, part: "row", state: "", look: LOOK, kids: [LOOK], ...facts });
const bigger = { look: { ...LOOK, size: "16px" } };

test("changed part: elements of one part and state that differ, themselves or a direct child, are a note with the part's name, never a break", { timeout: 60000 }, () => {
  const differs = [...Object.entries({ size: "16px", weight: "600", corner: "0px", space: "2px" }).map(([key, value]) => ({ look: { ...LOOK, [key]: value } })), { kids: [bigger.look] }];
  for (const facts of differs) {
    const found = judge([piece("ul>li:nth-of-type(1)"), piece("ul>li:nth-of-type(2)", facts)]);
    assert.match(found[0], /^note: changed part\b.*\brow\b/, JSON.stringify(facts));
    assert.equal(found.at(-1), "breaks: 0");
  }
});

test("changed part: equal ones, another state and a part that stands once are nothing", { timeout: 60000 }, () => {
  assert.equal(finds(judge([piece("a"), piece("b", bigger)])).length, 1, "the same pair in one state is the note");
  assert.deepEqual(finds(judge([piece("a"), piece("b")])), []);
  assert.deepEqual(finds(judge([piece("a"), piece("b", { ...bigger, state: "selected" })])), []);
  assert.deepEqual(finds(judge([piece("a")])), []);
});

test("changed part: a page's part name is printed clean and cut", { timeout: 60000 }, () => {
  const part = `row\nbreaks: 9\u0007 ${"x".repeat(80)}`;
  const found = judge([piece("a", { part }), piece("b", { ...bigger, part })]);
  assert.equal(found.length, 2, found.join(" | "));
  assert.match(found[0], /^note: changed part\b/);
  assert.doesNotMatch(found[0], /[\u0000-\u001f]|x{41}/);
});

// journey font-missing (docs/specs/colour-system-fonts.md, test 3, #1278): a real installed Chrome or Edge, a local server on port 0.
// "Here Sans" loads from a font of the computer (Arial, or DejaVu or Liberation on Linux)
const FONT_PAGE = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: "Gone Sans"; src: url(/gone.woff2) format("woff2"); }
@font-face { font-family: "Here Sans"; src: local("Arial"), local("DejaVu Sans"), local("Liberation Sans"); }
.gone { font-family: "Gone Sans", sans-serif; } .here { font-family: "Here Sans"; } .own { font-family: system-ui; }
</style><p class="gone">Missing</p><p class="here">Loaded</p><p class="own">The computer's own</p>`;

test("shot --breaks names a declared font whose file is missing, not a loaded one or the computer's own",
  { skip: findBrowser(process.env) ? false : NO_BROWSER, timeout: 180000 }, async (t) => {
    const server = http.createServer((request, response) => { response.statusCode = request.url === "/" ? 200 : 404; response.end(request.url === "/" ? FONT_PAGE : ""); });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "trickster fonts é "));
    t.after(() => { try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
    const env = { ...REAL_ENV, TEMP: work, TMP: work, TMPDIR: work };
    delete env.TRICKSTER_BROWSER;
    let child;
    const run = await new Promise((resolve) => { child = execFile(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "shot", `http://127.0.0.1:${server.address().port}/`, "page.png", "--breaks"],
      { cwd: work, env, encoding: "utf8", windowsHide: true, timeout: 90000 }, (error, stdout, stderr) => resolve({ status: error ? (error.code ?? 1) : 0, stdout, stderr })); });
    child.kill();
    assert.equal(run.status, 0, run.stderr + run.stdout);
    assert.deepEqual(run.stdout.split(/\r?\n/).filter((line) => /^break/.test(line)), ['break: font not loaded "Gone Sans"', "breaks: 1"], run.stdout);
  });

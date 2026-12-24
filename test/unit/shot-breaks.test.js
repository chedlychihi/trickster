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

// #1322 (docs/specs/measured-alignment.md, journeys sign-finds and jumps-open): the real CLI on a real browser, one run a page.
const { pathToFileURL } = require("node:url");
const { FAULTS, CLEAN, JUMPS, CLICKS, ENDLESS, MANY } = require("../helpers/align-pages");
const REAL = { skip: findBrowser(process.env) ? false : NO_BROWSER, timeout: 120000 };

let work;
test.after(() => { if (work) try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });

/** `shot <page> --breaks` → { lines (finds and the count), stdout, stderr }; html null: a page that is not there */
function shoot(name, html, { steps, known } = {}) {
  if (!work) work = fs.mkdtempSync(path.join(os.tmpdir(), "trickster align é "));
  const file = (ext, text) => { const at = path.join(work, `${name}.${ext}`); if (text !== null) fs.writeFileSync(at, text); return at; };
  const args = [path.join(ROOT, "bin", "trickster.js"), "shot", pathToFileURL(file("html", html)).href, `${name}.png`, "--breaks"];
  if (steps) args.push("--steps", file("json", JSON.stringify(steps)));
  if (known) args.push("--known", file("txt", known.join("\n")));
  const env = { ...REAL_ENV, TEMP: work, TMP: work, TMPDIR: work };
  delete env.TRICKSTER_BROWSER;
  return new Promise((resolve) => {
    const child = execFile(process.execPath, args, { cwd: work, env, encoding: "utf8", windowsHide: true, timeout: 90000 }, (error, stdout, stderr) => {
      child.kill();
      resolve({ stdout, stderr, lines: stdout.split(/\r?\n/).filter((line) => /^(break|note|old|breaks):/.test(line)) });
    });
  });
}
// one run a page, shared by the tests that read it
const runs = {};
const once = (name, ...rest) => (runs[name] ??= shoot(name, ...rest));
const faults = () => once("faults", FAULTS);
const jumps = () => once("jumps", JUMPS, { steps: CLICKS });
const about = async (run, mark) => (await run()).lines.filter((line) => line.includes(mark));

const card1 = "div.card:nth-of-type(1)>";
const SIGNS = {
  "three row heads of 16, 18 and 20 px are one break, smallest then largest": ["div#heads>", 'break: sign size div#heads>details:nth-of-type(1)>summary>svg "" (16.0px, 20.0px at div#heads>details:nth-of-type(3)>summary>svg)'],
  "a sign 2.5 px off its column in two like cards is one break": [".ku3", `break: off axis ${card1}div.ku3:nth-of-type(1)>div.fs>svg "" (2.5px from div#cards>${card1}div.kev:nth-of-type(2)>svg)`],
  "a trailing sign 4 px off the signs of the other rows is a break": ["div#trail>", 'break: off axis div#trail>div.r:nth-of-type(1)>span.x:nth-of-type(2) "›" (4.0px from div#trail>div.r:nth-of-type(2)>span.x:nth-of-type(2))'],
  "two sizes under one data-part are a break, and no changed-part line beside it": ["div#s1>", 'break: sign size div#s1>svg "" (16.0px, 18.5px at div#s2>svg)'],
  "two paths that read the same are lengthened until they differ": ["div#w1>", 'break: sign size div#w1>i>i>i>svg "" (16.0px, 20.0px at div#w2>i>i>i>svg)'],
  "an axis fault with a drawn box is a note": ["div#leg>", 'note: off axis div#leg>svg "" (2.5px from div#leg>span.sq)'],
  "two sizes in a column that is no head and no role are a note": ["div#col>", 'note: sign size div#col>div.r:nth-of-type(1)>svg "" (16.0px, 20.0px at div#col>div.r:nth-of-type(3)>svg)'],
};
for (const [name, [mark, line]] of Object.entries(SIGNS)) test(`sign finds: ${name}`, REAL, async () => assert.deepEqual(await about(faults, mark), [line], (await faults()).stdout));

test("sign finds: data-intended turns a break into a note with its reason", REAL, async () => {
  const found = await about(faults, "div#p1>");
  assert.equal(found.length, 1, (await faults()).stdout);
  assert.match(found[0], /^note: sign size div#p1>svg "" \(16\.0px, 24\.0px at div#p2>svg\).*a hero pin/);
});

test("sign finds: each fault is one line and nothing else is printed", REAL, async () => {
  const { lines, stdout } = await faults();
  assert.equal(lines.length, Object.keys(SIGNS).length + 2, stdout);
  assert.equal(lines.at(-1), "breaks: 5", stdout);
});

test("sign finds: a break the Before picture had comes out as old:", REAL, async () => {
  const before = (await faults()).lines.filter((line) => line.startsWith("break: "));
  const { lines, stdout } = await shoot("known", FAULTS, { known: before });
  assert.equal(lines.filter((line) => line.startsWith("old: ")).length, 5, stdout);
  assert.equal(lines.at(-1), "breaks: 0", stdout);
});

// green before the build: it guards against false alarms
test("sign finds: a clean page with its look-alikes gives no line at all", REAL, async () => {
  const { lines, stdout } = await shoot("clean", CLEAN);
  assert.deepEqual(lines, ["breaks: 0"], stdout);
});

test("jumps open: a row whose text moves 8 px when opened is named with both values", REAL, async () => {
  assert.deepEqual(await about(jumps, "#r1>"), ["break: jumps open #r1>summary (text left 10.0 to 18.0)"], (await jumps()).stdout);
});

test("jumps open: margin, radius and outline that come with opening, on the head's parent, are one break", REAL, async () => {
  const found = await about(jumps, "#r2>");
  assert.equal(found.length, 1, (await jumps()).stdout);
  assert.match(found[0], /^break: jumps open #r2>summary \(/);
  for (const value of [/margin/, /radius/, /outline/, /text left 10\.0 to /]) assert.match(found[0], value);
});

test("jumps open: an outline on the head itself is a break", REAL, async () => {
  const found = await about(jumps, "#r3>");
  assert.match(found[0] || "", /^break: jumps open #r3>summary \([^;]*outline[^;]* to [^;]*\)$/, (await jumps()).stdout);
});

test("jumps open: data-intended makes it a note with its reason", REAL, async () => {
  assert.match((await about(jumps, "#r7>"))[0] || "", /^note: jumps open #r7>summary .*it steps in/, (await jumps()).stdout);
});

test("jumps open: a head its click removes is said to be not compared", REAL, async () => {
  assert.deepEqual(await about(jumps, "#gone"), ["note: jumps open not compared #gone (gone after the click)"], (await jumps()).stdout);
});

// r4: a later click shifts it; r5 only grows; a2: a row above closes; r8: 0.5 px; r6: still moving when the last step ends
test("jumps open: clicks after each other, a row closing above, 0.5 px and a finished animation give no jump", REAL, async () => {
  const { lines, stdout } = await jumps();
  assert.deepEqual(lines.map((line) => /#[\w>]+/.exec(line)?.[0]).filter(Boolean), ["#r1>summary", "#r2>summary", "#r3>summary", "#r7>summary", "#gone"], stdout);
  assert.equal(lines.at(-1), "breaks: 3", stdout);
});

// green before the build: the measuring before a click must not swallow the step's own error
test("jumps open: a step whose selector has no element stops with its error and breaks: not checked", REAL, async () => {
  const run = await shoot("noelement", JUMPS, { steps: [{ click: "#nope" }] });
  assert.match(run.stderr, /step 1 \(click "#nope"\): no element/);
  assert.match(run.stdout, /^breaks: not checked$/m);
});

test("shot --breaks on a page that did not load says not checked and prints no find", REAL, async () => {
  const run = await shoot("gone-page", null);
  assert.deepEqual(run.lines, ["breaks: not checked"], run.stdout + run.stderr);
});

test("shot --breaks measures beside a scroll-driven bar and a 60 s toast, with a clicked head too", REAL, async () => {
  const run = await shoot("endless", ENDLESS, { steps: [{ click: "#e1>summary" }] });
  assert.deepEqual(run.lines, ["breaks: 0"], run.stdout + run.stderr);
});
// the shot's own 60 s is the limit: a walk that grows with the square of the rows does not answer in it
test("sign finds: a page of 8000 list rows gets its breaks", REAL, async () => {
  const run = await shoot("many", MANY);
  const found = run.lines.filter((line) => / (sign size|off axis) /.test(line)); // a page past the picture's cap has older lines too
  assert.match(found.join(), /^break: sign size .*\(16\.0px, 20\.0px at [^,]*$/, run.stdout + run.stderr);
});
test("an intended pair with a larger gap leaves the real break under the same parent", { timeout: 60000 }, () => {
  const pair = (gap, intended) => ({ kind: "sign size", level: "break", gap, values: [16, 16 + gap], paths: [["div#a", "svg"], ["div#b", "svg"]], text: "", intended });
  const lines = judge([pair(2), pair(8, "a hero sign")]);
  assert.match(lines[0], /^break: sign size /, lines.join(" | "));
});

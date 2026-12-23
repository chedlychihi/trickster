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
const { spawnSync } = require("node:child_process");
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

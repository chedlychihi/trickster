// #1208 parts C and D (docs/features/reviews-and-building.md values 3 and 4, docs/features/reviews-and-building.md, Test plan "Journey old-tests").
// C: `trickster tests old <story>` and the ready check name the old tests a spec's `Gone or changed` entries hit.
// D: the end check and the ship refuse what still calls a gone thing, before anything is pushed. Run one part with
// `--test-name-pattern "^C:"` or `"^D:"`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("../helpers/project");
const { inbox, story } = require("../helpers/inbox-work");
const { scene, refused, names } = require("../helpers/ready-check");
const { specText } = require("../helpers/spec-ready");
const { sectionOf } = require("../helpers/probe-spec");
const { parallel } = require("../helpers/parallel-builds");
const { NAMES } = require("../helpers/ci-clock");
const { keys, commandHash } = require("../../scripts/lanes/approval");

const CLI = path.join(ROOT, "bin", "trickster.js");
const put = (root, files) => {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), Array.isArray(text) ? `${text.join("\n")}\n` : text);
  }
};
const commit = (dir, files, subject) => { put(dir, files); gitIn(dir, "add", "-A"); gitIn(dir, "commit", "-qm", subject); };

const PROBE = `${sectionOf().split("\n").slice(1).join("\n")}\nLoop: none: nothing here stays open`;
const table = (rows) => ["**Old tests**:", "", "| Test file | Do | What, or into which test | Part |", "|---|---|---|---|", ...rows.map((row) => `| ${row.join(" | ")} |`)].join("\n");
const sheet = (...parts) => ["| Part | One concern | Build items |", "|---|---|---|", ...parts.map(([part, items]) => `| ${part} | Concern ${part} | ${items} |`)].join("\n");
const touches = (gone, rows) => ["- `src/cart.js`", "", `**Gone or changed**: ${gone}`, "", ...(rows ? [table(rows)] : [])].join("\n");

/** Story #1 whose spec and `files` are committed on feature/x; p.old() runs `tests old 1` from the main checkout → { status, text } */
function searched(t, { gone, rows, files, extra = {} }) {
  const p = inbox(t, [story(1, { kind: "feature", link: { branch: "feature/x" } })]);
  p.git("branch", "dev", "main"); // the config's base (helpers/probe-spec.js): without it no gate finds a spec
  const spec = specText(1, { at: p.git("rev-parse", "main").trim().slice(0, 9), parts: { Touches: touches(gone, rows), "Design probe": PROBE } });
  commit(p.wt, { "docs/specs/old-calls.md": spec, ...files, ...extra }, "spec and tests");
  p.old = () => {
    const done = spawnSync(process.execPath, [CLI, "tests", "old", "1"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: p.env });
    return { status: done.status, text: `${done.stdout}${done.stderr}`.replace(/\\/g, "/") };
  };
  return p;
}

test("C: tests old names each unlisted file and line, helpers and their loaders too, and marks saved answers", { timeout: 300000 }, (t) => {
  const p = searched(t, {
    gone: "gone `story sweep` (A); gone `story set --tag` (A); changed `/api/plan` (A)",
    rows: [["`test/story/listed.test.js`", "update", "the new verb", "A"]],
    files: {
      "test/story/sweep.test.js": ["// sweep", 'p.ok("sweep");'],
      "test/story/tag.test.js": ['p.ok("set", "9", "--tag", "x");'],
      "test/dashboard/plan.test.js": ['const saved = fs.readFileSync(path.join(__dirname, "fixtures", "plan.json"));', 'const now = await get("/api/plan");'],
      "test/helpers/old.js": ['const sweep = (p) => p.ok("sweep");'],
      "test/story/via-helper.test.js": ['const { sweep } = require("../helpers/old");'],
      "test/story/listed.test.js": ['p.ok("sweep");'],
      "test/story/in-data.test.js": ['p.ok("sweep");'],
      "test/story/count.test.js": ['assert.equal(items.length, 3, "three lanes");'],
    },
    extra: { "docs/specs/old-calls-data.md": `# Old calls: the rows\n\nBelongs to \`old-calls.md\` (#1).\n\n${table([["`test/story/in-data.test.js`", "drop", "covered by sweep.test.js", "A"]])}\n` },
  });
  const { status, text } = p.old();
  assert.match(text, /test\/story\/sweep\.test\.js:2\b/, text);
  assert.match(text, /test\/story\/tag\.test\.js:1\b/);
  assert.match(text, /test\/dashboard\/plan\.test\.js:2\b/);
  names(text, /test\/dashboard\/plan\.test\.js/, /saved answers/);
  assert.match(text, /test\/helpers\/old\.js:1\b/);
  assert.match(text, /test\/story\/via-helper\.test\.js/, "the test that loads the helper");
  assert.doesNotMatch(text, /listed\.test\.js|in-data\.test\.js/, "files with a row, in the spec or its data file, are not printed");
  // the stated limit: a changed count the spec does not name is not found
  assert.doesNotMatch(text, /count\.test\.js/);
  assert.notEqual(status, null);
});

test("C: a whole sub-command or the word after story counts; a title, a comment, an event name, a lone flag and a longer word do not", { timeout: 300000 }, (t) => {
  const p = searched(t, {
    gone: "gone `story end` (A); gone `story set --tag` (A); changed `/api/plan` (A)",
    files: {
      "test/story/hit-first.test.js": ['p.ok("end", "4");'],
      "test/story/hit-array.test.js": ['run(["end", "4"]);'],
      "test/story/hit-after-story.test.js": ['spawnSync(process.execPath, [CLI, "story", "end"]);'],
      "test/story/miss-event.test.js": ['res.on("end", done);', 'child.once("end", done);'],
      "test/story/miss-title.test.js": ['test("end", { timeout: 1000 }, () => {});', "// end"],
      "test/story/miss-longer.test.js": ['p.ok("end-check");', 'get("/api/plan-more");'],
      "test/story/miss-flag.test.js": ['const flag = "--tag";'],
    },
  });
  const { text } = p.old();
  for (const name of ["hit-first", "hit-array", "hit-after-story"]) assert.match(text, new RegExp(`test/story/${name}\\.test\\.js:1\\b`), `${name}:\n${text}`);
  assert.doesNotMatch(text, /miss-/, text);
});

const FOUND = { "test/story/sweep.test.js": ['p.ok("sweep");'] };
const ENTRY = "gone `story sweep` (A)";

test("C: ready check: a spec over 3 build items needs the entries; `none:` with a reason is one", { timeout: 300000 }, (t) => {
  const p = scene(t);
  const parts = { Parts: sheet(["A", 4]), "Design probe": PROBE };
  p.spec({ parts });
  refused(p, /Gone or changed/);
  p.spec({ parts: { ...parts, Touches: ["- `src/cart.js`", "", "**Gone or changed**: none: this only adds a command"].join("\n") } });
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

test("C: ready check: a found file without a row, or a drop without a reason, stops the yes; an agreed spec goes on", { timeout: 300000 }, (t) => {
  const p = scene(t);
  commit(p.wt, FOUND, "old test");
  const spec = (rows, more = {}) => p.spec({ parts: { Touches: touches(ENTRY, rows), "Design probe": PROBE }, ...more });
  spec(null, { owner: "agreed" });
  const old = p.ready();
  assert.equal(old.status, 0, old.text);
  spec(null);
  refused(p, /test\/story\/sweep\.test\.js/);
  for (const Do of ["drop", "merge"]) {
    spec([["`test/story/sweep.test.js`", Do, "", "A"]]);
    refused(p, /sweep\.test\.js/, new RegExp(`\\b${Do}\\b`));
  }
  spec([["`test/story/sweep.test.js`", "drop", "the command is gone", "A"]]);
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

test("C: ready check: over 40 files for one entry says it is too wide", { timeout: 300000 }, (t) => {
  const p = scene(t);
  commit(p.wt, Object.fromEntries(Array.from({ length: 41 }, (_, n) => [`test/story/wide-${n}.test.js`, ['p.ok("sweep");']])), "41 old tests");
  p.spec({ parts: { Touches: touches(ENTRY, null), "Design probe": PROBE } });
  const done = p.ready();
  assert.match(done.text, /too wide, name it more exactly/, done.text);
});

// ---------- part D

const T = { timeout: 600000 };
const LANE = "node --test --test-timeout=60000";
const testFile = (...body) => ['const test = require("node:test");', 'test("é", { timeout: 60000 }, () => {', ...body, "});"];
/** a test whose call is only text to the search: its body never runs it */
const call = (text) => testFile(`  if (process.env.NEVER_SET_1208) ${text};`);
/** a test that leaves a mark in the worktree when it runs */
const marks = (name) => testFile(`  require("node:fs").writeFileSync(".trickster-count-${name}", "ran");`);

/**
 * Story #1 on feature/x: `old` is on the base, the spec (entries `gone`, table `rows`) on the branch. p.check(...args) is
 * the builder's end check → { status, out }; p.change(files) commits on the branch.
 */
function settling(t, { old, gone, rows }) {
  const lane = { name: "tests", command: LANE, files: ["test/**"], testGlob: "test/**/*.test.js" };
  const extra = { lanes: [lane], fallbackLane: "tests", work: { profiles: { normal: { builderCheck: "new", builderCheckOn: "pc" } } }, prGate: { ci: "github", requiredChecks: NAMES } };
  const p = parallel(t, extra);
  put(p.trust, { "approvals.json": JSON.stringify(Object.fromEntries([commandHash(LANE), ...keys(LANE, [], lane.testGlob)].map((key) => [key, true]))) });
  commit(p.main, old, "old tests");
  p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.story({ files: ["docs/specs/old-calls.md"], branch: "feature/x", tree: false });
  const spec = specText(1, { at: p.git("rev-parse", "main").trim().slice(0, 9), parts: { Parts: sheet(["A", 1], ["B", 1]), Touches: touches(gone, rows), "Design probe": PROBE } });
  p.change = (files, subject = "change") => commit(p.wt, files, subject);
  p.change({ "docs/specs/old-calls.md": spec }, "spec");
  p.check = (...args) => { const run = p.run("check", ["--no-post", "--story", "1", ...args]); return { status: run.status, out: `${run.stdout}\n${run.stderr}`.replace(/\\/g, "/") }; };
  p.ran = (name) => fs.existsSync(path.join(p.wt, `.trickster-count-${name}`));
  return p;
}

/** Story #1 with the part steps A and B → ok(...story args) */
function addParts(p) {
  const ok = (...args) => { const run = p.run("story", args); assert.equal(run.status, 0, run.stderr); };
  ok("set", "1", "--done-when", "the verbs are new");
  for (const part of ["A", "B"]) ok("step", "add", "1", "task", `Part ${part}: x`, "--serves", "1");
  return ok;
}

test("D: one old call left: the end check and the ship refuse it before anything is pushed; an added `is gone` line and a keep file pass", T, (t) => {
  const p = settling(t, {
    old: { "test/sweep.test.js": call('p.ok("sweep")'), "test/kept.test.js": call('p.refused("sweep")') },
    gone: ENTRY,
    rows: [["`test/sweep.test.js`", "update", "the new verb", "A"], ["`test/kept.test.js`", "keep", "it asks for the refusal", "A"]],
  });
  p.change({ "test/gone.test.js": call('p.fails("sweep")') }, "is gone");
  const refusal = /test\/sweep\.test\.js:3 still calls "story sweep": update, drop or merge it, or give it a keep row/;
  const checked = p.check();
  assert.equal(checked.status, 1, checked.out);
  assert.match(checked.out, refusal);
  assert.doesNotMatch(checked.out, /(kept|gone)\.test\.js:\d+ still calls/);
  const shipped = p.run("ship", [...p.args, "--story", "1"]);
  assert.notEqual(shipped.status, 0, `${shipped.stdout}${shipped.stderr}`);
  assert.match(`${shipped.stdout}\n${shipped.stderr}`, refusal);
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "for-each-ref", "refs/heads/feature/x").trim(), "", "nothing was pushed");
  p.change({ "test/sweep.test.js": call('p.ok("end")') }, "the new verb");
  const green = p.check();
  assert.equal(green.status, 0, green.out);
});

test("D: --part judges those parts only; its green run is built only while another part is open", T, (t) => {
  const p = settling(t, {
    old: { "test/sweep.test.js": call('p.ok("sweep")'), "test/tally.test.js": call('p.ok("tally")') },
    gone: "gone `story sweep` (A); gone `story tally` (B)",
    rows: [["`test/sweep.test.js`", "update", "the new verb", "A"], ["`test/tally.test.js`", "update", "the new verb", "B"]],
  });
  // a part's ship judges its own part only, while another part is open
  const ok = addParts(p);
  const shipped = p.run("ship", [...p.args, "--story", "1", "--part", "A"]);
  const told = `${shipped.stdout}\n${shipped.stderr}`.replace(/\\/g, "/");
  assert.match(told, /sweep\.test\.js:3 still calls/, told);
  assert.doesNotMatch(told, /tally\.test\.js:\d+ still calls/, told);
  assert.match(p.check().out, /add --part <letter>/, "the refusal says how one part is checked");
  assert.match(p.check("--part", "Z").out, /--part Z: no part of #1/);
  p.change({ "test/sweep.test.js": call('p.ok("end")') }, "part A");
  const whole = p.check();
  assert.equal(whole.status, 1, whole.out);
  assert.match(whole.out, /tally\.test\.js:3 still calls "story tally"/);
  const part = p.check("--part", "A");
  assert.equal(part.status, 0, part.out);
  assert.doesNotMatch(part.out, /tally\.test\.js:\d+ still calls/);
  const head = gitIn(p.wt, "rev-parse", "HEAD").trim();
  const hook = (input) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], {
    input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } });
  const message = `DONE: built é\nNot run: none\nProcesses left: none\nfact: built branch=feature/x commit=${head} part=A`;
  assert.equal(hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:builder", prompt: "Job card on story #1, branch feature/x." } }).status, 0);
  const hand = hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_type: "trickster:builder", agent_id: "b1", tool_input: { message } });
  assert.equal(hand.status, 0, `built while part B is open: ${hand.stderr}`);
  const whole2 = p.run("ship", [...p.args, "--story", "1"]);
  assert.match(`${whole2.stdout}\n${whole2.stderr}`.replace(/\\/g, "/"), /tally\.test\.js:3 still calls[\s\S]*add --part <letter>/, "the ship without --part judges all");
  const list = path.join(p.main, ".trickster", "stories.json"), stories = JSON.parse(fs.readFileSync(list, "utf8")); // ticked in the list: a tick needs an approval (#1427)
  Object.assign(stories.items[0].steps.find((one) => one.id === 2), { done: true, doneAt: new Date().toISOString() }); fs.writeFileSync(list, JSON.stringify(stories));
  const last = hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_type: "trickster:builder", agent_id: "b1", tool_input: { message } });
  assert.equal(last.status, 2, `no other part open: a part run proves no build: ${last.stderr}`);
  assert.match(last.stderr, /trickster check --no-post --story 1/);
});

test("D: a changed thing only asks for a row", T, (t) => {
  const old = { "test/plan.test.js": call('get("/api/plan")') };
  const bare = settling(t, { old, gone: "changed `/api/plan` (A)", rows: null });
  const refusedRun = bare.check();
  assert.equal(refusedRun.status, 1, refusedRun.out);
  assert.match(refusedRun.out, /test\/plan\.test\.js:3 .*\brow\b/);
  bare.change({ "docs/specs/old-calls.md": fs.readFileSync(path.join(bare.wt, "docs", "specs", "old-calls.md"), "utf8")
    .replace("**Gone or changed**: changed `/api/plan` (A)", `$&\n\n${table([["`test/plan.test.js`", "update", "the new answer", "A"]])}`) }, "row");
  const listed = bare.check();
  assert.equal(listed.status, 0, listed.out);
});

test("D: the end check runs the files of its part's rows, keep too", T, (t) => {
  const p = settling(t, { old: { "test/kept.test.js": marks("kept"), "test/other.test.js": marks("other") }, gone: ENTRY,
    rows: [["`test/kept.test.js`", "keep", "still true", "A"], ["`test/other.test.js`", "keep", "still true", "B"]] });
  addParts(p);
  const run = p.check("--part", "A");
  assert.equal(run.status, 0, run.out);
  assert.equal(p.ran("kept"), true, run.out);
  assert.equal(p.ran("other"), false, "a row of another part");
});

test("D: over 20 row files the end check names them and leaves them to GitHub", T, (t) => {
  const many = Array.from({ length: 21 }, (_, n) => `test/row-${n}.test.js`);
  const p = settling(t, { old: Object.fromEntries(many.map((file, n) => [file, marks(`row${n}`)])), gone: ENTRY,
    rows: many.map((file) => [`\`${file}\``, "keep", "still true", "A"]) });
  const run = p.check();
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /test\/row-20\.test\.js/);
  assert.match(run.out, /GitHub/);
  assert.equal(many.some((_, n) => p.ran(`row${n}`)), false, "none ran on this PC");
});

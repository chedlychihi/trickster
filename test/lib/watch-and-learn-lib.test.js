// #329 Watch and learn, the shared pieces (docs/features/how-trickster-learns.md): notTheUser's new home, the `learn` config
// keys, the `learned` fact kind, locating the transcript, and the path guided-collab records.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN } = require("../helpers/project");
const { learnProject, conversation, HOUR } = require("../helpers/learn");

const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const folderOf = (dir) => fs.realpathSync.native(dir).replace(/[^A-Za-z0-9]/g, "-");

test("notTheUser: the frames count at the start only; a pasted frame mid-text is the user", () => {
  const { notTheUser } = lib("not-the-user");
  assert.equal(notTheUser("Another Claude session sent a message:\nhi"), true);
  assert.equal(notTheUser("  <task-notification>done</task-notification>"), true);
  assert.equal(notTheUser('<agent-message from="builder">done</agent-message>'), true);
  assert.equal(notTheUser('look at this <agent-message from="x"> pasted'), false, "the #328 bug");
  assert.equal(notTheUser("is it running?"), false);
  assert.equal(notTheUser(""), false);
});

test("guided-collab takes notTheUser from scripts/lib/not-the-user.js, no copy", () => {
  const source = fs.readFileSync(path.join(ROOT, "scripts", "hooks", "guided-collab.js"), "utf8");
  assert.match(source, /not-the-user/);
  assert.doesNotMatch(source, /includes\("<agent-message from="\)/);
});

test("learn config keys: defaults, bad values named, config.js stays under 260 lines", () => {
  const { withDefaults, validateConfig } = lib("config");
  assert.deepEqual(withDefaults({ version: 1, trickster: PIN }).learn, { enabled: true, minFindings: 3, maxIdeas: 3, tokenCap: 12000, timeoutSeconds: 60 });
  assert.equal(withDefaults({ version: 1, trickster: PIN, learn: { minFindings: 5 } }).learn.maxIdeas, 3, "a partial block keeps the other defaults");
  assert.ok(validateConfig({ version: 1, trickster: PIN, learn: { enabled: "yes" } }).some((e) => /learn\.enabled/.test(e)));
  assert.ok(validateConfig({ version: 1, trickster: PIN, learn: { tokenCap: 0 } }).some((e) => /learn\.tokenCap/.test(e)));
  assert.ok(validateConfig({ version: 1, trickster: PIN, learn: { bogus: 1 } }).some((e) => /learn\.bogus/.test(e)));
  assert.ok(fs.existsSync(path.join(ROOT, "scripts", "lib", "config-learn.js")), "the keys live in config-learn.js");
  assert.ok(fs.readFileSync(path.join(ROOT, "scripts", "lib", "config.js"), "utf8").split("\n").length <= 260);
});

test("learned is a storyless fact kind that problemOf accepts", () => {
  const facts = require(path.join(ROOT, "scripts", "story", "facts.js"));
  assert.ok(facts.KINDS.includes("learned") || facts.STORYLESS.includes("learned"));
  assert.ok(facts.STORYLESS.includes("learned"));
  assert.equal(facts.problemOf({ kind: "learned", story: null, data: { pack: "h", windows: 3, counts: { "status-question": 3 }, filed: 1, refused: 0 } }), null);
});

test("transcript order: --transcript, the recorded path, the cwd folder, the main checkout, none", (t) => {
  const p = learnProject(t);
  const mk = (name, dir, text, age = 0) => {
    const file = path.join(dir, name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, `${conversation([text]).lines.join("\n")}\n`);
    const when = new Date(Date.now() - age);
    fs.utimesSync(file, when, when);
    return file;
  };
  const projects = path.join(p.claude, "projects");
  const wtDir = path.join(projects, folderOf(p.wt));
  const mainDir = path.join(projects, folderOf(p.main));
  const seen = (args) => { const done = p.learn(args); assert.equal(done.status, 0, done.stderr); return done.stdout + done.packText; };

  assert.match(seen([]), /no transcript found/, "none");
  mk("m.jsonl", mainDir, "FROMMAIN");
  assert.match(seen([]), /FROMMAIN/, "the main checkout's folder");
  mk("w.jsonl", wtDir, "FROMCWD");
  assert.match(seen([]), /FROMCWD/, "the cwd's folder before the main checkout");
  const elsewhere = mk("recorded.jsonl", path.join(p.scratch, "elsewhere é"), "FROMRECORD");
  const hook = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "guided-collab.js")], {
    input: JSON.stringify({ prompt: "is it running?", session_id: "s-1", transcript_path: elsewhere, cwd: fs.realpathSync.native(p.wt) }),
    encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: p.wt },
  });
  assert.equal(hook.status, 0, hook.stderr);
  const recorded = JSON.parse(fs.readFileSync(path.join(p.state, "transcript-path.json"), "utf8"));
  assert.equal(recorded[fs.realpathSync.native(p.wt)].path, elsewhere, "keyed by the payload's cwd");
  assert.match(seen([]), /FROMRECORD/, "the recorded path before the folders");
  const flagged = mk("flag.jsonl", p.scratch, "FROMFLAG");
  assert.match(seen(["--transcript", flagged]), /FROMFLAG/, "the flag first");
});

test("guided-collab keeps one entry per cwd: a second session in another cwd does not overwrite", (t) => {
  const p = learnProject(t);
  const send = (cwd, session, file) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "guided-collab.js")], {
    input: JSON.stringify({ prompt: "hello", session_id: session, transcript_path: file, cwd }), encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: p.wt },
  });
  send("C:\\one", "s-1", "C:\\t\\one.jsonl");
  send("C:\\two", "s-2", "C:\\t\\two.jsonl");
  send("C:\\one", "s-3", "C:\\t\\three.jsonl");
  const recorded = JSON.parse(fs.readFileSync(path.join(p.state, "transcript-path.json"), "utf8"));
  assert.equal(recorded["C:\\one"].path, "C:\\t\\three.jsonl", "the latest session of a cwd");
  assert.equal(recorded["C:\\two"].path, "C:\\t\\two.jsonl");
});

test("a transcript older than 12 h is not the current session", (t) => {
  const p = learnProject(t);
  const dir = path.join(p.claude, "projects", folderOf(p.wt));
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "old.jsonl");
  fs.writeFileSync(file, `${conversation(["OLDONE"]).lines.join("\n")}\n`);
  const old = new Date(Date.now() - 20 * HOUR);
  fs.utimesSync(file, old, old);
  const done = p.learn([]);
  assert.equal(done.status, 0);
  assert.match(done.stdout + done.stderr, /no transcript found/);
});

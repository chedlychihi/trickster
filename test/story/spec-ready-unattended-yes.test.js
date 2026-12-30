// #1406 (docs/features/reviews-and-building.md, "spec-ready --agreed while unattended"): the yes needs a recorded answer of the owner's,
// newer than the critic's read. By day: test/story/spec-ready-agreed.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { inbox, idea } = require("../helpers/inbox-work");
const { readySpec } = require("../helpers/spec-ready");
const { seedState, entry } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

// `\)?`: the CLI prints "#1:" as "<title> (#1):"
const LINE = /#1\)?: unattended and no answer of yours is recorded since the critic read this spec: record it \(trickster story log 1 --kind decision --source "<their words>" "<what>"\), or use --unattended/;

const yesWith = (p) => (flag) => { const done = p.cli(["spec-ready", "1", flag]); return { status: done.status, text: `${done.stdout}${done.stderr}` }; };

/** A story whose spec the critic has read, at night. The fact is recorded here (a critic start would want a first round) and the log entries follow it, so no case hangs on the clock's second */
function critiqued(t, log = []) {
  const p = inbox(t, [idea(1, { kind: "feature", link: { branch: "feature/x" }, log })]);
  const draft = readySpec(p, 1, { branch: "feature/x", critique: false });
  p.record(1, "critiqued", { branch: "feature/x", commit: draft.sha, spec: "docs/specs/ready-1.md", findings: 1 });
  readySpec(p, 1, { branch: "feature/x", at: draft.sha.slice(0, 9), owner: null });
  seedState(trustDir(p.main), { nightRun: entry("12:00") });
  const say = (source, ...mark) => { const done = p.cli(["log", "1", "--kind", "decision", ...mark, "--source", source, "a choice é"]); assert.equal(done.status, 0, done.stderr); };
  return { p, draft, say, yes: yesWith(p) };
}

test("#1490 unattended-yes: a critic read whose time cannot be read gives no yes", { timeout: 120000 }, (t) => {
  const { p, say, yes } = critiqued(t);
  say("their words é");
  const file = path.join(p.main, ".trickster", "facts.jsonl");
  const lines = fs.readFileSync(file, "utf8").split("\n").map((line) => (line.includes('"critiqued"') ? JSON.stringify({ ...JSON.parse(line), ts: "unread" }) : line));
  fs.writeFileSync(file, lines.join("\n"));
  const done = yes("--agreed");
  assert.notEqual(done.status, 0, done.text);
  assert.match(done.text, LINE);
});

for (const [what, mark] of [["a first-round mark", ["--first-round"]], ["an idea entry", ["--idea", "a wish é"]]]) {
  test(`unattended-yes: ${what} alone is no yes to the finished spec`, { timeout: 120000 }, (t) => {
    const { say, yes } = critiqued(t);
    say("their words é", ...mark);
    const refused = yes("--agreed");
    assert.notEqual(refused.status, 0, refused.text);
    assert.match(refused.text, LINE);
  });
}

test("unattended-yes: --agreed waits for the owner's own answer, newer than the critic's read", { timeout: 120000 }, (t) => {
  const early = { at: "2026-01-01T00:00:00.000Z", type: "decision", kind: "decision", source: "an answer from before the critic é", text: "a choice é" };
  const { p, draft, say, yes } = critiqued(t, [early]);
  const file = path.join(p.wt, "docs", "specs", "ready-1.md");
  const before = fs.readFileSync(file, "utf8");

  for (const flag of ["--agreed", "--unattended"]) assert.notEqual(yes(flag).status, 0, `${flag} with no answer and no first round`);
  say("orchestrator: took the recommended one");
  say("unattended: docs/specs/ready-1.md:3");
  const refused = yes("--agreed");
  assert.notEqual(refused.status, 0, refused.text);
  assert.match(refused.text, LINE);
  assert.equal(fs.readFileSync(file, "utf8"), before, "the spec is unchanged");

  say("yes, take it é");
  // a later builder's read is not the critic's: the answer still counts
  const store = require("../../scripts/story/store").openStore(p.main);
  assert.equal(store.record({ story: "1", kind: "critiqued", by: "claude", data: { branch: "feature/x", commit: draft.sha, spec: "docs/specs/ready-1.md", findings: 0, pass: "builder" } }).error, undefined);
  const agreed = yes("--agreed");
  assert.equal(agreed.status, 0, agreed.text);
  assert.match(fs.readFileSync(file, "utf8"), /^Owner: agreed /m);
});

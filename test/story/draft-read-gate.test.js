// Draft read gate (docs/features/screen-work.md and Test plan "Journey draft-read-gate", story #938): `trickster story spec-ready <id>
// --agreed|--unattended` refuses a screen story (a `Targets:` line) whose pictures no ux-reviewer read: the story's newest ux-reviewer
// APPROVED verdict, or the spec's `Draft read: ux-reviewer <dd-mm> at <sha>` line, must name a commit whose blob of EVERY Targets picture
// equals the blob at the story's branch head. The refusal names the picture and the run to start and writes nothing. Real command, a
// temp project; helpers of test/story/spec-ready-agreed.test.js. Choice (the plan leaves it open): "screen story" = its spec has a
// `Targets:` line; the "agreed before" case is an Owner line already in the spec (the "holds again" half of value 7 is not tested:
// the plan names no commit to compare against).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { inbox, idea } = require("../helpers/inbox-work");
const { readySpec, critic, specText, firstRoundLog } = require("../helpers/spec-ready");

const PIC = "docs/specs/pictures/a-1.png";
const PART = "docs/specs/pictures/a-part-row.png";
const UI = { ui: { screenshotLane: { command: "node screens.js", url: "http://localhost:1" }, uxReviewer: true, files: ["src/**/*.html"] } };
const HEAD_LINE = "Not included: a dashboard view";

/** A project whose story #1 (a feature on feature/x, checked out in p.wt) has a critic's fact and a committed spec with a Targets line over one committed picture "one" */
function screen(t, { config = UI, targets = true, owner = null, component = false } = {}) {
  const p = inbox(t, [idea(1, { kind: "feature", link: { branch: "feature/x" } })], { config });
  assert.equal(p.cli(firstRoundLog()).status, 0);
  p.pic = path.join(p.wt, ...PIC.split("/"));
  p.file = path.join(p.wt, "docs", "specs", "ready-1.md");
  p.at = () => p.git("-C", p.wt, "rev-parse", "HEAD").trim();
  p.commit = (message) => { p.git("-C", p.wt, "add", "-A", "docs"); p.git("-C", p.wt, "commit", "-q", "-m", message); return p.at(); };
  p.put = (word) => { fs.mkdirSync(path.dirname(p.pic), { recursive: true }); fs.writeFileSync(p.pic, `PNG ${word} é`); return p.git("hash-object", p.pic).trim().slice(0, 7); };
  const body = (sha, options) => {
    const text = specText(1, options);
    return targets ? text.replace(HEAD_LINE, `${HEAD_LINE}\nTargets: ${PIC}@${sha} (owner confirmed)\nStates: full ${PIC}; empty none: never empty; narrow none: one column${part ? `\nComponents: row ${PART}@${part}` : ""}`) : text;
  };
  const sha = targets ? p.put("one") : null;
  if (targets) p.git("-C", p.wt, "add", PIC);
  p.putPart = (word) => { const file = path.join(p.wt, ...PART.split("/")); fs.writeFileSync(file, `PNG ${word} é`); return p.git("hash-object", file).trim().slice(0, 7); };
  let part = null;
  if (component) { part = p.putPart("one"); p.git("-C", p.wt, "add", PART); }
  /** the component picture becomes "word" and the Components line follows */
  p.component = (word) => {
    const next = p.putPart(word);
    fs.writeFileSync(p.file, fs.readFileSync(p.file, "utf8").replace(/(Components: row \S+@)[0-9a-f]{7}/, `$1${next}`));
    return p.commit(`component ${word}`);
  };
  const draft = readySpec(p, 1, { branch: "feature/x", text: body(sha, { critique: false }) });
  assert.equal(critic(p, draft, { id: 1, findings: 1 }).status, 0);
  p.ready = readySpec(p, 1, { branch: "feature/x", text: body(sha, { at: draft.sha.slice(0, 9), owner }) }).sha;
  /** the picture becomes "word" and the Targets line follows; → the new head */
  p.pictures = (word) => {
    const next = p.put(word);
    fs.writeFileSync(p.file, fs.readFileSync(p.file, "utf8").replace(/(Targets: \S+@)[0-9a-f]{7}/, `$1${next}`));
    return p.commit(`pictures ${word}`);
  };
  /** a `Draft read:` line after the Critic line, naming `commit` (full sha, cut to 9 unless `raw`) */
  p.line = (commit, raw = false, improved = null) => {
    const named = `${raw ? commit : commit.slice(0, 9)}${improved ? `, improved at ${improved.slice(0, 9)}` : ""}`;
    fs.writeFileSync(p.file, fs.readFileSync(p.file, "utf8").replace(/^(Critic: .*)$/m, `$1\nDraft read: ux-reviewer 14-12 at ${named}`));
    return p.commit("draft read line");
  };
  p.verdict = (commit, verdict = "APPROVED") => p.record(1, "verdict", { role: "ux-reviewer", verdict, sha: commit });
  p.agreedFacts = () => p.facts().split("\n").filter(Boolean).map((one) => JSON.parse(one)).filter((one) => one.kind === "spec-agreed");
  /** the command; a refusal must name the picture and the run, and leave the branch, the file and the facts as they were */
  p.refused = (mode = "--agreed") => {
    const before = [p.at(), fs.readFileSync(p.file, "utf8"), p.agreedFacts().length];
    const done = p.agreed(1, mode);
    const said = `${done.stdout}${done.stderr}`;
    assert.notEqual(done.status, 0, said);
    assert.match(said, /a-1\.png/, "names the picture");
    assert.match(said, /ux-reviewer/i, "names the run to start");
    assert.match(said, /draft read/i, "names the draft read");
    assert.deepEqual([p.at(), fs.readFileSync(p.file, "utf8"), p.agreedFacts().length], before, "nothing written");
    assert.equal(p.git("-C", p.wt, "status", "--porcelain").trim(), "", "nothing left dirty");
  };
  p.agreedOk = (mode = "--agreed") => {
    const done = p.agreed(1, mode);
    assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
    assert.equal(p.agreedFacts().length, 1, "the fact is recorded");
    assert.match(fs.readFileSync(p.file, "utf8"), /^Owner: /m);
  };
  return p;
}
const board = (t, options) => {
  const p = screen(t, options);
  p.agreed = (id, ...more) => p.cli(["spec-ready", String(id), ...more]);
  return p;
};

test("draft-read-gate 1: a screen story with pictures and no draft read is refused for both flags, naming the picture and the run, writing nothing", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.refused("--agreed");
  p.refused("--unattended");
});

test("draft-read-gate 2: a draft read at a commit with other pictures is refused; with the same pictures (also after a later commit) it is agreed", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.verdict(p.ready);
  p.pictures("two");
  p.refused();
  p.pictures("one"); // the same content as at the read, a new commit
  p.agreedOk();
});

test("draft-read-gate 2b: a read at the head with the same pictures is agreed at once; --unattended too", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.verdict(p.ready);
  p.agreedOk("--unattended");
});

test("draft-read-gate 2c: a CHANGES verdict is no draft read", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.verdict(p.ready, "CHANGES");
  p.refused();
});

for (const [name, options] of [["uxReviewer off", { config: { ui: { ...UI.ui, uxReviewer: false } } }], ["no screen", { targets: false, config: {} }], ["agreed before", { owner: "agreed" }]]) {
  test(`draft-read-gate 3: ${name} is as today`, { timeout: 300000 }, (t) => board(t, options).agreedOk());
}

test("draft-read-gate 4: no verdict on this computer, a Draft read line at a commit with the same pictures is agreed", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.line(p.ready);
  assert.equal(p.facts().includes('"verdict"'), false, "no verdict fact here");
  p.agreedOk();
});

test("draft-read-gate 4b: a Draft read line at a commit with other pictures is refused", { timeout: 300000 }, (t) => {
  const p = board(t);
  const other = p.pictures("two");
  p.pictures("one"); // the head holds the first pictures again; the line names the commit that held "two"
  p.line(other);
  p.refused();
});

test("draft-read-gate 4c: a Draft read line at a commit that does not exist is refused", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.line("0123456789abcdef0123456789abcdef01234567", true);
  p.refused();
});

test("draft-read-gate 5: a newer draft read of other pictures after a good one is refused", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.verdict(p.ready);
  const other = p.pictures("two");
  p.verdict(other);
  p.pictures("one"); // the head is back at the good pictures, but the newest read named other ones
  p.refused();
});

test("draft-read-gate 3b: agreed before, then new pictures committed: refused, naming the picture", { timeout: 300000 }, (t) => {
  const p = board(t, { owner: "agreed" });
  p.pictures("two");
  p.refused();
});

test("draft-read-gate 3c: agreed before, its spec-agreed fact names a commit that left the branch: the Owner line's commit decides", { timeout: 300000 }, (t) => {
  const p = board(t, { owner: "agreed" });
  const gone = "0123456789abcdef0123456789abcdef01234567";
  const recorded = p.record(1, "spec-agreed", { branch: "feature/x", commit: gone, spec: "docs/specs/ready-1.md", values: "00000000" });
  assert.ok(!recorded?.error, JSON.stringify(recorded));
  const done = p.agreed(1, "--agreed");
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
});

test("draft-read-gate 5b: a Draft read line after the older verdict (a later commit with the new pictures) counts in its place", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.verdict(p.ready);
  const later = p.pictures("two");
  p.line(later);
  p.agreedOk();
});

// #1181 (docs/features/screen-work.md): the pictures of `Components:` are read too
test("draft-read-gate 6: a component picture changed after the draft read is refused, naming it; unchanged it is agreed", { timeout: 300000 }, (t) => {
  const p = board(t, { component: true });
  p.line(p.at());
  p.component("two");
  p.refused();
  assert.match(p.agreed(1, "--agreed").stderr, /a-part-row\.png/);
  p.component("one");
  p.agreedOk();
});

// #1187 (docs/features/screen-work.md): one critique, one improvement, no second read
test("draft-read-gate 7: the improvement after the critique passes when the line names both; a later picture or no real critique commit is refused", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.verdict(p.ready);
  const improved = p.pictures("two");
  p.line("0123456789abcdef0123456789abcdef01234567", true, improved);
  p.refused();
  assert.match(p.agreed(1, "--agreed").stderr, /improved at <sha>/, "the refusal names the form with an improvement");
  p.line(p.ready, false, improved);
  p.pictures("three");
  p.refused();
  p.pictures("two");
  p.agreedOk();
});

// #1187: a correction the user asks for gets no new read; `improved at` names its commit
test("draft-read-gate 7b: a picture changed after the read, with `improved at` naming that commit, passes", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.verdict(p.ready);
  p.line(p.ready);
  const corrected = p.pictures("two");
  p.refused();
  p.line(p.ready, false, corrected);
  p.agreedOk();
});

test("draft-read-gate 7c: with `improved at`, an `at` later than the verdict counts; one before the pictures or before the verdict is refused", { timeout: 300000 }, (t) => {
  const p = board(t);
  const before = p.git("-C", p.wt, "log", "--format=%H", "--diff-filter=A", "--", PIC).trim();
  const none = p.git("-C", p.wt, "rev-parse", `${before}~1`).trim();
  const later = p.pictures("two");
  const improved = p.pictures("three");
  p.line(none, false, improved);
  p.refused();
  p.verdict(p.ready);
  p.line(later, false, improved);
  p.agreedOk();
});

test("draft-read-gate 7d: an `at` older than the newest verdict does not count, even with `improved at`", { timeout: 300000 }, (t) => {
  const p = board(t);
  const second = p.pictures("two");
  p.verdict(second);
  p.line(p.ready, false, p.pictures("three"));
  p.refused();
});

test("draft-read-gate 7e: a newest verdict the branch does not hold is refused with `improved at` too", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.verdict("0123456789abcdef0123456789abcdef01234567");
  p.line(p.ready, false, p.pictures("two"));
  p.refused();
});

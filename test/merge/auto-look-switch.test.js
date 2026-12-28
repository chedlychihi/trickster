// #1328 (docs/features/screen-work.md, journeys auto-look-merge and auto-look-refused): the owner's switch `autoLook` lets a screen
// story whose exact head the picture check approved against its agreed drawing merge without a Look OK. Real merge (fake gh,
// bare remote); verdict and spec-agreed facts are recorded straight into the store, the After picture by the real command.
// Choices of these tests: the drawing is a text file named .png (the merge compares fingerprints only).
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, templateSet } = require("../helpers/project");
const { lookProject } = require("../helpers/look-ok-chat");
const { chatProject } = require("../helpers/switch-chat");
const { designScreen } = require("../helpers/design-screen");
const { cli, seedState, entry } = require("../helpers/switch");
const { train, say } = require("../helpers/merge-train");
const { gtrain } = require("../helpers/github-train");
const { read, put, openPr } = require("../helpers/ship");
const { trustDir } = require("../../scripts/lib/main-checkout");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const SPEC = "docs/specs/screen.md", PICTURE = "docs/specs/pictures/board.png";
const LINE = /auto look: on\. #1 merged on your standing yes, not a look you gave\. Pictures: After: Board 1440/;
const blob = (text) => crypto.createHash("sha1").update(`blob ${Buffer.byteLength(text)}\0${text}`).digest("hex").slice(0, 7);
const drawing = (text) => `# Screen (#1)\n\nOwner: agreed 2026-12-25\nTargets: ${PICTURE}@${blob(text)} (owner confirmed)\n`;
const tick = () => { const end = Date.now() + 15; while (Date.now() < end); }; // fact times differ by a tick
const switches = (p, more = {}) => seedState(trustDir(p.main), { autoLook: entry("on"), ...more });
const png = (p) => { const file = path.join(p.dir, "after é.png"); fs.writeFileSync(file, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.alloc(12)])); return file; };

/** story #1 with an open PR that changes web/page.html and draws it; nothing agreed, checked or shot yet */
function screenShop(t, ui = {}, before) {
  const p = lookProject(t, { uxReviewer: true, ...ui }, (made) => {
    put(made.wt, PICTURE, "drawn é");
    made.commit(SPEC, drawing("drawn é"));
    before?.(made);
  }, { template: tpls, config: { prGate: { profiles: { standard: { review: "none" } } } } });
  const record = (kind, by, data, more = {}) => { tick(); p.store.record({ story: "1", kind, by, data, ...more }); tick(); };
  p.agree = () => record("spec-agreed", "claude", { branch: "feature/x", commit: gitIn(p.wt, "rev-parse", "HEAD").trim(), spec: SPEC, values: "0" });
  p.verdict = (more) => record("verdict", "hook", { role: "ux-reviewer", verdict: "APPROVED", sha: p.head(), lenses: 4 }, more);
  p.asked = () => record("look-asked", "claude", { pr: 1, shownAt: new Date().toISOString(), pictures: ["after /"], head: p.head() });
  p.shot = () => { const run = p.run("story", ["picture", "1", png(p), "--label", "After: Board 1440"]); assert.equal(run.status, 0, run.stderr); };
  p.proven = () => { p.agree(); p.verdict(); p.shot(); };
  p.refused = (reason) => {
    const run = p.run("merge", ["1"]);
    assert.equal(run.status, 1, say(run));
    assert.ok(run.stderr.includes(`(auto look did not apply: ${reason})`), `${reason}: ${say(run)}`);
    assert.notEqual(read(p.file)[0].state, "MERGED", reason);
    assert.deepEqual(p.facts("look-standing"), [], reason);
  };
  p.merges = () => {
    const run = p.run("merge", ["1"]);
    assert.equal(run.status, 0, say(run));
    assert.equal(read(p.file)[0].state, "MERGED");
    return run;
  };
  return p;
}

test("the owner switches autoLook on, sees the looser line, and a proven screen story merges: one look-standing, the line, no look-ok", { timeout: 120000 }, (t) => {
  const p = screenShop(t);
  const set = cli(["switch", "autoLook", "on"], p.wt, { ...p.env, TRICKSTER_AGENT: "" });
  assert.equal(set.status, 0, say(set));
  assert.match(set.stdout, /auto look: on\r?\nlooser: a screen story merges without your Look OK when the picture check approved that exact version against its drawing/);
  p.proven();
  const approved = p.head();
  const run = p.merges();
  assert.match(run.stdout, LINE);
  const [fact, ...rest] = p.facts("look-standing");
  assert.equal(rest.length, 0);
  assert.equal(fact.by, "owner-switch");
  assert.deepEqual(fact.data, { pr: 1, sha: approved, pictures: ["After: Board 1440"] });
  assert.deepEqual(p.facts("look-ok"), [], "never a Look OK");
});

test("refused without the proof: no agreed drawing, no or a forced picture check, no After picture, a redrawn drawing", { timeout: 120000 }, (t) => {
  const p = screenShop(t);
  switches(p);
  p.shot(); p.verdict();
  p.refused("no confirmed drawing");
  p.agree();
  p.store.record({ story: "1", kind: "verdict", by: "hook", data: { role: "ux-reviewer", verdict: "CHANGES", sha: p.head() } }); tick();
  p.verdict({ via: "forced" });
  p.refused("no approving picture check: start the ux-reviewer");
  p.verdict();
  const [picture] = p.store.read().items[0].pictures;
  fs.rmSync(picture.path);
  p.refused("no After picture");
  p.shot();
  put(p.wt, PICTURE, "redrawn é");
  p.commit(SPEC, drawing("redrawn é"));
  openPr(p);
  p.verdict();
  p.refused("drawing changed since your yes");
  p.agree();
  p.merges();
});

test("refused when the drawing's picture was redrawn under the same Targets line", { timeout: 120000 }, (t) => {
  const p = screenShop(t);
  switches(p);
  p.agree();
  p.commit(PICTURE, "redrawn é");
  openPr(p);
  p.verdict(); p.shot();
  p.refused("drawing changed since your yes");
});

test("refused when the pictures were shown after the switch, or a commit moved the head; a new check of that head merges it", { timeout: 120000 }, (t) => {
  const p = screenShop(t);
  p.proven();
  switches(p);
  tick(); p.asked();
  p.refused("pictures already shown");
  tick(); switches(p); // switched on again after the ask
  const approved = p.head();
  p.fix("notes é.txt");
  p.refused(`approved ${approved.slice(0, 9)}, head ${p.head().slice(0, 9)}: start the ux-reviewer`);
  p.verdict();
  p.merges();
});

test("with the picture check off the switch lifts nothing", { timeout: 120000 }, (t) => {
  const p = screenShop(t, { uxReviewer: false });
  p.proven();
  switches(p);
  p.refused("picture check off");
});

test("a clean merge of the base keeps the approval; with approvalCarry off it does not", { timeout: 120000 }, (t) => {
  const p = screenShop(t);
  p.proven();
  const approved = p.head();
  put(p.main, "docs/base é.md", "base moved\n"); p.git("add", "-A"); p.git("commit", "-qm", "base moved"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "--no-edit", "main");
  openPr(p);
  switches(p, { approvalCarry: entry("off") });
  p.refused(`approved ${approved.slice(0, 9)}, head ${p.head().slice(0, 9)}: start the ux-reviewer`);
  switches(p);
  p.merges();
});

test("switched off again, the screen merge waits for the Look OK", { timeout: 120000 }, (t) => {
  const p = screenShop(t);
  p.proven();
  switches(p);
  seedState(trustDir(p.main), {});
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(run.stderr, /needs the user's Look OK/);
  assert.deepEqual(p.facts("look-standing"), []);
});

test("switched off while the merge runs: refused before the write, no fact", { timeout: 120000 }, (t) => {
  const p = screenShop(t, {}, (made) => made.commit("B.js", `require("node:fs").rmSync(${JSON.stringify(path.join(trustDir(made.main), "switches.json"))}, { force: true });\n`));
  p.proven();
  switches(p);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(run.stderr, /auto look was turned off/);
  assert.notEqual(read(p.file)[0].state, "MERGED");
  assert.deepEqual(p.facts("look-standing"), []);
});

test("a head that moves at the write is refused: no fact", { timeout: 120000 }, (t) => {
  const p = screenShop(t);
  p.proven();
  switches(p);
  const run = p.run("merge", ["1"], { env: { ...p.env, FAKE_GH_MOVED_HEAD: "d".repeat(40) } });
  assert.equal(run.status, 1, say(run));
  assert.ok(p.calls().some((args) => args[0] === "pr" && args[1] === "merge"), `the refusal came at the write: ${say(run)}`);
  assert.deepEqual(p.facts("look-standing"), []);
});

const TRAIN_UI = { lookStep: true, files: ["web/**"], uxReviewer: true };
for (const [name, make] of [["merge --train", train], ["the GitHub train", gtrain]]) {
  test(`${name} takes a proven screen PR on the standing yes: the fact and the line`, { timeout: 300000 }, (t) => {
    const p = make(t, [{ files: { "web/page.html": "<p>é</p>\n", [PICTURE]: "drawn é", [SPEC]: drawing("drawn é") } }, {}], { ui: TRAIN_UI });
    p.fact(1, "spec-agreed", "claude", { branch: "feature/pr1", commit: p.heads[0], spec: SPEC, values: "0" });
    p.fact(1, "verdict", "hook", { role: "ux-reviewer", verdict: "APPROVED", sha: p.heads[0], lenses: 4 });
    const shot = p.run("story", ["picture", "1", png(p), "--label", "After: Board 1440"]);
    assert.equal(shot.status, 0, say(shot));
    switches(p);
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.equal(p.states()[1], make === gtrain ? "CLOSED" : "MERGED", say(run)); // the GitHub train closes its members itself
    assert.match(run.stdout, LINE);
    assert.deepEqual(p.facts("look-standing").map((one) => [String(one.story), one.data.pr, one.data.sha]), [["1", 1, p.heads[0]]]);
  });
}

test("the owner sets it in the chat; in Away it is held, and an agent is refused", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  const agent = p.run(["autoLook", "on"], { TRICKSTER_AGENT: "builder" });
  assert.equal(agent.status, 1, say(agent));
  assert.match(agent.stderr, /only the owner sets a switch/);
  p.away();
  assert.match(p.say("auto look on").context, /^Nothing set: .*Away/);
  assert.equal(p.saved(), null);
  p.git("config", "--local", "--unset", "trickster.mode");
  p.git("config", "--local", "--unset", "trickster.awayUntil");
  assert.match(p.say("auto look on").context, /auto look: on/);
  assert.equal(p.saved().autoLook.value, "on");
});

// ---- while it is on (value 8) ----

test("while on, a design proposal is an open question that shows no wait", { timeout: 120000 }, (t) => {
  const p = designScreen(t, { template: tpls });
  switches(p);
  const store = require("../../scripts/story/store").openStore(p.main);
  require("../../scripts/story/verdict-lens").ask(store, 1, [{ lens: "Look", text: "small price column: aligned, because it reads faster" }], Date.now());
  const [item] = store.read().items;
  assert.equal((item.steps || []).filter((step) => step.type === "question" && /^Design, Look:/.test(step.text)).length, 1);
  assert.ok(!item.needs, item.needs);
});

test("while on, an open design question does not hold the reviewers, by day either", { timeout: 120000 }, (t) => {
  const { makeStep } = require("../../scripts/story/steps");
  const p = designScreen(t, { template: tpls });
  p.verdict("ux-reviewer", "APPROVED");
  require("../../scripts/story/store").openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (item.id === 1
    ? { ...item, steps: [...(item.steps || []), { ...makeStep(90, "Design, Look: small price column: aligned, because it reads faster", { now: Date.now(), type: "question" }), by: "hook" }] } : item)) } }));
  switches(p);
  const run = p.start("card-reviewer");
  assert.equal(run.status, 0, run.stderr);
});

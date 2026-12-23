// Shared by test/story/ready-check.test.js and same-parts.test.js: story #1 on feature/x with one committed picture and the
// critic's fact; p.spec(options) commits the spec, p.ready(...) runs `story spec-ready 1`.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { inbox, story } = require("./inbox-work");
const { readySpec, critic, specText } = require("./spec-ready");

const BRANCH = "feature/x";
const PIC = "docs/specs/pictures/ready-1.png";
const UI = { screenshotLane: { command: "node screens.js", url: "http://localhost:1" }, uxReviewer: false, files: ["src/**/*.html"] };

/** A project with story #1 and its critic's fact; p.spec(options) commits the spec (no Owner line unless `owner`) */
function scene(t, knobs, ui = {}) {
  const p = inbox(t, [story(1, { kind: "feature", link: { branch: BRANCH } })], { config: { ui: { ...UI, ...ui }, ...(knobs ? { work: { profiles: { normal: knobs } } } : {}) } });
  fs.mkdirSync(path.join(p.main, path.dirname(PIC)), { recursive: true });
  fs.writeFileSync(path.join(p.main, PIC), "picture é");
  const hash = p.git("hash-object", PIC).trim().slice(0, 7);
  p.git("add", "--", PIC);
  p.git("commit", "-q", "-m", "picture");
  p.git("-C", p.wt, "merge", "-q", "--ff-only", "main");
  const draft = readySpec(p, 1, { branch: BRANCH, critique: false });
  assert.equal(critic(p, draft, { findings: 1 }).status, 0);
  /** `targets`: "confirmed" | "unconfirmed" | null; `parts`: see specText */
  const FULL = `States: full ${PIC}; empty none: the cart is never empty; narrow none: one column anyway`;
  p.hash = hash;
  p.spec = ({ targets = null, also = [], owner = null, parts, states = FULL, way = [], sections = "" } = {}) => {
    let text = specText(1, { at: draft.sha.slice(0, 9), owner, parts });
    if (targets) text = text.replace("Not included: a dashboard view", [`$&`, `Targets: ${[`${PIC}@${hash}`, ...also].join(", ")}${targets === "confirmed" ? " (owner confirmed); on 17-12" : ""}`, states, ...way].filter(Boolean).join("\n"));
    if (sections) text = text.replace("## Critique", `${sections}\n## Critique`);
    return readySpec(p, 1, { branch: BRANCH, text });
  };
  p.ready = (...args) => { const done = p.cli(["spec-ready", "1", ...args]); return { status: done.status, text: `${done.stdout}${done.stderr}` }; };
  p.file = path.join(p.wt, "docs", "specs", "ready-1.md");
  p.head = () => p.git("-C", p.wt, "rev-parse", "HEAD").trim();
  p.component = `Components: same row ${PIC}@${hash}`;
  /** a ux-reviewer's draft read of the pictures at the head */
  p.read = () => p.record(1, "verdict", { role: "ux-reviewer", verdict: "APPROVED", sha: p.head() });
  return p;
}
/** One line of the output holds every pattern: the wording is free, what it names is not */
const names = (text, ...patterns) => assert.ok(text.split("\n").some((line) => patterns.every((one) => one.test(line))), `no line with ${patterns.join(" ")} in:\n${text}`);
/** `--agreed` refused: no Owner line, no commit, no fact */
function refused(p, ...patterns) {
  const before = p.head();
  const done = p.ready("--agreed");
  assert.notEqual(done.status, 0, done.text);
  names(done.text, ...patterns);
  assert.equal(p.head(), before, "no commit");
  assert.doesNotMatch(fs.readFileSync(p.file, "utf8"), /^Owner:/m);
  assert.doesNotMatch(p.facts(), /"spec-agreed"/);
  return done;
}

module.exports = { BRANCH, PIC, scene, names, refused };

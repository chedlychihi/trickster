// Ready check (docs/specs/faster-changes.md values 3 and 4, story #987), journey ready-check: the spec-ready command lists
// everything that would stop a build at once (the `## Parts` sheet against `partItems`, a screen spec's confirmed Targets), the
// owner fixes it in the same round; a spec agreed before passes; `specReady: warn` lets the failures through.
// Story #1 is a Feature on feature/x, checked out in the project's worktree. Real CLI and hook.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { inbox, story } = require("../helpers/inbox-work");
const { readySpec, critic, specText, start } = require("../helpers/spec-ready");

const BRANCH = "feature/x";
const PIC = "docs/specs/pictures/ready-1.png";
const UI = { screenshotLane: { command: "node screens.js", url: "http://localhost:1" }, uxReviewer: false, files: ["src/**/*.html"] };
const SCREEN = "- `src/cart.html`";
const sheet = (...items) => ["| Part | One concern | Build items |", "|---|---|---|", ...items.map((count, at) => `| ${"ABCD"[at]} | Concern ${"ABCD"[at]} | ${count} |`)].join("\n");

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
  p.spec = ({ targets = null, owner = null, parts, states = FULL, way = [], sections = "" } = {}) => {
    let text = specText(1, { at: draft.sha.slice(0, 9), owner, parts });
    if (targets) text = text.replace("Not included: a dashboard view", [`$&`, `Targets: ${PIC}@${hash}${targets === "confirmed" ? " (owner confirmed); on 17-12" : ""}`, states, ...way].filter(Boolean).join("\n"));
    if (sections) text = text.replace("## Critique", `${sections}\n## Critique`);
    return readySpec(p, 1, { branch: BRANCH, text });
  };
  p.ready = (...args) => { const done = p.cli(["spec-ready", "1", ...args]); return { status: done.status, text: `${done.stdout}${done.stderr}` }; };
  p.file = path.join(p.wt, "docs", "specs", "ready-1.md");
  p.head = () => p.git("-C", p.wt, "rev-parse", "HEAD").trim();
  p.component = `Components: row ${PIC}@${hash}`;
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

test("ready-check: every failure is listed at once and stops the yes; fixed in the same round, the spec is agreed", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec({ parts: { Touches: SCREEN, Parts: sheet(5, 4, 6) } });
  const first = p.ready();
  assert.equal(first.status, 1, first.text);
  for (const done of [first, refused(p, /Targets/)]) {
    names(done.text, /\bA\b/, /\b5\b/, /\b4\b/);
    names(done.text, /\bC\b/, /\b6\b/, /\b4\b/);
    names(done.text, /Targets/);
  }
  names(first.text, /Owner: agreed/);
  names(first.text, /^warning: /, /Codex/); // a screen job: named now, never a stop

  p.spec({ targets: "unconfirmed", parts: { Touches: SCREEN, Parts: sheet(4, 4) } });
  refused(p, /Targets/);

  p.spec({ targets: "confirmed", parts: { Touches: SCREEN, Parts: sheet(4, 4) } });
  const agreed = p.ready("--agreed");
  assert.equal(agreed.status, 0, agreed.text);
  assert.match(fs.readFileSync(p.file, "utf8"), /^Owner: agreed /m);
});

test("ready-check: a spec agreed before passes without a sheet; a new one with no or an unreadable ## Parts table is refused", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec({ owner: "agreed", parts: { Touches: SCREEN, Parts: null } }); // no sheet, a screen file, no Targets line
  const old = p.ready();
  assert.equal(old.status, 0, old.text);
  assert.equal(start(p, "test-writer", 1, BRANCH).blocked, false, "old agreed specs go on");
  p.spec({ owner: "agreed", parts: { Parts: "- A: the change, 2 items" } });
  assert.equal(p.ready().status, 0, "an old prose list passes");

  for (const bad of [null, "- A: the change, 2 items", sheet("three"), sheet(1.5), "| Part | One concern |\n|---|---|\n| A | The change |"]) {
    p.spec({ parts: { Parts: bad } });
    const listed = p.ready();
    assert.equal(listed.status, 1, `${bad}: ${listed.text}`);
    names(listed.text, /## Parts/);
    refused(p, /## Parts/);
  }
});

test("ready-check: specReady warn prints every failure and lets the yes through", { timeout: 300000 }, (t) => {
  const p = scene(t, { specReady: "warn" });
  p.spec({ parts: { Touches: SCREEN, Parts: sheet(5) } });
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
  names(done.text, /warning:/, /\bA\b/, /\b5\b/, /\b4\b/);
  names(done.text, /warning:/, /Targets/);
  assert.match(fs.readFileSync(p.file, "utf8"), /^Owner: agreed /m);
});

test("ready-check: the clone's partItems is the limit", { timeout: 300000 }, (t) => {
  const p = scene(t, { partItems: 2 });
  p.spec({ parts: { Parts: sheet(2, 3) } });
  refused(p, /\bB\b/, /\b3\b/, /\b2\b/);
});

test("ready-check: partItems 0 sets no limit", { timeout: 300000 }, (t) => {
  const p = scene(t, { partItems: 0 });
  p.spec({ parts: { Parts: sheet(9) } });
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

// #1181 (docs/specs/design-polish.md, Spec values 8 and 15, journey target-states)
const CART = { Touches: SCREEN, Parts: sheet(4) };

test("ready-check: a screen spec without a whole States line, or one naming a picture not in Targets, is a stop", { timeout: 300000 }, (t) => {
  const p = scene(t);
  for (const states of ["", "States: full none: no rows; empty none: x; narrow none: y", "States: full docs/specs/pictures/other.png; empty none: x; narrow none: y", `States: full ${PIC}`]) {
    p.spec({ targets: "confirmed", parts: CART, states });
    refused(p, /States:/);
  }
  p.spec({ targets: "confirmed", parts: CART });
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

test("ready-check: a spec agreed before passes without a States line, a new one does not", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec({ targets: "confirmed", parts: CART, states: "", owner: "agreed" });
  assert.equal(p.ready().status, 0, "agreed before");
  p.spec({ targets: "confirmed", parts: CART, states: "" });
  names(p.ready().text, /States:/);
});

test("ready-check: Way: long asks for the screen brief, the content and Components, naming the missing one", { timeout: 300000 }, (t) => {
  const p = scene(t, undefined, { uxReviewer: true });
  const BRIEF = "## Screen brief\n\nOpened to pay.\n", CONTENT = "## Content\n\nName, price.\n";
  for (const [missing, sections, components] of [[/Screen brief/, CONTENT, true], [/## Content/, BRIEF, true], [/Components:/, BRIEF + CONTENT, false]]) {
    p.spec({ targets: "confirmed", parts: CART, sections, way: ["Way: long", ...(components ? [p.component] : [])] });
    p.read();
    refused(p, missing);
  }
  p.spec({ targets: "confirmed", parts: CART, sections: BRIEF + CONTENT, way: ["Way: long", p.component] });
  p.read();
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

test("ready-check: Way: short asks only for Components (none: with a reason passes)", { timeout: 300000 }, (t) => {
  const p = scene(t, undefined, { uxReviewer: true });
  p.spec({ targets: "confirmed", parts: CART, way: ["Way: short"] });
  p.read();
  refused(p, /Components:/);
  p.spec({ targets: "confirmed", parts: CART, way: ["Way: short", "Components: none: no data and no control changes"] });
  p.read();
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

test("ready-check: no Way: line, or ui.uxReviewer off, asks for none of the way's parts", { timeout: 300000 }, (t) => {
  for (const [ui, way] of [[{ uxReviewer: true }, []], [{}, ["Way: long"]]]) {
    const p = scene(t, undefined, ui);
    p.spec({ targets: "confirmed", parts: CART, way });
    p.read();
    const done = p.ready("--agreed");
    assert.equal(done.status, 0, done.text);
  }
});

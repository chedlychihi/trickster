// #1086 (docs/features/screen-work.md, Test plan "Journey story-pictures"): the accepted drawing comes by
// itself with `spec-ready --agreed`, working pictures are capped at 20, and the look record and the digest leave them out.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { inbox, idea } = require("../helpers/inbox-work");
const { storyProject } = require("../helpers/story-mgmt");
const { readySpec, specText, critic, firstRoundLog } = require("../helpers/spec-ready");

const png = (mark) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from(mark.padEnd(12, " "))]);
const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();

/** Story #1's list entries, each with a real file in <state>/pictures/; the first is the oldest */
function seed(state, pictures) {
  const dir = path.join(state, "pictures");
  fs.mkdirSync(dir, { recursive: true });
  const stored = pictures.map(([label, by = "claude"], n) => {
    const file = path.join(dir, `seed-${String(n).padStart(2, "0")}.png`);
    fs.writeFileSync(file, png(`seed ${n}`));
    return { path: file, by, at: ago(1000 - n), label };
  });
  const list = path.join(state, "stories.json");
  const data = JSON.parse(fs.readFileSync(list, "utf8"));
  data.items.find((one) => one.id === 1).pictures = stored;
  fs.writeFileSync(list, JSON.stringify(data, null, 2));
  return stored;
}

test("agreed stores each Targets picture once, a changed one replaces it, a file that fails is one line and the agreement stands", { timeout: 120000 }, (t) => {
  const p = inbox(t, [idea(1, { kind: "feature", link: { branch: "feature/x" } })], { config: { ui: { uxReviewer: false } } });
  const draw = (name, bytes) => {
    fs.mkdirSync(path.join(p.wt, "docs", "targets"), { recursive: true });
    fs.writeFileSync(path.join(p.wt, "docs", "targets", name), bytes);
    p.git("-C", p.wt, "add", "docs/targets");
    p.git("-C", p.wt, "commit", "-qm", `draw ${name}`);
    return `docs/targets/${name}@${p.git("-C", p.wt, "hash-object", `docs/targets/${name}`).trim().slice(0, 7)}`;
  };
  const targets = [draw("board-1440.png", png("wide")), draw("board-390.png", png("narrow")), "docs/targets/gone.png@0000000", draw("bad.png", Buffer.from("no picture here"))];
  const header = (list) => `Targets: ${list.join(", ")} (owner confirmed)\nStates: full docs/targets/board-1440.png; empty none: not drawn; narrow docs/targets/board-390.png`;
  const text = (options) => specText(1, options).replace(/^(# .*)$/m, `$1\n\n${header(targets)}`);
  const draft = readySpec(p, 1, { branch: "feature/x", text: text({ critique: false }) });
  assert.equal(critic(p, draft, { id: 1, findings: 1 }).status, 0);
  readySpec(p, 1, { branch: "feature/x", text: text({ at: draft.sha.slice(0, 9), owner: null }) });
  const held = () => p.item(1).pictures || [];
  const bytes = (label) => held().filter((one) => one.label === label).map((one) => fs.readFileSync(one.path));

  assert.equal(p.cli(firstRoundLog()).status, 0);
  const unattended = p.cli(["spec-ready", "1", "--unattended"]);
  assert.equal(unattended.status, 0, unattended.stderr);
  assert.deepEqual(held(), [], "--unattended attaches nothing");

  const done = p.cli(["spec-ready", "1", "--agreed"]);
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(held().map((one) => one.label).sort(), ["Target: board-1440", "Target: board-390"]);
  assert.deepEqual(bytes("Target: board-1440"), [png("wide")]);
  for (const name of ["gone.png", "bad.png"]) {
    assert.equal(`${done.stdout}\n${done.stderr}`.split("\n").filter((line) => line.includes(name)).length, 1, `one line names ${name}: ${done.stdout}${done.stderr}`);
  }
  assert.match(fs.readFileSync(path.join(p.wt, "docs", "specs", "ready-1.md"), "utf8"), /^Owner: agreed /m, "the agreement stands");

  const first = held().map((one) => one.path).sort();
  assert.equal(p.cli(["spec-ready", "1", "--agreed"]).status, 0);
  assert.deepEqual(held().map((one) => one.path).sort(), first, "the same bytes are not stored again");

  const changed = draw("board-1440.png", png("wider"));
  const file = path.join(p.wt, "docs", "specs", "ready-1.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(targets[0], changed));
  p.git("-C", p.wt, "commit", "-qam", "new drawing");
  const again = p.cli(["spec-ready", "1", "--agreed"]);
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(bytes("Target: board-1440"), [png("wider")], "replaced, not added");
  assert.equal(held().length, 2);
});

test("the 21st working picture takes the oldest working one's place, never a key one or the user's", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart é");
  const keys = [["Target: board"], ["Before: board"], ["After: board"], ["Lesson: the total must stay visible é"], ["a sketch"]];
  const working = Array.from({ length: 20 }, (_, n) => [`${n % 2 ? "Critic" : "Draft"}: screen w${String(n).padStart(2, "0")}`]);
  const stored = seed(p.state, [...keys, ["Draft: typed by the user", "you"], ...working]);
  const shot = path.join(p.dir, "new é.png");
  fs.writeFileSync(shot, png("new"));
  const out = p.ok("picture", "1", shot, "--label", "Draft: screen new");
  const labels = p.item(1).pictures.map((one) => one.label);
  assert.ok(!labels.includes("Draft: screen w00"), "the oldest working one left the list");
  assert.ok(!fs.existsSync(stored[keys.length + 1].path), "and the folder");
  assert.match(out, /Draft: screen w00/, "the command says which one");
  for (const one of [...keys.map(([label]) => label), "Draft: typed by the user", "Draft: screen new", ...working.slice(2).map(([label]) => label)]) assert.ok(labels.includes(one), `${one} stays`);
});

test("--replace spares a working picture the user added", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart é");
  const [mine, old] = seed(p.state, [["Draft: cart", "you"], ["Draft: cart"]]);
  const shot = path.join(p.dir, "new é.png");
  fs.writeFileSync(shot, png("new"));
  p.ok("picture", "1", shot, "--label", "Draft: cart", "--replace");
  const paths = p.item(1).pictures.map((one) => one.path);
  assert.ok(paths.includes(mine.path) && fs.existsSync(mine.path), "the user's stays");
  assert.ok(!paths.includes(old.path), "the agent's own older one is replaced");
});

test("the look record lists only pictures that are not working ones, newest first", { timeout: 120000 }, (t) => {
  const gh = (dir) => path.join(dir, "look prs.json");
  const env = { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js") };
  const p = storyProject(t, { ui: { lookStep: true, uxReviewer: false } }, env);
  env.FAKE_GH_FILE = gh(p.dir);
  fs.writeFileSync(env.FAKE_GH_FILE, JSON.stringify([{ number: 1, state: "OPEN", headRefName: "feature/x", headRefOid: "d".repeat(40), baseRefName: "main" }]));
  p.ok("add", "Cart é"); p.ok("set", "1", "--branch", "feature/x");
  seed(p.state, [["Target: cart"], ["Draft: cart"], ["Lesson: keep the total é"], ["Critic: total is cut off"], ["After: cart"]]);
  p.ok("look-shown", "1");
  assert.deepEqual(p.facts().filter((one) => one.kind === "look-asked")[0].data.pictures, ["After: cart", "Lesson: keep the total é", "Target: cart"]);
});

test("the what-changed digest folds a fix whose only pictures are working ones", { timeout: 120000 }, () => {
  const { whatChanged } = require(path.join(ROOT, "scripts", "story", "changes.js"));
  const items = [{ id: 1, kind: "fix", title: "Cart total", pictures: [{ path: "a.png", label: "Draft: cart" }, { path: "b.png", label: "Critic: cut off" }] }];
  const facts = [{ story: "1", kind: "merged", ts: new Date().toISOString(), data: { pr: 4 } }];
  const [group] = whatChanged({ items, facts, since: ago(60) });
  assert.equal(group.lines[0].folded, true);
});

test("the rule for the story's pictures stands once in ux-round.md and the critic's file names it", { timeout: 120000 }, () => {
  const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
  assert.match(read("skills/orchestrate/ux-round.md"), /^#+ The story's pictures/m);
  assert.match(read("agents/ux-reviewer.md"), /The story's pictures/);
});

test("the same picture added again under the same label is one entry", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart é");
  const shot = path.join(p.dir, "new é.png");
  fs.writeFileSync(shot, png("same"));
  p.ok("picture", "1", shot, "--label", "Draft: cart");
  const [first] = p.item(1).pictures;
  p.ok("picture", "1", shot, "--label", "Draft: cart");
  assert.equal(p.item(1).pictures.length, 1);
  assert.ok(!fs.existsSync(first.path), "the older copy left the folder");
});

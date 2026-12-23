// The look back (docs/specs/same-parts.md, value 7, story #1187, journey look-back): `trickster story orchestrate` asks once,
// in one line, about each page built the long way and in use for 7 days, and writes the fact `look-back` on each story.
// Real CLI on a temp project; gh is the fake node script. A page is named by its story's title.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { inbox, story, line, CLI } = require("../helpers/inbox-work");
const { bareRemote } = require("../helpers/project");
const { seedState, HOUR } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

const DAY = 24 * HOUR;
const UI = { screenshotLane: { command: "node screens.js", url: "http://localhost:1" }, files: ["src/**/*.html"] };

/** A project with one done screen story per page: { title, days (since the merge), way, resolution, merged: false for a clone without the fact } */
function scene(t, pages, config = {}) {
  const items = pages.map((page, at) => story(at + 1, { title: page.title, stage: "done", doneAt: new Date(Date.now() - page.days * DAY).toISOString(),
    link: { branch: `feature/p${at + 1}`, pr: at + 11 }, ...(page.resolution ? { resolution: { kind: page.resolution, at: new Date().toISOString() } } : {}) }));
  const p = inbox(t, items, { config: { ui: UI, ...config } });
  fs.mkdirSync(path.join(p.main, "docs", "specs"), { recursive: true });
  pages.forEach((page, at) => fs.writeFileSync(path.join(p.main, "docs", "specs", `page-${at + 1}.md`),
    `# ${page.title} (#${at + 1})\nTargets: docs/specs/pictures/page-${at + 1}.png@abcdef0 (owner confirmed)\nWay: ${page.way ?? "long"}\n`));
  p.git("add", "--", "docs/specs");
  p.git("commit", "-q", "-m", "specs");
  p.sha = p.git("rev-parse", "HEAD").trim();
  const facts = pages.flatMap((page, at) => {
    const id = at + 1, ts = new Date(Date.now() - page.days * DAY - HOUR).toISOString();
    const agreed = line(id, "spec-agreed", { branch: `feature/p${id}`, commit: p.sha, spec: `docs/specs/page-${id}.md`, values: "00000000" }, ts);
    return page.merged === false ? [agreed] : [agreed, line(id, "merged", { pr: id + 10, base: "main", sha: p.sha, at: ts, branch: `feature/p${id}` }, ts)];
  });
  fs.appendFileSync(p.factsFile, facts.map((one) => `${JSON.stringify(one)}\n`).join(""));
  const stored = p.saved();
  for (const item of stored.items) item.factsSeen = facts.filter((one) => one.story === String(item.id)).length;
  fs.writeFileSync(p.file, JSON.stringify(stored, null, 2));
  p.asked = () => p.facts().split("\n").filter(Boolean).map((one) => JSON.parse(one)).filter((one) => one.kind === "look-back").map((one) => Number(String(one.story).replace(/^a-/, ""))).sort();
  p.named = (text) => text.split("\n").filter((out) => pages.some((page) => out.includes(page.title)));
  /** one session start; → its output lines that name any of the pages */
  p.session = () => {
    const done = p.cli(["orchestrate", "--no-status"]);
    assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
    return p.named(done.stdout);
  };
  return p;
}
const TWO = [{ title: "Invoices page", days: 8 }, { title: "Orders page", days: 9 }];
function oneLineForBoth(lines) {
  assert.equal(lines.length, 1, lines.join("\n"));
  for (const page of TWO) assert.ok(lines[0].includes(page.title), lines[0]);
}

test("look-back 1: two pages in use for seven days are asked about in one line, once, with a fact on each", { timeout: 300000 }, (t) => {
  const p = scene(t, TWO);
  oneLineForBoth(p.session());
  assert.deepEqual(p.asked(), [1, 2]);
  assert.deepEqual(p.session(), [], "never asked again");
  assert.deepEqual(p.asked(), [1, 2]);
});

test("look-back 1b: two sessions at the same moment ask once", { timeout: 300000 }, async (t) => {
  const p = scene(t, TWO);
  const run = () => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "story", "orchestrate", "--no-status"], { cwd: p.wt, env: p.env, windowsHide: true, timeout: 120000 });
    t.after(() => child.kill());
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.resume();
    child.on("close", () => resolve(out));
  });
  const outputs = await Promise.all([run(), run()]);
  oneLineForBoth(p.named(outputs.join("\n")));
  assert.deepEqual(p.asked(), [1, 2]);
});

const clock = (ms) => new Date(Date.now() + ms).toTimeString().slice(0, 5);
/** the night run switch: on (ends in an hour), or lapsed (ended five hours ago) */
const night = (p, on) => seedState(trustDir(p.main), { nightRun: { value: clock(on ? HOUR : -5 * HOUR), at: new Date(Date.now() - (on ? 1 : 10) * HOUR).toISOString(), by: "owner" } });

test("look-back 2: nothing is asked in a night run; the next session with the user asks", { timeout: 300000 }, (t) => {
  const p = scene(t, TWO);
  night(p, true);
  assert.deepEqual(p.session(), []);
  assert.deepEqual(p.asked(), []);
  night(p, false);
  oneLineForBoth(p.session());
});

test("look-back 2b: nothing is asked in Away; the next session with the user asks", { timeout: 300000 }, (t) => {
  const p = scene(t, TWO);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + HOUR).toISOString());
  assert.deepEqual(p.session(), []);
  assert.deepEqual(p.asked(), []);
  p.git("config", "--local", "--unset", "trickster.mode");
  p.git("config", "--local", "--unset", "trickster.awayUntil");
  oneLineForBoth(p.session());
});

test("look-back 3: with a live branch apart from the base, a page is asked about only once live holds its merge", { timeout: 300000 }, (t) => {
  const p = scene(t, TWO, { branches: { base: "main", live: "stable" } });
  bareRemote(p);
  p.git("branch", "stable", `${p.sha}~1`);
  p.git("push", "-q", "origin", "stable");
  assert.deepEqual(p.session(), [], "live does not hold the merge");
  assert.deepEqual(p.asked(), []);
  p.git("branch", "-f", "stable", p.sha);
  p.git("push", "-q", "origin", "stable");
  oneLineForBoth(p.session());
});

test("look-back 4: a short way, a dropped story, six days, 36 days and a clone without the merged fact are not asked", { timeout: 300000 }, (t) => {
  const p = scene(t, [{ title: "Invoices page", days: 8 }, { title: "Short page", days: 8, way: "short" }, { title: "Dropped page", days: 8, resolution: "wont-do" },
    { title: "Young page", days: 6 }, { title: "Old page", days: 36 }, { title: "Elsewhere page", days: 8, merged: false }]);
  const lines = p.session();
  assert.equal(lines.length, 1, lines.join("\n"));
  assert.match(lines[0], /Invoices page/);
  assert.doesNotMatch(lines[0], /Short|Dropped|Young|Old|Elsewhere/);
  assert.deepEqual(p.asked(), [1]);
});

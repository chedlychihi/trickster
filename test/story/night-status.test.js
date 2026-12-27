// #1270 (docs/specs/recap-in-chat.md, Spec value 4): `trickster story status --night`, the night's state as one short table.
// Temp projects (spaces, non-ASCII); the night switch is seeded, facts go through the store, gh is the fake node script.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { simplify, story } = require("../helpers/simplify");
const { seedState, entry, ownerRefusals, shipsGreen } = require("../helpers/switch");
const { openStore } = require("../../scripts/story/store");
const { trustDir } = require("../../scripts/lib/main-checkout");

const H = 3600000;
const two = (n) => String(n).padStart(2, "0");
const clock = (at) => `${two(new Date(at).getHours())}:${two(new Date(at).getMinutes())}`;
const titled = (id, title, fields = {}) => story(id, { title, ...fields });
const linked = (id, title, fields = {}) => titled(id, title, { link: { pr: id, branch: `feature/n${id}` }, ...fields });

/** A project with `items` and a night that started an hour ago and ends in two; its checks run on GitHub unless told not */
function night(t, items, { autoMerge = false, ci = "github", origin = "https://github.com/owner/name.git" } = {}) {
  const p = simplify(t, { prGate: { ci, requiredChecks: ["check (ubuntu-latest)"] } });
  if (origin) execFileSync("git", ["config", "remote.origin.url", origin], { cwd: p.main, windowsHide: true });
  p.seed(items);
  p.until = clock(Date.now() + 2 * H);
  const started = entry(p.until, 1);
  p.since = clock(started.at);
  p.startedAt = Date.parse(started.at);
  seedState(trustDir(p.main), { nightRun: started, ...(autoMerge ? { autoMerge: entry("on") } : {}) });
  p.fact = (id, kind, data = {}, hours = 0) => assert.equal(openStore(p.main, { now: () => Date.now() - hours * H }).record({ story: String(id), kind, by: "ship", via: "tool", data }).status, 200);
  p.agents = (...ids) => fs.writeFileSync(path.join(p.state, "agents-active.json"), JSON.stringify(ids.map((id) => ({ role: "trickster:builder", job: `#${id} job`, since: new Date().toISOString() }))));
  /** open pull requests, for view.json and for the fake gh; each value is its one required check's conclusion */
  p.open = (checks) => {
    const list = Object.entries(checks);
    p.view({ prs: Object.fromEntries(list.map(([n]) => [n, { state: "OPEN", branch: `feature/n${n}` }])) });
    fs.writeFileSync(p.ghFile, JSON.stringify(list.map(([n, check]) => ({ number: Number(n), state: "OPEN", headRefName: `feature/n${n}`, baseRefName: "main", statusCheckRollup: [{ name: "check", conclusion: check, state: check }] }))));
  };
  p.table = () => p.ok("status", "--night").replace(/\r/g, "").trimEnd();
  return p;
}
/** the data a tests-written fact needs */
const written = (id) => ({ branch: `feature/n${id}`, commit: "a".repeat(40), failing: 1 });
/** the right cell of the row `name` */
function cell(out, name) {
  const head = `| **${name}** | `;
  const found = out.split("\n").find((line) => line.startsWith(head));
  assert.ok(found, `no ${name} row:\n${out}`);
  return found.slice(head.length, -2);
}

/** the values of the section `name`: its row and the rows under it with an empty first cell */
function section(out, name) {
  const rows = out.split("\n");
  const values = [cell(out, name)];
  for (let at = rows.findIndex((line) => line.startsWith(`| **${name}** | `)) + 1; rows[at]?.startsWith("| | "); at++) values.push(rows[at].slice(4, -2));
  return values;
}

test("night status: until when and since when, then four rows that say nothing when nothing happened", { timeout: 120000 }, (t) => {
  const p = night(t, [titled(1, "Waiting story")]);
  assert.equal(p.table(), [`**Night run until ${p.until}** (since ${p.since})`, "", "| | |", "|---|---|",
    "| **Merged** | nothing |", "| **In work** | nothing |", "| **Failed** | nothing |", "| **Waits for you** | nothing |"].join("\n"));
  assert.ok(!fs.existsSync(path.join(p.state, "status.md")), "status.md was written");
});

// #1328 (docs/specs/auto-look.md value 9)
test("night status: what merged on your standing yes since the night began, with its pictures", { timeout: 120000 }, (t) => {
  const p = night(t, [linked(1, "Board"), linked(2, "Older")]);
  const standing = (id, hours) => p.fact(id, "look-standing", { pr: id, sha: "a".repeat(40), pictures: ["After: Board 1440"] }, hours);
  standing(1, 0.2); standing(2, 30);
  assert.deepEqual(section(p.table(), "Your standing yes"), ["Board (#1): After: Board 1440"]); // story status prints a story as title (#id)
});

test("night status: merged since the start, newest first, three named then +n, older merges left out", { timeout: 120000 }, (t) => {
  const p = night(t, [1, 2, 3, 4, 5].map((id) => linked(id, `Merge ${"abcde"[id - 1]}`)));
  [[1, 0.8], [2, 0.2], [3, 0.6], [4, 0.4], [5, 30]].forEach(([id, hours]) => p.fact(id, "merged", { pr: id }, hours));
  assert.equal(cell(p.table(), "Merged"), "4: Merge b, Merge d, Merge c +1");
});

test("night status: a story's name is its recap name up to 40 characters, else its title cut at a word", { timeout: 120000 }, (t) => {
  const recap = (what) => ({ recap: { kind: "new", what, gives: "Good.", at: new Date().toISOString() } });
  const p = night(t, [linked(1, "A title that is not shown", recap("Board")),
    linked(2, "Automatic hand-offs between every single agent and reviewer", recap("An old recap name that is far longer than the forty characters"))]);
  p.fact(1, "merged", { pr: 1 }, 0.2); p.fact(2, "merged", { pr: 2 }, 0.5);
  const merged = cell(p.table(), "Merged");
  assert.match(merged, /^2: Board, Automatic hand-offs between\b/);
  assert.doesNotMatch(merged, /reviewer|old recap|not shown|#\d/);
  assert.ok([...merged.slice("2: Board, ".length)].length <= 41, merged); // 40, and at most a "…"
});

test("night status: in work names each story with an agent or an open pull request and its state in fixed words", { timeout: 120000 }, (t) => {
  const p = night(t, [titled(1, "Alpha", { steps: [{ id: 1, type: "task", text: "next: see PR #9", done: false }] }), titled(2, "Beta"), linked(3, "Gamma"), titled(4, "Delta"), linked(5, "Epsilon"), titled(6, "Idle")]);
  p.fact(1, "tests-written", written(1));
  p.fact(2, "built");
  p.fact(3, "shipped", { pr: 3 });
  p.fact(4, "fixes");
  p.agents(1, 2, 4, 5);
  p.open({ 3: "SUCCESS" });
  p.view({ prs: { 3: { state: "OPEN", branch: "feature/n3" }, 5: { state: "OPEN", branch: "feature/n5", draft: true } } });
  const work = section(p.table(), "In work");
  assert.deepEqual(work.sort(), ["Alpha: tests written", "Beta: in review", "Delta: being fixed", "Epsilon: being built", "Gamma: waits for the merge"]);
});

test("night status: more than five in work shows five rows then +n more", { timeout: 120000 }, (t) => {
  const ids = [1, 2, 3, 4, 5, 6, 7];
  const p = night(t, ids.map((id) => titled(id, `Job ${"abcdefg"[id - 1]}`)));
  for (const id of ids) p.fact(id, "tests-written", written(id));
  p.agents(...ids);
  const out = p.table();
  const work = section(out, "In work");
  assert.equal(work.filter((line) => /^Job [a-g]: /.test(line)).length, 5, out);
  assert.equal(work.length, 6, out);
  assert.equal(work.at(-1), "+2 more");
  assert.doesNotMatch(out, /<br>/);
});

test("night status: failed names the pull requests whose checks are red now, not one green again, from one gh call", { timeout: 120000 }, (t) => {
  const p = night(t, [linked(1, "Red one"), linked(2, "Healed one")]);
  p.fact(1, "red"); p.fact(2, "red");
  p.open({ 1: "FAILURE", 2: "SUCCESS" });
  const failed = cell(p.table(), "Failed");
  assert.match(failed, /Red one/);
  assert.doesNotMatch(failed, /Healed one/);
  const calls = fs.readFileSync(`${p.ghFile}.calls`, "utf8").trim().split("\n");
  assert.equal(calls.filter((line) => line.startsWith('["pr","list"')).length, 1, calls.join("\n"));
});

test("night status: with GitHub silent failed says it is not readable, never nothing", { timeout: 120000 }, (t) => {
  const p = night(t, [linked(1, "Red one")]);
  p.open({ 1: "FAILURE" });
  p.env.FAKE_GH_DOWN = "1";
  assert.equal(cell(p.table(), "Failed"), "GitHub not readable");
});

test("night status: waits for you names three needs then +n, leaving automatic merges out", { timeout: 120000 }, (t) => {
  const needs = [1, 2, 3, 4].map((id) => titled(id, `Ask ${"abcd"[id - 1]}`, { needs: "Which colour?" }));
  const p = night(t, [...needs, linked(5, "Ready to merge")], { autoMerge: true });
  p.fact(5, "shipped", { pr: 5 }); p.fact(5, "verdict", { role: "reviewer", verdict: "APPROVED", sha: "a".repeat(40) }); p.fact(5, "approved", { pr: 5, sha: "a".repeat(40) });
  shipsGreen(p.state, [5]);
  p.open({ 5: "SUCCESS" });
  const rows = section(p.table(), "Waits for you");
  assert.equal(rows.length, 4, rows.join("\n"));
  assert.equal(rows.at(-1), "+1 more");
  const waits = rows.join("\n");
  assert.equal(waits.match(/Ask [a-d]\b/g)?.length, 3, waits);
  assert.doesNotMatch(waits, /Ready to merge|merge PR|#\d/);
});

test("night status: with auto merge off a merge waits for you", { timeout: 120000 }, (t) => {
  const p = night(t, [linked(5, "Ready to merge")]);
  p.fact(5, "shipped", { pr: 5 }); p.fact(5, "approved", { pr: 5, sha: "a".repeat(40) });
  p.open({ 5: "SUCCESS" });
  assert.match(cell(p.table(), "Waits for you"), /Ready to merge/);
});

test("night status: auto merge keeps an owner-only refusal and clears an allowed risky refusal", { timeout: 120000 }, (t) => {
  const p = night(t, [linked(1, "Owner merge"), linked(2, "Risky merge", { route: { path: "risky", by: "owner" } })], { autoMerge: true });
  const rows = [1, 2].map((id) => {
    execFileSync("git", ["branch", `feature/n${id}`], { cwd: p.main, windowsHide: true });
    const head = execFileSync("git", ["rev-parse", `feature/n${id}`], { cwd: p.main, encoding: "utf8", windowsHide: true }).trim();
    p.fact(id, "shipped", { pr: id }); p.fact(id, "verdict", { role: "reviewer", verdict: "APPROVED", sha: "a".repeat(40) }); p.fact(id, "approved", { pr: id, sha: head });
    shipsGreen(p.state, [id]);
    return { id, pr: id, head, risky: id === 2 };
  });
  ownerRefusals(p.state, rows);
  p.open({ 1: "SUCCESS", 2: "SUCCESS" });
  assert.deepEqual(section(p.table(), "Waits for you"), ["Owner merge: your merge"]);
});

test("night status: with no night on it is one line and exit 0", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  p.seed([linked(1, "Merged before")]);
  p.record(1, "merged", { pr: 1 });
  assert.equal(p.ok("status", "--night").replace(/\r/g, "").trimEnd(), "No night run is on");
});

/** a switch-set fact of the night run, as the switch writes it */
const switched = (p, from, to, at) => require("../../scripts/story/facts").appendFact(path.join(p.state, "facts.jsonl"), { kind: "switch-set", story: null, by: "owner", data: { by: "owner", name: "nightRun", from, to } }, at);

for (const [name, firstEnd, hoursAgo] of [["a moved end does not restart the night", 1, 8], ["a night that had ended does not count", -4, 1]]) {
  test(`night status: since and merged start at the first switch-on of the unbroken night; ${name}`, { timeout: 120000 }, (t) => {
    const p = night(t, [linked(1, "Early merge")]);
    const now = Date.now();
    const first = clock(now + firstEnd * H);
    switched(p, "off", first, now - 8 * H);
    switched(p, first, p.until, p.startedAt);
    p.fact(1, "merged", { pr: 1 }, 5);
    const out = p.table();
    const since = clock(hoursAgo === 1 ? p.startedAt : now - 8 * H);
    assert.ok(out.split("\n")[0].endsWith(`(since ${since})`), out);
    assert.equal(cell(out, "Merged"), hoursAgo === 8 ? "1: Early merge" : "nothing");
  });
}

test("night status: a name is the title before its first colon, comma or bracket, else five words, never cut with …", { timeout: 120000 }, (t) => {
  const titles = ["Done section of the board: what is in it", "Risk follows the change, not the folder", "Groups split themselves (by time)", "Recap: is easy to read in the chat on a phone"];
  const p = night(t, titles.map((title, at) => titled(at + 1, title)));
  p.agents(1, 2, 3, 4);
  assert.deepEqual(section(p.table(), "In work").map((line) => line.replace(/: [^:]*$/, "")),
    ["Done section of the board", "Risk follows the change", "Groups split themselves", "Recap: is easy to read"]);
});

test("night status: failed says which check failed, and leaves out a red replaced by a newer run or under an agent", { timeout: 120000 }, (t) => {
  const p = night(t, [linked(1, "Left red"), linked(2, "Rerun now"), linked(3, "Being mended")]);
  const run = (conclusion, hoursAgo, status = "COMPLETED") => ({ name: "unit (windows)", status, conclusion, startedAt: new Date(Date.now() - hoursAgo * H).toISOString() });
  const rollups = [[run("FAILURE", 1)], [run("FAILURE", 2), run("", 1, "IN_PROGRESS")], [run("FAILURE", 1)]];
  fs.writeFileSync(p.ghFile, JSON.stringify(rollups.map((statusCheckRollup, at) => ({ number: at + 1, state: "OPEN", headRefName: `feature/n${at + 1}`, baseRefName: "main", statusCheckRollup }))));
  p.agents(3);
  assert.equal(cell(p.table(), "Failed"), "Left red: unit (windows) red");
});

test("night status: failed names an agent that stopped with a problem, not one that finished", { timeout: 120000 }, (t) => {
  const p = night(t, [titled(1, "Stuck one"), titled(2, "Finished one"), titled(3, "Picked up again")]);
  const row = (story, outcome) => JSON.stringify({ kind: "agent", role: "builder", story, at: new Date().toISOString(), outcome });
  fs.writeFileSync(path.join(p.state, "runs.jsonl"), `${[row(1, "BLOCKED"), row(2, "BLOCKED"), row(2, "DONE"), row(3, "BLOCKED")].join("\n")}\n`);
  p.agents(3);
  assert.equal(cell(p.table(), "Failed"), "Stuck one: builder blocked");
});

test("night status: a red pull request without a story stays listed while an agent without a story number runs", { timeout: 120000 }, (t) => {
  const p = night(t, [titled(1, "Some story")]);
  fs.writeFileSync(path.join(p.state, "agents-active.json"), JSON.stringify([{ role: "trickster:ci-fixer", job: "tidy the docs", since: new Date().toISOString() }]));
  p.open({ 7: "FAILURE" });
  assert.equal(cell(p.table(), "Failed"), "feature/n7: check red");
});

for (const [name, options] of [["its checks do not run on GitHub", { ci: "local" }], ["it has no origin", { origin: null }]]) {
  test(`night status: a project where ${name} leaves GitHub out without a word`, { timeout: 120000 }, (t) => {
    const p = night(t, [linked(1, "Red one")], options);
    p.open({ 1: "FAILURE" });
    p.env.FAKE_GH_DOWN = "1";
    assert.equal(cell(p.table(), "Failed"), "nothing");
  });
}

test("night status: an origin behind an SSH alias is asked as shipping does, and a silent GitHub is named", { timeout: 120000 }, (t) => {
  const p = night(t, [linked(1, "Red one")], { origin: "git@github-work:owner/name.git" });
  p.open({ 1: "FAILURE" });
  assert.equal(cell(p.table(), "Failed"), "Red one: check red");
  p.env.FAKE_GH_DOWN = "1";
  assert.equal(cell(p.table(), "Failed"), "GitHub not readable");
});

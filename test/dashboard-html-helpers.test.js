// #406 part 3 (docs/specs/dashboard-components.md, Test plan): the helpers the dashboard pages shared by copy now live
// once in scripts/dashboard/html.js. Pure structure: the pages keep their look.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const dash = (name) => path.join(ROOT, "scripts", "dashboard", name);
const html = () => require(dash("html.js"));
const GOOD = "owner/na-me.x";
const BAD_REPOS = ["a/b/c", 'a/b"><x', "javascript:alert(1)", "a b/c", "/b", "a/", ""];
const BAD_PRS = ["7/x", '7"', "javascript:1", "", "../7"];

test("githubPrUrl builds the pull URL for owner/name and a number", () => {
  assert.equal(html().githubPrUrl(GOOD, 7), "https://github.com/owner/na-me.x/pull/7");
  assert.equal(html().githubPrUrl(GOOD, "42"), "https://github.com/owner/na-me.x/pull/42");
});

test("githubPrUrl gives an empty string for a hostile repo", () => {
  for (const repo of BAD_REPOS) assert.equal(html().githubPrUrl(repo, 7), "", `repo ${JSON.stringify(repo)}`);
  assert.equal(html().githubPrUrl(null, 7), "");
});

test("githubPrUrl gives an empty string for a hostile pr", () => {
  for (const pr of BAD_PRS) assert.equal(html().githubPrUrl(GOOD, pr), "", `pr ${JSON.stringify(pr)}`);
});

test("the PR link in the story panel is plain text for a hostile repo", () => {
  const { prLink } = require(dash("panel-handoff.js"));
  const bad = prLink(7, 'a/b"><x');
  assert.ok(!bad.includes("<a"), bad);
  assert.ok(!bad.includes("github.com"), bad);
  assert.ok(bad.includes("PR #7"), bad);
  assert.ok(prLink(7, GOOD).includes('href="https://github.com/owner/na-me.x/pull/7"'));
});

test("the card's PR pill is plain text for a hostile repo", () => {
  const { prPill } = require(dash("board-card.js"));
  const state = { prs: null };
  const bad = prPill(7, { repo: 'a/b"><x', state });
  assert.ok(!bad.includes("<a "), bad);
  assert.ok(bad.includes("PR #7"), bad);
  assert.ok(prPill(7, { repo: GOOD, state }).includes('href="https://github.com/owner/na-me.x/pull/7"'));
});

test("the panel's PR chip is plain text for a hostile repo", () => {
  const { chipRow } = require(dash("panel-head.js"));
  const item = { id: 1, stage: "todo", title: "T", link: { pr: 7 }, touchedAt: "2026-11-26T10:00:00Z" };
  const state = { checks: [], agents: [], now: Date.now(), list: { items: [item] } };
  const draw = (repo) => chipRow(item, { state, repo, estimate: { low: 1, high: 2, total: 1 }, cardContext: { state } });
  const bad = draw('a/b"><x');
  assert.ok(!bad.includes("<a "), bad);
  assert.ok(bad.includes("PR #7"), bad);
  assert.ok(draw(GOOD).includes('href="https://github.com/owner/na-me.x/pull/7"'));
});

test("a PR in a log line is plain code for a hostile repo", () => {
  const { decorate } = require(dash("panel-log.js"));
  const bad = decorate("merged PR #7", { repo: 'a/b"><x' });
  assert.ok(!bad.includes("<a "), bad);
  assert.ok(bad.includes("PR #7"), bad);
  assert.ok(decorate("merged PR #7", { repo: GOOD }).includes('href="https://github.com/owner/na-me.x/pull/7"'));
});

test("checkOf finds a check by story, then by branch, and gives null when none", () => {
  const { checkOf } = html();
  const byStory = { story: 5, branch: "x" }, byBranch = { story: 9, branch: "feature/a" };
  const state = { checks: [byBranch, byStory] };
  assert.equal(checkOf({ id: 5, link: { branch: "feature/a" } }, state), byBranch, "first match in list order");
  assert.equal(checkOf({ id: 5 }, state), byStory);
  assert.equal(checkOf({ id: 1, link: { branch: "feature/a" } }, state), byBranch);
  assert.equal(checkOf({ id: 1, link: { branch: "other" } }, state), null);
  assert.equal(checkOf({ id: 1 }, { checks: [{ story: 2, branch: undefined }] }), null);
});

test("laneTime writes seconds as m:ss", () => {
  const { laneTime } = html();
  assert.equal(laneTime(0), "0:00");
  assert.equal(laneTime(65), "1:05");
  assert.equal(laneTime(3600), "60:00");
});

test("pad gives two digits", () => {
  assert.equal(html().pad(5), "05");
  assert.equal(html().pad(12), "12");
});

test("dayLabel gives day and short month, and an empty string for an invalid date", () => {
  const { dayLabel } = html();
  assert.equal(dayLabel("2026-11-24T12:00:00Z"), "24 Nov");
  assert.equal(dayLabel("not a date"), "");
  assert.equal(dayLabel(undefined), "");
});

test("each shared helper is defined once under scripts/dashboard, in html.js, with no GitHub URL template elsewhere", () => {
  const dir = path.join(ROOT, "scripts", "dashboard");
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".js"));
  const sources = new Map(files.map((name) => [name, fs.readFileSync(path.join(dir, name), "utf8")]));
  for (const name of ["githubPrUrl", "checkOf", "laneTime", "pad", "dayLabel"]) {
    const define = new RegExp(`(?:^|\\n)\\s*(?:const|let|var|function)\\s+${name}\\b`);
    const owners = files.filter((file) => define.test(sources.get(file)));
    assert.deepEqual(owners, ["html.js"], `${name} defined in: ${owners.join(", ") || "nowhere"}`);
  }
  const template = files.filter((file) => file !== "html.js" && sources.get(file).includes("https://github.com/${"));
  assert.deepEqual(template, [], `GitHub URL template in: ${template.join(", ")}`);
});

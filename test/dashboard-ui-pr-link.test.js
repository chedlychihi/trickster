// #406 part 4 (docs/specs/dashboard-components.md, "The PR dot (part 4)"): prLink({ pr, repo, ci, check, short }) draws the
// PR with its dot by one rule: a known GitHub ci (success, failure, pending) wins; else the local check (running amber,
// red red, passed green); else faint. The title names the source. `check` is the check record (checkOf's result).
const test = require("node:test");
const assert = require("node:assert/strict");
const { ui, HOSTILE, tagsOf, attr } = require("./helpers/ui-tags");

const GOOD = "owner/na-me.x";
const dotOf = (input) => { const tag = tagsOf(ui().prLink(input), "dot")[0]; return { status: attr(tag, "data-status"), title: attr(tag, "title") }; };
const at = new Date().toISOString();
const check = (...statuses) => ({ at, lanes: statuses.map((status, i) => ({ name: `lane${i}`, status })) });

test("a known GitHub ci decides the dot, over any local check", () => {
  assert.deepEqual(dotOf({ pr: 7, repo: GOOD, ci: "success", check: check("red") }), { status: "green", title: "GitHub CI: success" });
  assert.deepEqual(dotOf({ pr: 7, repo: GOOD, ci: "failure", check: check("green") }), { status: "red", title: "GitHub CI: failure" });
  assert.deepEqual(dotOf({ pr: 7, repo: GOOD, ci: "pending", check: check("green") }), { status: "amber", title: "GitHub CI: pending" });
});

test("without a known ci the local check decides: running amber, red red, passed green, none faint", () => {
  for (const ci of [undefined, null, "none", "unknown"]) {
    assert.deepEqual(dotOf({ pr: 7, repo: GOOD, ci, check: check("green", "running") }), { status: "amber", title: "Local check: running" }, String(ci));
    assert.equal(dotOf({ pr: 7, repo: GOOD, ci, check: check("green", "red") }).status, "red", String(ci));
    assert.equal(dotOf({ pr: 7, repo: GOOD, ci, check: check("green", "skipped") }).status, "green", String(ci));
    assert.deepEqual(dotOf({ pr: 7, repo: GOOD, ci, check: null }), { status: "faint", title: "No check yet" }, String(ci));
  }
  assert.ok(dotOf({ pr: 7, repo: GOOD, check: check("red") }).title.startsWith("Local check"), "the source is named");
});

test("a hostile ci value is not a known state, and is nowhere in the HTML", () => {
  const html = ui().prLink({ pr: 7, repo: GOOD, ci: HOSTILE, check: null });
  assert.equal(attr(tagsOf(html, "dot")[0], "data-status"), "faint");
  assert.ok(!html.includes(HOSTILE) && !html.includes("<script>"), html);
});

test("the PR links to GitHub for a good repo, and is plain text otherwise", () => {
  const good = ui().prLink({ pr: 7, repo: GOOD, ci: "success" });
  assert.ok(good.includes('href="https://github.com/owner/na-me.x/pull/7"') && good.includes("PR #7"), good);
  for (const repo of ['a/b"><x', "javascript:alert(1)", "a/b/c", null, undefined]) {
    const html = ui().prLink({ pr: 7, repo, ci: "success" });
    assert.ok(!html.includes("<a ") && !html.includes("github.com") && html.includes("PR #7"), `${repo}: ${html}`);
  }
});

test("short draws the number alone; a hostile pr is escaped and never linked", () => {
  const short = ui().prLink({ pr: 7, repo: GOOD, ci: "success", short: true });
  assert.ok(short.includes("#7") && !short.includes("PR #7"), short);
  const html = ui().prLink({ pr: '7"><x', repo: GOOD, ci: "success" });
  assert.ok(!html.includes('"><x') && !html.includes("<x") && !html.includes("<a "), html);
});

test("the root carries data-ui pr-link and holds one dot", () => {
  const html = ui().prLink({ pr: 7, repo: GOOD, ci: "success" });
  assert.equal(tagsOf(html, "pr-link").length, 1);
  assert.equal(tagsOf(html, "dot").length, 1);
});

// #1090 (spec title-first, Behaviour 1 and 2): `renamed(text, items)` turns a printed line's story and PR
// numbers into "title (#id)" and "title (PR n)", and leaves code, URLs, unknown numbers and lines a hook reads back.
const test = require("node:test");
const assert = require("node:assert/strict");
const { renamed, printed, cutTitle } = require("../../scripts/story/short");

const ITEMS = [{ id: 12, title: "login form" }, { id: 14, title: "A new start page", short: "start page", link: { pr: 34 } }];
const same = (line) => assert.equal(renamed(line, ITEMS), line);

test("`#12`, `#12 (login form)` and `story #12` become the title, then the number", { timeout: 120000 }, () => {
  for (const line of ["see #12 now", "see #12 (login form) now", "see story #12 now"]) assert.equal(renamed(line, ITEMS), "see login form (#12) now", line);
});

test("a story is named by its short title, and a PR by the title and the PR number", { timeout: 120000 }, () => {
  assert.equal(renamed("#14 waits for PR #34", ITEMS), "start page (#14) waits for start page (PR 34)");
  assert.equal(renamed("PR 34 is merged", ITEMS), "start page (PR 34) is merged");
});

test("a line that already has the form stays, once", { timeout: 120000 }, () => {
  assert.equal(typeof renamed, "function");
  same("login form (#12) is live; start page (PR 34) is merged");
  assert.equal(renamed("login form (#12) blocks #14", ITEMS), "login form (#12) blocks start page (#14)");
});

test("an unknown number and an empty list leave the line as it was", { timeout: 120000 }, () => {
  assert.equal(renamed("#99, PR #77 and #12", ITEMS), "#99, PR #77 and login form (#12)");
  assert.equal(renamed("see #12", []), "see #12");
});

test("code spans, commands and URLs are never renamed", { timeout: 120000 }, () => {
  assert.equal(renamed("#12: run `story show #12` or `trickster story log #12`", ITEMS), "login form (#12): run `story show #12` or `trickster story log #12`");
  same("https://example.com/page#12 and www.example.com/#14");
  same("trickster story show 12");
});

test("lines a hook reads back are never renamed", { timeout: 120000 }, () => {
  assert.equal(typeof renamed, "function");
  same("fact: tests-written branch=feature/a-12 commit=abc1234 failing=2 (#12)");
  same("Round cap: #12 build or drop?");
});

test("titles already after a number move once, including list kinds and full titles", { timeout: 120000 }, () => {
  for (const line of ["#12 login form", "#12: login form", "#12 (login form)"])
    assert.equal(renamed(line, ITEMS), "login form (#12)");
  assert.equal(renamed("  1. #12   [Fix] login form  · ready", ITEMS), "  1. [Fix] login form (#12)  · ready");
  assert.equal(renamed("#14 A new start page  · To do", ITEMS), "start page (#14)  · To do");
  same("login form (#12): ready");
  same("login form (#12) is live; start page (PR 34) is merged");
});

test("protected text stays byte for byte beside renamed prose", { timeout: 120000 }, () => {
  for (const line of ["```sh\n#12\n```", "~~~\nPR #34\n~~~", "``#12``", "trickster story show #12", "story show #12",
    "APPROVED: #12", "CHANGES: #12", "Verdict: APPROVED #12", "Job card on story #12, branch feature/x."])
    same(line);
  assert.equal(renamed("see #12; run trickster story show #12", ITEMS), "see login form (#12); run trickster story show #12");
  assert.equal(renamed("#12\nfact: built #12\nRound cap: #14\n#14", ITEMS), "login form (#12)\nfact: built #12\nRound cap: #14\nstart page (#14)");
  same("#120 #12suffix a#12 &#12; #12-branch");
  assert.equal(renamed("see #12", null), "see #12");
});

test("`story learn` prints its JSON pack as it is, without --json", { timeout: 120000 }, () => {
  const got = [], line = JSON.stringify({ text: "see #12" });
  printed(({ out }) => out(line), { store: { read: () => ({ items: ITEMS }) }, command: "learn", args: [], out: (text) => got.push(text), err: assert.fail });
  assert.deepEqual(got, [line]);
});

test("a story command's refusal is renamed, a command line inside it is not", { timeout: 120000 }, () => {
  assert.equal(renamed("trickster story set: #12 is done", ITEMS), "trickster story set: login form (#12) is done");
  assert.equal(renamed("trickster: #12 is unreadable", ITEMS), "trickster: login form (#12) is unreadable");
  assert.equal(renamed("story done: #12 waits; run trickster story show #12", ITEMS), "story done: login form (#12) waits; run trickster story show #12");
});

test("a title holding `(#n)` is printed number first and its own number is never renamed", { timeout: 120000 }, () => {
  const items = [...ITEMS, { id: 20, title: "follow-up (#12)" }];
  assert.equal(renamed("see #20", items), "see #20 follow-up (#12)");
  assert.equal(renamed("#20 follow-up (#12)  · To do", items), "#20 follow-up (#12)  · To do");
  assert.equal(renamed("Added: follow-up (#12)", items), "Added: follow-up (#12)");
});

// #1534 (docs/specs/fix-round-1534.md, printed names).
test("plural \"PRs\" is a mention only before `#`", { timeout: 120000 }, () => {
  const items = [...ITEMS, { id: 20, title: "cart", link: { pr: 3 } }];
  assert.equal(renamed("open PRs 3", items), "open PRs 3");
  assert.equal(renamed("PRs #3", items), "cart (PR 3)");
  assert.equal(renamed("PR 3", items), "cart (PR 3)");
});

test("a title holding a mention, long or short form, is never rewritten inside", { timeout: 120000 }, () => {
  const long = "Repair what #12 broke in the checkout page after the last big rewrite of the totals";
  const items = [...ITEMS, { id: 30, title: "Repair what #12 broke" }, { id: 31, title: long }, { id: 32, title: "plain", short: "Follow PR 34 up" }];
  for (const line of ["Added: Repair what #12 broke", `Added: ${long}`, `Added: ${cutTitle(long)}`, "Added: Follow PR 34 up"])
    assert.equal(renamed(line, items), line);
});

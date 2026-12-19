// #1090 (docs/specs/title-first.md, Behaviour 1 and 2): `renamed(text, items)` turns a printed line's story and PR
// numbers into "title (#id)" and "title (PR n)", and leaves code, URLs, unknown numbers and lines a hook reads back.
const test = require("node:test");
const assert = require("node:assert/strict");
const { renamed } = require("../../scripts/story/short");

const ITEMS = [{ id: 12, title: "login form" }, { id: 14, title: "A new start page", short: "start page", link: { pr: 34 } }];
const same = (line) => assert.equal(renamed(line, ITEMS), line);

test("`#12`, `#12 (login form)` and `story #12` become the title, then the number", () => {
  for (const line of ["see #12 now", "see #12 (login form) now", "see story #12 now"]) assert.equal(renamed(line, ITEMS), "see login form (#12) now", line);
});

test("a story is named by its short title, and a PR by the title and the PR number", () => {
  assert.equal(renamed("#14 waits for PR #34", ITEMS), "start page (#14) waits for start page (PR 34)");
  assert.equal(renamed("PR 34 is merged", ITEMS), "start page (PR 34) is merged");
});

test("a line that already has the form stays, once", () => {
  assert.equal(typeof renamed, "function");
  same("login form (#12) is live; start page (PR 34) is merged");
  assert.equal(renamed("login form (#12) blocks #14", ITEMS), "login form (#12) blocks start page (#14)");
});

test("an unknown number and an empty list leave the line as it was", () => {
  assert.equal(renamed("#99, PR #77 and #12", ITEMS), "#99, PR #77 and login form (#12)");
  assert.equal(renamed("see #12", []), "see #12");
});

test("code spans, commands and URLs are never renamed", () => {
  assert.equal(renamed("#12: run `story show #12` or `trickster story log #12`", ITEMS), "login form (#12): run `story show #12` or `trickster story log #12`");
  same("https://example.com/page#12 and www.example.com/#14");
  same("trickster story show 12");
});

test("lines a hook reads back are never renamed", () => {
  assert.equal(typeof renamed, "function");
  same("fact: tests-written branch=feature/a-12 commit=abc1234 failing=2 (#12)");
  same("Round cap: #12 build or drop?");
});

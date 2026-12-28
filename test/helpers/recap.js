// The temp project and the readers of the recap's text, for test/story/recap.test.js (#1010, #1270)
const assert = require("node:assert/strict");
const { simplify, story } = require("./simplify");
const { openStore } = require("../../scripts/story/store");

const H = 3600000;
const done = (id, fields = {}) => story(id, { link: { pr: id, branch: `feature/m${id}` }, ...fields });
/** A project whose stories 1..n (or `items`) are seeded; p.merged(id, hoursAgo) is the merge fact of its PR */
function project(t, items) {
  const p = simplify(t);
  p.seed(Array.isArray(items) ? items : Array.from({ length: items }, (_, i) => done(i + 1)));
  p.merged = (id, hours, pr = id) => assert.equal(openStore(p.main, { now: () => Date.now() - hours * H }).record({ story: String(id), kind: "merged", by: "ship", via: "tool", data: { pr } }).status, 200);
  p.line = (id, kind, what = `What ${id} é`, gives = `You get ${id}.`) => p.ok("recap", String(id), kind, what, gives);
  p.recap = (...args) => p.ok("recap", ...args).replace(/\r/g, "").trimEnd();
  return p;
}
/** the table rows whose name (left cell) is `name` */
const count = (text, name) => text.split("\n").filter((line) => line.startsWith(`| **${name}** |`)).length;
/** the text under its "New since …" head */
const body = (out) => out.slice(out.indexOf("\n") + 1);
const HEAD = /^\*\*New since (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \d\d-\d\d\*\*$/;
const table = (group, ...lines) => ["", `| ${group} | What you get |`, "|---|---|", ...lines];
const row = (what, gives) => `| **${what}** | ${gives} |`;
/** an old line, longer than the limits, written before them */
const LONG = { what: "The board has sections you can drag to size and a stage line", gives: "You see at a glance what moves, what is stuck, what waits for you and what the next step of each one is." };
const old = (p, id, kind) => p.patch(id, { recap: { kind, ...LONG, at: new Date().toISOString() } });

/** what a terminal of `columns` shows (80 when not given): the terminal and its width are arguments of run */
function terminal(p, columns) {
  const out = [];
  assert.equal(require("../../scripts/story/recap").run([], { store: openStore(p.main), out: (text) => out.push(text), err: assert.fail, terminal: true, columns }), 0);
  return out.join("\n").split("\n");
}

module.exports = { H, done, project, count, body, HEAD, table, row, LONG, old, terminal };

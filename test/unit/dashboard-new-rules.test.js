// Rules of the new dashboard (docs/specs/new-dashboard.md, Spec values 2 and 11 and the Test plan's "Rules"; story #405, part 2): one kind
// one place; the table of controls; no text set as HTML. Pure reads of the repository's files.
// THE LAYOUT the builder follows: sources in dashboard-src/ (shared/ for what pages share); the table of controls is
// dashboard-src/shared/controls.json: [{ id, label, method, address, key }], address as in the table of addresses (routes.js), key true when
// that address needs the key; the page draws a control as <* data-control="<id>">; a control that needs the key is `disabled` without it
// and has a [data-why] line that says why (the page's journeys: test/dashboard/new-base.test.js, and each part's own).
// Not here: the built file with a swallowed error against the code audit, which is the test of #948; contrast and motion are in dashboard-new-look.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { sources, controls } = require("../helpers/new-sources");

const kinds = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "ui", "kinds.json"), "utf8"));
const { ROUTES } = require(path.join(ROOT, "scripts", "dashboard", "routes.js"));
const ALLOWED_HTML = []; // a file that may set text as HTML needs the owner's yes, by name, here
const LOCAL = { close: "window:close", add: "window:add", "copy-prompt": "clipboard:prompt", "copy-command": "clipboard:command",
  "full-log": "window:log", "copy-log": "clipboard:log", "next-failure": "log:next-failure", "prev-failure": "log:prev-failure", "fail-often": "checks:fail-often" };

test("one kind one place: kinds.json is read by the parts and by nothing else; no source keeps a list of kinds of its own", { timeout: 120000 }, () => {
  const files = sources();
  const readers = files.filter(({ text }) => /["'][^"']*ui\/kinds\.json["']/.test(text));
  assert.ok(readers.length >= 1, "dashboard-src reads scripts/dashboard/ui/kinds.json");
  assert.ok(readers.length <= Object.keys(kinds).length, `${readers.map((one) => one.name).join(", ")}: one reader for each list of parts, never one for each place a kind is drawn`);
  for (const { name, text } of files) {
    for (const [part, lists] of Object.entries(kinds)) {
      for (const [key, list] of Object.entries(lists)) {
        if (list.length < 2) continue;
        for (let i = 0; i + 1 < list.length; i += 1) {
          const pair = new RegExp(`["'\`]${list[i]}["'\`]\\s*,\\s*["'\`]${list[i + 1]}["'\`]|["'\`]${list[i + 1]}["'\`]\\s*,\\s*["'\`]${list[i]}["'\`]`);
          assert.doesNotMatch(text, pair, `${name} keeps its own copy of ${part}.${key} (${list[i]}, ${list[i + 1]}): it reads kinds.json`);
        }
      }
    }
  }
});

test("the table of controls: one row each, an address of the table of addresses, the key where that address needs it", { timeout: 120000 }, () => {
  const rows = controls();
  assert.ok(Array.isArray(rows) && rows.length > 0, "at least the control of the connection line is listed");
  assert.equal(new Set(rows.map((one) => one.id)).size, rows.length, "one row for each id");
  for (const [id, address] of Object.entries(LOCAL)) assert.ok(rows.some((row) => row.id === id && row.method === "LOCAL" && row.address === address && row.key === false), `${id}: its local effect is listed`);
  for (const row of rows) {
    for (const field of ["id", "label", "method", "address"]) assert.equal(typeof row[field], "string", `${row.id}: ${field}`);
    assert.equal(typeof row.key, "boolean", `${row.id}: key is true or false`);
    if (row.method === "LOCAL") {
      assert.equal(row.address, LOCAL[row.id], `${row.id}: a known local effect`);
      assert.equal(row.key, false, "reading and copying need no key");
      continue;
    }
    const route = ROUTES.find((one) => one.method === row.method && one.path === row.address);
    assert.ok(route, `${row.id}: ${row.method} ${row.address} is in the table of addresses (routes.js)`);
    assert.equal(row.key, route.right === "key", `${row.id}: the key is needed exactly where the address needs it`);
  }
  assert.ok(rows.some((one) => one.id === "retry" && one.method === "GET" && one.address === "/api/state" && one.key === false), "Try now reads the state again and needs no key");
});

test("the sources draw a control only from the table, and give the ones that need the key a reason when it is missing", { timeout: 120000 }, () => {
  const rows = controls(), files = sources();
  assert.ok(files.some(({ text }) => /shared\/controls\.json["']|\.\/controls\.json["']/.test(text)), "the sources read the table of controls");
  const ids = new Set(rows.map((one) => one.id));
  for (const { name, text } of files) {
    for (const [, id] of text.matchAll(/data-control["']?\s*[:=]\s*["']([\w-]+)["']/g)) assert.ok(ids.has(id), `${name} draws the control "${id}" that has no row in the table`);
  }
  if (rows.some((one) => one.key)) assert.ok(files.some(({ text }) => /data-why/.test(text)), "a control that needs the key says why it is off");
});

test("no text is set as HTML: the sources never write markup from data", { timeout: 120000 }, () => {
  const bad = /dangerouslySetInnerHTML|__html|\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write|createContextualFragment|\bsrcdoc\b|\.setHTML\s*\(/;
  const hits = sources().filter(({ name }) => !ALLOWED_HTML.includes(name)).filter(({ text }) => bad.test(text.replace(/\/\/.*$/gm, "")));
  assert.deepEqual(hits.map(({ name, text }) => `${name}: ${bad.exec(text)[0]}`), []);
  assert.ok(sources().length > 0, "there are sources to read");
});

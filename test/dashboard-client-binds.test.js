// #659 fix round: client.js binds its page elements at load; a missing one throws and stops everything after it (the
// palette opener was removed from the shell, so no page ran the rest of client.js). Every top-level
// `document.querySelector("sel").` without a guard must find its element in the Board page.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { fixture, serve, ask } = require("./helpers/dashboard-live");

test("every element client.js binds without a guard is on the Board page", async (t) => {
  const source = fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "assets", "client.js"), "utf8");
  const selectors = [...source.matchAll(/^\s*(?:const \w+ = )?document\.querySelector\("([^"]+)"\)\./gm)].map((one) => one[1]);
  assert.ok(selectors.length >= 2, "the pattern finds the binds");
  const page = (await ask(await serve(t, fixture(t).main), "/old")).body;
  const attrs = (sel) => sel.replace(/^\[|\]$/g, "");
  for (const sel of selectors) assert.ok(page.includes(attrs(sel)), `${sel} is bound in client.js but no element of the page has it`);
});

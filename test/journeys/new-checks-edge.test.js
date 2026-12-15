// Checks beyond the first page and the log beyond a single 64 KB read / 200 drawn lines. The CLI accepts only one lane per invocation.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sample, words, type, keyed, ago, serve, openPage } = require("../helpers/new-board-sample");
const { makePlan } = require("../../scripts/lanes/plan");

function put(where, id, lanes, minutes = 1) {
  const folder = path.join(where.dir, "checks");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${id}.json`), JSON.stringify({ at: ago(minutes * 60000), branch: "feature/checks", lanes }));
  return folder;
}
async function open(t, where) {
  const dashboard = await serve(t, where.main);
  const page = await openPage(t, dashboard, "/new/checks", { storage: keyed() });
  await page.until(() => page.$("[data-run-detail]"), 6000, "a check to open");
  return page;
}

test("Checks keeps history beyond the Board's ten records; the copied line plans each failed part once through the actual CLI's lane planner", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  for (let n = 0; n < 15; n += 1) put(where, `green-${n}`, [{ name: "unit", status: "green", seconds: 1 }], n + 1);
  put(where, "old-failure", [
    { name: "docs", status: "red", seconds: 1, output: "not ok 1 - docs failed\n" },
    { name: "unit", status: "green", seconds: 2 },
    { name: "lib", status: "red", seconds: 3, output: "not ok 2 - lib failed\n" },
  ], 30);
  const page = await open(t, where);
  assert.equal(page.$("[data-run-detail]").getAttribute("data-run-detail"), "old-failure");
  assert.ok(page.$('[data-run="old-failure"]'), "history is available beyond the first ten");
  const command = words(page.$("[data-command]"));
  assert.doesNotMatch(command, /[\r\n]/);
  const invocations = command.split(/;\s*/);
  const config = { lanes: ["docs", "unit", "lib"].map((name) => ({ name, files: [] })) };
  const selected = invocations.flatMap((one) => {
    const match = /^trickster check --lane ([\w.-]+)$/.exec(one);
    assert.ok(match, `one supported --lane per invocation: ${one}`);
    return makePlan(config, [], { lane: match[1] }).lanes.map((lane) => lane.name);
  });
  assert.deepEqual(selected, ["docs", "lib"]);
});

test("a finished log is drained across byte pieces, navigated beyond 200 lines, searched without case sensitivity and copied whole", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const log = Array.from({ length: 4500 }, (_, i) => i === 9 || i === 4299 ? `not ok ${i} - decisive failure` : `line ${i + 1}: a longer line with Unicode é`).join("\n") + "\n";
  const folder = put(where, "large-log", [{ name: "docs", status: "red", seconds: 1, output: "not ok 9 - decisive failure\n" }]);
  fs.writeFileSync(path.join(folder, "large-log.0.log"), log);
  const page = await open(t, where);
  page.$('[data-control="full-log"]').click();
  const last = () => Number(page.$$("[data-log-line]").at(-1)?.getAttribute("data-line"));
  await page.until(() => last() === 4500, 6000, "the whole log, beyond 64 KB");
  assert.ok(page.$$("[data-log-line]").length <= 200);
  page.$('[data-control="next-failure"]').click();
  assert.equal(page.$("[data-current]").getAttribute("data-line"), "10");
  page.$('[data-control="next-failure"]').click();
  assert.equal(page.$("[data-current]").getAttribute("data-line"), "4300");
  type(page, page.$("[data-find]"), "LINE 1200:");
  assert.equal(page.$("[data-match]").getAttribute("data-line"), "1200");
  assert.ok(page.$$("[data-log-line]").length <= 200);
  const copied = [];
  page.doc.defaultView.navigator.clipboard = { writeText: async (text) => copied.push(text) };
  page.$('[data-control="copy-log"]').click();
  await page.until(() => copied.length, 6000, "the copy");
  assert.equal(copied[0], log);
  const reads = page.requests.filter((one) => /\/api\/checks\/large-log\/log\/0/.test(one.path));
  assert.ok(reads.length >= 3);
  assert.ok(reads.slice(1).every((one) => !/from=0(?:&|$)/.test(one.path)), "every piece advances its byte cursor");
  assert.deepEqual(page.errors, []);
});

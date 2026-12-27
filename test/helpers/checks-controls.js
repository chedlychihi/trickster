// Reach each Checks control for the exhaustive controls table check, through the real built page: one failed run (two failed tests in the log of docs).
const fs = require("node:fs");
const path = require("node:path");
const { sample, serve, openPage, keyed, ago } = require("./new-board-sample");

const LOG = ["ok 1 - fine", "not ok 2 - breaks the tax", "ok 3 - fine again", "not ok 4 - breaks the total", ""].join("\n");

async function ready(t) {
  const { where } = sample(t);
  const dir = path.join(where.dir, "checks");
  fs.mkdirSync(dir, { recursive: true });
  const lanes = [{ name: "docs", status: "red", seconds: 4, batch: 0, output: LOG }, { name: "unit", status: "green", seconds: 40, batch: 0 }];
  fs.writeFileSync(path.join(dir, "5000-failed.json"), JSON.stringify({ at: ago(2 * 3600000), story: 2, branch: "feature/a-2-docs", lanes }));
  fs.writeFileSync(path.join(dir, "5000-failed.0.log"), LOG);
  // ten runs of one part: only then does "Fails most" name it
  for (let n = 0; n < 10; n += 1) fs.writeFileSync(path.join(dir, `4000-often-${n}.json`), JSON.stringify({ at: ago(9 * 3600000), branch: "feature/often", lanes: [{ name: "lib", status: n ? "green" : "red", seconds: 1 }] }));
  const page = await openPage(t, await serve(t, where.main), "/new/checks", { storage: keyed() });
  await page.until(() => page.$('[data-story="2"] [data-row-toggle]'), 6000, "the Checks page with the failed row");
  page.$('[data-story="2"] [data-row-toggle]').click();
  return page;
}
async function inLog(t, control) {
  const page = await ready(t);
  page.$('[data-control="full-log"]').click();
  await page.until(() => page.$("[data-log-window]") && page.$$("[data-log-line]").length > 0, 6000, "the log window");
  return { page, click: () => page.$(`[data-control="${control}"]`).click() };
}
const current = (page) => () => !!page.$("[data-log-line][data-current]");

module.exports = {
  async "full-log"(t) {
    const page = await ready(t);
    return { page, click: () => page.$('[data-control="full-log"]').click(), result: () => !!page.$("[data-log-window]") };
  },
  async "copy-log"(t) {
    const one = await inLog(t, "copy-log");
    const copied = [];
    one.page.doc.defaultView.navigator.clipboard = { writeText: async (text) => { copied.push(text); } };
    return { ...one, result: () => copied.length === 1 };
  },
  async "next-failure"(t) { const one = await inLog(t, "next-failure"); return { ...one, result: current(one.page) }; },
  async "prev-failure"(t) { const one = await inLog(t, "prev-failure"); return { ...one, result: current(one.page) }; },
  async "fail-often"(t) {
    const page = await ready(t);
    return { page, click: () => page.$('[data-control="fail-often"]').click(), result: () => !!page.$("[data-often-part]") };
  },
};

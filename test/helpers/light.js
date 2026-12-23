// Fixtures and page tools of the light board's tests (docs/specs/keep-light.md, #1175): many finished stories written in one
// change, and the Done list brought into view.
const assert = require("node:assert/strict");

const ago = (ms) => new Date(Date.now() - ms).toISOString();

/** `count` finished stories, newest first by one minute each from `age` ago; `fields(n)` overrides one; returns their ids */
function addDone(store, count, { fields = () => ({}), age = 60000 } = {}) {
  const ids = [];
  const result = store.change((list) => {
    const template = list.items[0];
    const made = Array.from({ length: count }, (_, n) => {
      const id = list.next + n, at = ago(age + n * 60000);
      ids.push(id);
      return { ...template, id, order: id, title: `Finished story ${n}`, short: undefined, details: "Why it was done. More words.", stage: "done", kind: "feature", level: "story", parent: undefined,
        needs: null, agent: null, link: null, linkedAt: null, steps: [], log: [], addedAt: at, updatedAt: at, touchedAt: at, doneAt: at, resolution: { kind: "done", by: "merge", at }, ...fields(n) };
    });
    return { status: 200, list: { ...list, next: list.next + count, items: [...list.items, ...made] } };
  }, { why: "fixture" });
  assert.equal(result.status, 200, JSON.stringify(result.error));
  return ids;
}

const asked = (page, path) => page.requests.filter((one) => one.path.split("?")[0] === path);
const doneIds = (page) => page.$$("[data-done-item]").map((one) => Number(one.getAttribute("data-done-item")));
/** Done comes into view, as by scrolling; waits for its first rows */
async function seeDone(page) {
  await page.until(() => { if (!asked(page, "/api/done").length) page.see(page.$("[data-done]")); return asked(page, "/api/done").length > 0; }, 6000, "Done, in view, to ask for its rows (/api/done)");
  await page.until(() => doneIds(page).length > 0, 6000, "the first finished rows");
}

module.exports = { ago, addDone, asked, doneIds, seeDone };

// Fixtures and page tools of the light board's tests (docs/specs/keep-light.md, #1175): many finished stories written in one
// change, and the Done section opened and brought into view.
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
const DONE = '[data-section="done"]';
const doneIds = (page) => page.$$(`${DONE} [data-line]`).map((one) => Number(one.getAttribute("data-line")));
/** Done opened and in view, its small fixes and closed ones too; waits for its first rows */
async function seeDone(page) {
  await page.until(() => page.$(DONE), 6000, "the Done section");
  const box = page.$(DONE);
  if (!box.hasAttribute("open")) box.querySelector("summary").click();
  await page.until(() => {
    page.see(page.$(DONE));
    page.$$(`${DONE} [data-done-open]`).filter((one) => one.getAttribute("aria-expanded") === "false").forEach((one) => one.click());
    return doneIds(page).length > 0;
  }, 6000, "the Done section's first rows");
}

module.exports = { ago, addDone, asked, doneIds, seeDone };

// Reach each Inbox control for the exhaustive controls table check, through the real built page.
const { fixture, add, patch, lib, serve, openPage, keyed, type } = require("./new-board-sample");

async function ready(t) {
  const where = fixture(t);
  const main = add(where, { title: "Home", kind: "feature" });
  patch(where, main.id, { level: "main", mainState: "active" });
  const idea = where.store.change((list) => lib("story", "inbox.js").idea(list, "Sort this idea", { config: where.store.config, now: Date.now() })).item;
  patch(where, idea.id, { parent: main.id });
  const page = await openPage(t, await serve(t, where.main), "/inbox", { storage: keyed() });
  await page.until(() => page.$("[data-idea-detail]"));
  return page;
}
const decision = (control) => async (t) => {
  const page = await ready(t);
  return { page, click: () => page.$(`[data-control="${control}"]`).click() };
};

module.exports = {
  async idea(t) {
    const page = await ready(t);
    page.$('[data-control="idea"]').click();
    type(page, page.$('[data-idea-window] [data-field="text"]'), "A new idea from the control");
    return { page, click: () => page.$("[data-idea-window] [data-submit]").click() };
  },
  "idea-todo": decision("idea-todo"),
  "idea-no": decision("idea-no"),
  "idea-later": decision("idea-later"),
  async "idea-same"(t) {
    const page = await ready(t);
    return { page, click: () => { page.$('[data-control="idea-same"]').click(); page.$('[data-same="1"]').click(); } };
  },
};

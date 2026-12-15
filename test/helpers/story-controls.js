// How the controls table reaches each story-window write, and its retry, with the same real server as the journey.
const fs = require("node:fs");
const path = require("node:path");
const H = require("./new-story-window");

async function opened(t, prepare = () => {}) {
  const { where } = H.sample(t);
  prepare(where);
  const page = await H.windowOf(t, await H.serve(t, where.main), 1);
  await H.shown(page, "[data-win-title]");
  return { page, where };
}
const press = (page, name) => H.part(page, `[data-control="${name}"]`).click();
const adding = (kind) => async (t) => {
  const { page } = await opened(t);
  return { page, click() {
    press(page, "add"); press(page, `add-${kind}`);
    const form = H.part(page, `[data-form="${kind}"]`);
    if (kind === "picture") {
      const field = form.querySelector('[data-field="file"]');
      field.files = [{ name: "shot.png", type: "image/png", arrayBuffer: async () => new Uint8Array(Buffer.from("89504e470d0a1a0a0000000d", "hex")).buffer }];
      field.dispatchEvent(new page.doc.defaultView.Event("change", { bubbles: true }));
    } else H.type(page, form.querySelector('[data-field="text"]'), "A new line");
    form.querySelector("[data-submit]").click();
  } };
};
module.exports = {
  async close(t) {
    const { page } = await opened(t);
    return { page, click: () => press(page, "close"), result: () => !H.win(page) };
  },
  async add(t) {
    const { page } = await opened(t);
    return { page, click: () => press(page, "add"), result: () => H.part(page, '[data-control="add-note"]') };
  },
  async "copy-prompt"(t) {
    const { page } = await opened(t), copied = [];
    page.doc.defaultView.navigator.clipboard = { writeText: async (text) => copied.push(text) };
    return { page, click: () => press(page, "copy-prompt"), result: () => copied[0] === H.words(H.part(page, "[data-prompt-text]")) };
  },
  async "copy-command"(t) {
    const { page } = await opened(t, (where) => H.codexJob(t, where, { state: "red", change: false, extra: { reason: "exit 1" } })), copied = [];
    page.doc.defaultView.navigator.clipboard = { writeText: async (text) => copied.push(text) };
    return { page, click: () => press(page, "copy-command"), result: () => copied[0] === "trickster codex run 1" };
  },
  "add-note": adding("note"), "add-step": adding("step"), "add-picture": adding("picture"),
  async "step-tick"(t) {
    const { page } = await opened(t, (where) => where.store.change((list) => H.lib("story", "stories.js").stepStory(list, "1", { add: "A step", type: "task", serves: 1 }, { by: "you" })));
    return { page, click: () => press(page, "step-tick") };
  },
  async edit(t) {
    const { page } = await opened(t);
    return { page, click() { press(page, "edit"); const form = H.part(page, '[data-form="edit"]'); H.type(page, form.querySelector('[data-field="title"]'), "Changed title"); form.querySelector("[data-submit]").click(); } };
  },
  async move(t) {
    const { page } = await opened(t);
    return { page, click() { press(page, "move"); H.part(page, '[data-move="hold"]').click(); } };
  },
  async "not-doing"(t) {
    const { page } = await opened(t);
    return { page, click() { press(page, "move"); press(page, "not-doing"); H.part(page, "[data-confirm]").click(); } };
  },
  async "codex-retry"(t) {
    let made, config, kept;
    const { page } = await opened(t, (where) => {
      made = H.codexJob(t, where); config = path.join(made.p.main, ".git", "config"); kept = fs.readFileSync(config);
      fs.appendFileSync(config, "[core]\n\tpager = cat\n");
    });
    fs.writeFileSync(config, kept);
    return { page, click: () => press(page, "codex-retry") };
  },
};

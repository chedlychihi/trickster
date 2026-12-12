// Dashboard part 4 (docs/specs/dashboard-part4.md, Test plan "Client", story #75): assets/panel.js and assets/panel-edit.js
// in a vm context (helpers/panel-env.js: a small DOM, bubbling events, a fetch the test answers, the clipboard, toasts).
// The spec names the behaviour; the DOM contract these tests rely on is the smallest that holds it:
//  - the panel is `aside[data-story-panel="<id>"]` with `data-updated` (the expect); the story's card is
//    `a.story-card[data-story="<id>"]`; every POST carries `x-trickster-token` from the browser's localStorage `trickster-key` (#900);
//  - a step row `label.step-row[data-step=<n>]` holds `input[type=checkbox][data-step-tick]` (a click, then change);
//    the add box is the `form` in `section[data-steps]` with `input[name=text]` (Enter submits it);
//  - the Answer box `[data-asking]` holds a `textarea`; the note's `form` in `section[data-note]` has `textarea[name=text]`;
//  - `button[data-story-edit]` and the `e` key open `dialog[data-edit]` (inside the aside); its fields carry `name` =
//    the Edit key and their drawn value as `defaultValue`; Ctrl Enter in it saves;
//  - `button[data-copy-link]`; in `section[data-handoff]`, `button[data-card-copy]` (the text of its `pre`) and
//    `button[data-card-start]`; `button[data-stage-undo="<stage>"]` (Undo last move posts /undo: `story undo`, #376);
//  - a toast is `window.trickster.toast(text, { label: "Undo", run })`; a `paste` event inside the aside with
//    `clipboardData.files` / `items` adds the picture.
// The script is read inside each test: a script not built yet fails its own tests.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv } = require("./helpers/panel-env");

const U0 = "2026-11-26T10:00:00.000Z";
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("tiny")]);
const EXTRAS = { steps: (n) => ({ step: 5 + n }), note: () => ({ was: "Check the colours" }), edit: (n, body) => ({ before: Object.fromEntries(Object.keys(body.fields).map((key) => [key, `old ${key}`])) }),
  stage: () => ({ from: "checks", item: { id: 27, stage: "building" } }), pictures: () => ({ picture: "20261126100000-0a1b2c3d.png" }) };

function panelPage({ pending = false } = {}) {
  const env = makeEnv();
  const { h } = env;
  let n = 0;
  env.hold = null;
  env.reply = (call) => {
    n += 1;
    const verb = /\/api\/stories\/\d+\/(\w+)(?:\/(\d+))?$/.exec(call.url);
    const extra = verb?.[2] ? { step: Number(verb[2]), done: call.body.done } : EXTRAS[verb?.[1]]?.(n, call.body) || {};
    const answer = [200, { status: 200, id: 27, updatedAt: `2026-11-26T10:00:${String(n).padStart(2, "0")}.000Z`, ...extra }];
    return pending && !env.hold ? new Promise((resolve) => { env.hold = () => resolve(answer); }) : answer;
  };
  const field = (tag, name, value, extra = {}) => h(tag, { name, ...(tag === "textarea" ? { text: value } : { value }), ...extra });
  env.card = h("a", { class: "story story-card", "data-story": "27", "data-updated": U0, href: "/story/27" }, "Panel story");
  env.tick = (n) => h("input", { type: "checkbox", "data-step-tick": "" });
  env.ticks = { 5: env.tick(5), 6: env.tick(6) };
  env.addInput = h("input", { name: "text", placeholder: "Add a step", maxlength: "120" });
  env.answer = h("textarea", { placeholder: "Your answer", maxlength: "2000" });
  env.noteText = h("textarea", { name: "text", text: "Check the colours" });
  env.noteSave = h("button", {}, "Save note");
  env.edit = h("dialog", { "data-edit": "" }, h("form", {}, field("input", "title", "Panel story"), field("textarea", "details", "Spec at x"),
    field("textarea", "doneWhen", "One\nTwo\nThree"), field("textarea", "needs", "Which colour?\nThe second line"), field("select", "kind", "feature", {}),
    field("select", "size", "M"), field("input", "milestone", "v1"), field("select", "parent", "2"), field("input", "pr", "41", { disabled: "" }),
    field("input", "branch", "feature/a-27-panel"), h("button", {}, "Save"), h("button", { type: "button" }, "Cancel")));
  env.f = (name) => env.edit.querySelector(`[name="${name}"]`);
  env.buttons = { edit: h("button", { "data-story-edit": "" }, "Edit"), link: h("button", { "data-copy-link": "" }, "Copy link"), copy: h("button", { "data-card-copy": "" }, "Copy"),
    start: h("button", { "data-card-start": "" }, "Start"), undo: h("button", { "data-stage-undo": "building" }, "Undo last move") };
  env.aside = h("aside", { class: "story-panel", "data-story-panel": "27", "data-updated": U0 },
    h("div", { class: "panel-head" }, env.buttons.edit, env.buttons.link, h("a", { "data-panel-close": "", href: "/" }, "Esc")),
    h("div", { class: "asking", "data-asking": "" }, env.answer, h("button", {}, "Send answer")),
    h("section", { "data-steps": "" }, h("label", { class: "step-row", "data-step": "5" }, env.ticks[5], "Open step"), h("label", { class: "step-row", "data-step": "6" }, env.ticks[6], "Other step"),
      h("form", {}, field("select", "type", "task"), field("select", "serves", ""), env.addInput, h("button", {}, "Add"))), // typed steps (#438 Fix 2): the form's type and serves boxes
    h("section", { "data-move-log": "" }, env.buttons.undo),
    h("section", { class: "handoff", "data-handoff": "27" }, h("details", {}, h("summary", {}, "Show prompt"), h("pre", {}, "## Problem\nThe panel card text")), env.buttons.copy, env.buttons.start),
    h("section", { "data-note": "" }, h("form", {}, env.noteText, env.noteSave)), env.edit);
  env.body.append(env.card, h("div", { "data-part": "panel-27" }, env.aside));
  env.load("panel.js", "panel-edit.js");
  return env;
}
const posts = (env) => env.fetches.filter((call) => call.method === "POST").map((call) => [call.url, call.body]);
const key = (env, target, name, extra = {}) => env.dispatch(target, "keydown", { key: name, ...extra });
const tick = (env, box, on = true) => { box.checked = on; env.dispatch(box, "click"); env.dispatch(box, "input"); env.dispatch(box, "change"); };
const type = (env, el, value) => { el.focus(); el.value = value; env.dispatch(el, "input"); };
const toast = (env, pattern) => { const found = env.toasts.find((one) => pattern.test(one.text)); assert.ok(found, `a toast ${pattern}: ${env.toasts.map((one) => one.text)}`); return found; };

test("tick posts { done, expect } with the token and keeps the box ticked until the answer", async () => {
  const env = panelPage({ pending: true });
  tick(env, env.ticks[5]);
  await env.flush();
  assert.deepEqual(posts(env), [["/api/stories/27/steps/5", { done: true, expect: U0 }]]);
  assert.equal(env.fetches[0].headers["x-trickster-token"], "t");
  assert.equal(env.ticks[5].checked, true, "kept while the answer is pending");
  env.hold();
  await env.flush();
  assert.equal(env.ticks[5].checked, true);
  assert.equal(env.aside.dataset.updated, "2026-11-26T10:00:01.000Z");
});

test("Enter in the add box adds a step; Ctrl Enter sends the answer", async () => {
  const env = panelPage();
  type(env, env.addInput, "Wire the toast");
  key(env, env.addInput, "Enter");
  await env.flush();
  type(env, env.answer, "Use teal");
  key(env, env.answer, "Enter", { ctrlKey: true });
  await env.flush();
  assert.deepEqual(posts(env), [["/api/stories/27/steps", { text: "Wire the toast", type: "task", serves: 0, expect: U0 }], ["/api/stories/27/answer", { text: "Use teal", expect: "2026-11-26T10:00:01.000Z" }]]);
});

test("Edit: e opens the dialog; Ctrl Enter saves only the changed fields, Done-when lines trimmed and blanks dropped", async () => {
  const env = panelPage();
  key(env, env.body, "e");
  assert.equal(env.edit.open, true, "e opens Edit");
  type(env, env.f("title"), "Panel story v2");
  type(env, env.f("doneWhen"), "  One  \n\n Two\n");
  key(env, env.f("title"), "Enter", { ctrlKey: true });
  await env.flush();
  assert.deepEqual(posts(env), [["/api/stories/27/edit", { fields: { title: "Panel story v2", doneWhen: ["One", "Two"] }, expect: U0 }]]);
  const same = panelPage();
  same.buttons.edit.click();
  assert.equal(same.edit.open, true, "the Edit button opens it");
  type(same, same.f("doneWhen"), " One\n\nTwo \n Three ");
  type(same, same.f("needs"), "");
  key(same, same.f("needs"), "Enter", { ctrlKey: true });
  await same.flush();
  assert.deepEqual(posts(same), [["/api/stories/27/edit", { fields: { needs: "" }, expect: U0 }]], "Done when unchanged once trimmed: not sent");
});

test("Edit: a title-only Save with a two-line Needs you sends { title } only",async () => {
  const env = panelPage();
  env.buttons.edit.click();
  type(env, env.f("title"), "Panel story 2");
  key(env, env.f("title"), "Enter", { ctrlKey: true });
  await env.flush();
  assert.deepEqual(posts(env), [["/api/stories/27/edit", { fields: { title: "Panel story 2" }, expect: U0 }]]);
});

test("Copy link, Copy and Start write the clipboard with their toasts", async () => {
  const env = panelPage();
  env.buttons.link.click();
  env.buttons.copy.click();
  env.buttons.start.click();
  await env.flush();
  assert.deepEqual(env.clipboard, ["http://127.0.0.1:4545/story/27", "## Problem\nThe panel card text", "trickster codex run 27"]);
  toast(env, /^Link copied$/);
  toast(env, /^Card copied$/);
  toast(env, /^Copied: trickster codex run 27\. Run it in a terminal$/);
  assert.deepEqual(posts(env), [], "the page never starts a process");
});

test("no key acts while typing: e in a textarea opens nothing", async () => {
  const env = panelPage();
  env.answer.focus();
  key(env, env.answer, "e");
  assert.equal(env.edit.open, false);
  env.addInput.focus();
  key(env, env.addInput, "e");
  assert.equal(env.edit.open, false);
});

test("each Undo toast posts its inverse with the answer's updatedAt", async () => {
  const env = panelPage();
  tick(env, env.ticks[5]);
  await env.flush();
  await toast(env, /^Step 5 done$/).action.run();
  await env.flush();
  env.buttons.edit.click();
  type(env, env.f("milestone"), "v2");
  key(env, env.f("milestone"), "Enter", { ctrlKey: true });
  await env.flush();
  await toast(env, /^#27 saved$/).action.run();
  await env.flush();
  type(env, env.noteText, "A newer note");
  env.noteSave.click();
  await env.flush();
  await toast(env, /^#27: your note saved$/).action.run();
  await env.flush();
  env.buttons.undo.click();
  await env.flush();
  assert.deepEqual(posts(env), [
    ["/api/stories/27/steps/5", { done: true, expect: U0 }], ["/api/stories/27/steps/5", { done: false, expect: "2026-11-26T10:00:01.000Z" }],
    ["/api/stories/27/edit", { fields: { milestone: "v2" }, expect: "2026-11-26T10:00:02.000Z" }], ["/api/stories/27/edit", { fields: { milestone: "old milestone" }, expect: "2026-11-26T10:00:03.000Z" }],
    ["/api/stories/27/note", { text: "A newer note", expect: "2026-11-26T10:00:04.000Z" }], ["/api/stories/27/note", { text: "Check the colours", expect: "2026-11-26T10:00:05.000Z" }]]); // the last-move button posts nothing: its route is gone (#438 Fix 7)
  for (const pattern of [/^Step 5 done$/, /^#27 saved$/, /^#27: your note saved$/]) assert.equal(toast(env, pattern).action?.label, "Undo");
  assert.equal(env.toasts.some((one) => /moved back to/.test(one.text)), false, "no move is reversed from the panel any more");
});

test("a pasted picture inside the panel posts its type and base64 data; toast Picture added to #27", async () => {
  const env = panelPage();
  const file = env.file("image/png", PNG);
  env.aside.focus();
  env.dispatch(env.aside, "paste", { clipboardData: { files: [file], items: [{ kind: "file", type: "image/png", getAsFile: () => file }], types: ["Files"], getData: () => "" } });
  await env.flush(10);
  assert.deepEqual(posts(env), [["/api/stories/27/pictures", { type: "image/png", data: PNG.toString("base64"), expect: U0 }]]);
  toast(env, /^Picture added to #27$/);
});

test("a picture that cannot be read shows its toast and posts nothing", async () => {
  const env = panelPage();
  const file = { ...env.file("image/png", PNG), unreadable: true };
  env.dispatch(env.aside, "paste", { clipboardData: { files: [file], items: [], types: ["Files"], getData: () => "" } });
  await env.flush(10);
  assert.deepEqual(posts(env), []);
  toast(env, /^The picture could not be read$/);
});

test("two steps added and two ticks in a row each send the previous answer's updatedAt, set on the aside and the card", async () => {
  const env = panelPage();
  for (const text of ["First", "Second"]) { type(env, env.addInput, text); key(env, env.addInput, "Enter"); await env.flush(); }
  tick(env, env.ticks[5]);
  await env.flush();
  tick(env, env.ticks[6]);
  await env.flush();
  assert.deepEqual(posts(env).map(([, body]) => body.expect), [U0, "2026-11-26T10:00:01.000Z", "2026-11-26T10:00:02.000Z", "2026-11-26T10:00:03.000Z"]);
  assert.equal(env.aside.dataset.updated, "2026-11-26T10:00:04.000Z");
  assert.equal(env.card.dataset.updated, "2026-11-26T10:00:04.000Z");
});

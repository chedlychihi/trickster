// #406 part 10 (docs/specs/dashboard-components.md, "Components" and "Test plan"): dialog({ title, body, buttons, width }),
// the one modal shell (Edit 676 px, the picture modal's frame, Idea, shortcuts). `body`, `buttons` and `actions` are HTML
// the caller built from escaped parts; title and hint are text. Pure, no server.
const test = require("node:test");
const assert = require("node:assert/strict");
const { ui, HOSTILE, tagsOf, attr, namesOf } = require("../helpers/ui-tags");

const T = { timeout: 30000 };
const html = (input) => ui().dialog({ title: "Edit #4", body: "<p>Fields</p>", ...input });
const root = (input) => tagsOf(html(input), "dialog")[0];

test("a dialog has role=dialog, a title that labels it and a close button", T, () => {
  const out = html({});
  const tag = tagsOf(out, "dialog")[0];
  assert.match(tag, /^<dialog\b/);
  assert.equal(attr(tag, "role"), "dialog");
  const id = attr(tag, "aria-labelledby");
  assert.match(out, new RegExp(`<h2\\b[^>]*\\sid="${id}"[^>]*>Edit #4</h2>`));
  const close = /<button\b[^>]*data-dialog-close[^>]*>/.exec(out)[0];
  assert.equal(attr(close, "type"), "button", "closing never submits the dialog's form");
  assert.equal(attr(close, "aria-label"), "Close");
});

test("the body and the footer buttons are drawn; without buttons there is no footer", T, () => {
  const out = html({ buttons: "<button>Save</button>" });
  assert.match(out, /<p>Fields<\/p>[\s\S]*<footer\b[\s\S]*<button>Save<\/button>[\s\S]*<\/footer>/);
  assert.doesNotMatch(html({}), /<footer\b/);
});

test("width is edit or image in data-width; the default and an unknown value draw edit, the value nowhere", T, () => {
  assert.deepEqual(namesOf(ui().DIALOG_WIDTHS).sort(), ["edit", "image"]);
  assert.equal(attr(root({ width: "image" }), "data-width"), "image");
  assert.equal(attr(root({}), "data-width"), "edit");
  for (const bad of [HOSTILE, "huge", 7]) {
    assert.equal(attr(root({ width: bad }), "data-width"), "edit");
    if (typeof bad === "string") assert.ok(!html({ width: bad }).includes(bad), `${bad} reached the markup`);
  }
});

test("a hostile title and hint are escaped, also in the label's id", T, () => {
  const out = html({ title: HOSTILE, hint: HOSTILE });
  assert.ok(!out.includes("<script>"), out);
  assert.match(attr(tagsOf(out, "dialog")[0], "aria-labelledby"), /^[a-z0-9-]+$/);
});

test("data goes on the dialog, formData on its form, escaped; non-data names never", T, () => {
  const out = html({ data: { "data-edit": "", onclick: "alert(1)" }, formData: { "data-idea-dialog": "", "data-x": HOSTILE } });
  assert.match(tagsOf(out, "dialog")[0], /\sdata-edit(?=[\s>])/);
  assert.match(out, /<form\b[^>]*\sdata-idea-dialog(?=[\s>])/);
  assert.ok(!out.includes("onclick") && !out.includes("<script>"), out);
});

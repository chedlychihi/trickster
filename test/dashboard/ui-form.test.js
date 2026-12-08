// #406 part 10 (docs/specs/dashboard-components.md, "Components" and "Test plan"): inlineForm({ fields, submit, cancel,
// hint }), the one inline form (answer, triage, note, step add, sub-story add and link, stage move, Stop's confirm).
// Every text is escaped; `optionsHtml` and `extra` are HTML the caller built from escaped parts. Pure, no server.
const test = require("node:test");
const assert = require("node:assert/strict");
const { ui, HOSTILE, tagsOf, attr } = require("../helpers/ui-tags");

const T = { timeout: 30000 };
const form = (input) => ui().inlineForm({ fields: [{ label: "Reason", name: "reason" }], submit: { label: "Decline" }, ...input });
const controls = (out) => out.match(/<(input|textarea|select)\b[^>]*>/g) || [];

test("every field sits in a label that names it, hidden from sight only when asked", T, () => {
  const out = form({ fields: [{ label: "Reason", name: "reason" }, { label: "Your note", name: "text", type: "textarea", hideLabel: true },
    { label: "Move to", name: "stage", type: "select", options: [["todo", "Todo"], ["done", "Done", true]] }] });
  const labels = out.match(/<label\b[^>]*>[\s\S]*?<\/label>/g);
  assert.equal(labels.length, 3);
  ["Reason", "Your note", "Move to"].forEach((name, at) => { assert.ok(labels[at].includes(name), name); assert.equal(controls(labels[at]).length, 1, name); });
  assert.match(labels[1], /data-vh/);
  assert.doesNotMatch(labels[0], /data-vh/);
  assert.match(labels[2], /<option value="done" selected>Done<\/option>/);
});

test("a field keeps its type, value, limits and data-*; an unknown type draws a text input", T, () => {
  const [one] = controls(form({ fields: [{ label: "To", name: "to", type: "number", value: 7, min: 1, maxlength: 9, required: true, data: { "data-sub-input": "" } }] }));
  assert.deepEqual(["type", "name", "value", "min", "maxlength"].map((name) => attr(one, name)), ["number", "to", "7", "1", "9"]);
  assert.match(one, /\srequired(?=[\s>])/);
  assert.match(one, /\sdata-sub-input(?=[\s>])/);
  assert.equal(attr(controls(form({ fields: [{ label: "x", name: "x", type: HOSTILE }] }))[0], "type"), "text");
});

test("the submit button submits and names its key hint; cancel does not submit", T, () => {
  const out = form({ hint: "Ctrl Enter", cancel: { label: "Cancel", data: { "data-inline-cancel": "" } } });
  const buttons = tagsOf(out, "button");
  assert.deepEqual(buttons.map((tag) => attr(tag, "type")), ["button", "submit"]);
  assert.match(buttons[0], /data-inline-cancel/);
  assert.equal(attr(buttons[1], "data-kind"), "primary");
  assert.equal(attr(buttons[1], "aria-keyshortcuts"), "Control+Enter");
  assert.match(out, /<kbd>Ctrl Enter<\/kbd>[\s\S]*Decline<\/button>/);
});

test("a confirm has its question, no field, and a submit that can be a plain button", T, () => {
  const out = ui().inlineForm({ lead: `Stop ${HOSTILE}?`, hidden: true, data: { "data-stop-box": "" },
    submit: { label: "Stop it", type: "button", kind: "plain", data: { "data-stop-send": "" } }, cancel: { label: "Keep running", data: { "data-stop-cancel": "" } } });
  const root = tagsOf(out, "form")[0];
  assert.match(root, /\shidden(?=[\s>])/);
  assert.match(root, /\sdata-stop-box(?=[\s>])/);
  assert.deepEqual(tagsOf(out, "button").map((tag) => attr(tag, "type")), ["button", "button"]);
  assert.match(out, /Stop it<\/button>[\s\S]*Keep running<\/button>/, "a confirm asks with its action first");
  assert.ok(!out.includes("<script>") && out.includes("Stop &quot;&gt;"), out);
});

test("hostile labels, values, options and hints are escaped", T, () => {
  const out = form({ hint: HOSTILE, submit: { label: HOSTILE }, data: { "data-expect": HOSTILE },
    fields: [{ label: HOSTILE, name: HOSTILE, value: HOSTILE, placeholder: HOSTILE, title: HOSTILE }, { label: "t", name: "t", type: "textarea", value: HOSTILE },
      { label: "s", name: "s", type: "select", options: [[HOSTILE, HOSTILE]] }] });
  assert.ok(!out.includes("<script>"), out);
});

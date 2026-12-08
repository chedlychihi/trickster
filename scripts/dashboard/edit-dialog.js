// The story panel's Edit dialog (docs/specs/dashboard-part4.md "Edit dialog"): the story's fields with their values,
// a field a fact decided (the PR) or a card fixed (the kind) disabled with its reason; no Stage, no steps, no Delete.
// Layout: docs/rules/dashboard-look.md "Edit". The page script (assets/panel-edit.js) sends only the changed fields. Pure; every text escaped.
// Tests: test/dashboard-part4.test.js, test/dashboard/edit-dialog.test.js.
const { esc } = require("./html");
const { KINDS } = require("../story/stages");
const { kindFixed } = require("../story/cards");
const { mainOptions } = require("./inbox");
const { dialog, button, field } = require("./ui");

const row = (...fields) => `<div data-row>${fields.map(field).join("")}</div>`;

function editDialog(item, state) {
  const fixed = kindFixed(state.store, item);
  const kinds = [...KINDS, ...(state.store.kinds || []).map((one) => one.name).filter((name) => !KINDS.includes(name))];
  const milestones = [...new Set(state.list.items.map((one) => one.milestone).filter(Boolean))];
  const size = item.size || "none", parent = item.parent ? String(item.parent) : "";
  const area = (label, hint, name, value, rows) => ({ label, hint, name, type: "textarea", value, rows });
  const select = (label, name, value, more) => ({ label, name, type: "select", data: { "data-value": value }, ...more });
  // Needs stays a textarea in its row: an input would drop the newlines of a stored question and save them away
  const fields = field({ label: "Title", hint: "one line", name: "title", maxlength: 120, value: item.title, required: true })
    + field(area("Details", "what and why", "details", item.details || "", 4))
    + field(area("Done when", "one line each", "doneWhen", (item.doneWhen || []).join("\n"), 3))
    + row({ ...area("Needs", "who", "needs", item.needs || "", 2), placeholder: "nobody" },
      select("Kind", "kind", item.kind, { options: kinds.map((one) => [one, one[0].toUpperCase() + one.slice(1), one === item.kind]), disabled: Boolean(fixed), title: fixed }),
      select("Size", "size", size, { options: ["none", "S", "M", "L"].map((one) => [one, one, one === size]) }))
    + row({ label: "Milestone", name: "milestone", list: `milestones-${item.id}`, value: item.milestone || "", placeholder: "none" },
      select("Main story", "parent", parent, { options: [["", "none", !parent]], optionsHtml: mainOptions(state, item.parent || null) }),
      { label: "PR", name: "pr", inputmode: "numeric", value: item.link?.pr ?? "" })
    + `<datalist id="milestones-${item.id}">${milestones.map((one) => `<option value="${esc(one)}">`).join("")}</datalist>`
    + field({ label: "Branch", name: "branch", value: item.link?.branch || "" });
  const buttons = `${button({ label: "Cancel (Esc)", data: { "data-edit-cancel": "" } })}<kbd>Ctrl Enter</kbd>${button({ label: "Save", kind: "primary", type: "submit", keys: "Control+Enter" })}`;
  return dialog({ title: `Edit #${item.id}`, data: { "data-edit": "" }, body: fields, buttons, footData: { "data-edit-buttons": "" } });
}

module.exports = { editDialog };

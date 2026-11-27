// The story panel's Edit dialog (docs/specs/dashboard-part4.md "Edit dialog"): the story's fields with their values,
// a field a fact decided (the PR) or a card fixed (the kind) disabled with its reason; no Stage, no steps, no Delete.
// The page script (assets/panel-edit.js) sends only the changed fields. Pure; every text escaped.
// Tests: test/dashboard-part4.test.js.
const { esc } = require("./html");
const { KINDS } = require("../story/stages");
const { kindFixed } = require("../story/cards");
const { mainOptions } = require("./inbox");

const option = (value, label, selected) => `<option value="${esc(value)}"${selected ? " selected" : ""}>${esc(label)}</option>`;
const field = (label, control, extra = "") => `<label class="field${extra}"><span>${label}</span>${control}</label>`;

function editDialog(item, state) {
  const decided = (key) => item.factsDecided?.[key] ? ` disabled title="${esc(`Follows from ${item.factsDecided[key].fact}`)}"` : "";
  const fixed = kindFixed(state.store, item);
  const kinds = [...KINDS, ...(state.store.kinds || []).map((one) => one.name).filter((name) => !KINDS.includes(name))];
  const milestones = [...new Set(state.list.items.map((one) => one.milestone).filter(Boolean))];
  const max = state.config.stories?.doneWhenMax ?? 5;
  const size = item.size || "none", parent = item.parent ? String(item.parent) : "";
  const prNote = item.factsDecided?.pr ? `<span class="faint">PR follows from its ${esc(item.factsDecided.pr.fact)} fact</span>` : "";
  return `<dialog class="edit-dialog" data-edit aria-label="Edit #${item.id}"><form method="dialog"><h2>Edit #${item.id}<span class="visually-hidden">: ${esc(item.title)}</span></h2>`
    + field("Title", `<input name="title" maxlength="120" value="${esc(item.title)}" required>`)
    + field("Details", `<textarea name="details" rows="8">${esc(item.details || "")}</textarea>`)
    + field(`Done when <small class="faint">1-${max} lines, each up to 120 characters</small>`, `<textarea name="doneWhen" rows="${max}">${esc((item.doneWhen || []).join("\n"))}</textarea>`)
    + field("Needs you <small class=\"faint\">(empty: nothing)</small>", `<input name="needs" value="${esc(item.needs || "")}">`)
    + '<div class="two">'
    + field("Kind", `<select name="kind" data-value="${esc(item.kind)}"${fixed ? ` disabled title="${esc(fixed)}"` : ""}>${kinds.map((one) => option(one, one[0].toUpperCase() + one.slice(1), one === item.kind)).join("")}</select>`)
    + field("Size", `<select name="size" data-value="${esc(size)}">${["none", "S", "M", "L"].map((one) => option(one, one, one === size)).join("")}</select>`)
    + field("Milestone", `<input name="milestone" list="milestones-${item.id}" value="${esc(item.milestone || "")}"><datalist id="milestones-${item.id}">${milestones.map((one) => `<option value="${esc(one)}">`).join("")}</datalist>`)
    + field("Main story", `<select name="parent" data-value="${esc(parent)}"><option value=""${parent ? "" : " selected"}>none</option>${mainOptions(state, item.parent || null)}</select>`)
    + field("PR number", `<input name="pr" inputmode="numeric" value="${esc(item.link?.pr ?? "")}"${decided("pr")}>`)
    + field("Branch", `<input name="branch" value="${esc(item.link?.branch || "")}">`)
    + `</div><div class="row" data-edit-buttons><button class="primary">Save <kbd>Ctrl Enter</kbd></button><button type="button" data-edit-cancel>Cancel</button><span class="grow"></span>${prNote}</div></form></dialog>`;
}

module.exports = { editDialog };

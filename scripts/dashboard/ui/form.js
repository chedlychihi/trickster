// The inlineForm component (#406 part 10): a form drawn where it is used. Fields are labelled (`hideLabel`: for screen
// readers only); cancel sits before the key hint and the submit. `lead` is a confirm's question, its action first; `optionsHtml` is HTML the
// caller built from escaped parts. The page script submits it on Ctrl Enter. `field` is one labelled control with its
// `hint` beside the label, for a form the dialog already wraps (the Edit dialog).
const { esc } = require("../html");
const { dataAttrs } = require("./data-attrs");
const { button } = require("./button");

const FIELD_TYPES = Object.freeze({ text: 1, number: 1, date: 1, textarea: 1, select: 1 });

const given = (name, value) => (value == null || value === "" ? "" : ` ${name}="${esc(value)}"`);

function control({ label, hint, name, type, value, placeholder, maxlength, rows, min, list, inputmode, title, required, disabled, options, optionsHtml, hideLabel, data }) {
  const kind = typeof type === "string" && Object.hasOwn(FIELD_TYPES, type) ? type : "text";
  const attrs = ` name="${esc(name)}"${given("placeholder", placeholder)}${given("maxlength", maxlength)}${given("list", list)}${given("inputmode", inputmode)}${given("title", title)}${required ? " required" : ""}${disabled ? " disabled" : ""}${dataAttrs(data, true)}`;
  const input = kind === "textarea" ? `<textarea${attrs}${given("rows", rows)}>${esc(value)}</textarea>`
    : kind === "select" ? `<select${attrs}>${(options || []).map(([one, text, selected]) => `<option value="${esc(one)}"${selected ? " selected" : ""}>${esc(text)}</option>`).join("")}${optionsHtml ?? ""}</select>`
      : `<input type="${kind}"${attrs}${given("value", value)}${given("min", min)}>`;
  return `<label><span${hideLabel ? " data-vh" : ""}>${esc(label)}${hint ? ` <small data-hint>${esc(hint)}</small>` : ""}</span>${input}</label>`;
}

function inlineForm({ fields = [], submit, cancel, hint, lead, data, hidden } = {}) {
  const off = cancel ? button({ small: true, ...cancel }) : "";
  const on = submit ? button({ small: true, kind: "primary", type: "submit", ...submit, keys: hint ? "Control+Enter" : undefined }) : "";
  return `<form data-ui="form"${hidden ? " hidden" : ""}${dataAttrs(data, true)}>${lead ? `<span>${esc(lead)}</span>` : ""}${fields.map(control).join("")}`
    + `<div data-slot="actions">${lead ? on + off : `${off}${hint ? `<kbd>${esc(hint)}</kbd>` : ""}${on}`}</div></form>`;
}

module.exports = { inlineForm, field: control, FIELD_TYPES };

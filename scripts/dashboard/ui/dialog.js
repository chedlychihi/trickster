// The dialog component (#406 part 10): the one modal shell. `body`, `buttons` (the footer) and `actions` (the head, left of
// the close button) are HTML the caller built from escaped parts; title and hint are text. width `edit` (676 px) or `image`
// (the picture modal's frame). The page script closes it from [data-dialog-close]; Esc is the browser's own.
const { esc, icon } = require("../html");
const { dataAttrs } = require("./data-attrs");
const { button } = require("./button");

const WIDTHS = Object.freeze({ edit: 1, image: 1 });

function dialog({ title, body, buttons, width, hint, actions, data, formData, titleData, footData } = {}) {
  const known = typeof width === "string" && Object.hasOwn(WIDTHS, width) ? width : "edit";
  const id = `dialog-${String(title ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || known}`;
  const close = button({ icon: "x", small: true, name: "Close", data: { "data-dialog-close": "" } });
  return `<dialog data-ui="dialog" data-width="${known}" role="dialog" aria-labelledby="${id}"${dataAttrs(data, true)}><form method="dialog"${dataAttrs(formData, true)}>`
    + `<header><h2 id="${id}"${dataAttrs(titleData, true)}>${esc(title)}</h2>${hint ? `<span data-slot="hint">${esc(hint)}</span>` : ""}<span data-slot="actions">${actions ?? ""}${close}</span></header>`
    + `<div data-slot="body">${body ?? ""}</div>${buttons ? `<footer${dataAttrs(footData, true)}>${buttons}</footer>` : ""}</form></dialog>`;
}

module.exports = { dialog, DIALOG_WIDTHS: WIDTHS };

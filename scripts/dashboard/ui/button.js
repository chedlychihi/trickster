// The button component (#406 part 5): a <button>, or a link with an href. `data` is an object of full data-* names; `hint` is a key hint (<kbd>); `type` "submit" submits its form; `name` and `keys` are the aria label and shortcut.
const { esc, icon: drawIcon, ICON_NAMES } = require("../html");
const { dataAttrs } = require("./data-attrs");

const K = require("./kinds.json").button; // the one list of kinds
const set = (names) => Object.freeze(Object.fromEntries(names.map((name) => [name, 1])));
const KINDS = set(K.kinds);
const TONES = set(K.tones);
const known = (list, value, fallback) => (typeof value === "string" && Object.hasOwn(list, value) ? value : fallback);

function button({ label, icon, kind, tone, small, href, data, hint, disabled, type, name, keys } = {}) {
  const glyph = typeof icon === "string" && ICON_NAMES.includes(icon);
  const attrs = ` data-ui="button" data-kind="${known(KINDS, kind, "plain")}" data-tone="${known(TONES, tone, "none")}" data-small="${small === true}"${glyph ? ` data-icon="${icon}"` : ""}${dataAttrs(data)}${name ? ` aria-label="${esc(name)}"` : ""}${keys ? ` aria-keyshortcuts="${esc(keys)}"` : ""}`;
  const body = `${glyph ? drawIcon(icon, 14) : ""}${esc(label)}${hint ? ` <kbd>${esc(hint)}</kbd>` : ""}`;
  return href ? `<a${attrs} href="${esc(href)}">${body}</a>` : `<button type="${type === "submit" ? "submit" : "button"}"${attrs}${disabled ? " disabled" : ""}>${body}</button>`;
}

module.exports = { button, KINDS, TONES };

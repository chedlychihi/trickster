// The config's `tools` and `graph` keys (docs/specs/switch-part-c.md, Spec values 3 and 5), in config.js's schema form;
// config.js sits at its line limit, so they live here. `tools.suggested` is a list of { name, install }: `install` is
// only ever printed, so it is one plain line (no control, line break or bidi mark) and its error never echoes it.
// FORMAT 7 (`to: 7` in migrations.js turns plain names into objects). Tests: test/switch-part-c-tools.test.js.
const rule = (base, test, says, more = {}) => ({ ...base, test, says, ...more });
const str = { type: "string" };

// C0, DEL, C1, U+2028/2029 and the bidi controls (U+202A-202E, U+2066-2069)
const RANGES = [[0x00, 0x1f], [0x7f, 0x9f], [0x2028, 0x2029], [0x202a, 0x202e], [0x2066, 0x2069]];
const UNSAFE = new RegExp(`[${RANGES.map(([from, to]) => `${String.fromCharCode(from)}-${String.fromCharCode(to)}`).join("")}]`);
const name = rule(str, (value) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value), "must be a tool name of 1-64 letters, digits, . _ - (not first . _ -)");
const install = rule(str, (value) => value.length <= 200 && !UNSAFE.test(value), "must be one line of at most 200 characters without control or bidi characters", { showValue: false });

const SCHEMA = {
  tools: { type: "object", required: [], keys: { suggested: { type: "array", items: { type: "object", keys: { name, install }, required: ["name"] } } } },
  graph: { type: "object", required: [], keys: { afterMerge: { type: "boolean" } } },
};
const NAMES = ["rtk", "caveman", "ponytail", "graphify", "ui-ux-pro-max", "humanizer"];
const DEFAULTS = { tools: { suggested: NAMES.map((one) => ({ name: one })) }, graph: { afterMerge: false } };

module.exports = { SCHEMA, DEFAULTS };

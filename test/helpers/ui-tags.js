// Helpers of the dashboard component tests (#406): read a component's markup by data-ui and data-<param>, never a class.
const path = require("node:path");
const { ROOT } = require("./project");

const ui = () => require(path.join(ROOT, "scripts", "dashboard", "ui"));
const HOSTILE = '"><script>alert(1)</script>';
/** The start tags carrying data-ui="family" */
const tagsOf = (html, family) => [...html.matchAll(/<[a-z][^>]*>/g)].map((one) => one[0]).filter((tag) => tag.includes(`data-ui="${family}"`));
const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;
/** A STATUSES-like allowlist (an object or an array) as its names */
const namesOf = (list) => (Array.isArray(list) ? list : Object.keys(list));

module.exports = { ui, HOSTILE, tagsOf, attr, namesOf };

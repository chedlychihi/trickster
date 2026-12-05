// The To-do list's card chips: the markup from before the chip component (#406 part 5). The components are adopted on the Board only
// (docs/specs/dashboard-components.md, Decision 4), so the other pages keep drawing this HTML until #405 decides on them.
const { esc } = require("./html");
const { roleColour, tagColour } = require("./roles");

const parent = (main, label) => `<span class="parent-chip" data-main-label title="${esc(main.title)}">${esc(label)}</span>`;
const noMain = '<span class="parent-chip" data-main-label data-none>no main</span>';
const kind = (label, token) => `<span class="kind-chip" style="color:var(--${token});border:1px solid color-mix(in srgb,var(--${token}) 40%,transparent)">${esc(label)}</span>`;
const route = (path) => `<span class="route-chip" data-route-chip>${esc(path)}</span>`;
const agent = (role, state) => `<span class="agent-chip" data-agent-chip><i style="background:${roleColour(role, state)}"></i>${esc(role)}</span>`;
const you = '<span class="you-badge">you</span>';
const badges = (item) => `<span class="badges">${item.milestone ? `<span class="milestone-chip">${esc(item.milestone)}</span>` : ""}${item.tag ? `<span class="tag-chip" style="color:var(--${tagColour(item.tag)});border:1px solid color-mix(in srgb,var(--${tagColour(item.tag)}) 40%,transparent)">${esc(item.tag)}</span>` : ""}</span>`;

module.exports = { parent, noMain, kind, route, agent, you, badges };

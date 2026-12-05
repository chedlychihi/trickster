// Agent file colours have a fixed CSS vocabulary; file contents never become CSS.
const fs = require("node:fs");
const path = require("node:path");
const { TONES } = require("./ui/chip");
const COLOURS = { blue: "blue", cyan: "stage-merge", purple: "violet", green: "green", yellow: "amber", orange: "you", red: "red", pink: "red-ink", gray: "faint" };
function roleColour(role, state) {
  if (role === "codex") return "var(--text)";
  if (!/^[\w-]+$/.test(role || "")) return "var(--muted)";
  for (const dir of ["agents", ".claude/agents", ...(state.config?.extensions || []).filter((one) => one.kind === "agents").map((one) => one.dir)]) {
    try {
      const file = fs.readFileSync(path.join(state.store.cloneRoot || state.root || path.dirname(state.store.dir), dir, `${role}.md`), "utf8");
      const colour = /^color:\s*["']?(\w+)/m.exec(file)?.[1];
      if (Object.hasOwn(COLOURS, colour || "")) return `var(--${COLOURS[colour]})`;
    } catch { /* No local role definition. */ }
  }
  return "var(--muted)";
}
// A work tag keeps one colour wherever it shows: a string hash over a fixed palette (#85 B10).
const TAG_PALETTE = ["blue", "green", "violet", "amber", "stage-merge", "red-ink"];
const tagColour = (name) => TAG_PALETTE[[...String(name)].reduce((hash, char) => (hash * 31 + char.codePointAt(0)) >>> 0, 0) % TAG_PALETTE.length];
/** The role's colour as a chip tone (codex's text colour and an unknown one: neutral) */
const roleTone = (role, state) => { const name = /^var\(--([\w-]+)\)$/.exec(roleColour(role, state))?.[1]; return TONES.includes(name) ? name : "neutral"; };
module.exports = { roleColour, roleTone, tagColour };

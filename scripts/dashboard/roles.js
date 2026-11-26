// Agent file colours have a fixed CSS vocabulary; file contents never become CSS.
const fs = require("node:fs");
const path = require("node:path");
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
module.exports = { roleColour };

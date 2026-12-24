// The temp project of the drawings-current and drawings-built journeys (story #1252): story #1 on feature/x in p.wt.
const fs = require("node:fs");
const path = require("node:path");
const { inbox, idea, story } = require("./inbox-work");
const { readySpec, specText } = require("./spec-ready");
const { draw, ok, save, entry } = require("./drawings");

const UI = { screenshotLane: { command: "node screens.js", url: "http://localhost:1" }, uxReviewer: false, files: ["src/**/*.html"] };
const HEAD_LINE = "Not included: a dashboard view";
/** `replaces`: the shelf entries the Built: line lists (default: the Targets' one); false: a line without a list */
const head = (targets, built, replaces = entry(targets)) => [HEAD_LINE, `Targets: ${targets} (owner confirmed)`,
  ...(built ? [`Built: ${built} (#1${replaces ? `, replaces ${replaces}` : ""})`] : []),
  `States: full ${targets.split("@")[0]}; empty none: never empty; narrow none: one column`].join("\n");

/** Story #1 on feature/x; p.spec(targets, { built, owner }) commits docs/specs/ready-1.md there */
function scene(t, tpls, items = [idea(1, { kind: "feature", link: { branch: "feature/x" } })], config = {}) {
  const p = inbox(t, items, { config: { branches: { base: "main" }, ...config }, template: tpls });
  const main = p.git("rev-parse", "main").trim().slice(0, 9);
  p.text = (id, targets, { built, replaces, owner = null } = {}) => {
    const text = specText(id, { at: main, owner });
    return targets ? text.replace(HEAD_LINE, head(targets, built, replaces)) : text;
  };
  p.spec = (targets, options) => readySpec(p, 1, { branch: "feature/x", text: p.text(1, targets, options) });
  p.file = path.join(p.wt, "docs", "specs", "ready-1.md");
  /** each [name, data] written into the folder and saved on the shelf of `spec` → { name: piece } */
  p.keep = (spec, files) => {
    for (const [name, data] of files) draw(p.wt, name, data);
    return save(p.wt, spec, files.map(([name]) => name));
  };
  return p;
}
const page = (css) => `<link rel="stylesheet" href="${css}"><p>é</p>\n`;
/** docs/specs/ready-1.md committed on main and pushed, as a commit straight on main leaves it */
const onMain = (p, text) => {
  fs.mkdirSync(path.join(p.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(p.main, "docs", "specs", "ready-1.md"), text);
  p.git("add", "docs/specs/ready-1.md");
  p.git("commit", "-q", "-m", "spec on main");
  p.git("push", "-q", "origin", "main");
};

const PROSE = "\n## Status\n\nBuilt: tests pass.\n";
const doneStory = () => {
  const when = new Date().toISOString();
  return story(1, { kind: "chore", stage: "done", doneAt: when, resolution: { kind: "done", by: "claude", at: when } });
};
/** one daily upkeep now → what it printed */
const upkeep = (p) => {
  fs.writeFileSync(path.join(p.state, "cleanup-ran.json"), JSON.stringify({ at: "2026-01-01T00:00:00.000Z" }));
  fs.rmSync(path.join(p.state, "upkeep-day.json"), { force: true });
  return ok(p.cli(["watch", "--once"])).stdout;
};

module.exports = { UI, HEAD_LINE, scene, page, onMain, PROSE, doneStory, upkeep };

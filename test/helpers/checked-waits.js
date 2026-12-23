// Shared by test/*/checked-waits*.test.js (story #931, docs/specs/checked-waits.md): a throwaway story project whose
// story CLI runs on a clock passed in (env TRICKSTER_NOW, an ISO time; see the interface comment of checked-waits.test.js).
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("./story-mgmt");
const { commitFor } = require("./tick");
const { ROOT } = require("./project");

const DAY0 = "2026-12-13";
const noon = (day) => `${day}T12:00:00.000Z`;
/** the day `n` days after an ISO day */
const plus = (day, n) => new Date(Date.parse(noon(day)) + n * 86400000).toISOString().slice(0, 10);

/** A project with stories "Story 1 é" … "Story <count> é"; p.go(day, ...args) runs the story CLI at that day (never throws),
 * p.okAt(day, ...args) throws on a refusal and returns stdout, p.finish(day, id) resolves a story done, p.view(prs) writes the observed PRs,
 * p.bytes() the list and facts, p.asks(day) the session-start text, p.as(agent, day, ...args) runs as a subagent */
function waitsProject(t, count = 3, config = {}) {
  const p = storyProject(t, config);
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]"); // the fake gh: no pull requests, no issues
  for (let n = 1; n <= count; n += 1) p.ok("add", `Story ${n} é`);
  const runStory = (day, env, args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "", TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json"), ...env, TRICKSTER_NOW: noon(day) } });
  p.go = (day, ...args) => runStory(day, {}, args);
  p.as = (agent, day, ...args) => runStory(day, { TRICKSTER_AGENT: agent }, args);
  p.okAt = (day, ...args) => {
    const done = p.go(day, ...args);
    if (done.status !== 0) throw new Error(`story ${args.join(" ")} at ${day}: exit ${done.status}: ${done.stderr}`);
    return done.stdout;
  };
  p.finish = (day, id, kind = "done", ...more) => (String(id).includes(".") ? p.okAt(day, "tick", String(id), commitFor(p.main, String(id).split(".")[0])) : more[0] === "--to" ? p.okAt(day, "put", String(id), "into", more[1])
    : p.okAt(day, "end", String(id), kind === "done" ? "answered" : "dropped", "--why", "settled"));
  p.asks = (day) => p.okAt(day, "orchestrate");
  p.view = (prs) => fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: noon(DAY0), prs, branches: {} }));
  p.bytes = () => ["stories.json", "facts.jsonl"].map((name) => fs.readFileSync(path.join(p.state, name), "utf8"));
  /** a story as the list reads it on that day (the store's clock passed in) */
  p.at = (day, id) => require("../../scripts/story/store").openStore(p.main, { now: () => Date.parse(noon(day)) }).read().items.find((item) => item.id === Number(id));
  p.heldAt = (day, id) => p.at(day, id).stage === "hold";
  return p;
}

module.exports = { waitsProject, DAY0, plus, noon };

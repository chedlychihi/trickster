// Shared by test/lib/session-settings*.test.js (#631, docs/specs/session-settings.md): a throwaway story project, its clone layer
// and `trickster set` / `trickster settings`, run as child processes. Owner proof is Claude Code's Allow tap, so nothing here proves it.
// Choices of these tests (the spec leaves them): <trustDir>/settings.json = { "<full key>": { value, at: <ISO>, by: "owner" } } (the shape of
// switches.json, one entry per full key path); a refusal is exit != 0 and stderr `<key>: not tunable: <reason>` (reason holds gate, safety,
// format or unknown); `settings` prints `<key> <JSON value> (<clone|config|default>)`, a clone entry adds `set <YYYY-MM-DD>` and, without
// `by`, `hand-edited`; `trickster work --checks` prints `checks: <value> (clone)` as before.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, tryGit } = require("./project");
const { storyProject } = require("./story-mgmt");
const { cli } = require("./switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

const WHEN = "2026-12-01T10:00:00.000Z";
const entry = (value, by = "owner") => ({ value, at: WHEN, by });

/** A story project; `config` is the committed config. Probe: loadConfig and loadBaseConfig of a folder, read in a fresh process */
function settingsProject(t, config = {}) {
  const p = storyProject(t, config);
  const trust = trustDir(p.main);
  const file = path.join(trust, "settings.json");
  const probe = path.join(p.dir, "probe.js"); // outside the checkout, a fresh process each time (the overlay is memoized per process)
  fs.writeFileSync(probe, `
    const [root] = process.argv.slice(2);
    const Config = require(${JSON.stringify(path.join(ROOT, "scripts/lib/config.js"))});
    const Base = require(${JSON.stringify(path.join(ROOT, "scripts/lib/config-base.js"))});
    const pick = (c) => ({ codexNever: c.work.profiles.normal.codexNever, codexReviews: c.work.profiles.normal.codexReviews, stories: c.work.profiles.normal.stories,
      turboStories: c.work.profiles.turbo.stories, builderCheckOn: c.work.profiles.normal.builderCheckOn, builderCheckOnSet: c.work.builderCheckOnSet, heavySlots: c.heavySlots, ci: c.prGate.ci });
    const out = {};
    for (const [name, load] of [["local", Config.loadConfig], ["base", Base.loadBaseConfig]]) { try { out[name] = pick(load(root)); } catch (error) { out[name] = { error: error.message }; } }
    process.stdout.write(JSON.stringify(out));`);
  const run = (verb, args, env = {}, cwd = p.wt) => {
    const done = cli([verb, ...args], cwd, { TRICKSTER_AGENT: "", ...env });
    if (/unknown command/i.test(done.stderr)) throw new Error(`trickster ${verb} is not built yet: ${done.stderr.trim()}`);
    return done;
  };
  const values = () => {
    const done = run("settings", ["--json"]);
    if (done.status !== 0) throw new Error(`settings --json: ${done.stderr}`);
    return Object.fromEntries(JSON.parse(done.stdout).rows.map((row) => [row.key, row.value]));
  };
  return { ...p, trust, file, probe, values,
    /** this clone's git setting `trickster.<name>`, "" when unset */
    own: (name) => tryGit(p.main, "config", "--get", `trickster.${name}`).stdout.trim(),
    set: (args, env, cwd) => run("set", [].concat(args), env, cwd),
    settings: (args = [], env, cwd) => run("settings", args, env, cwd),
    saved: () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null),
    seed: (state) => { fs.mkdirSync(trust, { recursive: true }); fs.writeFileSync(file, typeof state === "string" ? state : JSON.stringify(state)); },
    read: (cwd = p.wt) => JSON.parse(spawnSync(process.execPath, [probe, cwd], { cwd: p.dir, encoding: "utf8", windowsHide: true, timeout: 60000 }).stdout),
  };
}

module.exports = { settingsProject, entry, WHEN };

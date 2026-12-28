// #1211 (docs/features/install-and-update.md, Test plan, "Rules"; docs/features/install-and-update.md, the asked and silent tables): no ready set and no option
// loosens a project's gate, the questions write only the asked keys, and every setting of the registry is asked or silent with a reason.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, templateSet } = require("../helpers/project");
const { settingsProject } = require("../helpers/session-settings");
const Work = require("../../scripts/lib/config-work");

const template = templateSet();
test.after(() => template.dispose());
const PROFILES = ["normal"];
const SETS = ["balanced", "careful", "fast"];
// every option of every question once, three commands
const ANSWERS = [
  ["pace=one", "stop=75", "refine=ask", "looks=1", "build=sonnet", "review=sonnet", "lines=3", "recap=auto", "cleanup=on", "runTokens=off"],
  ["pace=few", "stop=85", "refine=always", "looks=3", "build=opus", "review=opus", "lines=6", "recap=ask", "cleanup=local", "runTokens=on"],
  ["pace=many", "stop=95", "looks=5", "lines=12", "cleanup=off"],
];
// asked knob -> the file that reads it
const ASKED = {
  builders: "scripts/story/orchestrate.js", stories: "scripts/story/one-list.js", "modes.usageCap": "scripts/story/orchestrate.js",
  refinement: "scripts/story/workflow-map-steps.js", "uxFindings.proposals": "scripts/story/verdict.js",
  "agents.builder.model": "scripts/lib/config-work.js", "agents.test-writer.model": "scripts/lib/config-work.js", "agents.card-reviewer.model": "scripts/lib/config-work.js",
  messageLines: "scripts/checks/doctor.js", runTokens: "scripts/lib/cost.js", recap: "scripts/story/recap.js", cleanup: "scripts/story/cleanup.js",
};
const SILENT = [ // [why no question, knobs]
  ["gate", ["specReady", "specCases", "staleSpecs", "uxFindings.rounds", "builderCheck", "wideRun"]],
  ["team", ["docs.growth", "docs.fold", "docs.sizes.spec", "docs.sizes.rule", "docs.sizes.skill", "docs.sizes.agent", "docs.sizes.doc"]],
  ["risk", ["codexNever", "codexPromptPaths", "codexReviews"]],
  ["the PC's load decides", ["heavySlots", "heavy", "priority", "maxMemory"]],
  ["needs trickster words; Careful sets it to 0", ["shortLines"]],
  ["asked once, on its own, while nothing is set (test/install/setup-asks.test.js)", ["builderCheckOn"]],
  ["minor", ["waitDays", "chatTitles"]],
  ["technical", ["partItems", "partLines", "quietMinutes", "collectQuietMinutes", "lessonMin", "archiveDays", "pointsDays", "handoffDir"]],
  ["old, or removed after #1192", ["until"]],
];
const silent = new Set(SILENT.flatMap(([, knobs]) => knobs));
const knobOf = (key) => key.replace(/^work\.profiles\.[a-z]+\./, "");
// review quality for the security, spec and UX reviewers, else technical: every agent value that is not an asked model
const isSilent = (knob) => silent.has(knob) || (/^agents\.[^.]+\.(model|effort|most)$/.test(knob) && !Object.hasOwn(ASKED, knob));

const ready = (p, args) => {
  const done = p.set(["--ready", ...args]);
  assert.equal(done.status, 0, `set --ready ${args.join(" ")}: ${done.stdout}${done.stderr}`);
};
const project = (t, config) => settingsProject(t, { template, ui: { lookStep: true }, ...config });
const RANK = { never: 0, ask: 1, always: 2 };

for (const [name, strict] of [["strict", { refinement: "always", shortLines: 0, cap: 60 }], ["stricter than shipped", { refinement: "ask", shortLines: 50, cap: 70 }]]) {
  test(`no set and no option is looser than a ${name} project`, { timeout: 120000 }, (t) => {
    const profile = { refinement: strict.refinement, shortLines: strict.shortLines };
    const p = project(t, { modes: { usageCap: strict.cap }, work: { profiles: { normal: profile } } });
    const holds = (after) => {
      const values = p.values();
      for (const one of PROFILES) {
        const refinement = values[`work.profiles.${one}.refinement`], shortLines = values[`work.profiles.${one}.shortLines`];
        assert.ok(RANK[refinement] >= RANK[strict.refinement], `${after}: ${one} refinement ${refinement}`);
        assert.ok(shortLines <= strict.shortLines, `${after}: ${one} shortLines ${shortLines}`);
      }
      return values;
    };
    for (const set of SETS) {
      ready(p, [set]);
      const values = holds(set);
      if (set === "careful") assert.ok(values["modes.usageCap"] <= strict.cap, `careful: weekly stop ${values["modes.usageCap"]}`);
    }
    for (const option of ["ask", "always"]) {
      p.set(["--ready", `refine=${option}`]); // a looser option may be refused: either way nothing gets looser
      holds(`refine=${option}`);
    }
  });
}

test("the sets and questions write only the asked keys, never a gate, a team value or a switch", { timeout: 120000 }, (t) => {
  const p = project(t);
  const written = new Set();
  const collect = () => { for (const key of Object.keys(p.saved() || {})) written.add(knobOf(key)); };
  for (const set of SETS) { ready(p, [set]); collect(); }
  for (const answers of ANSWERS) { ready(p, answers); collect(); }
  assert.deepEqual([...written].sort(), [...Object.keys(ASKED).filter((knob) => knob !== "stories"), "shortLines"].sort()); // #1078: stories follow builders
  assert.equal(fs.existsSync(path.join(p.trust, "switches.json")), false);
});

test("every setting of the registry is asked or silent with a reason, and every asked one is read by a script", { timeout: 120000 }, () => {
  const leaves = [];
  const walk = (key, schema) => {
    if (schema.type === "object") for (const [name, child] of Object.entries(schema.keys)) walk(`${key}.${name}`, child);
    else leaves.push(key);
  };
  for (const [name, schema] of Object.entries(Work.SCHEMA.keys.profiles.keys.normal.keys))   walk(name, schema);
  assert.ok(leaves.includes("maxMemory"), "maxMemory is a setting, and no question asks it (#1260)");
  assert.deepEqual([...leaves, "modes.usageCap", "heavySlots"].filter((knob) => !isSilent(knob) && !Object.hasOwn(ASKED, knob)), [], "a new setting: ask it, or list it silent with a reason");
  for (const [knob, file] of Object.entries(ASKED)) {
    const word = knob.startsWith("agents.") ? "agents" : knob.split(".").pop();
    assert.ok(fs.readFileSync(path.join(ROOT, file), "utf8").includes(word), `${knob}: ${file} no longer reads it`);
  }
});

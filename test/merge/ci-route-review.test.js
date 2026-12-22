// Review regressions for the staged GitHub route: train refusal and workflow identity/read guards.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, PIN, templateSet } = require("../helpers/project");
const { train } = require("../helpers/merge-train");
const { gating } = require("../helpers/merge-gate");
const { put, read } = require("../helpers/ship");
const { NAMES, both } = require("../helpers/ci-clock");
const { FLOW, savedPin, flowText, flowFiles, pinMerge } = require("../helpers/ci-flow");
const { context } = require("../../scripts/ship/context");
const { secured } = require("../helpers/secured"); // #677: a risky path is strict, it needs a security APPROVED
const { withDefaults } = require("../../scripts/lib/config");
const GITHUB = { ci: "github", requiredChecks: NAMES, ciWaitMinutes: 3 };
const OTHER = "name: other\non: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps: []\n";
const FILE = ".github/workflows/other.yaml";
const slow = { timeout: 240000 };
const tpls = templateSet(); // the git fixture built once per file, copied per test (#711); a test that wrote into one fails the file
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

function checkoutRoute(p, prGate) {
  const file = path.join(p.wt, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...read(file), prGate }));
}

test("a github-base train uses the base route (not the checkout's local one): no lane runs, no merge, the lock is released", slow, (t) => {
  const p = train(t, [{}], { prGate: GITHUB, template: tpls });
  checkoutRoute(p, { ci: "local" });
  const result = p.train();
  assert.equal(result.status, 0, p.say(result)); // #702: the github train is real; this base has no generated workflow, so PR #1 leaves it
  assert.match(p.say(result), /PR #1 left the train: .*workflow/);
  assert.deepEqual(p.ran(), []);
  assert.deepEqual(p.states(), { 1: "OPEN" });
  assert.deepEqual(p.merges(), []);
  assert.equal(fs.existsSync(p.lockFile()), false);
});

test("local train still uses the base route and gates its tip when the checkout says github", slow, (t) => {
  const p = train(t, [{}], { template: tpls });
  checkoutRoute(p, GITHUB);
  const result = p.train();
  assert.equal(result.status, 0, p.say(result));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.ok(p.gates() > 0);
});

test("other workflows merge with expressions in runs-on, shell && and cron *", slow, (t) => {
  const p = gating(t, { prGate: GITHUB, template: tpls });
  savedPin(p.main);
  for (const [file, text] of Object.entries(flowFiles())) p.commit(file, text, "base: the workflow");
  p.git("merge", "-q", "--ff-only", "feature/x");
  p.git("push", "-q", "origin", "main");
  p.commit(FILE, "name: other\non:\n  pull_request:\n  schedule:\n    - cron: '0 * * * *'\njobs:\n  lint:\n    strategy:\n      matrix:\n        os: [ubuntu-latest, windows-latest]\n    runs-on: ${{ matrix.os }}\n    steps:\n      - run: echo a && echo b\n");
  secured(p, { sha: p.publish() });
  put(p.dir, "github.json.checks", JSON.stringify({ 1: both() })); // #870: a workflow edit is proven by strict CI
  const result = p.merge();
  assert.equal(result.status, 0, p.say(result));
  assert.equal(read(p.file)[0].state, "MERGED");
  assert.ok(p.ran().length > 0, "workflow changes still run the base's lanes (#870)");
});

// Real git trees distinguish a deleted file from an unread object/ref. No workflow text is executed. The base holds
// the saved pin's generated workflow unless `flow` is false.
function workflow(t, { base = {}, head = {}, flow = true } = {}) {
  const config = { version: 1, trickster: PIN, branches: { base: "main" }, prGate: GITHUB };
  const p = tpls.copy(t, { config: JSON.stringify(config) });
  savedPin(p.main);
  base = { ...(flow ? flowFiles() : {}), ...base };
  for (const [file, text] of Object.entries(base)) put(p.main, file, text);
  if (Object.keys(base).length) { p.git("add", "-A"); p.git("commit", "-qm", "base workflows"); }
  p.git("update-ref", "refs/remotes/origin/main", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  for (const [file, text] of Object.entries(head)) {
    if (text === null) gitIn(p.wt, "rm", "-q", file);
    else put(p.wt, file, text);
  }
  if (Object.keys(head).length) { gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "head workflows"); }
  const pr = { baseRefName: "main", headRefOid: gitIn(p.wt, "rev-parse", "HEAD").trim() };
  const modulePath = require.resolve("../../scripts/ship/ci-workflow");
  p.check = () => {
    delete require.cache[modulePath];
    return require(modulePath).workflowCheck(context(p.wt), { config: withDefaults(config) }, pr, Object.keys(head));
  };
  t.after(() => { delete require.cache[modulePath]; });
  return { ...p, pr };
}

test("dynamic names, anchors and aliases refuse only in name lines or job keys", slow, async (t) => {
  const cases = [
    OTHER.replace("  lint:", "  '${{ matrix.job }}':"),
    OTHER.replace("  lint:", "  *job:"),
    OTHER.replace("  lint:", "  &job lint:"),
    OTHER.replace("    runs-on:", "    name: ${{ matrix.label }}\n    runs-on:"),
    OTHER.replace("    runs-on:", "    'name': *label\n    runs-on:"),
    OTHER.replace("    runs-on:", '    "name": &label lint\n    runs-on:'),
    OTHER.replace("  lint:", '  "check":'),
    OTHER.replace("    runs-on:", `    'name': '${NAMES[0]}'\n    runs-on:`),
  ];
  for (const [i, text] of cases.entries()) await t.test(`unsafe label ${i + 1}`, (t) => {
    const p = workflow(t, { head: { [FILE]: text } });
    assert.throws(p.check, /job.*(name|check)|dynamic/i);
  });
  const p = workflow(t, { head: { [FILE]: OTHER.replace("    steps: []", "    env:\n      SCRIPT: a && b\n      GLOB: '*.js'\n      OS: ${{ matrix.os }}\n    steps: []") } });
  assert.doesNotThrow(p.check);
});

test("trickster-ci workflow identity refuses on any base path or changed head path, including quotes", slow, async (t) => {
  for (const label of ["name: trickster-ci", "'name': 'trickster-ci'", '"name": "trickster-ci"']) {
    for (const side of ["base", "head"]) await t.test(`${side} ${label}`, (t) => {
      const p = workflow(t, { [side]: { [FILE]: OTHER.replace("name: other", label) } });
      assert.throws(p.check, /workflow.*(generated|certified|setup\/update)/i);
    });
  }
});

test("workflow reads fail closed for bad refs, listing failures and unread existing files", slow, async (t) => {
  for (const side of ["base", "head"]) await t.test(`unread ${side} ref`, (t) => {
    const p = workflow(t, { head: { [FILE]: OTHER } });
    if (side === "base") p.git("update-ref", "-d", "refs/remotes/origin/main");
    else p.pr.headRefOid = "a".repeat(40);
    assert.throws(p.check, /workflow.*(read|certif)|read.*workflow/i);
  });
  for (const side of ["base", "head"]) await t.test(`unread ${side} file`, (t) => {
    const p = workflow(t, { [side]: { [FILE]: OTHER } });
    const context = require("../../scripts/ship/context"), original = context.git;
    const ref = side === "base" ? "refs/remotes/origin/main" : p.pr.headRefOid;
    t.mock.method(context, "git", (root, ...args) => {
      if (args[0] === "show" && args[1] === `${ref}:${FILE}`) throw new Error("object could not be read");
      return original(root, ...args);
    });
    assert.throws(p.check, /workflow.*(read|certif)|read.*workflow/i);
  });
  await t.test("unread listing", (t) => {
    const p = workflow(t);
    const context = require("../../scripts/ship/context"), original = context.git;
    t.mock.method(context, "git", (root, ...args) => {
      if (args[0] === "ls-tree") throw new Error("tree could not be read");
      return original(root, ...args);
    });
    assert.throws(p.check, /workflow.*(read|certif)|read.*workflow/i);
  });
});

test("refuses a base without the trickster-ci workflow", slow, (t) => {
  assert.throws(workflow(t, { flow: false }).check, /the CI workflow differs from the generated one: run trickster setup\/update/);
});

test("allows a base holding exactly the generated workflow, and refuses any other text there", slow, async (t) => {
  assert.ok(flowText(), `setup wrote no ${FLOW}`);
  assert.doesNotThrow(workflow(t).check);
  const others = {
    "another pin": flowText().replace(/[0-9a-f]{40}/g, "a".repeat(40)),
    "one more line": `${flowText()}# mine\n`,
    "CRLF blob": flowText().replace(/\n/g, "\r\n"),
    "wider permissions": flowText().replace("contents: read", "contents: write"),
  };
  for (const [what, text] of Object.entries(others)) {
    await t.test(`base: ${what}`, (t) => assert.throws(workflow(t, { base: { [FLOW]: text } }).check, /differs from the generated one/));
    await t.test(`head: ${what}`, (t) => assert.throws(workflow(t, { head: { [FLOW]: text } }).check, /CI workflow|trickster-ci\.yml/));
  }
});

test("a deleted unrelated workflow remains allowed", slow, (t) => {
  assert.doesNotThrow(workflow(t, { base: { [FILE]: OTHER }, head: { [FILE]: null } }).check);
});

const job = (body) => `name: other\non: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n${body}    steps: []\n`;
const BASE_FREE = {
  "an anchored, aliased, tagged or complex-key trickster-ci name": [
    "run-name: &n trickster-ci\nname: *n", "&k name: trickster-ci", "!!str name: trickster-ci", "? name\n: trickster-ci",
  ].map((name) => OTHER.replace("name: other", name)),
  "an escaped or continued trickster-ci name or name key": [
    'name: "trickster\\x2dci"', '"na\\x6de": trickster-ci', 'name: "trickster-\\\n  ci"',
  ].map((name) => OTHER.replace("name: other", name)),
  "a document indented as a whole": [
    "  name: trickster-ci\n  on: push\n  jobs: {}\n",
    "---\n  'name': trickster-ci\n  on: push\n  jobs: {}\n",
  ],
  "a matrix job name or required job id": [job("    name: docs (${{ matrix.v }})\n"), OTHER.replace("  lint:", "  check:")],
};
const GAPS = {
  "a BOM before the trickster-ci name": [OTHER.replace("name: other", "\uFEFFname: trickster-ci")],
  "a top-level or job name continued, blocked or tagged": [
    OTHER.replace("name: other", "name:\n  trickster-ci"),
    OTHER.replace("name: other", "name: # next line\n  trickster-ci"),
    OTHER.replace("name: other", "name: |-\n  trickster-ci"),
    OTHER.replace("name: other", "'name': >-\n  trickster-ci"),
    OTHER.replace("name: other", "name: !!str trickster-ci"),
    job(`    name:\n      ${NAMES[0]}\n`), job(`    name: |-\n      ${NAMES[0]}\n`),
    job(`    "name": >\n      ${NAMES[0]}\n`), job(`    name: !!str ${NAMES[0]}\n`),
  ],
  "a whole document written as a flow mapping": [
    "{name: trickster-ci, on: push, jobs: {}}\n",
    "# generated\n---\n{\n  \"name\": \"other\", \"on\": \"push\", \"jobs\": {}\n}\n",
    "--- {name: other, on: push, jobs: {}}\n",
  ],
  "an inline flow job with an expression in its name": [
    OTHER + '  extra: {runs-on: ubuntu-latest, name: "${{ matrix.label }}", steps: []}\n',
    OTHER + "  extra: {runs-on: ubuntu-latest, 'name': '${{ matrix.label }}', steps: []}\n",
    OTHER + '  extra: {\n    runs-on: ubuntu-latest, name: "${{ matrix.label }}",\n    steps: [] }\n',
    OTHER + '  extra:\n    {env: {A: it\'s}, name: "${{ matrix.label }}"}\n',
    'name: other\non: push\njobs: {extra: {runs-on: ubuntu-latest, name: "${{ matrix.label }}", steps: []}}\n',
  ],
};

for (const [what, texts] of Object.entries({ ...BASE_FREE, ...GAPS })) {
  test(`workflow label guards: ${what}, on base or changed head`, slow, async (t) => {
    for (const [i, text] of texts.entries()) {
      for (const side of ["base", "head", ...(what in BASE_FREE ? ["modified"] : [])]) await t.test(`${side} ${i + 1}`, (t) => {
        const options = side === "modified" ? { base: { [FILE]: OTHER }, head: { [FILE]: text } }
          : { [side]: { [FILE]: text }, ...(side === "base" ? { head: { "note.txt": "x\n" } } : {}) };
        const p = workflow(t, options);
        if (side === "base" && what in BASE_FREE) assert.doesNotThrow(p.check);
        else assert.throws(p.check, /cannot be certified|setup\/update|job.*(name|check)/i);
      });
    }
  });
}

test("refuses an added job whose required-check name is escaped, continued or a complex key", slow, async (t) => {
  const names = ['    name: "check (ubuntu\\x2dlatest)"\n', '    "na\\x6de": check (ubuntu-latest)\n', '    name: "check \\\n      (ubuntu-latest)"\n',
    "    ? name\n    : check (ubuntu-latest)\n", "    &k name: check (ubuntu-latest)\n"];
  for (const [i, name] of names.entries()) await t.test(`spelling ${i + 1}`, (t) => {
    assert.throws(workflow(t, { head: { [FILE]: job(name) } }).check, /job.*(name|check)|cannot be certified/i);
  });
});

test("allows a step name block scalar and an expression in a flow step or with mapping", slow, (t) => {
  const text = job("").replace("    steps: []\n", "    steps:\n    - run: echo a\n      name: |\n        two\n        lines\n    - uses: a/b@v1\n      with: {name: \"out-${{ matrix.os }}\"}\n")
    + '  extra: {runs-on: "${{ matrix.os }}", steps: [{run: a, name: "${{ matrix.os }}"}]}\n';
  assert.doesNotThrow(workflow(t, { base: { [FILE]: text } }).check);
  assert.doesNotThrow(workflow(t, { head: { [FILE]: text } }).check);
});

test("Pin move: a base generated for any saved pin passes on release and dev", slow, async (t) => {
  for (const dev of [false, true]) await t.test(dev ? "dev" : "release", (t) => {
    assert.equal(pinMerge(t, { dev }).route().fallback, false);
  });
});

test("Pin move: a workflow change must name the current pin and merge on strict CI proof", slow, (t) => {
  const p = pinMerge(t, { head: "current" });
  assert.equal(p.route().fallback, true);
  secured(p, { sha: gitIn(p.wt, "rev-parse", "HEAD").trim() }); put(p.dir, "github.json.checks", JSON.stringify({ 1: both() }));
  const done = p.merge();
  assert.equal(done.status, 0, p.say(done));
  assert.equal(p.merged(), true);
  assert.ok(p.ran().length > 0, "the base's lanes ran (#870)");
});

test("Pin move: old or unknown changed pins and deletion refuse before lanes or merge", slow, async (t) => {
  for (const head of ["old", "unknown", null]) await t.test(String(head), (t) => {
    const p = pinMerge(t, { base: "current", head });
    assert.throws(p.route, /CI workflow|trickster-ci\.yml/i);
    const done = p.merge();
    assert.equal(done.status, 1, p.say(done));
    assert.equal(p.merged(), false); assert.deepEqual(p.ran(), []);
  });
});

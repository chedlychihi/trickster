const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, gitIn } = require("./helpers/project");
const { withDefaults } = require("../scripts/lib/config");
const check = (name) => require(`../scripts/checks/${name}`);
const cli = (cwd, ...args) => spawnSync(process.execPath, [path.join(ROOT, "bin/trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true });
const write = (root, file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
const commit = (root, message) => { gitIn(root, "add", "-A"); gitIn(root, "commit", "-qm", message); return gitIn(root, "rev-parse", "HEAD").trim(); };
const config = withDefaults({ branches: { base: "main" }, runtime: { paths: ["src/"], protected: ["core/"] }, lanes: [{ name: "python", files: ["specs/**/*.py"], command: "python -m unittest" }] });

test("secrets: rules name file and line without retaining values; allow-secret is per line", () => {
  const { scanText } = check("secrets");
  const values = ["-----BEGIN RSA PRIVATE KEY-----", `ghp_${"a".repeat(36)}`, `github_pat_${"b".repeat(70)}`, // # trickster: allow-secret
    `sk-proj-${"c".repeat(40)}`, `AKIA${"D".repeat(16)}`, `xoxb-1234567890-${"e".repeat(24)}`, 'password = "a-long-password-value"']; // # trickster: allow-secret
  for (const value of values) {
    const hits = scanText("a.txt", `safe\n${value}\n${value} # trickster: allow-secret\n`);
    assert.equal(hits.length, 1, value.slice(0, 5));
    assert.equal(hits[0].file, "a.txt");
    assert.equal(hits[0].line, 2);
    assert.ok(hits[0].rule);
    assert.equal(JSON.stringify(hits).includes(value), false);
  }
  for (const key of ["secret", "token", "api_key"]) assert.equal(scanText("config.json", `{"${key}": "${"z".repeat(24)}"}`).length, 1);
  assert.deepEqual(scanText("a.txt", 'token = "short"\n# token names: API_TOKEN\npassword = process.env.PASSWORD'), []);
  assert.equal(scanText("a.txt", `token = "${"q".repeat(25)}" # trickster: allow-secret-ish`).length, 1);
});

test("secrets: assignments with prefixed keys, JSON keys, .env and YAML values; placeholders and code stay clean", () => {
  const { scanText } = check("secrets");
  const v = "Qw3rTy9uIoP4aSdF7gHj";
  for (const line of [`DB_PASSWORD="${v}"`, `GITHUB_TOKEN: "${v}"`, `"apiToken": "${v}"`, `API_KEY=${v}`, `password: ${v}`, `SECRET_KEY = '${v}'`,
    `aws_secret_access_key = ${v}`, `secretAccessKey: "${v}"`, `SECRET_KEY_BASE=${v}`, `PRIVATE_KEY="${v}"`]) {
    assert.deepEqual(scanText("a", line).map((hit) => hit.rule), ["secret-assignment"], line);
  }
  for (const line of ["password: ${DATABASE_PASSWORD_VALUE}", "token: process.env.GITHUB_TOKEN_VALUE", 'api_key = "<your-api-key-goes-here>"',
    'password = "changeme-changeme-changeme"', 'token: "xxxxxxxxxxxxxxxxxxxx"', "GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}",
    "const passwordHash = bcrypt.hashSync(password, 10);", "tokenizer = new Tokenizer(options)", "API_KEY=%MY_API_KEY_FROM_ENV%",
    "token: config.credentials.githubToken", 'password: "{{ vault_db_password_here }}"',
    // a key that only starts with a secret word, and a URL without user:pass@ (re-review 24-11)
    'tokenizer: "word-piece-tokenizer-v2"', '"passwordField": "input-password-confirm"', 'tokenType:"punctuation-start-x"',
    "secretsManagerArn: arn:aws:secretsmanager:eu-west-1:123456789012:secret:app", "TOKEN_URL=https://oauth2.googleapis.com/token",
    'token_endpoint: "https://login.example.org/oauth2/v2.0/token"']) {
    assert.deepEqual(scanText("a", line), [], line);
  }
});

test("secrets: GitHub, Stripe, Google, GitLab, npm and PGP keys", () => {
  const { scanText } = check("secrets");
  const keys = ["gho_", "ghu_", "ghs_", "ghr_"].map((prefix) => `${prefix}${"a1".repeat(18)}`).concat(
    `sk_live_${"b2".repeat(12)}`, `rk_live_${"c3".repeat(12)}`, `AIza${"d".repeat(35)}`, `glpat-${"e4".repeat(10)}`,
    `npm_${"f5".repeat(18)}`, "-----BEGIN PGP PRIVATE KEY BLOCK-----"); // # trickster: allow-secret
  for (const key of keys) assert.equal(scanText("a", `x ${key} y`).length, 1, key.slice(0, 8));
});

test("secrets: allow-secret after #, //, -- or /*; a very long line gets no exemption", () => {
  const { scanText } = check("secrets");
  const key = `ghp_${"a".repeat(36)}`;
  for (const mark of ["#", "//", "--", "/*"]) assert.deepEqual(scanText("a", `x = "${key}" ${mark} trickster: allow-secret${mark === "/*" ? " */" : ""}`), [], mark);
  assert.equal(scanText("a", `${"y".repeat(2500)} ${key} // trickster: allow-secret`).length, 1);
});

test("secrets: a staged .env is refused by name, its examples are not", (t) => {
  const p = project(t);
  for (const file of [".env", "config/.env.local", ".env.example", ".env.sample", ".env.template"]) write(p.wt, file, "A=1\n");
  gitIn(p.wt, "add", "-f", "-A");
  const hits = check("secrets").scanSecrets(p.wt);
  assert.deepEqual(hits.map((hit) => `${hit.file} ${hit.rule}`).sort(), [".env env-file", "config/.env.local env-file"]);
});

test("secrets: a staged file over the size cap is skipped and named, never blocking the commit", (t) => {
  const p = project(t);
  write(p.wt, "big.txt", `ghp_${"a".repeat(36)}\n${"word ".repeat(7 * 1024 * 1024)}`); // 35 MB, over the old 32 MB buffer
  write(p.wt, "small.txt", `ghp_${"b".repeat(36)}\n`);
  gitIn(p.wt, "add", "big.txt", "small.txt");
  const hits = check("secrets").scanSecrets(p.wt);
  assert.deepEqual(hits.map((hit) => hit.file), ["small.txt"]);
  assert.deepEqual(hits.skipped, ["big.txt"]);
  const ran = cli(p.wt, "doctor", "--secrets", "--staged");
  assert.match(ran.stdout + ran.stderr, /skipped.*big\.txt/i);
});

test("secrets: index bytes win over a clean worktree; deleted files and binary files are safe", (t) => {
  const p = project(t);
  write(p.wt, "odd name.txt", `ghp_${"x".repeat(36)}`);
  gitIn(p.wt, "add", "odd name.txt");
  write(p.wt, "odd name.txt", "clean");
  write(p.wt, "binary.dat", Buffer.from([0, 1, 2, 3]));
  gitIn(p.wt, "add", "binary.dat");
  gitIn(p.wt, "rm", "trickster.config.json");
  const hits = check("secrets").scanSecrets(p.wt);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].file, "odd name.txt");
  const ran = cli(p.wt, "doctor", "--secrets", "--staged");
  assert.equal(ran.status, 1);
  assert.match(ran.stdout + ran.stderr, /odd name.txt:1.*github/i);
  assert.equal((ran.stdout + ran.stderr).includes("x".repeat(36)), false);
});

test("secrets: explicit paths still include config; staged config cannot be hidden by unstaged edits", (t) => {
  const p = project(t);
  const value = `sk-${"v".repeat(40)}`;
  write(p.wt, "trickster.config.json", minimalConfig({ project: { brief: value } }));
  write(p.wt, "clean.txt", "clean");
  assert.equal(check("secrets").scanSecrets(p.wt, { paths: ["clean.txt"] }).length, 1);
  gitIn(p.wt, "add", "trickster.config.json");
  write(p.wt, "trickster.config.json", minimalConfig());
  assert.equal(check("secrets").scanSecrets(p.wt).length, 1);
  write(p.wt, "trickster.config.json", minimalConfig({ project: { brief: value } }));
  gitIn(p.wt, "reset", "-q", "HEAD", "trickster.config.json");
  assert.equal(check("secrets").scanSecrets(p.wt).length, 1);
});

test("secrets: explicit folders recurse and missing explicit files fail closed", (t) => {
  const p = project(t);
  write(p.wt, "nested/a.txt", `github_pat_${"x".repeat(70)}`);
  assert.equal(check("secrets").scanSecrets(p.wt, { paths: ["nested"] }).length, 1);
  assert.throws(() => check("secrets").scanSecrets(p.wt, { paths: ["missing.txt"] }), /missing.txt/);
});

test("packages: no manifest skipped; missing and wrong locked versions are named", (t) => {
  const p = project(t);
  const { checkPackages } = check("packages");
  assert.equal(checkPackages(p.wt).skipped, true);
  write(p.wt, "package.json", JSON.stringify({ dependencies: { alpha: "^1.0.0", "@scope/beta": "*" }, devDependencies: { gamma: "*" } }));
  write(p.wt, "package-lock.json", JSON.stringify({ lockfileVersion: 3, packages: { "node_modules/alpha": { version: "1.2.3" }, "node_modules/@scope/beta": { version: "2.0.0" }, "node_modules/gamma": { version: "3.0.0" } } }));
  write(p.wt, "node_modules/alpha/package.json", '{"version":"1.2.0"}');
  write(p.wt, "node_modules/@scope/beta/package.json", '{"version":"2.0.0"}');
  const done = checkPackages(p.wt);
  assert.equal(done.problems.length, 2);
  assert.match(done.problems.join("\n"), /alpha.*1.2.3.*1.2.0/);
  assert.match(done.problems.join("\n"), /gamma.*missing/i);
  assert.equal(cli(p.wt, "doctor", "--packages").status, 1);
  write(p.wt, "node_modules/alpha/package.json", '{"version":"1.2.3"}');
  write(p.wt, "node_modules/gamma/package.json", '{"version":"3.0.0"}');
  assert.equal(cli(p.wt, "doctor", "--packages").status, 0);
});

test("packages: v1 lockfiles and projects without a lock; corrupt metadata refuses", (t) => {
  const p = project(t);
  write(p.wt, "package.json", '{"dependencies":{"alpha":"*"}}');
  write(p.wt, "node_modules/alpha/package.json", '{"version":"1.0.0"}');
  assert.deepEqual(check("packages").checkPackages(p.wt).problems, []);
  write(p.wt, "package-lock.json", '{"lockfileVersion":1,"dependencies":{"alpha":{"version":"2.0.0"}}}');
  assert.equal(check("packages").checkPackages(p.wt).problems.length, 1);
  write(p.wt, "package-lock.json", "{");
  assert.equal(cli(p.wt, "doctor", "--packages").status, 1);
});

const history = [
  { hash: "a", subject: "Spec agreed", files: ["docs/specs/x.md"] },
  { hash: "b", subject: "Tests first: x", files: ["specs/nested/check.py"] },
  { hash: "c", subject: "Build x", files: ["src/x.js"] },
];
const feature = (changes = {}) => ({ story: { id: 1, kind: "feature" }, config, commits: history, fact: { data: { commit: "b" } }, factCommit: "b", ...changes });
test("feature tests: pure check accepts configured tests and common names without mutating input", () => {
  const { checkFeatureTests, isTestFile } = check("feature-tests");
  const input = feature();
  const before = JSON.stringify(input);
  assert.deepEqual(checkFeatureTests(input), []);
  assert.equal(JSON.stringify(input), before);
  for (const name of ["test/x.py", "tests/x.rs", "pkg/x.test.ts", "pkg/x_test.go", "specs/nested/x.py"]) assert.equal(isTestFile(name, config), true, name);
  assert.equal(isTestFile("src/x.js", config), false);
});

test("feature tests: early code, fake test commits, missing facts, and nonexistent commits refuse", () => {
  const { checkFeatureTests } = check("feature-tests");
  for (const change of [
    { commits: [history[2], history[1]] },
    { commits: [{ ...history[1], files: ["docs/x.md"] }, history[2]] },
    { commits: [{ ...history[1], files: ["test/x.js", "src/x.js"] }, history[2]] },
    { fact: null }, { factCommit: null }, { factCommit: "unrelated" },
  ]) assert.ok(checkFeatureTests(feature(change)).length, JSON.stringify(change));
  assert.deepEqual(checkFeatureTests(feature({ story: { kind: "docs" }, fact: null })), []);
});

test("feature tests: runtime scan roots and protected paths identify code before tests", () => {
  const cfg = withDefaults({ runtime: { scanRoots: ["engine"], protected: ["migrations/"] } });
  for (const file of ["engine/custom", "migrations/001.sql", "lib/helper.js"]) {
    const commits = [{ hash: "a", subject: "Build", files: [file] }, { ...history[1], files: ["tests/x.py"] }];
    assert.ok(check("feature-tests").checkFeatureTests(feature({ config: cfg, commits })).length, file);
  }
});

test("story check-tests reads git history and verifies the fact commit object", (t) => {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" } }) });
  const store = require("../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../scripts/story/stories").addStory(list, { title: "Feature x", kind: "feature", branch: "feature/x" }));
  write(p.wt, "test/x.test.js", "// failing test\n");
  const hash = commit(p.wt, "Tests first: x");
  store.record({ story: "1", kind: "tests-written", data: { commit: hash.slice(0, 12), branch: "feature/x", failing: 1 } });
  write(p.wt, "src/x.js", "module.exports = 1;\n");
  commit(p.wt, "Build x");
  assert.equal(cli(p.wt, "story", "check-tests", "1").status, 0);
  store.record({ story: "1", kind: "tests-written", data: { commit: "f".repeat(40), branch: "feature/x", failing: 1 } });
  const bad = cli(p.wt, "story", "check-tests", "1");
  assert.equal(bad.status, 1);
  assert.match(bad.stdout + bad.stderr, /commit.*(exist|found|git)/i);
  assert.equal(cli(p.wt, "story", "check-tests", "99").status, 1);
});

test("feature tests: a Tests first commit must add or change a test file, not only delete one or add a fixture", () => {
  const { checkFeatureTests } = check("feature-tests");
  for (const tests of [
    { ...history[1], files: ["test/x.test.js"], added: [] },
    { ...history[1], files: ["test/fixtures/data.json"], added: ["test/fixtures/data.json"] },
  ]) assert.ok(checkFeatureTests(feature({ commits: [history[0], tests, history[2]] })).length, JSON.stringify(tests.files));
  for (const file of ["test/x.test.js", "pkg/x_test.go", "test_x.py", "web/x.spec.ts", "specs/nested/check.py"]) {
    assert.deepEqual(checkFeatureTests(feature({ commits: [history[0], { ...history[1], files: [file], added: [file] }, history[2]] })), [], file);
  }
});

function storyProject(t, cfg = { branches: { base: "main" } }) {
  const p = project(t, { config: minimalConfig(cfg) });
  const store = require("../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../scripts/story/stories").addStory(list, { title: "Feature x", kind: "feature", branch: "feature/x" }));
  const testsFirst = () => {
    write(p.wt, "test/x.test.js", "// failing test\n");
    const hash = commit(p.wt, "Tests first: x");
    store.record({ story: "1", kind: "tests-written", data: { commit: hash, branch: "feature/x", failing: 1 } });
    write(p.wt, "src/x.js", "module.exports = 1;\n");
    commit(p.wt, "Build x");
    return hash;
  };
  return { p, store, testsFirst };
}

test("story check-tests: a base sync merge before Tests first is not first code", (t) => {
  const { p, testsFirst } = storyProject(t);
  write(p.wt, "docs/specs/x.md", "spec\n"); commit(p.wt, "Spec agreed");
  write(p.main, "src/base.js", "module.exports = 0;\n"); commit(p.main, "Base work");
  gitIn(p.wt, "merge", "-q", "--no-ff", "-m", "Merge main", "main");
  testsFirst();
  const ran = cli(p.wt, "story", "check-tests", "1");
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
});

test("story check-tests: code merged from a side branch before Tests first is first code", (t) => {
  const { p, testsFirst } = storyProject(t);
  write(p.wt, "docs/specs/x.md", "spec\n"); commit(p.wt, "Spec agreed");
  gitIn(p.wt, "switch", "-q", "-c", "side");
  write(p.wt, "src/early.js", "module.exports = 1;\n"); commit(p.wt, "Early code");
  gitIn(p.wt, "switch", "-q", "-");
  gitIn(p.wt, "merge", "-q", "--no-ff", "-m", "Merge side", "side");
  testsFirst();
  const ran = cli(p.wt, "story", "check-tests", "1");
  assert.equal(ran.status, 1, ran.stdout + ran.stderr);
});

test("story check-tests: a fact naming a commit of another branch is refused", (t) => {
  const { p, store, testsFirst } = storyProject(t);
  testsFirst();
  gitIn(p.main, "switch", "-q", "-c", "other");
  write(p.main, "test/o.test.js", "// other\n");
  const other = commit(p.main, "Tests first: other");
  store.record({ story: "1", kind: "tests-written", data: { commit: other, branch: "feature/x", failing: 1 } });
  const ran = cli(p.wt, "story", "check-tests", "1");
  assert.equal(ran.status, 1); assert.match(ran.stdout + ran.stderr, /not a qualifying/);
});

test("story check-tests: origin/<base> first; a missing base is named, not a git error", (t) => {
  const { p, testsFirst } = storyProject(t);
  testsFirst();
  assert.equal(cli(p.wt, "story", "check-tests", "1").status, 0);
  gitIn(p.wt, "update-ref", "refs/remotes/origin/main", "HEAD");
  assert.equal(cli(p.wt, "story", "check-tests", "1").status, 1, "origin/main already holds the branch: no Tests first left on it");
  const missing = storyProject(t, { branches: { base: "nope" } });
  missing.testsFirst();
  const ran = cli(missing.p.wt, "story", "check-tests", "1");
  assert.equal(ran.status, 1); assert.match(ran.stdout + ran.stderr, /origin\/nope.*nope/); assert.doesNotMatch(ran.stdout + ran.stderr, /git merge-base failed/);
});

test("specs done: only Status counts; done is not necessarily merged", () => {
  const { checkSpecsDone } = check("specs-done");
  const specs = [{ file: "docs/specs/a.md", text: "## Status\nBuilt.\n## Work\nIn progress" }, { file: "docs/specs/b.md", text: "## Status\nIn progress\n## Other\nDone" }];
  const stories = [{ id: 1, stage: "done", details: "Spec: `docs/specs/a.md`", closedBy: { by: "you" } }, { id: 2, details: "docs/specs/b.md", closedBy: { by: "merge" } }];
  const problems = checkSpecsDone(specs, stories);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /a.md.*1.*merged/);
  assert.match(problems[1], /b.md.*2.*progress/);
  assert.deepEqual(checkSpecsDone([{ file: "a.md", text: "## Notes\nDone" }], [{ id: 1, spec: "a.md" }]), []);
});

test("doctor --specs uses the shared story store and spec files", (t) => {
  const p = project(t);
  write(p.wt, "docs/specs/a.md", "## Status\nDone\n");
  const store = require("../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../scripts/story/stories").addStory(list, { title: "Feature a", details: "Spec: docs/specs/a.md" }));
  const ran = cli(p.wt, "doctor", "--specs");
  assert.equal(ran.status, 1);
  assert.match(ran.stdout + ran.stderr, /docs\/specs\/a.md/);
});

test("docs impact: prefix boundaries and same-branch docs changes; notes never refuse", (t) => {
  const { docsImpact } = check("docs-impact");
  const map = { "src/core/": "docs/core.md", "other": "docs/other.md" };
  assert.deepEqual(docsImpact(["src/core/x.js", "docs/core.md", "otherish/a"], map), []);
  assert.equal(docsImpact(["src/core/x.js", "other/a"], map).length, 2);
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, runtime: { docsMap: map } }) });
  write(p.wt, "src/core/x.js", "1\n");
  commit(p.wt, "Build");
  const ran = cli(p.wt, "doctor", "--docs-impact", "--base", "main");
  assert.equal(ran.status, 0);
  assert.match(ran.stdout, /note.*docs\/core.md/i);
  write(p.wt, "docs/core.md", "documented\n");
  commit(p.wt, "Document");
  assert.doesNotMatch(cli(p.wt, "doctor", "--docs-impact").stdout, /note:/i);
  assert.equal(cli(p.wt, "doctor", "--docs-impact", "--base", "missing").status, 1);
});

// ---------- the work router (#300, docs/specs/work-router.md, Test plan "Config"; replaces the light path of #76)

const ROUTER_DEFAULTS = { tinyMaxLines: 20, tinyPaths: ["docs/**", "*.md"], riskyPaths: [".github/workflows/**",
  ".githooks/**", ".husky/**", "**/hooks/**", "**/install/**", "**/*install*.*", "**/*auth*", "**/*secret*", "**/*permission*", "scripts/git-guard.js", "scripts/lib/process-start.js", "scripts/lanes/approval*.js"] };

test("router config: prGate.router is false or { tinyMaxLines, tinyPaths, riskyPaths }; a bad glob or a negative number refused naming the key; the defaults", () => {
  const { validateConfig, withDefaults: defaults } = require("../scripts/lib/config");
  const { PIN } = require("./helpers/project");
  const raw = (router) => ({ version: 1, trickster: PIN, prGate: { router } });
  assert.deepEqual(validateConfig(raw(false)), []);
  assert.deepEqual(validateConfig(raw(ROUTER_DEFAULTS)), []);
  assert.deepEqual(validateConfig(raw({ tinyMaxLines: 0, tinyPaths: [] })), [], "the light path false's migration: nothing is tiny");
  for (const [bad, key] of [[true, /prGate\.router\b/], ["tiny", /prGate\.router\b/], [{ tinyMaxLines: -1 }, /prGate\.router\.tinyMaxLines/],
    [{ tinyMaxLines: "20" }, /prGate\.router\.tinyMaxLines/], [{ tinyPaths: [""] }, /prGate\.router\.tinyPaths\[0\]/], [{ riskyPaths: [7] }, /prGate\.router\.riskyPaths\[0\]/]]) {
    const errors = validateConfig(raw(bad)).join("\n");
    assert.match(errors, key, JSON.stringify(bad));
    assert.doesNotMatch(errors, /unknown key/, JSON.stringify(bad));
  }
  assert.deepEqual(defaults({ version: 1, trickster: PIN }).prGate.router, ROUTER_DEFAULTS);
  assert.equal(defaults(raw(false)).prGate.router, false);
  assert.deepEqual(defaults(raw({ tinyMaxLines: 0, tinyPaths: [] })).prGate.router, { ...ROUTER_DEFAULTS, tinyMaxLines: 0, tinyPaths: [] }, "risky still applies");
  assert.match(validateConfig({ version: 1, trickster: PIN, prGate: { lightPath: false } }).join("\n"), /prGate\.lightPath/, "the light path's key is gone");
});

test("router config: the `to: 5` step drops prGate.lightPath (false: nothing tiny), no other step rewrites a router config", () => {
  const { MIGRATIONS, REPAIRS } = require("../scripts/lib/migrations");
  const { PIN } = require("./helpers/project");
  const step = MIGRATIONS.find((one) => one.to === 5);
  assert.ok(step && typeof step.config === "function" && typeof step.state === "function", "a `to: 5` step with config and state");
  const base = { version: 4, trickster: PIN };
  assert.deepEqual(step.config({ ...base, prGate: { status: "x", lightPath: { maxLines: 150, sizes: ["S", "M"] } } }), { ...base, prGate: { status: "x" } });
  assert.deepEqual(step.config({ ...base, prGate: { lightPath: false } }), { ...base, prGate: { router: { tinyMaxLines: 0, tinyPaths: [] } } });
  assert.deepEqual(step.config(structuredClone(base)), base);
  assert.equal(step.notice(structuredClone(base)), null, "no notice without the key");
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, "scripts", "lib", "migrations.js"), "utf8"), /Optional keys[^\n]*prGate\.lightPath/, "the header's no-step example drops it");
  const routed = { ...base, prGate: { router: { tinyMaxLines: 10 } } };
  for (const other of [...MIGRATIONS, ...REPAIRS]) if (other.config) assert.deepEqual(other.config(structuredClone(routed)), routed);
});

// The spec-aware planner's pure rules (docs/specs/spec-aware-planner.md, Test plan "Rules", story #326): parseSource,
// clashesOf and specSources (a fake git runner) in scripts/story/specs.js and scripts/story/planner.js, the
// planner.sharedFiles key. The shapes these tests fix (the spec names the functions, not their results):
//   parseSource(text, "spec" | "card") → { files: [paths], depends: [ids], formats: [n] }: every FORMAT n found, any
//     n (the version filter and shared files are clashesOf's); globs are files too (story #742: they clash through Cards.covers).
//   clashesOf(path, specs, { version, shared }) → [{ a, b, files: [paths], format: n | null }], one per clashing pair,
//     a < b; path: [{ id }]; specs: Map(id → { files, depends, formats }).
//   specSources(store, items, { git }) → Map(id → { files, depends, formats, … }), with `.note` (a string, the reason
//     after "Specs not read: ", unset when all was read); git(args, { cwd, timeout }) → { status, stdout, stderr,
//     error? } like spawnSync (error.code "ETIMEDOUT" on a timeout). Store: { root, dir, config, clone() }.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { cardText } = require("../helpers/card");

const T = { timeout: 10000 };
const specs = () => require(path.join(ROOT, "scripts", "story", "specs.js"));
const planner = () => require(path.join(ROOT, "scripts", "story", "planner.js"));
const parse = (text, kind = "spec") => specs().parseSource(text, kind);
const sorted = (list) => [...new Set(list)].sort((a, b) => a - b);

test("parseSource: a spec's files are its Touches block (label and indented lines), never Spec values, Reuse or prose", T, () => {
  const spec = "# Spec #1\n\nFlow: see `scripts/flow.js`.\nReuse: `cards.js` and `pathsIn`.\nTouches: `scripts/a.js`, `docs/specs/*.md` (globs),\n  `rules/b.md`,\n  `skills/c/SKILL.md`.\nOpen questions: none.\n\n## Spec values\n\n- Files read: `scripts/values.js`\n";
  const files = parse(spec).files;
  assert.deepEqual([...files].sort(), ["docs/specs/*.md", "rules/b.md", "scripts/a.js", "skills/c/SKILL.md"].sort());
});

test("parseSource: a card's files are its File column, not Test, Change or Know this", T, () => {
  const card = cardText({ know: [["Spec", "`s/value.js`"]], risk: [], steps: [["`p/change.js`", "`a/files.js`", "`t/test.js`"], ["x", "`b/build.js`, `c/*.js`", "none: y"]] });
  assert.deepEqual([...parse(card, "card").files].sort(), ["a/files.js", "b/build.js", "c/*.js"]);
});

test("parseSource: Depends on counts at a line's start, with or without a colon, bullets and bold, wrapped lines, ids only", T, () => {
  assert.deepEqual(parse("Depends on: #313 parts 2 and 3\n").depends, [313]);
  assert.deepEqual(parse("Depends on #63 (the heavy-job slot)\n").depends, [63]);
  assert.deepEqual(parse("- Depends on #6\n").depends, [6]);
  assert.deepEqual(parse("**Depends on** #5\n").depends, [5]);
  assert.deepEqual(sorted(parse("Depends on #10,\n  #11 and #12\n#13 is not on the line\n").depends), [10, 11, 12]);
  assert.deepEqual(parse("Depends on #7, not \"#8\"\n").depends, [7], "a quoted id is not read");
  assert.deepEqual(parse("Depends on #3130\n").depends, [3130], "#3130 is not #313");
});

test("parseSource: no depends from a mid-line mention, an After line, Test plan or Status", T, () => {
  assert.deepEqual(parse("Open questions: none. Depends on #63\n").depends, []);
  assert.deepEqual(parse("After: #5, #6\n").depends, []);
  assert.deepEqual(parse("## Test plan\n\nDepends on #5\n").depends, []);
  assert.deepEqual(parse("## Status\n\nDepends on #5\n").depends, []);
  assert.deepEqual(parse("## Test plan\n\nx\n\n## Notes\n\nDepends on #9\n").depends, [9], "a later section counts again");
});

test("parseSource: FORMAT n and to: n from Created / changed, Touches and a Migration section; with and without backticks", T, () => {
  assert.deepEqual(sorted(parse("## Migration\n\nconfig FORMAT 4 and `to: 4`\n").formats), [4]);
  assert.deepEqual(sorted(parse("## Migration steps\n\nto: 5\n").formats), [5], "a heading that starts with Migration");
  assert.deepEqual(sorted(parse("Created / changed: config FORMAT 4 and FORMAT 5\n").formats), [4, 5], "each n, not only the highest");
  assert.deepEqual(sorted(parse("Touches: `x.js` (FORMAT 6)\n").formats), [6]);
  assert.deepEqual(sorted(parse("Open questions: none.\n\n## Migration\n\nto: 7\n", "spec").formats), [7]);
  assert.deepEqual(sorted(parse(cardText({ steps: [["`to: 4` and config FORMAT 5", "`a.js`", "none: y"]] }), "card").formats), [4, 5], "a card's Change cells");
});

test("parseSource: FORMAT in Status, Test plan, a Flow line, a quote or a card's brief claims nothing", T, () => {
  assert.deepEqual(parse("## Status\n\nFORMAT 4 done\n").formats, []);
  assert.deepEqual(parse("## Test plan\n\nFORMAT 4 in the fixture\n").formats, []);
  assert.deepEqual(parse("Flow:\n  1. migrates FORMAT 4\n").formats, []);
  assert.deepEqual(parse("Created / changed: the word \"FORMAT 4\" in prose\n").formats, []);
  assert.deepEqual(parse(cardText({ brief: [["Goal", "FORMAT 4 is wrong"]] }), "card").formats, []);
});

test("parseSource: this spec itself, read as #326's, has no FORMAT claim and no depends", T, () => {
  const text = fs.readFileSync(path.join(ROOT, "docs", "specs", "spec-aware-planner.md"), "utf8").replace(/\r\n/g, "\n");
  const got = parse(text);
  assert.deepEqual(got.formats, []);
  assert.deepEqual(got.depends, []);
  assert.ok(got.files.includes("scripts/story/planner.js") && got.files.every((file) => !/[*?[{]/.test(file)), got.files.join());
});

const entry = (fields) => ({ files: [], depends: [], formats: [], ...fields });
const pathOf = (...ids) => ids.map((id) => ({ id }));
const clashes = (map, ids, options = {}) => planner().clashesOf(pathOf(...ids), new Map(Object.entries(map).map(([id, one]) => [Number(id), entry(one)])),
  { version: 3, shared: ["README.md", "CHANGELOG.md"], ...options });

test("clashesOf: A claims 4, B claims 4 and 5 → a FORMAT 4 clash; only n above the config version count", T, () => {
  const found = clashes({ 1: { formats: [4] }, 2: { formats: [4, 5] } }, [1, 2]);
  assert.equal(found.length, 1);
  assert.deepEqual([found[0].a, found[0].b, found[0].format], [1, 2, 4]);
  assert.deepEqual(clashes({ 1: { formats: [2] }, 2: { formats: [2] } }, [1, 2]), [], "FORMAT 2 in a version 3 project claims nothing");
});

test("clashesOf: two stories naming only README.md → no clash; the same file in a project without that shared list clashes", T, () => {
  assert.deepEqual(clashes({ 1: { files: ["README.md"] }, 2: { files: ["README.md"] } }, [1, 2]), []);
  assert.equal(clashes({ 1: { files: ["README.md"] }, 2: { files: ["README.md"] } }, [1, 2], { shared: [] }).length, 1);
});

test("clashesOf: a directory covers a file in it, both ways; one entry per pair with its files; the lower id is a", T, () => {
  const found = clashes({ 313: { files: ["rules/stories.md", "skills/orchestrate/SKILL.md"] }, 227: { files: ["skills/orchestrate/SKILL.md", "rules/"] } }, [313, 227]);
  assert.equal(found.length, 1);
  assert.deepEqual([found[0].a, found[0].b], [227, 313]);
  assert.ok(found[0].files.length >= 2 && found[0].files.some((file) => file.startsWith("rules/")) && found[0].files.includes("skills/orchestrate/SKILL.md"), found[0].files.join());
});

test("clashesOf: only path stories clash; a story off the path never does", T, () => {
  assert.deepEqual(clashes({ 1: { files: ["a.js"] }, 2: { files: ["a.js"] } }, [1]), []);
});

// ---- specSources with a fake git runner: refs { name: { at, files: { path: text } } }
const heading = (ids) => `# Feature spec: x (${ids.map((id) => `#${id}`).join(", ")})\n\nTouches: \`scripts/x.js\`.\n`;
// git's answers are kept under the commit (#1175): the fake gives one sha a content
function fakeGit(refs, { timeoutAt } = {}) {
  const calls = [];
  const git = (args, options = {}) => {
    calls.push({ args, options });
    if (calls.length === timeoutAt) return { status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawnSync git ETIMEDOUT"), { code: "ETIMEDOUT" }) };
    const missing = { status: 128, stdout: "", stderr: "fatal: invalid object name" };
    if (args.includes("for-each-ref")) {
      const format = args.find((arg) => arg.startsWith("--format=")).slice(9);
      return { status: 0, stdout: Object.entries(refs).map(([name, ref]) => `${format.replace("%(refname:short)", name).replace("%(committerdate:unix)", ref.at ?? 0).replace("%(objectname)", require("node:crypto").createHash("sha1").update(JSON.stringify([name, ref.files])).digest("hex"))}\n`).join(""), stderr: "" };
    }
    if (args.includes("grep")) {
      const name = args.find((arg) => arg in refs);
      if (!name) return missing;
      const hits = Object.entries(refs[name].files).filter(([file]) => file.startsWith("docs/specs/")).flatMap(([file, text]) => text.split("\n")
        .map((line, at) => [at + 1, line]).filter(([, line]) => line.startsWith("# ")).map(([number, line]) => `${name}:${file}\0${number}\0${line}\n`));
      return hits.length ? { status: 0, stdout: hits.join(""), stderr: "" } : { status: 1, stdout: "", stderr: "" };
    }
    if (args.includes("show")) {
      const target = args.at(-1);
      const name = Object.keys(refs).find((one) => target.startsWith(`${one}:`));
      const text = name && refs[name].files[target.slice(name.length + 1)];
      return text === undefined ? missing : { status: 0, stdout: text, stderr: "" };
    }
    return missing;
  };
  return { git, calls };
}
function sourcesOf(t, refs, items, fake = fakeGit(refs), config = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trk plán ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const store = { root: dir, dir, clone: () => "a", read: () => ({ items }), config: { version: 3, branches: { base: "main", prefixes: ["feature", "fix", "chore", "docs"] }, planner: { sharedFiles: [] }, ...config } };
  const got = specs().specSources(store, items, { git: fake.git });
  return { got, fake, dir, of: (id) => got.get(id) || entry({}) };
}
const item = (id, fields = {}) => ({ id, title: `Story ${id}`, kind: "feature", stage: "todo", link: null, ...fields });

test("specSources: git grep exit 1 is no specs, not an error; a spec in a sub-folder is dropped; the first heading decides", T, (t) => {
  const none = sourcesOf(t, { main: { files: { "README.md": "# x\n" } } }, [item(1)]);
  assert.deepEqual(none.of(1).files, []);
  assert.ok(!none.got.note, `no note: ${none.got.note}`);
  const refs = { main: { files: {
    "docs/specs/old/x.md": heading([5]),
    "docs/specs/other.md": "# Feature spec: other (#9)\n\n## Notes\n\n# Not a heading line for #5 (a code fence)\n",
    "docs/specs/mine.md": "# Feature spec: mine (#3130)\n" } } };
  const found = sourcesOf(t, refs, [item(5), item(313), item(9)]);
  assert.deepEqual(found.of(5).files, [], "docs/specs/old/x.md is dropped");
  assert.deepEqual(found.of(313).files, [], "#3130 is not #313");
  assert.ok(!found.fake.calls.some((call) => call.args.some((arg) => String(arg).endsWith("old/x.md"))), "no git show for a dropped file");
});

test("specSources: the story's branch first, then origin/<branch>, then the base branch", T, (t) => {
  const refs = { main: { files: { "docs/specs/a.md": heading([1]).replace("scripts/x.js", "from/main.js") } }, "origin/feature/a-2-x": { files: { "docs/specs/b.md": heading([2]).replace("scripts/x.js", "from/origin.js") } } };
  const found = sourcesOf(t, refs, [item(1, { link: { branch: "feature/a-1-gone" } }), item(2, { link: { branch: "feature/a-2-x" } })]);
  assert.deepEqual(found.of(1).files, ["from/main.js"], "a branch git does not know: the base branch");
  assert.deepEqual(found.of(2).files, ["from/origin.js"], "origin/<branch> when there is no local one");
});

test("specSources: a story without link.branch gets its branch by name: the ref, never the slug; local before origin/, then the newest", T, (t) => {
  const spec = (id, file) => ({ [`docs/specs/s${id}.md`]: heading([id]).replace("scripts/x.js", file) });
  const refs = {
    main: { at: 1, files: {} },
    "docs/a-300-work-router": { at: 5, files: spec(300, "from/local.js") },
    "origin/docs/a-300-work-router": { at: 9, files: spec(300, "from/origin-copy.js") },
    "feature/a-30-other": { at: 5, files: spec(30, "from/thirty.js") },
    "feature/a-3000-other": { at: 5, files: spec(3000, "from/three-thousand.js") },
    "origin/fix/a-400-old": { at: 10, files: spec(400, "from/old.js") },
    "origin/docs/a-400-new": { at: 50, files: spec(400, "from/new.js") } };
  const found = sourcesOf(t, refs, [item(300, { kind: "docs" }), item(30), item(400)]);
  assert.deepEqual(found.of(300).files, ["from/local.js"], "docs/a-300-work-router, not a-30 or a-3000, local first");
  assert.deepEqual(found.of(30).files, ["from/thirty.js"]);
  assert.deepEqual(found.of(400).files, ["from/new.js"], "the newest commit among origin-only matches");
  assert.ok(!found.fake.calls.some((call) => call.args.includes("origin/docs/a-300-work-router")), "the origin copy is not read when the local one exists");
});

test("specSources: every git call is read-only, a 10 s timeout in the project root, quotepath off; one for-each-ref per run", T, (t) => {
  const refs = { main: { files: { "docs/specs/a.md": heading([1]) } }, "docs/a-2-x": { files: { "docs/specs/b.md": heading([2]) } } };
  const found = sourcesOf(t, refs, [item(1), item(2)]);
  assert.equal(found.fake.calls.filter((call) => call.args.includes("for-each-ref")).length, 1);
  for (const { args, options } of found.fake.calls) {
    assert.ok(["for-each-ref", "grep", "show"].some((name) => args.includes(name)), args.join(" "));
    assert.ok(args.join(" ").includes("-c core.quotepath=off"), args.join(" "));
    assert.equal(options.timeout, 10000);
    assert.equal(fs.realpathSync.native(options.cwd), fs.realpathSync.native(found.dir), "the project root");
  }
  assert.equal(found.fake.calls.filter((call) => call.args.includes("grep") && call.args.includes("main")).length, 1, "one grep per ref, however many stories use it");
});

test("specSources: the first timeout ends all git calls for the run; the note says so", T, (t) => {
  const refs = { main: { files: { "docs/specs/a.md": heading([1]) } }, "feature/a-2-x": { files: { "docs/specs/b.md": heading([2]) } } };
  const fake = fakeGit(refs, { timeoutAt: 2 });
  const found = sourcesOf(t, refs, [item(1), item(2), item(3)], fake);
  assert.equal(fake.calls.length, 2, `no call after the timed-out one: ${fake.calls.map((call) => call.args.join(" ")).join(" | ")}`);
  assert.match(found.got.note, /git timed out after 10 s/);
});

test("specSources: a base branch git does not know gives the base-branch note; a shared spec counts for each id and leaves them no clash", T, (t) => {
  const lost = sourcesOf(t, { "docs/a-9-x": { files: {} } }, [item(1)]);
  assert.match(lost.got.note, /base branch main not found/);
  const refs = { main: { files: { "docs/specs/pair.md": `${heading([22, 74])}\nDepends on #22 and #30\n` } } };
  const found = sourcesOf(t, refs, [item(22), item(74)]);
  assert.deepEqual(found.of(22).files, ["scripts/x.js"]);
  assert.deepEqual(found.of(74).files, ["scripts/x.js"]);
  assert.deepEqual(found.of(22).depends, [30], "depends exclude the spec's own ids");
  assert.deepEqual(found.of(74).depends, [30]);
  assert.deepEqual(clashes({ 22: found.of(22), 74: found.of(74) }, [22, 74]), [], "one spec, one plan");
});

test("config: planner.sharedFiles is an optional list of paths, default README.md and CHANGELOG.md; a string is refused", T, () => {
  const { withDefaults, validateConfig } = require(path.join(ROOT, "scripts", "lib", "config.js"));
  assert.deepEqual(withDefaults({ version: 3, trickster: "dev", channel: "dev" }).planner.sharedFiles, ["README.md", "CHANGELOG.md"]);
  assert.deepEqual(validateConfig({ version: 3, trickster: "dev", channel: "dev", planner: { sharedFiles: ["a.md"] } }), []);
  assert.ok(validateConfig({ version: 3, trickster: "dev", channel: "dev", planner: { sharedFiles: "a.md" } }).length > 0);
});

test("parseSource: a v2 spec's files are its `## Touches` section (rows and bullets), not its other sections (one-away-mode value 15, #444)", T, () => {
  const spec = "<!-- template: spec v2 -->\n## Spec values\n\n- Reads `scripts/values.js`\n\n## Touches\n\n**Files and callers**\n- `scripts/a.js` (lib): `f`, called by `scripts/b.js`.\n\n**Old tests**\n- `test/a.test.js` \"reads f\"\n\n## Contract\n\n- `scripts/contract.js` kept.\n\n## Test plan\n\n- `test/plan.test.js`\n";
  assert.deepEqual(parse(spec).files.sort(), ["scripts/a.js", "scripts/b.js", "test/a.test.js"]);
});

// #1273 value 1 (docs/specs/first-try.md): who a spec's first heading lists side by side.
test("ownersOf: every story listed side by side owns the spec; a mention further on does not", T, () => {
  const owners = (heading) => specs().ownersOf(`# Spec: a change ${heading}`);
  assert.deepEqual(owners("(#12, #13 and #14)"), [12, 13, 14]);
  assert.deepEqual(owners("(stories #1 & #2 + #3 / story #4)"), [1, 2, 3, 4]);
  assert.deepEqual(owners("(story #5)"), [5]);
  assert.deepEqual(owners("(#355, a part of #342)"), [355]);
});

test("ownersOf: the list in the heading's last parenthesis owns, not a number in the title", T, () => {
  const { ownersOf } = require("../../scripts/story/specs");
  assert.deepEqual(ownersOf("# Feature spec: the #846 security review (#872)\n"), [872]);
  assert.deepEqual(ownersOf("# Feature spec: the #846 security review (#846, #872)\n"), [846, 872]);
  assert.deepEqual(ownersOf("# Feature spec: x (story #355, a part of #342) (draft)\n"), [355]);
  assert.deepEqual(ownersOf("# Feature spec: x #12 and #13\n"), [12, 13]);
});

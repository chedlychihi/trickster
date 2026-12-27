// #1274 (docs/specs/moving-project.md values 1 and 2): a deleted test needs a reason unless what it tested is gone too.
// The check (cheap gates) refuses without one; `story card review` prints each for the reviewer to judge.
// Known limits: a test is known by its file name or a lane's testGlob; only relative JS/TS imports are followed.
// Tests: test/story/deleted-tests.test.js.
const path = require("node:path").posix;
const { git } = require("../ship/context");
const { isTestFile, isTestSource } = require("./feature-tests");
const { scrub } = require("./secrets");

const NAMED = /(?:\.|_)(?:test|spec)\.[a-z]+$|(?:^|\/)test_[^/]+\.py$|(?:^|\/)__tests__\/[^/]+\.[cm]?[jt]sx?$/i;
const NOT_A_TEST = /\.(?:snap|json|md|txt|ya?ml)$|(?:^|\/)(?:__)?fixtures(?:__)?\//i;
const EXTENSIONS = ["js", "json", "cjs", "mjs", "ts", "tsx", "jsx", "mts", "cts"];
const STARTS = /\b(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\s*\(/;
const WORDS = 4;

const isTest = (file, config) => !NOT_A_TEST.test(file)
  && (NAMED.test(file) || isTestSource(file, { lanes: (config.lanes || []).map((lane) => ({ files: [].concat(lane.testGlob || []) })) }));
const words = (text) => String(text).split(/\s+/).filter(Boolean).length;
// eslint-disable-next-line no-control-regex
const clean = (text) => scrub(String(text).replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "").replace(/[\u0000-\u001f\u007f-\u009f]/g, ""));
const show = (root, ref, file) => { try { return git(root, "show", `${ref}:${file}`); } catch { return ""; } };

/** The file of `known` a relative import of `from` names, else null */
function resolve(known, from, spec) {
  const base = path.normalize(path.join(path.dirname(from), spec));
  const stem = base.replace(/\.[cm]?jsx?$/, ""); // TypeScript imports `./x.js` for x.ts
  return [base, ...EXTENSIONS.map((one) => `${base}.${one}`), ...EXTENSIONS.map((one) => `${stem}.${one}`), ...EXTENSIONS.map((one) => path.join(base, `index.${one}`))]
    .find((one) => known.has(one)) || null;
}

/** The project files a test of this text imports, in `known` */
const imported = (text, file, known) => require("../lanes/import-map").scan(text).requires.map((spec) => resolve(known, file, spec)).filter(Boolean);

/** What `file` tested at `fork`: { living: own imports still there (their present names), unclear } */
function tested(root, fork, file, { config, known, now }) {
  if (!/\.[cm]?[jt]sx?$/.test(file)) return { living: [], unclear: true };
  const text = show(root, fork, file);
  const { requires, opaque } = require("../lanes/import-map").scan(text);
  const own = [];
  let unresolved = false;
  for (const spec of requires) {
    const found = resolve(known, file, spec);
    if (!found) unresolved = true;
    else if (!isTestFile(found, config)) own.push(found);
  }
  const living = [...new Set(own.map(now).filter(Boolean))];
  return { living, unclear: !living.length && (!own.length || unresolved || opaque || (/child_process/.test(text) && STARTS.test(text))) };
}

/** The reasons the branch gives: commit lines `Test dropped: <file or folder/**>: <reason>` and the specs' drop and merge rows */
function reasons(root, fork, head, specs, heads, config) {
  const found = [];
  for (const [, file, why] of git(root, "log", "--format=%B", `${fork}..${head}`).matchAll(/^Test dropped:[ \t]+(.+?):[ \t]+(.+)$/gm)) found.push({ file, why });
  for (const row of require("./old-tests").rowsOf(...specs)) {
    if (!/^(?:drop|merge)\b/.test(row.do)) continue;
    const into = [...row.what.matchAll(/`([^`]+)`/g)].map((one) => one[1]);
    if (row.do.startsWith("merge") && !into.some((one) => one !== row.file && heads.has(one) && isTest(one, config))) continue;
    found.push({ file: row.file, why: row.what });
  }
  return found.filter((one) => words(one.why) >= WORDS && !one.why.trim().startsWith("<")); // `<`: the printed example, not a reason
}

/** The tests the branch deletes whose code is not gone: [{ file, living, reason }]; `reason` null without one */
function deletedTests(root, { base, config, head = "HEAD", specs = [] }) {
  const fork = require("../lanes/plan").mergeBase(root, base, head);
  const fields = git(root, "diff", "--name-status", "-M", "-z", fork, head, "--").split("\0").filter(Boolean);
  const gone = [], moved = new Map(), changed = [], edited = [];
  for (let at = 0; at < fields.length;) {
    const status = fields[at++], file = fields[at++];
    const to = /^[RC]/.test(status) ? fields[at++] : null;
    if (status === "D" || (to && isTest(file, config) && !isTest(to, config))) gone.push(file);
    if (to) moved.set(file, to);
    if (to && status !== "R100" && isTest(file, config) && isTest(to, config)) edited.push([file, to]);
    if (status !== "D") changed.push(to || file);
  }
  const deleted = gone.filter((file) => isTest(file, config));
  if (!deleted.length && !edited.length) return [];
  const list = (ref) => new Set(git(root, "ls-tree", "-r", "--name-only", "-z", ref).split("\0").filter(Boolean));
  const known = list(fork), heads = list(head);
  const now = (file) => { const name = moved.get(file) || file; return heads.has(name) ? name : null; };
  // git calls a deleted test beside a new one of the same shape a rename: it is one when the new file imports none of the old one's modules
  for (const [from, to] of edited) {
    const { living } = tested(root, fork, from, { config, known, now });
    const still = imported(show(root, head, to), to, heads);
    if (living.length && !living.some((one) => still.includes(one))) deleted.push(from);
  }
  const texts = [...specs, ...changed.filter((file) => /^docs\/specs\/.+\.md$/.test(file)).map((file) => show(root, head, file))];
  if (!deleted.length) return [];
  const given = reasons(root, fork, head, texts, heads, config);
  return deleted.flatMap((file) => {
    const { living, unclear } = tested(root, fork, file, { config, known, now });
    if (!living.length && !unclear) return [];
    const covers = (one) => one === file || (!living.length && one.endsWith("/**") && file.startsWith(one.slice(0, -2)));
    const found = given.findLast((one) => covers(one.file));
    return [{ file, living, reason: found ? clean(found.why) : null }];
  });
}

/** The story's specs as `head` holds them */
function storySpecs(root, store, story, head) {
  if (!story) return [];
  const read = (args) => Buffer.from(git(root, ...args));
  try { return require("./old-tests").specsOf(store, story, read, head).map((one) => one.text); } catch { return []; } // a spec that cannot be read gives no reason
}

const line = (one) => `${one.file}: ${one.living.length ? `${one.living.join(", ")} is still there` : "not clear what it tested"}`;

/** The check's gate: false, with every file named, when a deleted test has no reason */
function gate(root, { base, config, store, story }) {
  const open = deletedTests(root, { base, config, specs: storySpecs(root, store, story, "HEAD") }).filter((one) => !one.reason);
  if (!open.length) return true;
  for (const one of open) console.error(line(one));
  console.error(`fix: bring it back, or git commit --allow-empty -m "Test dropped: <file, or folder/** when not clear>: <why, ${WORDS} words or more>"`);
  return false;
}

/** The lines of `story card review` */
function reviewLines(root, { base: ref, branch, config, store }) {
  const base = ref.replace(/^origin\//, ""); // the merge base takes a branch name and looks for its remote itself
  const story = store.read().items.find((one) => one.link?.branch === branch);
  const found = deletedTests(root, { base, config, head: branch, specs: storySpecs(root, store, story, branch) });
  if (!found.length) return [];
  return ["Deleted tests:", ...found.map((one) => `${line(one)}; reason: ${one.reason || "none"}`), "Judge each reason against the code; one that is not true is blocking."];
}

module.exports = { deletedTests, gate, reviewLines };

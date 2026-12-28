// The cheap gates of `trickster check`: feature tests, secret scan and the other no-lane checks run before the lanes.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { remoteBase } = require("../lib/branches");
const path = require("node:path");
const { SPEC_MARKS, TEMPLATES, templateProblems } = require("../audit/doc-templates");
const { inspectFeatureTests, baseRef } = require("./feature-tests");
const { scanText, scanSecrets, hitLine, isEnvFile } = require("./secrets");
const { docsImpact } = require("./docs-impact");
const { git, trustedBranches } = require("../ship/context");
const { changedFiles, areaGreen } = require("../lanes/plan");
const { mainCheckout } = require("../lib/main-checkout");
const { loadConfig } = require("../lib/config");
const { FINISHED } = require("../lib/finished");
const { linkedStory } = require("../ship/story");
const { mainBuilds } = require("./tool-facts");

/** #671: a base that is neither the configured one nor live never narrows the secret scan; origin's config unread (the install PR): the main checkout's names */
function scanBase(root, base) {
  const main = mainCheckout(root), local = main && loadConfig(main);
  if (!local) return base;
  let names;
  try { names = trustedBranches(root, { fetch: false }); } catch { names = local.branches; }
  return [names.base, names.live].includes(base) ? base : names.base;
}

function cheapGates(ctx, files, { story: id, base = ctx.config.branches.base } = {}) {
  const { root, config, branch } = ctx;
  const { store, story } = linkedStory(root, config, { id, branch });
  if (story) {
    const problems = inspectFeatureTests(root, { ...store, config: { ...config, branches: { ...config.branches, base } } },
      { ...story, link: { ...story.link, branch: "HEAD" } });
    if (problems.length) { problems.forEach((line) => console.error(`#${story.id}: ${line}`)); return false; }
    // With 0 builders no agent starts, so no start says it: the check warns, never blocks (#857 value 8)
    try {
      const unready = mainBuilds(root, store.config) && require("../story/spec-ready").notReady(store, story, { route: story.route?.path });
      if (unready) console.log(`warning: ${unready}`);
    } catch (error) { console.error(`spec ready not read: ${error.message}`); }
  }
  const wide = scanBase(root, base);
  const fork = git(root, "merge-base", "HEAD", baseRef(root, wide));
  const hits = scanSecrets(root, { staged: false });
  const changed = wide === base ? files : new Set([...files, ...changedFiles(root, wide)]);
  for (const file of changed) {
    const diff = git(root, "diff", "--no-ext-diff", "--no-textconv", "--no-renames", "--unified=0", fork, "--", file);
    const added = diff.split(/\r?\n/).filter((line) => line.startsWith("+") && !line.startsWith("+++"));
    hits.push(...scanText(file, added.map((line) => line.slice(1)).join("\n")));
    if (added.length && isEnvFile(file)) hits.push({ file, line: 1, rule: "env-file" });
    if (!diff && fs.existsSync(path.join(root, file)) && !git(root, "ls-files", "--", file)) {
      hits.push(...scanSecrets(root, { paths: [file], staged: false }));
      if (isEnvFile(file)) hits.push({ file, line: 1, rule: "env-file" });
    }
  }
  if (hits.length) { hits.forEach((hit) => console.error(hitLine(hit))); return false; }
  // #1274: asked only with a file gone, so a check that deletes nothing starts no more git
  if (files.some((file) => !fs.existsSync(path.join(root, file))) && !require("./deleted-tests").gate(root, { base: wide, config, store, story })) return false;
  const churn = require("./rule-churn").ruleChurn(ctx, { base, story });
  if (churn) { console.error(churn); return false; }
  const growth = require("./doc-growth").docGrowth(root, { base: wide }); // #910
  growth.lines.forEach((line) => (growth.ok ? console.log : console.error)(line));
  if (!growth.ok) return false;
  if (!areaGreen(root, { base: wide, config, files: changed })) return false;
  for (const note of docsImpact(files, config.runtime.docsMap)) console.log(`Docs note: ${note}`);
  return true;
}

/** A text's lines, accepting a final newline */
const countLines = (text) => String(text).replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n").length;

/** #1172 value 26, lintFile's `was`: the file's lines on the tip of the fetched origin/<base>; 0 when not there (new, renamed, no such ref) */
const linesOnBase = (root, base, file) => () => {
  try { return countLines(execFileSync("git", ["show", `${remoteBase(base)}:${file}`], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 10000, maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] })); } catch { return 0; }
};

/** Text lint of pre-commit, the merge gates and size tests, by the config's `lint` (off without it). A file over the limit
 *  passes with no more lines than `was()`, asked only then */
function lintFile(file, text, { maxLines = 0, specMarker = false, specCases = "block" } = {}, was = () => 0) {
  file = file.replace(/\\/g, "/");
  if (FINISHED.includes(file)) return []; // the built file (#948), docs/specs/built-file-exception.md
  if (!/\.(?:js|md)$/.test(file)) return [];
  const limit = file === "docs/specs/trickster.md" ? Math.max(800, maxLines) : maxLines;
  const lines = countLines(text);
  const problems = maxLines && lines > limit && file !== "CHANGELOG.md" && lines > was() ? [`${file}: ${lines} lines (limit ${limit})`] : [];
  if (specMarker && /^docs\/specs\/.*\.md$/.test(file) && !new RegExp(`^<!-- template: (?:${SPEC_MARKS.join("|")}) -->\\r?$`, "m").test(text)) problems.push(`${file}: missing marker (<!-- template: ${SPEC_MARKS.join(" | ")} -->)`);
  // a newest-mark spec: its Use cases and User journeys (#896); a warn profile lists nothing here (the gate has no warnings)
  if (specMarker && /^docs\/specs\/.*\.md$/.test(file) && text.startsWith(`<!-- template: ${SPEC_MARKS.at(-1)} -->`)) problems.push(...templateProblems({ [file]: text }, TEMPLATES, { specCases }).filter((one) => one.level !== "warning").map((one) => one.text));
  return problems;
}
module.exports = { cheapGates, lintFile, countLines, linesOnBase };

// Workflow guards for the staged GitHub route. Setup's canonical workflow generator is the next build item;
// until it exists, an existing CI workflow cannot be certified by this checker. Never trust a PR's generator.
const { git } = require("./context");
const { remoteBase } = require("../lib/branches");
const { HIDING } = require("../lanes/approval");

const FLOW = ".github/workflows/trickster-ci.yml";
const plain = (value) => String(value).replace(new RegExp(HIDING.source, "g"), "");
const isWorkflow = (file) => /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(file);
const scalar = (value) => value.trim().replace(/\s+#.*$/, "").replace(/^(["'])(.*)\1$/, "$2");
const dynamic = (value) => /[&*!]|\$\{\{/.test(value);

// Absence comes from a successfully read tree, never from an error reading a ref or blob.
function workflows(root, ref) {
  try { return git(root, "ls-tree", "-r", "--name-only", "-z", ref).split("\0").filter(isWorkflow); }
  catch { throw new Error(`CI workflows could not be read at ${plain(ref)}; cannot certify the merge`); }
}
function show(root, ref, file) {
  try { return git(root, "show", `${ref}:${file}`); }
  catch { throw new Error(`CI workflow ${plain(file)} could not be read; cannot certify the merge`); }
}

// Inspect YAML labels without evaluating it. Expressions and YAML markers elsewhere (run, runs-on, cron, etc.)
// do not name jobs. Quoted mapping keys and values count just like their unquoted forms.
function labelsOf(text) {
  const names = [], jobs = [];
  let jobsIndent = null, jobIndent = null, blockIndent = null, identity = false;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const indent = line.match(/^\s*/)[0].length;
    if (blockIndent !== null && indent > blockIndent) continue;
    blockIndent = null;
    const pair = /^\s*("[^"]*"|'[^']*'|[^:]+?)\s*:\s*(.*)$/.exec(line);
    if (jobsIndent !== null && indent <= jobsIndent) jobsIndent = jobIndent = null;
    if (!pair) continue;
    const key = scalar(pair[1]), value = pair[2];
    if (key === "name") {
      names.push(value);
      if (!indent && scalar(value) === "trickster-ci") identity = true;
    }
    if (jobsIndent !== null) {
      jobIndent ??= indent;
      if (indent === jobIndent) jobs.push(key);
    }
    if (key === "jobs" && !indent) {
      jobsIndent = indent;
      // Inline mappings: only keys directly inside jobs are job ids.
      jobs.push(...flowKeys(value));
    }
    if (/^[|>][+-]?\d?\s*(?:#.*)?$/.test(value)) blockIndent = indent;
  }
  return { names, jobs, identity };
}

function flowKeys(text) {
  const keys = [];
  let depth = 0, quote = null, start = null;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quote) {
      if (char === "\\" && quote === '"') i++;
      else if (char === quote) {
        if (quote === "'" && text[i + 1] === "'") i++;
        else quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === ":" && depth === 1 && start !== null) { keys.push(scalar(text.slice(start, i))); start = null; }
    if (char === "{" || char === "[") { depth++; if (depth === 1) start = i + 1; }
    if (char === "}" || char === "]") depth--;
    if (char === "," && depth === 1) start = i + 1;
  }
  return keys;
}

function workflowCheck(ctx, gate, pr, files) {
  const base = remoteBase(pr.baseRefName || gate.config.branches.base);
  for (const file of workflows(ctx.root, base)) {
    const text = show(ctx.root, base, file);
    if (file.toLowerCase() === FLOW || labelsOf(text).identity)
      throw new Error("the CI workflow differs from the generated one: run trickster setup/update");
  }
  const changed = files.filter(isWorkflow);
  if (!changed.length) return;
  const present = workflows(ctx.root, pr.headRefOid);
  for (const file of changed) {
    if (!present.includes(file)) continue; // deletion: the local fallback certifies it
    const text = show(ctx.root, pr.headRefOid, file);
    const { names: values, jobs, identity } = labelsOf(text);
    if (file.toLowerCase() === FLOW || identity) throw new Error(`CI workflow ${plain(file)} cannot be certified: run trickster setup/update`);
    const names = gate.config.prGate.requiredChecks;
    const labels = names.flatMap((name) => [name, name.replace(/ \([^)]*\)$/, "")]);
    const quoted = (label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if ([...values.map(scalar), ...jobs].some((value) => labels.includes(value)) ||
        labels.some((label) => new RegExp(`(?:["']?name["']?\\s*:|[,{]\\s*)\\s*["']?${quoted(label)}(?:["'\\s:},]|$)`, "m").test(text)))
      throw new Error(`workflow ${plain(file)} has a job named like a required check`);
    if ([...values, ...jobs].some(dynamic)) throw new Error(`workflow ${plain(file)} has a dynamic job name that cannot be certified`);
  }
}

module.exports = { workflowCheck };

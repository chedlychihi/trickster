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

const unseen = (file) => new Error(`workflow ${plain(file)} has a workflow or job name that cannot be certified`);

// Inspect YAML labels without evaluating it. Expressions and YAML markers elsewhere (run, runs-on, cron, etc.)
// do not name jobs. Quoted mapping keys and values count just like their unquoted forms.
function labelsOf(source) {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const names = [], jobs = [];
  let jobsIndent = null, jobIndent = null, propIndent = null, blockIndent = null, identity = false;
  // opaque: a name this line reader cannot see, so the workflow cannot be certified.
  let opaque = false, started = false, next = 0;
  // Job ids sit `ids` levels into a flow mapping; their names one level deeper.
  const flow = (from, ids) => {
    for (const { depth, key, value } of flowPairs(text.slice(from))) {
      if (depth === ids) jobs.push(key);
      if (depth === ids + 1 && key === "name" && dynamic(value)) opaque = true;
    }
  };
  for (const line of text.split("\n")) {
    const at = next;
    next += line.length + 1;
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const indent = line.match(/^\s*/)[0].length;
    if (blockIndent !== null && indent > blockIndent) continue;
    blockIndent = null;
    const content = line.replace(/^\s*(?:---)?\s*(?:[!&]\S*\s*)*/, "");
    if (!started && content && !/^[#%]/.test(content)) { started = true; opaque ||= content.startsWith("{"); }
    const pair = /^\s*("[^"]*"|'[^']*'|[^:]+?)\s*:\s*(.*)$/.exec(line);
    if (jobsIndent !== null && indent <= jobsIndent) jobsIndent = jobIndent = null;
    // A flow mapping on its own line: all jobs, or one job's body.
    if (jobsIndent !== null && /^\s*\{/.test(line)) flow(at, indent === (jobIndent ?? indent) ? 1 : 0);
    if (!pair) continue;
    const key = scalar(pair[1]), value = pair[2];
    if (key === "name") {
      names.push(value);
      if (!indent && scalar(value) === "trickster-ci") identity = true;
    }
    const open = value.startsWith("{") ? at + line.length - value.length : null;
    let jobName = false;
    if (jobsIndent !== null) {
      jobIndent ??= indent;
      if (indent === jobIndent) { jobs.push(key); propIndent = null; if (open !== null) flow(open, 0); }
      else { propIndent ??= indent; jobName = indent === propIndent; }
    }
    // Empty (continued below), block scalar or tag: the real name is not on this line.
    if (key === "name" && (!indent || jobName) && /^(?:$|[#|>!])/.test(value.trim())) opaque = true;
    if (key === "jobs" && !indent) {
      jobsIndent = indent;
      if (open !== null) flow(open, 1);
    }
    if (/^[|>][+-]?\d?\s*(?:#.*)?$/.test(value)) blockIndent = indent;
  }
  return { names, jobs, identity, opaque };
}

// Key/value pairs of the flow mapping that starts the text, with their nesting depth.
function flowPairs(text) {
  const pairs = [], starts = [], open = [];
  let depth = 0, quote = null, previous = "";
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
    if (/\s/.test(char)) continue;
    if (char === "#" && /\s/.test(text[i - 1] || "")) { i = (text.indexOf("\n", i) + 1 || text.length + 1) - 1; continue; }
    // A quote opens a scalar only where one can start; elsewhere it is plain text.
    if ((char === '"' || char === "'") && /^[{[,:]?$/.test(previous)) quote = char;
    previous = char;
    if (char === ":" && starts[depth] != null) {
      open[depth] = { depth, key: scalar(text.slice(starts[depth], i).replace(/(^|\s)#.*$/gm, "$1")), from: i + 1 };
      starts[depth] = null;
    }
    if ((char === "," || char === "}" || char === "]") && open[depth]) {
      const { from, ...pair } = open[depth];
      pairs.push({ ...pair, value: text.slice(from, i).trim() });
      open[depth] = null;
    }
    if (char === "{" || char === "[") starts[++depth] = i + 1;
    if (char === ",") starts[depth] = i + 1;
    if ((char === "}" || char === "]") && --depth <= 0) break;
  }
  return pairs;
}

function workflowCheck(ctx, gate, pr, files) {
  const base = remoteBase(pr.baseRefName || gate.config.branches.base);
  for (const file of workflows(ctx.root, base)) {
    const text = show(ctx.root, base, file);
    const { identity, opaque } = labelsOf(text);
    if (file.toLowerCase() === FLOW || identity)
      throw new Error("the CI workflow differs from the generated one: run trickster setup/update");
    if (opaque) throw unseen(file);
  }
  const changed = files.filter(isWorkflow);
  if (!changed.length) return;
  const present = workflows(ctx.root, pr.headRefOid);
  for (const file of changed) {
    if (!present.includes(file)) continue; // deletion: the local fallback certifies it
    const text = show(ctx.root, pr.headRefOid, file);
    const { names: values, jobs, identity, opaque } = labelsOf(text);
    if (file.toLowerCase() === FLOW || identity) throw new Error(`CI workflow ${plain(file)} cannot be certified: run trickster setup/update`);
    if (opaque) throw unseen(file);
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

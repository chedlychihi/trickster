// G15: agent gh calls may read refs, but only trickster's own execFile calls may write them.
const { parse } = require("./shell-traps");
const { GLOBAL_VALUES } = require("./git-flags-parse");
const REF_WRITE = "story branch refs";
const dynamic = (value) => /[$`\\]|^@/.test(value || "");
const decode = (value) => { try { return decodeURIComponent(value); } catch { return null; } };
const MUTATIONS = /\b(?:mergeBranch|createRef|updateRef|updateRefs|deleteRef|createCommitOnBranch|updatePullRequestBranch)\b/i;
// Agent writes through gh api are an allow list: comments, reviews and new issues (POST only) and the mutations below.
const WRITE_OK = /^repos\/[^/]+\/[^/]+\/(?:issues(?:\/\d+\/(?:comments|labels))?|pulls\/\d+\/(?:comments|reviews))$/i;
const MUTATION_OK = new Set(["addcomment", "addpullrequestreview", "addpullrequestreviewcomment", "addreaction"]);
/** a mutation is refused unless every field it calls (`name(input:`) is on the list */
const badMutation = (raw) => {
  if (!/\bmutation\b/i.test(raw)) return false;
  // strings and # comments cannot hold a call, and a comma is whitespace in GraphQL
  const text = raw.replace(/"(?:[^"\\]|\\.)*"|#[^\n]*/g, " ").replace(/,/g, " ").replace(/\bmutation\b\s*\w*/gi, "mutation");
  if (/approve/i.test(text)) return true; // an agent never approves
  const calls = [...text.matchAll(/(\w+)\s*\(/g), ...text.matchAll(/(\w+)\s*\(?\s*input\s*:/g)].map((hit) => hit[1].toLowerCase()).filter((name) => name !== "mutation" && name !== "input");
  return !calls.length || calls.some((name) => !MUTATION_OK.has(name));
};
/** collapse "//" and "." segments and resolve ".." so a spelling cannot hide a path */
const normalise = (path) => path.split("/").reduce((out, part) => { if (part === ".." ) out.pop(); else if (part && part !== ".") out.push(part); return out; }, []).join("/");
const VALUES = new Set(["--hostname", "-H", "--header", "-q", "--jq", "-t", "--template", "--cache", "-p", "--preview"]);
const FLAGS = new Set(["--paginate", "--slurp", "--silent", "--include", "-i", "--verbose"]);

/** Read gh api options with their values, wherever the endpoint appears. Unknown controls fail closed. */
function apiWrite(args) {
  let endpoint, method, input = false;
  const fields = [];
  for (let at = 0; at < args.length; at += 1) {
    const arg = args[at];
    const option = /^(--method|--field|--raw-field|--input)(?:=(.*))?$/.exec(arg) || /^(-[XfF])(?:=?(.*))$/.exec(arg);
    if (option) {
      const key = option[1], value = option[2] || args[++at];
      if (value === undefined) return true;
      if (["-X", "--method"].includes(key)) method = value.toUpperCase();
      else if (key === "--input") input = true;
      else fields.push(value);
    } else if (VALUES.has(arg.split("=")[0])) {
      if (!arg.includes("=")) at += 1;
    } else if (/^-[Hqtp].+/.test(arg) || FLAGS.has(arg)) continue;
    else if (arg.startsWith("-") || endpoint !== undefined) return true;
    else endpoint = arg;
  }
  if (!endpoint || dynamic(endpoint)) return true;
  const decoded = decode(endpoint);
  if (decoded === null) return true;
  const target = decoded.replace(/^https?:\/\/[^/]+\//i, "").replace(/^\//, "");
  const [rawPath, query = ""] = target.split("?");
  const pathname = normalise(rawPath);
  if (/(?:^|\/)graphql\/?$/i.test(pathname)) {
    if (input) return true;
    const queries = [...fields, ...query.split("&")].filter((field) => /^query=/.test(field)).map((field) => field.slice(6));
    return !queries.length || queries.some((text) => dynamic(text) || MUTATIONS.test(text) || badMutation(text));
  }
  const writes = method ? !["GET", "HEAD", "OPTIONS"].includes(method) : input || fields.length > 0;
  if (!writes) return false;
  if (dynamic(method)) return true;
  if (/(?:^|\/)git\/refs(?:\/|$)|(?:^|\/)merges\/?$/i.test(pathname)) return true;
  if (!/^repos\/[^/]+\/[^/]+\/contents(?:\/|$)/i.test(pathname)) return !(WRITE_OK.test(pathname) && (!method || method === "POST") && !fields.some((field) => /^event=approve/i.test(field)));
  if (input) return true; // the body could select a story branch
  if (fields.some(dynamic)) return true;
  const branchFields = [...fields, ...query.split("&")].filter((field) => /^branch(?:\[\])?=/i.test(field));
  return branchFields.some((field) => {
    const branch = decode(field.slice(field.indexOf("=") + 1));
    return branch === null || dynamic(branch) || /^(?:refs\/heads\/)?story\//i.test(branch);
  });
}

function ghRefWrite(args) {
  let at = 0;
  while (/^(?:-R|--repo|--hostname)$/.test(args[at] || "") || /^(?:-R.|--repo=|--hostname=)/.test(args[at] || "")) at += /^(?:-R|--repo|--hostname)$/.test(args[at]) ? 2 : 1;
  if (args[at] === "api") return apiWrite(args.slice(at + 1));
  if (args[at] === "repo" && args[at + 1] === "sync") return true;
  if (args[at] === "pr") {
    const rest = [];
    for (let i = at + 1; i < args.length; i += 1) { if (/^(?:-R|--repo|--hostname)$/.test(args[i])) i += 1; else if (!/^(?:-R.|--repo=|--hostname=)/.test(args[i])) rest.push(args[i]); }
    return rest[0] === "update-branch" || (rest[0] === "close" && rest.some((arg) => /^--delete-branch(?:=|$)|^-[a-z]*d[a-z]*(?:=|$)/i.test(arg)));
  }
  if (args[at] !== "alias" || args[at + 1] !== "set") return false;
  // Aliases hide their body on later use, so inspect it when defined, including shell aliases.
  return args.slice(at + 2).some((body) => parse(body).some((call) => {
    const words = call.words.map((word) => word.text);
    const api = words.indexOf("api");
    return api >= 0 && apiWrite(words.slice(api + 1));
  }));
}

/** Ref specs are destinations after the colon (or their own names); flags and remote names alone do not count. */
function storyPush(args) {
  let at = 0;
  while (args[at]?.startsWith("-")) at += GLOBAL_VALUES.has(args[at]) ? 2 : 1;
  if (args[at++] !== "push") return false;
  return args.slice(at).some((arg) => /^(?:refs\/heads\/)?story\//i.test(arg.replace(/^\+/, "").split(":").at(-1)));
}

module.exports = { REF_WRITE, ghRefWrite, storyPush };

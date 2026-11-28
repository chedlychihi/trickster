// Conservative call-site ratchets, using the audit tokenizer so comments, strings and fixture source are ignored.
const { tokenize } = require("./near-copies");
const { matches } = require("../lanes/plan");
const punct = (token, text) => token?.type === "p" && token.text === text;
const words = (tokens) => tokens.map((one) => one.text).join(" ");
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function endOf(tokens, open) {
  const close = { "(": ")", "[": "]", "{": "}" }[tokens[open]?.text];
  if (!close) return open;
  let depth = 0;
  for (let i = open; i < tokens.length; i += 1) {
    if (punct(tokens[i], tokens[open].text)) depth += 1;
    else if (punct(tokens[i], close) && --depth === 0) return i;
  }
  return tokens.length - 1;
}

function argsOf(tokens, open) {
  const end = endOf(tokens, open);
  const args = [];
  let start = open + 1;
  for (let i = start; i < end; i += 1) {
    if (tokens[i].type === "p" && ["(", "[", "{"].includes(tokens[i].text)) i = endOf(tokens, i);
    else if (punct(tokens[i], ",")) { args.push(tokens.slice(start, i)); start = i + 1; }
  }
  args.push(tokens.slice(start, end));
  return args;
}

function deadlinePolls(tokens) {
  const regions = [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (["while", "for"].includes(tokens[i].text) && tokens[i].type === "kw" && punct(tokens[i + 1], "(")) {
      // A bounded loop: a while on Date.now(), a for whose condition has Date.now() or a number-literal bound
      const close = endOf(tokens, i + 1);
      const head = words(tokens.slice(i + 2, close));
      const condition = tokens[i].text === "for" ? head.split(" ; ")[1] || "" : head;
      if (!/Date \. now \(/.test(condition) && !(tokens[i].text === "for" && /(?:^| )[<>] (?:= )?\d/.test(condition))) continue;
      let end = close + 1;
      if (punct(tokens[end], "{")) end = endOf(tokens, end);
      else while (end < tokens.length && !punct(tokens[end], ";")) end = tokens[end].type === "p" && ["(", "[", "{"].includes(tokens[end].text) ? endOf(tokens, end) + 1 : end + 1;
      regions.push([close, end]);
      continue;
    }
    let body;
    if (tokens[i].text === "function") {
      let open = i + 1;
      while (open < tokens.length && !punct(tokens[open], "(")) open += 1;
      body = endOf(tokens, open) + 1;
    } else if (punct(tokens[i], "=") && punct(tokens[i + 1], ">")) {
      // Only a named helper, not a test callback containing an unrelated poll.
      let before = i - 1;
      if (punct(tokens[before], ")")) {
        let depth = 1;
        while (depth && --before >= 0) {
          if (punct(tokens[before], ")")) depth += 1;
          if (punct(tokens[before], "(")) depth -= 1;
        }
      }
      before -= tokens[before - 1]?.text === "async" ? 2 : 1;
      if (punct(tokens[before], "=") && tokens[before - 1]?.type === "id") body = i + 2;
    }
    if (!punct(tokens[body], "{")) continue;
    const end = endOf(tokens, body);
    const text = words(tokens.slice(body, end));
    if (/Date \. now \(/.test(text) && /\b(deadline|end|until)\b/.test(text) && /\b(while|for|poll)\b/.test(text)) regions.push([body, end]);
  }
  return regions;
}

function assignedTo(tokens, at) {
  for (let i = at - 1; i >= Math.max(0, at - 20); i -= 1) {
    if (punct(tokens[i], "=")) return tokens[i - 1]?.type === "id" ? tokens[i - 1].text : null;
    if (tokens[i].type === "p" && [";", "{", "}"].includes(tokens[i].text)) break;
  }
  return null;
}

function countsOf(file, text, { timeout = false } = {}) {
  const tokens = tokenize(text, { literalValues: true });
  const counts = {};
  const add = (name) => { counts[name] = (counts[name] || 0) + 1; };
  const shared = file === "test/helpers/project.js";
  const polls = deadlinePolls(tokens);
  const source = words(tokens);
  const fileTimeout = /\bsetDefaultTimeout \(/.test(source);
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.type !== "id" || !punct(tokens[i + 1], "(") || tokens[i - 1]?.text === "function") continue;
    const args = argsOf(tokens, i + 1);
    if (["sleep", "setTimeout"].includes(token.text)) {
      const delay = args[token.text === "sleep" ? 0 : 1];
      if (delay?.length === 1 && delay[0].type === "lit" && Number(delay[0].text.replace(/_/g, "")) > 50
        && !polls.some(([from, to]) => i > from && i < to)) add("literal-delay");
    }
    if (!shared && ["spawn", "fork", "execFile"].includes(token.text)) {
      const assigned = assignedTo(tokens, i);
      const name = assigned && escaped(assigned);
      const cleaned = name && (new RegExp(`(?:^| )${name}(?: \\?)? \\. kill \\(`).test(source)
        || new RegExp(`\\b(kill|killTree|stop|cleanup) \\( ${name}(?: |$)`).test(source));
      if (!cleaned) add("child-not-stopped");
    }
    if (!shared && /^mkdtemp(?:Sync)?$/.test(token.text)) {
      const assigned = assignedTo(tokens, i);
      const removed = assigned && new RegExp(`\\b(rm|rmSync|rmdir|rmdirSync|cleanup) \\( ${escaped(assigned)}(?: |$)`).test(source);
      if (!removed) add("temp-not-removed");
    }
    // A member call (`/a/.test(x)`, `x.it(1)`) is not a test declaration (#299).
    if (["test", "it"].includes(token.text) && !punct(tokens[i - 1], ".") && !timeout && !fileTimeout) {
      const options = args[1] || [];
      if (!punct(options[0], "{") || !/\btimeout :/.test(words(options))) add("no-timeout");
    }
  }
  return counts;
}

/** { "<file>:<ratchet>": count }, including helpers, with lane-wide or package-script timeouts respected;
 *  `extraLanes`: more lanes whose timeouts credit (the merge gate's approved head lanes, #311) */
function measure(files, config, scripts = {}, extraLanes = []) {
  const lanes = [...config.lanes, ...config.extensions.filter((one) => one.kind === "lane"), ...extraLanes];
  const counts = {};
  for (const { file, text } of files) {
    const timeout = lanes.some((lane) => {
      let command = lane.command;
      const npm = /\bnpm(?:\.cmd)?\s+(?:run\s+)?([\w:-]+)/.exec(command);
      if (npm) command += ` ${scripts[npm[1]] || ""}`;
      return /--test-timeout(?:=|\s+)\d+/.test(command) && matches(file, lane.files);
    });
    for (const [ratchet, count] of Object.entries(countsOf(file, text, { timeout }))) counts[`${file}:${ratchet}`] = count;
  }
  return counts;
}

module.exports = { measure, countsOf };

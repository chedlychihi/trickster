// The labelled-section reader (rule design-probe #675 #896): one
// extractor + checks for a spec section of labelled answers (heading, labels, order, once, empty, `none:` reason, limits as data).
// The `## Design probe` section is its first user; `## User journeys` and `## Use cases` (use-cases.js) read through it too.
// The doc lint (`doctor --audit`), the spec reader (specs.js) and `card save` (design-probe.js) share it. Pure.
// Tests: test/unit/design-probe-lint.test.js, test/unit/spec-use-cases.test.js.
const PROBE_LABELS = ["Uncovered", "General form", "Wins", "Cost", "Changeability"];
const HEADING = "## Design probe";
// #1208: `Loop:` may follow the five; the ready check asks a new spec for it, the doc lint does not (older specs stay valid)
const PROBE = { heading: HEADING, labels: PROBE_LABELS, optional: ["Loop"], maxLines: 12, maxAnswer: 240 };
const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");

/** The lines outside fenced code, with comments cut */
function visible(text) {
  let fenced = false;
  const open = lf(text).split("\n").filter((line) => { if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; return false; } return !fenced; });
  return open.join("\n").replace(/<!--[\s\S]*?-->/g, "").split("\n");
}

/** The non-blank lines of one `## ` section of a text (visible lines only) → { starts: how many times the heading appears, body } */
function bodyOf(text, heading) {
  const lines = visible(text);
  const starts = lines.flatMap((line, at) => (line.trim() === heading ? [at] : []));
  const body = [];
  if (starts.length) for (let at = starts[0] + 1; at < lines.length && !/^#{1,6}\s/.test(lines[at]); at += 1) if (lines[at].trim()) body.push(lines[at]);
  return { starts: starts.length, body };
}

/** A spec text, `{ heading, labels, maxLines, maxAnswer }` → { missing, problems: [one line each, none when valid], found: [{ label, parts }] } */
function readSection(text, { heading, labels, optional = [], maxLines, maxAnswer }) {
  const where = `section "${heading}"`;
  const { starts, body } = bodyOf(text, heading);
  if (!starts) return { missing: true, problems: [`${where} is missing`], found: [] };
  const found = [];
  for (const line of body) {
    const label = [...labels, ...optional].find((one) => line.startsWith(`${one}:`));
    if (label) found.push({ label, parts: [line.slice(label.length + 1).trim()] });
    else if (found.length) found.at(-1).parts.push(line.trim());
  }
  const problems = [];
  if (starts > 1) problems.push(`${where} appears ${starts} times (one only)`);
  if (body.length + 1 > maxLines) problems.push(`${where} has ${body.length + 1} lines (at most ${maxLines}, blank lines not counted)`);
  if (!found.length) problems.push(`${where} is empty (labels: ${labels.join(", ")})`);
  for (const label of labels) {
    const count = found.filter((one) => one.label === label).length;
    if (found.length && count !== 1) problems.push(`${where}: label "${label}:" ${count ? "appears twice" : "is missing"}`);
  }
  for (const label of optional) if (found.filter((one) => one.label === label).length > 1) problems.push(`${where}: label "${label}:" appears twice`);
  const order = found.map((one) => one.label).filter((one) => labels.includes(one));
  const late = found.findIndex((one) => optional.includes(one.label));
  if (late >= 0 && found.slice(late).some((one) => labels.includes(one.label))) problems.push(`${where}: "${found[late].label}:" comes after ${labels.join(" · ")}`);
  if (order.length === labels.length && new Set(order).size === order.length && order.join() !== labels.join()) problems.push(`${where}: labels out of order (${labels.join(" · ")})`);
  for (const { label, parts } of found) {
    const answer = parts.filter(Boolean).join(" ");
    if (!answer) problems.push(`${where}: "${label}:" is empty`);
    else if (/^(none|n\/a|nothing)\s*(:|$)/i.test(answer) && !/^none:\s*\S+(\s+\S+){3,}$/i.test(answer)) problems.push(`${where}: "${label}:" says "${answer}": none is allowed only as "none: <reason of at least 4 words>"`);
    if ([...answer].length > maxAnswer) problems.push(`${where}: "${label}:" answer has ${[...answer].length} characters (at most ${maxAnswer})`);
  }
  return { missing: false, problems, found };
}

/** The `## Design probe` section of a spec text */
const probeSection = (text) => { const { missing, problems } = readSection(text, PROBE); return { missing, problems }; };

module.exports = { PROBE_LABELS, HEADING, probeSection, readSection, bodyOf, visible };

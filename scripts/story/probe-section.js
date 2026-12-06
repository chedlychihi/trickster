// The `## Design probe` section of a spec (rule design-probe, docs/specs/design-probe.md, story #675): its five labels and the
// extractor + checks the doc lint (`doctor --audit`), the spec reader (specs.js) and `card save` (design-probe.js) share. Pure.
// Tests: test/design-probe-lint.test.js.
const PROBE_LABELS = ["Uncovered", "General form", "Wins", "Cost", "Changeability"];
const MAX_ANSWER = 240;
const MAX_LINES = 12;
const HEADING = "## Design probe";
const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const where = `section "${HEADING}"`;

/** The lines outside fenced code, with comments cut */
function visible(text) {
  let fenced = false;
  const open = lf(text).split("\n").filter((line) => { if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; return false; } return !fenced; });
  return open.join("\n").replace(/<!--[\s\S]*?-->/g, "").split("\n");
}

const labelOf = (line) => PROBE_LABELS.find((label) => line.startsWith(`${label}:`));

/** The section of a spec text → { missing, problems: [one line each, none when valid] } */
function probeSection(text) {
  const lines = visible(text);
  const starts = lines.flatMap((line, at) => (line.trim() === HEADING ? [at] : []));
  if (!starts.length) return { missing: true, problems: [`${where} is missing`] };
  const body = [];
  for (let at = starts[0] + 1; at < lines.length && !/^#{1,6}\s/.test(lines[at]); at += 1) if (lines[at].trim()) body.push(lines[at]);
  const found = [];
  for (const line of body) {
    const label = labelOf(line);
    if (label) found.push({ label, parts: [line.slice(label.length + 1).trim()] });
    else if (found.length) found.at(-1).parts.push(line.trim());
  }
  const problems = [];
  if (starts.length > 1) problems.push(`${where} appears ${starts.length} times (one only)`);
  if (body.length + 1 > MAX_LINES) problems.push(`${where} has ${body.length + 1} lines (at most ${MAX_LINES}, blank lines not counted)`);
  if (!found.length) problems.push(`${where} is empty (labels: ${PROBE_LABELS.join(", ")})`);
  for (const label of PROBE_LABELS) {
    const count = found.filter((one) => one.label === label).length;
    if (found.length && count !== 1) problems.push(`${where}: label "${label}:" ${count ? "appears twice" : "is missing"}`);
  }
  const order = found.map((one) => one.label);
  if (found.length === PROBE_LABELS.length && new Set(order).size === order.length && order.join() !== PROBE_LABELS.join()) problems.push(`${where}: labels out of order (${PROBE_LABELS.join(" · ")})`);
  for (const { label, parts } of found) {
    const answer = parts.filter(Boolean).join(" ");
    if (!answer) problems.push(`${where}: "${label}:" is empty`);
    else if (/^(none|n\/a|nothing)\s*(:|$)/i.test(answer) && !/^none:\s*\S+(\s+\S+){3,}$/i.test(answer)) problems.push(`${where}: "${label}:" says "${answer}": none is allowed only as "none: <reason of at least 4 words>"`);
    if ([...answer].length > MAX_ANSWER) problems.push(`${where}: "${label}:" answer has ${[...answer].length} characters (at most ${MAX_ANSWER})`);
  }
  return { missing: false, problems };
}

module.exports = { PROBE_LABELS, HEADING, probeSection };

// The story panel's Move to, its Move log and Log (#22's entries grouped by the stage the story was
// in), and the text chips of a log line (docs/specs/dashboard-part4.md "Move log", "Log"). Pure; every text escaped
// before a link or chip is made; only http(s) URLs become links. Tests: test/dashboard-part4.test.js.
const { esc, day, pad, dayLabel, githubPrUrl } = require("./html");
const { stageGlyph } = require("./stages");
const { inlineForm } = require("./ui");

const ddmm = (at) => (day(at) || "").slice(0, 5);
const stamp = (at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? "" : `${dayLabel(at)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const URL_TEXT = /https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)]/;

/** A text escaped, its http(s) URLs as links */
const linked = (text) => esc(text).replace(new RegExp(URL_TEXT.source, "g"), (url) => `<a href="${url}" rel="noreferrer">${url}</a>`);

/** A log line escaped, then its chips: a URL, PR #n (a link with a GitHub repo), #n (a story link), a branch name */
function decorate(text, { repo = null, prefixes = [] } = {}) {
  const branch = prefixes.length ? `(?:${prefixes.map((one) => one.replace(/[^\w-]/g, "")).filter(Boolean).join("|")})\\/[\\w.\\-/]*[\\w-]` : "(?!)";
  const chips = new RegExp(`(${URL_TEXT.source})|\\bPR #(\\d+)|(^|[^\\w&/])#(\\d+)\\b|\\b(${branch})`, "g");
  return esc(text).replace(chips, (all, url, pr, before, story, name) => {
    if (url) return `<a href="${url}" rel="noreferrer">${url}</a>`;
    if (pr) { const href = githubPrUrl(repo, pr); return href ? `<a href="${esc(href)}">PR #${pr}</a>` : `<code>PR #${pr}</code>`; }
    if (story) return `${before}<a href="/story/${story}">#${story}</a>`;
    return `<code>${name}</code>`;
  });
}

function moveLog(item, { label }) {
  const log = item.history || [];
  const rows = log.map((entry, index) => `<li class="move-row"><div><b>${index ? esc(label(log[index - 1].stage)) : "Created"} → ${esc(label(entry.stage))}</b> · <span class="muted">${esc(entry.by || "?")}</span> · <span class="faint">${esc(stamp(entry.at))}</span></div>${entry.why ? `<div class="muted">${esc(entry.why)}</div>` : ""}</li>`).join("");
  return `<section class="psec" data-move-log><h3>Move log</h3>${rows ? `<ol class="move-rows">${rows}</ol>` : ""}</section>`;
}

function moveForm(item, { stages }) {
  const options = stages.filter((stage) => !stage.extension).map((stage) => [stage.id, stage.label, stage.id === item.stage]);
  return `<section class="psec" data-move><h3>Move to stage</h3><div class="move-bar">`
    + `${inlineForm({ data: { "data-stage-form": item.id, "data-expect": item.updatedAt }, submit: { label: "Move", kind: "plain" },
      fields: [{ label: "Move to", hideLabel: true, name: "stage", type: "select", options }] })}</div></section>`;
}

/** The stage a log entry belongs to: the last stage log entry at or before it; before the first, the first */
function stageAt(item, at) {
  const log = item.history || [];
  const time = Date.parse(at);
  let stage = log[0]?.stage || item.stage;
  for (const entry of log) if (Date.parse(entry.at) <= time) stage = entry.stage;
  return stage;
}

function logRow(entry, chips) {
  // a retro entry (#395): its signal, subject, count and evidence follow the cause, escaped like it
  const text = entry.type === "retro" ? `${entry.text || ""}\n${entry.signal} · ${entry.subject} · x${entry.count || 1}\nEvidence: ${entry.evidence || ""}` : String(entry.text || "");
  const [head, ...rest] = text.split("\n");
  return `<div class="log-row"><span class="kind-badge kind-${esc(entry.kind)}">${esc(entry.kind)}</span><span class="mono faint">${esc(ddmm(entry.at))}</span><div class="log-text"><b>${decorate(head, chips)}</b>${entry.by ? ` <span class="faint">· ${esc(entry.by)}</span>` : ""}`
    + `${rest.length ? `<details><summary>more</summary><div class="log-more">${decorate(rest.join("\n"), chips)}</div></details>` : ""}</div></div>`;
}

/** The Log: groups by stage, newest first, the current open */
function logSection(item, { label, chips }) {
  const entries = item.log || [];
  if (!entries.length) return '<section class="psec" data-log><h3>Log · 0</h3><p class="empty">Nothing logged yet</p></section>';
  const groups = new Map();
  for (const entry of entries) {
    const stage = stageAt(item, entry.at);
    if (!groups.has(stage)) groups.set(stage, []);
    groups.get(stage).push(entry);
  }
  const newest = (rows) => Math.max(...rows.map((one) => Date.parse(one.at) || 0));
  const sorted = [...groups].sort(([, a], [, b]) => newest(b) - newest(a));
  const body = sorted.map(([stage, rows]) => {
    const now = stage === item.stage;
    const ordered = [...rows].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return `<details class="log-group"${now ? " open" : ""}><summary>${stageGlyph(stage)} ${esc(label(stage))} · ${rows.length} ${rows.length === 1 ? "entry" : "entries"} · ${esc(ddmm(ordered[0].at))}${now ? " · now" : ""}</summary>${ordered.map((entry) => logRow(entry, chips)).join("")}</details>`;
  }).join("");
  return `<section class="psec" data-log><h3>Log · ${entries.length}</h3>${body}</section>`;
}

module.exports = { linked, decorate, moveForm, moveLog, stageAt, logSection, stamp, ddmm };

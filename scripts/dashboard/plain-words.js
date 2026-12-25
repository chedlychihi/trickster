// What the story window says in plain words (docs/specs/story-window-checks-words.md, value 17; #1186): the History lines and
// the description. An agent's own line wins (`plain`); else a fixed sentence read from the entry's text, so old entries read too.
const REVIEWS = { "card-reviewer": "Code review", "security-reviewer": "Security review", "ux-reviewer": "Screen review", "spec-reviewer": "Spec review", "isolation-reviewer": "Isolation review" };
const ROLES = { builder: "Builder", "test-writer": "Test writer", "pr-shipper": "Shipper", "ci-fixer": "Check fixer" };
const FACTS = { "tests-written": "Tests written", built: "Built", approved: "Approved", pr: "Pull request opened", shipped: "Shipped", "look-asked": "Look asked", "look-ok": "Look OK", "look-standing": "Merged on your standing yes", merged: "Merged", closed: "Closed", hold: "On hold", unhold: "Goes on", critiqued: "Spec read", "spec-agreed": "Spec agreed" };
const HOLDS = ["hold", "unhold", "resume"];
const SAME = 10 * 60000; // a hand-back and its stop
const roleName = (role) => ROLES[role] || REVIEWS[role] || role.charAt(0).toUpperCase() + role.slice(1).replace(/-/g, " ");
const sentence = (text) => { const line = String(text ?? "").trim().split("\n")[0]; return (/^.*?[.!?](?=\s|$)/.exec(line)?.[0] ?? line).slice(0, 200); };
const dayMonth = (day) => { const found = /^\d{4}-(\d\d)-(\d\d)/.exec(String(day)); return found ? `${found[2]}-${found[1]}` : String(day); };

/** "On hold until <name> is merged", else until its day */
function holdWords(hold, titleOf) {
  const name = Number.isInteger(hold?.after) && titleOf(hold.after);
  return name ? `On hold until ${name} is merged` : hold?.until ? `On hold until ${dayMonth(hold.until)}` : "On hold";
}

/** One log entry → { say, who, main, strong?, key } */
function said(entry, item, titleOf) {
  const text = String(entry.text ?? ""), found = /^(?:trickster:)?([a-z][\w-]*):\s*([\s\S]*)$/.exec(text);
  const report = found && (entry.type === "report" || entry.kind === "report");
  if (entry.type === "decision") {
    const mine = ![entry.source, entry.by].some((one) => /^orchestrator/i.test(one || ""));
    const answer = / · (?:You|Orchestrator): ([\s\S]*)$/.exec(text)?.[1]; // an answered question (actions.js, round-cap.js)
    const say = answer ? `${/^Round cap:/.test(text) ? "Two rounds of fixes were not enough" : mine ? "You answered" : "Answered"}: ${sentence(answer)}`
      : sentence(text.replace(/^Owner\b[^:]*:\s*/i, "").replace(/^round \d+\s*[:,]\s*/i, ""));
    return { say, who: mine ? "You decided" : "Decided", main: true, strong: mine };
  }
  const moved = /^Moved (above|below) the line\b/.exec(text)?.[1];
  if (moved) return { say: `Moved ${moved === "above" ? "into" : "out of"} the plan`, main: false };
  if (entry.type === "stage-move") return entry.to === "done" && /merge/i.test(entry.why || text) ? { say: "Merged", main: true, key: "merged" } : { say: sentence(text), main: true };
  if (HOLDS.includes(entry.type) || HOLDS.includes(entry.kind)) return { say: [entry.type, entry.kind].includes("hold") ? holdWords(item.hold, titleOf) : "Goes on", main: true };
  if (entry.kind === "merged" || /^merged\b/i.test(text)) return { say: "Merged", main: false, key: "merged" };
  if (!report) return { say: entry.plain || sentence(text), main: false };
  const [, role, rest] = found, status = entry.verdict || /^(DONE_WITH_CONCERNS|DONE|BLOCKED|NEEDS_CONTEXT|PARTIAL|APPROVED|CHANGES)\b/.exec(rest)?.[1];
  const main = Boolean(entry.type === "report" && entry.verdict), name = roleName(role);
  if (!status) return { say: entry.plain || sentence(rest), who: name, main: false };
  let say;
  if (REVIEWS[role] && ["APPROVED", "CHANGES"].includes(status)) {
    const points = /(\d+) (?:must-fix )?(?:findings?|points?)/.exec(rest)?.[1];
    say = `${REVIEWS[role]}: ${status === "APPROVED" ? "approved" : points ? `${points} ${points === "1" ? "point" : "points"} to fix` : "points to fix"}`;
  } else if (status === "BLOCKED") say = `${name} stopped`;
  else if (status === "NEEDS_CONTEXT") say = `${name} needs an answer`;
  else {
    const done = role === "builder" ? "Built" : role === "test-writer" ? "Tests written" : `${name} done`;
    say = /DONE_WITH_CONCERNS/.test(rest) || status === "PARTIAL" ? `${done}, with a remark` : done;
  }
  const sha = entry.sha || /sha=([0-9a-f]{40})/.exec(rest)?.[1];
  return { say: entry.plain || say, who: name, main, key: REVIEWS[role] ? `review ${role} ${status} ${sha}` : `report ${say}` };
}

/** The History rows of the window, newest first; one event is one row, from its later entry */
function historyRows(item, facts, titleOf) {
  const rows = [...(item.log || []).map((entry) => {
    const one = said(entry, item, titleOf), more = [entry.text, entry.why, entry.subject, entry.evidence].filter(Boolean).join("\n\n");
    const named = one.who && one.say.toLowerCase().startsWith(one.who.toLowerCase()); // the sentence says it
    return { at: entry.at, ...one, ...(named ? { who: "" } : {}), ...(more && more !== one.say ? { more } : {}) };
  }), ...facts.map((fact) => ({ at: fact.at, fact: fact.kind, main: HOLDS.includes(fact.kind),
    say: fact.kind === "hold" ? holdWords(item.hold, titleOf) : FACTS[fact.kind] || fact.kind, ...(fact.kind === "merged" ? { key: "merged" } : {}),
    who: ["claude", "hook", "trickster", "watcher"].includes(fact.by) ? "" : fact.by }))].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  const seen = new Map();
  return rows.filter((row) => {
    if (!row.key) return true;
    const at = Date.parse(row.at) || 0, later = seen.get(row.key);
    if (later && (!row.key.startsWith("report ") || later.at - at < SAME)) { later.row.main ||= row.main; return false; }
    seen.set(row.key, { at, row });
    return true;
  }).map(({ key, ...row }) => row);
}

/** Feature and Goal of a spec's text: what you get and why. A quote, a line about "the user" or one with "#n" is left out */
function aboutSpec(text) {
  const clean = String(text ?? "").replace(/\r\n?/g, "\n");
  return ["Feature", "Goal"].map((label) => new RegExp(`^${label}:[ \\t]*([\\s\\S]*?)(?=\\n[ \\t]*\\n|\\n[A-Z][\\w ]*:|\\n#|(?![\\s\\S]))`, "m").exec(clean)?.[1].replace(/\s+/g, " ").trim())
    .filter((line) => line && !/^(?:the user|owner|the owner)\b/i.test(line) && !/^["'“].*["'”]\.?$/.test(line) && !/#\d/.test(line))
    .map((line) => line.charAt(0).toUpperCase() + line.slice(1)).join(" ");
}

/** The filed text without its title in front (a cut one too), "Why:" and merged blocks */
function filed(own, title) {
  let text = String(own ?? "");
  const cut = /^(.{12,}?)(?:…|\.\.\.):?\s*/.exec(text);
  if (text.startsWith(title)) text = text.slice(title.length).replace(/^[\s:.,-]+/, "");
  else if (cut && String(title).startsWith(cut[1])) text = text.slice(cut[0].length);
  text = text.replace(/(^|\n\n)Why:\s*/g, "$1").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

module.exports = { historyRows, aboutSpec, filed };

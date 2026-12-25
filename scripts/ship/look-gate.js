// The merge's Look OK rule (#962 values 6 and 7): a look-ok by "you" of any kind (chat, dashboard,
// typed, forced) counts only when it is newer than the story's newest look-asked, no screen file changed from that ask's head to the
// PR head (#1328 value 10: the picture check's own rule; ui.files unset: any moved head), and a chat one carries that ask's head. Exempt: a standing look-ok (data.standing) and any look-ok when the story has no ask at all. Also the
// words that say how the owner gives it (lookWay): the chat only when the pinned copy has the hook. With no counting look-ok the owner's
// switch autoLook can stand in (#1328, docs/specs/auto-look.md values 3-7): a look-standing fact, never a look-ok.
// Tests: test/merge/look-ok-stale-merge.test.js, test/merge/auto-look-switch.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readFacts } = require("../story/facts");
const { refOf } = require("../story/clone");
const Switches = require("../lib/switches");
const { git } = require("../checks/files");

const HOOK = path.join("scripts", "hooks", "look-ok-chat.js");

/** This clone's pinned version, as the hooks read it (hooks/pinned.js): the config's exact one, else <state>/pkg/current.json's */
function pinOf(store) {
  const raw = (() => { try { return JSON.parse(fs.readFileSync(path.join(require("../lib/main-checkout").mainCheckout(store.root) || store.root, "trickster.config.json"), "utf8")); } catch { return null; } })(); // no readable config: current.json decides
  return require("../../hooks/pinned").cloneVersion(raw, store.dir);
}

/** The owner's shortest way to the Look OK: the chat when the pinned copy has the hook, else the update and the typed command */
function lookWay(story, store) {
  const typed = `trickster story fact ${story.id} look-ok --by you; no trickster in your terminal: run trickster setup --shim in Claude Code first`;
  const pin = pinOf(store);
  const chat = Boolean(pin) && fs.existsSync(path.join(store.dir, "pkg", `v${pin}`, HOOK));
  const button = story.stage === "look" ? "press Look OK on its card on the dashboard, or " : "";
  if (!chat) return `run trickster update to say it in the chat; until then ${button}the owner records it: ${typed}`;
  return `say Look OK in the chat once the pictures were shown, or ${button}the typed fallback: ${typed}`;
}

/** The ask's pictures are old: the head moved and a screen file changed since (unread, or ui.files unset: old) */
function moved(head, pr, { root, config, base }) {
  if (!head) return true; // an ask with no head fails closed
  if (String(head).toLowerCase() === String(pr.headRefOid).toLowerCase()) return false;
  return !(config.ui.files?.length && require("./design-gate").unchanged(root, config, base, head, pr.headRefOid, require("../checks/files").gitWith()));
}

/** Value 4: `sha` is the PR head, or only clean base merges and version commits lie between (approvalCarry off: version commits) */
function isHead(sha, pr, { root, config, base, local }) {
  const from = String(sha).toLowerCase(), head = String(pr.headRefOid).toLowerCase();
  if (from === head) return true;
  if (Switches.get(root, "approvalCarry").value === "on") {
    return require("./approval-carry").carryOf(null, { root, config, base, headSha: head, pr, role: "card", verdictShas: { card: from }, onlyBase: true, local }).carried;
  }
  const { versionParent } = require("./merge-gate");
  for (let at = head, steps = 0; at && steps < 32; steps += 1) if ((at = versionParent(root, at)) === from) return true;
  return false;
}

/** Value 6: why the drawing at the head is not the one the owner agreed, else null */
function drawingProblem(facts, story, pr, { root, base }) {
  const { targetSpecs, targetEntries } = require("../lib/ui-targets");
  const pieces = (text) => {
    const entries = targetEntries(text);
    return entries?.every((one) => one.picture && one.sha) ? JSON.stringify(entries.map((one) => [one.picture, one.sha])) : null;
  };
  const specs = targetSpecs(root, base, pr.headRefOid, story.id);
  if (!specs.length) return "no confirmed drawing";
  for (const { path: spec, text } of specs) {
    const now = pieces(text), commit = facts.findLast((one) => one.kind === "spec-agreed" && one.data?.spec === spec)?.data.commit;
    const agreed = /^[0-9a-f]{40}$/i.test(String(commit)) ? git(root, "show", `${commit}:${spec}`) : "";
    if (!now || !/^Owner: agreed/m.test(agreed) || !pieces(agreed)) return "no confirmed drawing";
    if (pieces(agreed) !== now) return "drawing changed since your yes";
    // the same Targets line over a redrawn file; a picture only on the shelf is in no tree
    const redrawn = JSON.parse(now).some(([picture, sha]) => {
      const blob = git(root, "ls-tree", pr.headRefOid, "--", picture).split(/\s+/)[2];
      return blob && !blob.startsWith(sha);
    });
    if (redrawn) return "drawing changed since your yes";
  }
  return null;
}

/** Value 3: the labels of the saved After pictures newer than the last screen change (one per `: final` screen), else null */
function afterLabels(store, story, pr, { root, config, base }) {
  const { lastChange, baseOf } = require("../lib/after-picture");
  const since = lastChange(root, baseOf(root, base), pr.headRefOid, config);
  const pictures = store.read().items.find((one) => one.id === story.id)?.pictures || [];
  const label = (one) => String(one?.label ?? "").trim();
  const fresh = pictures.filter((one) => /^after\b/i.test(label(one)) && Date.parse(one.at) > since && fs.existsSync(one.path));
  const screenOf = (one) => label(one).replace(/^after:?\s*/i, "").toLowerCase();
  const finals = [...new Set(pictures.map(label).filter((one) => /: final$/i.test(one)).map((one) => one.replace(/: final$/i, "").trim().toLowerCase()))];
  const used = finals.length ? fresh.filter((one) => finals.includes(screenOf(one))) : fresh;
  if (!used.length || !finals.every((screen) => used.some((one) => screenOf(one) === screen))) return null;
  return [...new Set(used.map((one) => [...label(one)].slice(0, 80).join("")))].slice(0, 20);
}

/** The owner's standing yes (value 3): { standing: { sha, pictures } } or { why }; null when the switch is off or nothing could be read */
function standingYes(store, story, pr, facts, where) {
  try {
    const { value, entry } = Switches.get(where.root, "autoLook");
    if (value !== "on") return null;
    if (facts.some((one) => one.kind === "look-asked" && !(Date.parse(one.ts) <= Date.parse(entry.at)))) return { why: "pictures already shown" };
    const gate = require("./design-gate");
    if (!gate.on(where.root, where.config)) return { why: "picture check off" };
    const last = gate.results(where.root, where.config, facts, where.base, pr.headRefOid).at(-1);
    if (last?.data.verdict !== "APPROVED") return { why: "no approving picture check: start the ux-reviewer" };
    const sha = last.data.sha;
    if (!isHead(sha, pr, where)) return { why: `approved ${sha.slice(0, 9)}, head ${pr.headRefOid.slice(0, 9)}: start the ux-reviewer` };
    const drawing = drawingProblem(facts, story, pr, where);
    if (drawing) return { why: drawing };
    const pictures = afterLabels(store, story, pr, where);
    return pictures ? { standing: { sha, pictures } } : { why: "no After picture" };
  } catch { return null; } // anything unreadable counts as not applying
}

/** Asked again right before a standing merge (value 7): the refusal when the switch is off by now, else null */
const turnedOff = (root) => (Switches.get(root, "autoLook").value === "on" ? null : "auto look was turned off");

/** The one writer after a standing merge: the fact and the line; nothing for a merge without `standing` */
function recordStanding({ store, story, standing }, pr) {
  if (!standing) return;
  const done = store.record({ story: String(story.id), kind: "look-standing", by: "owner-switch", data: { pr, ...standing } });
  console.log(`${Switches.switchLine(store.root, "autoLook")}. #${story.id} merged on your standing yes, not a look you gave. Pictures: ${standing.pictures.join(", ")}`);
  if (done.error) console.log(`note: the standing merge was not recorded: ${done.error}`);
}

/** The Look OK gate of `story` at PR `pr`: { refusal (null: it passes), standing? }; `where`: { root, config, base } */
function lookRefusal(store, story, pr, where) {
  const refs = [String(story.id), refOf(story.id, store.clone())];
  const facts = readFacts(store.factsFile).facts.filter((one) => refs.includes(String(one.story)));
  const oks = facts.map((fact, at) => ({ fact, at })).filter(({ fact }) => fact.kind === "look-ok" && fact.by === "you");
  const need = `#${story.id} needs the user's Look OK before merge (${lookWay(story, store)}; an agent's is refused)`;
  const refused = (refusal) => {
    const auto = standingYes(store, story, pr, facts, where);
    if (auto?.standing) return { refusal: null, standing: auto.standing };
    return { refusal: auto ? `${refusal} (auto look did not apply: ${auto.why})` : refusal };
  };
  if (!oks.length) return refused(need);
  const ask = facts.findLastIndex((fact) => fact.kind === "look-asked");
  if (ask < 0 || oks.some(({ fact }) => fact.data?.standing)) return { refusal: null };
  const head = facts[ask].data?.head, old = moved(head, pr, where);
  const fresh = oks.some(({ fact, at }) => at > ask && (fact.via !== "chat" || !head || fact.data?.head === head));
  if (fresh && !old) return { refusal: null };
  const since = where.config.ui.files?.length ? "a screen file changed" : "a push came"; // unset: which files are screens is not known
  return refused(`#${story.id}: the look is old (${old ? `${since} after the pictures were shown` : "the pictures were shown again after it"}): the pictures must be shown and answered again (${lookWay(story, store)})`);
}

module.exports = { lookRefusal, lookWay, isHead, turnedOff, recordStanding };

// The merge's Look OK rule (#962 values 6 and 7): a look-ok by "you" of any kind (chat, dashboard,
// typed, forced) counts only when it is newer than the story's newest look-asked, no screen file changed from that ask's head to the
// PR head (#1328 value 10: the picture check's own rule; ui.files unset: any moved head), and a chat one carries that ask's head. Exempt: a standing look-ok (data.standing) and any look-ok when the story has no ask at all. Also the
// words that say how the owner gives it (lookWay): the chat only when the pinned copy has the hook.
// Tests: test/merge/look-ok-stale-merge.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readFacts } = require("../story/facts");
const { refOf } = require("../story/clone");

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

/** The Look OK gate of `story` at PR `pr`: { refusal (null: it passes) }; `where`: { root, config, base } */
function lookRefusal(store, story, pr, where) {
  const refs = [String(story.id), refOf(story.id, store.clone())];
  const facts = readFacts(store.factsFile).facts.filter((one) => refs.includes(String(one.story)));
  const oks = facts.map((fact, at) => ({ fact, at })).filter(({ fact }) => fact.kind === "look-ok" && fact.by === "you");
  const need = `#${story.id} needs the user's Look OK before merge (${lookWay(story, store)}; an agent's is refused)`;
  if (!oks.length) return { refusal: need };
  const ask = facts.findLastIndex((fact) => fact.kind === "look-asked");
  if (ask < 0 || oks.some(({ fact }) => fact.data?.standing)) return { refusal: null };
  const head = facts[ask].data?.head, old = moved(head, pr, where);
  const fresh = oks.some(({ fact, at }) => at > ask && (fact.via !== "chat" || !head || fact.data?.head === head));
  if (fresh && !old) return { refusal: null };
  const since = where.config.ui.files?.length ? "a screen file changed" : "a push came"; // unset: which files are screens is not known
  return { refusal: `#${story.id}: the look is old (${old ? `${since} after the pictures were shown` : "the pictures were shown again after it"}): the pictures must be shown and answered again (${lookWay(story, store)})` };
}

module.exports = { lookRefusal, lookWay };

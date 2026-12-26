#!/usr/bin/env node
// Hook UserPromptSubmit: the owner's own typed "Look OK" records the look-ok fact (#962, docs/specs/look-ok-in-chat.md),
// and "Skip design check #<id>" the design-skipped fact (#1181, docs/specs/design-polish.md), by the same proof.
// Proof only from a string prompt that is not a frame of an agent or another sender (not-the-user.js) and has no agent_id; the whole message must be
// the words (value 3); the story is the one waiting for a look, never guessed between several (value 4); the pictures must have
// been shown (`story look-shown`, value 5). Only the message's receipt time is kept, never its text, and the hook's line never
// holds it. Never blocks: always exit 0. Tests: test/unit/look-ok-chat*.test.js, test/unit/look-ok-chat-words.test.js.
const fs = require("node:fs");
const { notTheOwner } = require("../lib/not-the-user");

const LOCK_MS = 2000;
const WORDS = /^look[ -]?ok(?:\s+(?:#|story\s+)(\d+))?$/i;

/** The story id the message names ("" none) when the whole message is the Look OK words, else null */
function wordsOf(prompt) {
  const match = WORDS.exec(prompt.trim().replace(/[.!]$/, "").trim());
  return match ? match[1] || "" : null;
}

const SKIP = /^skip design check\s+(?:#|story\s+)?(\d+)$/i;

/** "Skip design check #<id>": the user's own message lifts that story's design check */
function skip(store, id, now) {
  const done = store.change((list) => {
    if (!list.items.some((item) => item.id === id)) return { status: 404, error: `#${id} is not on the story list` };
    return { status: 200, list, facts: [{ story: id, kind: "design-skipped", by: "you", via: "chat", data: { at: now.toISOString() } }] };
  }, { lockMs: LOCK_MS });
  return done.error ? `Design check not skipped: ${require("../checks/secrets").errorLine(done.error).slice(0, 160)}` : `Design check of #${id} skipped by the user`;
}

/** The line to say (or null) after reading the message at `now` in this project's store */
function answer(store, wanted, now) {
  const { readFacts } = require("../story/facts");
  const { refOf } = require("../story/clone");
  let line = null;
  const done = store.change((list) => {
    const facts = readFacts(store.factsFile).facts;
    const ask = (item) => facts.findLast((fact) => fact.kind === "look-asked" && String(fact.story) === refOf(item.id, store.clone()));
    // the stories in their look; none left in it (all answered): the open ones with an ask, so an answer can be said again
    const open = list.items.filter((item) => ask(item) && !["done", "hold", "inbox"].includes(item.stage));
    const waiting = open.some((item) => item.stage === "look") ? open.filter((item) => item.stage === "look") : open;
    const named = wanted ? waiting.filter((item) => item.id === Number(wanted)) : waiting;
    if (!waiting.length) { line = "Look OK: no story is waiting for a look"; return { status: 200 }; }
    if (!named.length) { line = `Look OK recorded nothing: #${wanted} is not waiting for a look (waiting: ${waiting.map((item) => `#${item.id}`).join(", ")})`; return { status: 200 }; }
    if (named.length > 1) { line = `Look OK recorded nothing: more than one story waits for a look (${named.map((item) => `#${item.id}`).join(", ")}); say Look OK #<id>`; return { status: 200 }; }
    const [item] = named, data = ask(item).data || {};
    if (!(Date.parse(data.shownAt) <= now.getTime())) { line = `Look OK recorded nothing for #${item.id}: the pictures were not shown yet`; return { status: 200 }; }
    const pictures = Array.isArray(data.pictures) ? data.pictures : [];
    line = `Look OK recorded for #${item.id} (${now.toISOString()}, ${pictures.length} pictures)`;
    return { status: 200, list, facts: [{ story: item.id, kind: "look-ok", by: "you", via: "chat", data: { at: now.toISOString(), pictures, pr: data.pr ?? item.link?.pr, head: data.head } }] };
  }, { lockMs: LOCK_MS });
  if (done.status === 423) return "Look OK not recorded: the story list is busy, say it again";
  return done.error ? `Look OK not recorded: ${require("../checks/secrets").errorLine(done.error).slice(0, 160)}` : line;
}

function main(raw) {
  let payload;
  try { payload = JSON.parse((raw ?? fs.readFileSync(0, "utf8")) || "{}"); } catch { return 0; } // unreadable input: never block the prompt
  if (typeof payload?.prompt !== "string" || notTheOwner(payload) || payload.agent_id) return 0;
  const wanted = wordsOf(payload.prompt), skipped = SKIP.exec(payload.prompt.trim().replace(/[.!]$/, "").trim());
  if (wanted === null && !skipped) return 0;
  let line = null;
  try {
    const store = require("../story/store").openStore(process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd());
    if (skipped ? !store.config?.ui : !store.config?.ui?.lookStep) return 0;
    line = skipped ? skip(store, Number(skipped[1]), new Date()) : answer(store, wanted, new Date());
  } catch (error) { line = `${skipped ? "Design check not skipped" : "Look OK not recorded"}: ${require("../checks/secrets").errorLine(error).slice(0, 160)}`; }
  if (line) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: line } }));
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { main, wordsOf };

#!/usr/bin/env node
// Hook Stop and PreToolUse AskUserQuestion (#988): a story or PR number named without its title
// gets one titles line under it (systemMessage). Never blocks, asks for no model turn, and says nothing on any error.
// Tests: test/unit/chat-titles-journey.test.js, test/unit/chat-titles.test.js.
const fs = require("node:fs");

// code blocks, inline code, markdown links, URLs
const SKIPPED = /(```|~~~)[\s\S]*?(\1|$)|`[^`\n]*`|\[[^\]\n]*\]\([^)\n]*\)|(?:https?:\/\/|www\.)\S+/g;
// "PR 34", "PR #34" or "#12"; the last group is set when a "(title)" follows (bold marks may stand between)
const MENTION = /(?:\b(PR)s?\s*#?|(?<![\w&])#)(\d+)(?![\w-])([*_]*\s*\()?/gi;

/** The titles line for the known numbers `text` names bare, else "" */
function titlesLine(text, items, shortOf) {
  const found = new Map();
  const prose = text.replace(SKIPPED, " ");
  for (const hit of prose.matchAll(MENTION)) {
    const [, pr, number, titled] = hit;
    if (titled) continue;
    const id = Number(number);
    const item = items.find((one) => (pr ? Number(one.link?.pr) === id : one.id === id));
    if (!item) continue;
    const titles = [shortOf(item), item.title].filter(Boolean).map((title) => title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const named = new RegExp(`(?:^|[^\\p{L}\\p{N}_])(?:${titles.join("|")})[*_]*\\s+\\($`, "u");
    if (named.test(prose.slice(0, hit.index)) && /^[*_]*\)/.test(prose.slice(hit.index + hit[0].length))) continue;
    found.set(pr ? `PR ${id}` : `#${id}`, shortOf(item).replace(/[\x00-\x1f\x7f]/g, " "));
  }
  return [...found].map(([mention, title]) => `${mention} ${title}`).join(" · ");
}

/** What the user is about to read: the reply, or the question tool's questions and option descriptions (no labels, no headers) */
function shown(payload) {
  if (payload.hook_event_name === "Stop") return String(payload.last_assistant_message || "");
  const questions = payload.tool_input?.questions || [];
  return questions.flatMap((one) => [one.question, ...(one.options || []).map((option) => option.description)]).join("\n");
}

function main(raw) {
  try {
    const payload = JSON.parse(raw ?? fs.readFileSync(0, "utf8"));
    if (payload.agent_id) return; // agents are not checked
    const text = shown(payload);
    if (!/#\d|\bPRs?\s*\d/i.test(text)) return; // most turns: no config or story read
    const root = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
    const config = require("../lib/config").loadConfig(root);
    // every profile off: no git call to ask which one is chosen
    if (!config || Object.values(config.work.profiles).every((one) => one.chatTitles === "off") || require("../lib/workflow-mode").profileOf(root, config).chatTitles === "off") return;
    const { items } = require("../story/store").openStore(root, { config }).read();
    const line = titlesLine(text, items, require("../story/short").shortOf);
    if (line) process.stdout.write(JSON.stringify({ systemMessage: line }));
  } catch { return; /* an unreadable input, config or list: print nothing */ }
}

if (require.main === module) main();
module.exports = { main };

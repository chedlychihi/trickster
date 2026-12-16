#!/usr/bin/env node
// Hook Stop and PreToolUse AskUserQuestion (#988, docs/specs/chat-titles.md): a story or PR number named without its title
// gets one titles line under it (systemMessage). Never blocks, asks for no model turn, and says nothing on any error.
// Tests: test/journeys/chat-titles.test.js, test/unit/chat-titles.test.js.
const fs = require("node:fs");

// code blocks, inline code, markdown links, URLs
const SKIPPED = /(```|~~~)[\s\S]*?(\1|$)|`[^`\n]*`|\[[^\]\n]*\]\([^)\n]*\)|(?:https?:\/\/|www\.)\S+/g;
// "PR 34", "PR #34" or "#12"; the last group is set when a "(title)" follows (bold marks may stand between)
const MENTION = /(?:\b(PR)s?\s*#?|(?<![\w&])#)(\d+)(?![\w-])([*_]*\s*\()?/gi;

/** The titles line for the known numbers `text` names bare, else "" */
function titlesLine(text, items, shortOf) {
  const found = new Map();
  for (const [, pr, number, titled] of text.replace(SKIPPED, " ").matchAll(MENTION)) {
    if (titled) continue;
    const id = Number(number);
    const item = items.find((one) => (pr ? Number(one.link?.pr) === id : one.id === id));
    if (item) found.set(pr ? `PR ${id}` : `#${id}`, shortOf(item).replace(/[\x00-\x1f\x7f]/g, " "));
  }
  return [...found].map(([mention, title]) => `${mention} ${title}`).join(" · ");
}

/** What the user is about to read: the reply, or the question tool's questions and option descriptions (no labels, no headers) */
function shown(payload) {
  if (payload.hook_event_name === "Stop") return String(payload.last_assistant_message || "");
  const questions = payload.tool_input?.questions || [];
  return questions.flatMap((one) => [one.question, ...(one.options || []).map((option) => option.description)]).join("\n");
}

function main() {
  try {
    const payload = JSON.parse(fs.readFileSync(0, "utf8"));
    if (payload.agent_id) return; // agents are not checked
    const text = shown(payload);
    if (!/#\d|\bPRs?\s*\d/i.test(text)) return; // most turns: no config or story read
    const root = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
    const config = require("../lib/config").loadConfig(root);
    if (!config || require("../lib/workflow-mode").profileOf(root, config).chatTitles === "off") return;
    const { items } = require("../story/store").openStore(root, { config }).read();
    const line = titlesLine(text, items, require("../story/short").shortOf);
    if (line) process.stdout.write(JSON.stringify({ systemMessage: line }));
  } catch { return; /* an unreadable input, config or list: print nothing */ }
}

if (require.main === module) main();

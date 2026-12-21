const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

// Story #227 (docs/specs/fewer-tokens.md): no sentence of 8+ words in 2 product files beyond an allow list;
// every agent file says the report line.

const SCANNED = ["rules", "agents", "skills"];
const MIN_WORDS = 8;

const POINTER = "read the agent traps first (trickster rule rule:agent-traps)";
const POINTERS = ["card-reviewer", "ci-fixer", "docs-checker", "pr-shipper", "retro", "spec-reviewer", "tracker"]
  .map((name) => `agents/${name}.md`);
const ALLOW = [
  { sentence: POINTER, files: POINTERS,
    reason: "an agent file is a stand-alone prompt; the pointer says where the rule is, it does not copy it" },
  { sentence: "the main conversation hands out work and reviews; it doesn't build, except a direct-path change (skill orchestrate)",
    files: ["rules/workflow.md", "rules/workflow-block.md"],
    reason: "the block is the part `CLAUDE.md` carries; it must read the same as the rule" },
  { sentence: "| case | form | example | |---|---|---| | replies, questions, recaps | title alone | login form | | command output, hook messages, or a number that helps | title, then number | login form (#12) | | a pr | title, then pr number | start page (pr 34) | | a command to copy | unchanged | trickster story show 12 |",
    files: ["rules/chat-messages.md", "rules/workflow-block.md"],
    reason: "the form table of title first (#1090): the block `CLAUDE.md` carries must read the same as the rule" },
];
const REPORT_EXEMPT = { "explore-cheap.md": "read-only (Read, Grep, Glob; no hand-off file): keeps its file:line list at 30 lines at most" };

function mdFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? mdFiles(path.join(dir, entry.name))
      : entry.name.endsWith(".md") ? [path.join(dir, entry.name)] : []);
}
const readText = (file) => fs.readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
const dropFrontMatter = (text) => text.replace(/^---\n[\s\S]*?\n---\n/, "");
const paragraphs = (text) => dropFrontMatter(text).split(/\n\s*\n/);
const normalise = (s) => s.toLowerCase().replace(/`/g, "").replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "")
  .replace(/\s+/g, " ").replace(/[.!?:]+$/, "").trim();

/** Sentences of 8+ words of one file: paragraph joined, split at . ! ? : plus a space, normalised */
function sentences(text) {
  const out = new Set();
  for (const para of paragraphs(text)) {
    const joined = para.split("\n").map((line) => line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "")).join(" ");
    for (const piece of joined.split(/(?<=[.!?:])\s+/)) {
      const s = normalise(piece);
      if (s.split(" ").length >= MIN_WORDS) out.add(s);
    }
  }
  return out;
}

/** Map sentence -> files (relative, slash form) holding it, for the scanned folders under root */
function sentenceFiles(root) {
  const map = new Map();
  for (const file of SCANNED.flatMap((d) => mdFiles(path.join(root, d)))) {
    const rel = path.relative(root, file).split(path.sep).join("/");
    for (const s of sentences(readText(file))) map.set(s, [...(map.get(s) || []), rel]);
  }
  return map;
}

/** Repeats not on the allow list, and the allow entries that are empty-reasoned or dead */
function check(root, allow) {
  const map = sentenceFiles(root);
  const repeats = [], badAllow = [];
  const allowed = new Set(allow.map((entry) => normalise(entry.sentence)));
  for (const [sentence, files] of map) if (files.length > 1 && !allowed.has(sentence)) repeats.push({ sentence, files });
  for (const entry of allow) {
    const held = map.get(normalise(entry.sentence)) || [];
    if (!entry.reason || !String(entry.reason).trim()) badAllow.push(`empty reason: ${entry.sentence}`);
    else if (!entry.files.every((f) => held.includes(f))) badAllow.push(`dead entry: ${entry.sentence}`);
  }
  return { repeats, badAllow };
}

/** Agent files (not exempt) whose wrapped Report paragraph lacks first line, 8 lines or hand-off */
function reportGaps(agentsDir, exempt) {
  const gaps = [];
  for (const file of mdFiles(agentsDir)) {
    const name = path.basename(file);
    if (exempt[name]) continue;
    const para = paragraphs(readText(file)).map((p) => p.replace(/\n/g, " ")).find((p) => p.startsWith("Report"));
    const low = (para || "").toLowerCase();
    if (!(low.includes("first line") && /(at most 8 lines|8 lines at most)/.test(low) && low.includes("hand-off"))) gaps.push(name);
  }
  return gaps;
}

function tmp(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "fewer tokens é-"));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}
function withTmp(files, fn) {
  const root = tmp(files);
  try { return fn(root); } finally { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
}

const S9 = "The quick brown fox jumps over the lazy dog today.";

test("live product text: no sentence of 8+ words in 2 files beyond the allow list", () => {
  const { repeats } = check(ROOT, ALLOW);
  assert.deepEqual(repeats.map((r) => `${r.sentence} <- ${r.files.join(", ")}`), []);
});

test("live allow list: every entry has a reason and both its files still hold the sentence", () => {
  assert.deepEqual(check(ROOT, ALLOW).badAllow, []);
});

test("detector: a 9-word sentence differing by case, backtick and spaces is a repeat; 7 words is not", () => {
  withTmp({ "rules/a.md": `# A\n\n${S9}\n\nOnly seven words in this one.\n`,
    "agents/b.md": "# B\n\nthe  quick `brown` fox jumps over the lazy DOG today.\n\nOnly seven words in this one.\n" }, (root) => {
    const { repeats } = check(root, []);
    assert.equal(repeats.length, 1);
    assert.deepEqual(repeats[0].files.sort(), ["agents/b.md", "rules/a.md"]);
    assert.match(repeats[0].sentence, /quick brown fox/);
  });
});

test("detector: the same sentence twice in one file, or repeated front matter alone, is not a repeat", () => {
  withTmp({ "rules/a.md": `${S9}\n\n${S9}\n`,
    "skills/x/SKILL.md": "---\ndescription: Use when the quick brown fox jumps over the lazy dog today\n---\nOne.\n",
    "skills/y/SKILL.md": "---\ndescription: Use when the quick brown fox jumps over the lazy dog today\n---\nTwo.\n" }, (root) => {
    assert.deepEqual(check(root, []).repeats, []);
  });
});

test("detector: the same sentence wrapped at different columns is a repeat; a tail fragment is not", () => {
  withTmp({ "rules/a.md": "The quick brown fox jumps\nover the lazy dog today.\n",
    "agents/b.md": "The quick brown\nfox jumps over the lazy\ndog today.\n",
    "skills/c.md": "First we agree the quick brown fox jumps over the lazy dog today.\n",
    "skills/d.md": "Then we agree the quick brown fox jumps over the lazy dog today.\n" }, (root) => {
    const { repeats } = check(root, []);
    assert.equal(repeats.length, 1);
    assert.deepEqual(repeats[0].files.sort(), ["agents/b.md", "rules/a.md"]);
  });
});

test("allow list: an entry with a reason passes its pair; a dead entry and an empty reason fail", () => {
  withTmp({ "rules/a.md": `${S9}\n`, "agents/b.md": `${S9}\n` }, (root) => {
    const entry = { sentence: S9, files: ["rules/a.md", "agents/b.md"], reason: "a stand-alone prompt" };
    assert.deepEqual(check(root, [entry]), { repeats: [], badAllow: [] });
    assert.match(check(root, [{ ...entry, sentence: "this sentence is in no file at all, so the entry is dead" }]).badAllow.join("\n"), /dead entry/);
    assert.match(check(root, [{ ...entry, reason: "  " }]).badAllow.join("\n"), /empty reason/);
  });
});

test("live agents: each agent but the exempt one says first line, 8 lines and hand-off in its Report paragraph", () => {
  assert.deepEqual(reportGaps(path.join(ROOT, "agents"), REPORT_EXEMPT), []);
});

test("report check: a temp agent without the line is named; the exempt one is skipped", () => {
  const full = "---\nname: a\n---\nReport (8 lines at most): first line = DONE or BLOCKED, details in the\nhand-off file: x.\n";
  withTmp({ "agents/good.md": full, "agents/bad.md": "---\nname: b\n---\nReport (12 lines at most): first DONE.\n",
    "agents/explore-cheap.md": "Report 30 lines at most.\n" }, (root) => {
    assert.deepEqual(reportGaps(path.join(root, "agents"), REPORT_EXEMPT), ["bad.md"]);
  });
});

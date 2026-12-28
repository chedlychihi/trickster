// Shared by test/*/watch-and-learn*.test.js (#329): a story project plus a scratch folder (spaces, non-ASCII letters)
// holding a fake CLAUDE_CONFIG_DIR and fixture transcripts. Never the real ~/.claude, never a real model: the
// prompt-reader agent's labels are a file the test writes. Pack shape the tests assume (spec: "the pack"):
// { pack: <hash>, windows: [{ window, prompt, turns: [{ role, text }], facts: [{ kind, story, by, text }] }], skipped }.
// Labels file: the agent's array [{ window, category, cause, suggest? }]; --apply finds the one learn-*.json in <state>/tmp.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("./story-mgmt");

const HOUR = 3600e3;
const iso = (at) => new Date(at).toISOString();
const user = (text, at, extra = {}) => ({ type: "user", timestamp: iso(at), message: { role: "user", content: text }, ...extra });
const assistant = (text, at, tool) => ({ type: "assistant", timestamp: iso(at), message: { role: "assistant", content: [{ type: "text", text }, ...(tool ? [{ type: "tool_use", name: tool, input: {} }] : [])] } });

/**
 * Transcript lines for prompts (a string, or { prompt, before: [lines that are no prompt] }); each prompt follows two
 * assistant turns, the `before` lines come before those turns. Returns { lines, at: [{ first, prompt }] } (ms).
 */
function conversation(entries, { start = Date.now() - 3 * HOUR } = {}) {
  let now = start;
  const tick = () => (now += 60e3);
  const lines = [];
  const at = [];
  entries.forEach((entry, n) => {
    const { prompt, before = [] } = typeof entry === "string" ? { prompt: entry } : entry;
    for (const raw of before) lines.push(typeof raw === "string" ? raw : JSON.stringify({ ...raw, timestamp: iso(tick()) }));
    const first = tick();
    lines.push(JSON.stringify(assistant(`assistant one ${n}`, first, "Bash")), JSON.stringify(assistant(`assistant two ${n}`, tick())));
    const when = tick();
    lines.push(JSON.stringify(user(prompt, when)));
    at.push({ first, prompt: when });
  });
  return { lines, at };
}

function learnProject(t, config = {}) {
  const p = storyProject(t, config);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "Écoute et apprends 29 "));
  t.after(() => { try { fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const claude = path.join(scratch, "claude home");
  fs.mkdirSync(claude, { recursive: true });
  const env = (extra = {}) => { const all = { ...process.env, CLAUDE_CONFIG_DIR: claude, ...extra }; delete all.TRICKSTER_AGENT; return all; };
  const tmp = path.join(p.state, "tmp");
  /** The text of the pack whose path `story learn` printed, "" without one */
  const packText = (done) => { const file = done.stdout.split(/\r?\n/).find((line) => /learn-[0-9a-f]+\.json$/.test(line)); return file ? fs.readFileSync(file, "utf8") : ""; };
  const packOf = (text) => (text ? JSON.parse(text) : null);
  const l = {
    ...p, scratch, claude, tmp,
    write(name, lines) { const file = path.join(scratch, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${lines.join("\n")}\n`); return file; },
    learn(args = [], { cwd = p.wt, env: extra } = {}) {
      const done = spawnSync(process.execPath, [CLI, "story", "learn", ...args], { cwd, encoding: "utf8", windowsHide: true, env: env(extra) });
      const text = packText(done);
      return Object.assign(done, { packText: text, pack: packOf(text) });
    },
    /** async --apply (two at once) */
    applyAsync(file) {
      return new Promise((resolve) => {
        const child = spawn(process.execPath, [CLI, "story", "learn", "--apply", file], { cwd: p.wt, env: env(), windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
        t.after(() => { if (child.exitCode === null) child.kill(); }); // a failed test never leaves it running
        let stdout = "";
        child.stdout.on("data", (d) => { stdout += d; });
        child.stderr.on("data", () => {});
        child.on("close", (status) => resolve({ status, stdout }));
      });
    },
    apply(file) { return l.learn(["--apply", file]); },
    /** a labels file for the pack's windows in order: cats[i] labels window i; the rest of the windows `other` */
    labels(pack, cats, { name = "labels.json", cause = (cat, n) => `${cat} cause ${n}`, extra = {} } = {}) {
      return l.write(name, [JSON.stringify(pack.windows.map((w, n) => ({ window: w.window, category: cats[n] || "other", cause: cause(cats[n] || "other", n), ...extra })))]);
    },
    /** one transcript of prompts labelled by cats, packed and applied: { packed, applied, file, labels } */
    round(cats, { start, name = "round.jsonl", tag = "r", cause, extra } = {}) {
      const prompts = cats.map((cat, n) => `${cat} ${tag}${n} unique${tag}${n}`);
      const file = l.write(name, conversation(prompts, start === undefined ? {} : { start }).lines);
      const packed = l.learn(["--transcript", file]);
      const labels = l.labels(packed.pack, cats, { name: `labels-${name}`, cause, extra });
      return { packed, applied: l.apply(labels), file, labels };
    },
    seedFacts(facts) {
      fs.mkdirSync(p.state, { recursive: true });
      fs.appendFileSync(path.join(p.state, "facts.jsonl"), facts.map((fact) => `${JSON.stringify({ story: null, by: "claude", data: {}, ...fact })}\n`).join(""));
    },
    packFiles() { return fs.existsSync(tmp) ? fs.readdirSync(tmp).filter((name) => /^learn-.*\.json$/.test(name)) : []; },
    ideas() { return l.list().items.filter((item) => item.inbox === true && /^Learn /.test(item.title)); },
    learned() { return l.facts().filter((fact) => fact.kind === "learned"); },
  };
  return l;
}

module.exports = { HOUR, iso, user, assistant, conversation, learnProject };

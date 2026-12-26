// Only an executed trickster command can attribute an answer; prose and PR numbers cannot.
const path = require("node:path");
const idOf = (word) => /^[1-9]\d*$/.test(word || "") && Number.isSafeInteger(Number(word)) ? Number(word) : null;

function commands(text) {
  const out = [], words = [];
  let word = "", quote = null;
  const endWord = () => { if (word) words.push(word); word = ""; };
  const end = () => { endWord(); if (words.length) out.push(words.splice(0)); };
  for (let at = 0; at < text.length; at += 1) {
    const c = text[at];
    if (quote) { if (c === quote) quote = null; else word += c; }
    else if (c === "'" || c === '"') quote = c;
    else if (/[;&|\r\n]/.test(c)) end();
    else if (/\s/.test(c)) endWord();
    else word += c;
  }
  end();
  return out;
}

function storiesOf(text) {
  const ids = new Set();
  for (let words of commands(String(text || ""))) {
    while (/^(?:\w+=|\$env:\w+=)/.test(words[0] || "")) words.shift();
    const base = (word) => path.posix.basename(String(word || "").replace(/\\/g, "/"));
    if (/^node(?:\.exe)?$/i.test(base(words[0])) && base(words[1]) === "trickster.js") words = words.slice(1);
    if (!/^trickster(?:\.(?:js|cmd|exe|ps1))?$/i.test(base(words[0]))) continue;
    const add = (word) => { const id = idOf(word); if (id) ids.add(id); };
    for (let at = 1; at < words.length; at += 1) {
      if (words[at] === "--story") for (let next = at + 1; idOf(words[next]); next += 1) add(words[next]); // `runs --story 1 2`
      else if (words[at].startsWith("--story=")) add(words[at].slice(8));
    }
    const [, command, action, sub] = words;
    if (command === "story") {
      if (["show", "set", "log", "done", "spec-ready", "can-start", "fact"].includes(action)) add(sub);
      else if (action === "put") { add(sub); if (words[4] === "into") add(words[5]); }
      else if ((action === "step" && sub === "add") || (action === "card" && ["save", "show", "brief"].includes(sub))
        || (action === "handoff" && ["write", "show"].includes(sub))) add(words[4]);
    } else if ((command === "worktree" && ["add", "remove"].includes(action)) || (command === "codex" && ["run", "collect"].includes(action))) add(sub);
    else if (command === "next") add(action);
  }
  return [...ids];
}

module.exports = { storiesOf };

// #1190 (docs/specs/short-menu.md, journey short-menu): eight commands stand in the / menu; no text sends the user to another.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const MENU = {
  "hotfix": "Fix a live bug right now.",
  "orchestrate": "Start or continue the work with agents.",
  "questions": "Answer what waits for you.",
  "recap": "See what is new and what it does for you.",
  "session-end": "Finish this session and leave a hand-off.",
  "settings": "Change how trickster works for you.",
  "setup": "Set up trickster in this project.",
  "update": "Get the newest trickster.",
};
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n?/g, "\n");
const skills = () => fs.readdirSync(path.join(ROOT, "skills"));
const head = (name) => /^---\n([\s\S]*?)\n---\n/.exec(read(`skills/${name}/SKILL.md`))?.[1] || "";

test("only the eight stand in the / menu, each description opening with its sentence", { timeout: 120000 }, () => {
  assert.deepEqual(skills().filter((name) => !/^user-invocable: false$/m.test(head(name))).sort(), Object.keys(MENU));
  for (const [name, sentence] of Object.entries(MENU)) {
    const description = /^description: "?(.*?)"?$/m.exec(head(name))?.[1] || "";
    if (name === "hotfix") assert.equal(description, sentence, name); // Claude never sees it
    else assert.ok(description.startsWith(`${sentence} Use when`), `${name}: ${description}`);
  }
});

const walk = (folder) => fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true }).flatMap((entry) =>
  (entry.isDirectory() ? (entry.name === "dist" ? [] : walk(`${folder}/${entry.name}`)) : [`${folder}/${entry.name}`]));

test("no shipped text tells the user to type a hidden command, or names a skill that went", { timeout: 120000 }, () => {
  const gone = ["skills", "module-review", "windows-shell"];
  const hidden = [...new Set([...skills(), ...gone])].filter((name) => !MENU[name]);
  // a typed command stands after a space, a backtick or a bracket; "/codex/1" and "/codex-wt" are paths
  const typed = new RegExp(`(^|[\\s\`(*])/(trickster:)?(${hidden.join("|")})(?![\\w/-]|\\.\\w)`);
  const named = /module-review(?!er)|windows-shell|\bskill `skills`|skills\/skills\b/;
  const files = [...["skills", "agents", "rules", "scripts", "hooks"].flatMap(walk).filter((file) => /\.(md|js|mjs|json)$/.test(file)), "README.md"];
  const found = files.flatMap((file) => read(file).split("\n").flatMap((line, at) => {
    const comment = /\.m?js$/.test(file) && /^\s*(\/\/|\/\*|\*)/.test(line);
    const code = comment || line.includes("/.test("); // a comment, or a regular expression
    return (!code && typed.test(line)) || named.test(line) ? [`${file}:${at + 1}: ${line.trim().slice(0, 100)}`] : [];
  }));
  assert.deepEqual(found, []);
});

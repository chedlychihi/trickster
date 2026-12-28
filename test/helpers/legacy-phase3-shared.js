// Phase 3a (docs/specs/trickster.md, Order 3): the story list and its CLI (states, store, text, print, links, merge,
// parts, pictures, stage log, waits, tasks, brief, kinds, release), the facts log and its stage rules, the story rules,
// the story-state hook and the work tag. Pure rules are tested on lists; the store and the CLI on a throwaway git
// project in a folder with spaces and non-ASCII letters (the state lives in the main checkout, read from a worktree).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, project } = require("./project");

const lib = (name) => require(path.join(ROOT, "scripts", "story", `${name}.js`)); // inside each test: one missing module fails its tests only
const CLI = path.join(ROOT, "bin", "trickster.js");
const story = (cwd, args, env = {}) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd, encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } });
const NOW = Date.parse("2026-11-24T10:00:00.000Z");
const at = (minutes) => NOW + minutes * 60000;

/** A list with the stories added in order ({ title, ...fields } each) */
function listOf(...stories) {
  const { emptyList, addStory } = lib("stories");
  let list = emptyList();
  for (const fields of stories) {
    const done = addStory(list, fields, { by: "claude", now: NOW });
    assert.ok(done.list, done.error);
    list = done.list;
  }
  return list;
}
const byId = (list, id) => list.items.find((item) => item.id === id);
const ok = (result) => { assert.ok(result.list, result.error); return result.list; };

// ---------- stages, states, kinds, text

// ---------- the clone prefix (spec Flow 5)

// ---------- the story list

// ---------- links, waits, parts, tasks, brief, merge, release, pictures, the work tag

// ---------- the story rules (every writer)

// ---------- facts (the facts log and its stage rules)

// ---------- the store and the CLI

// ---------- the story-state hook

// ---------- phase 3b: rounds and decisions, estimates, the story check, hand-offs, the retro

const DAY = 86400000;

// ---------- review fixes (phase 3 review, 24-11)

const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
/** GitHub faked with these PRs: the env a CLI run or a tick takes */
function fakeGh(dir, prs) {
  const file = path.join(dir, "prs.json");
  fs.writeFileSync(file, JSON.stringify(prs));
  return { ...process.env, TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: file };
}
const mergedPr = (number, title, branch) => ({ number, state: "MERGED", title, headRefName: branch, baseRefName: "main", mergedAt: new Date().toISOString(), mergeCommit: { oid: "e".repeat(40) } });

// Unique closure times make the page boundaries independent of the fixture's input order.
const backlogPrs = (count) => Array.from({ length: count }, (_, i) => {
  const closedAt = new Date(NOW - (count - i) * 60000).toISOString();
  return { ...mergedPr(i + 1, "a-1: Backlog", "feature/a-1-backlog"), mergedAt: closedAt, closedAt };
});
const ghCalls = (env) => fs.readFileSync(`${env.FAKE_GH_FILE}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line)).filter((args) => args[args.indexOf("--state") + 1] === "closed"); // the closed-PR walk only: the tick's view read (--state all, #438) is no page of it
const watcherPrs = (store) => lib("facts").readFacts(store.factsFile).facts.filter((fact) => fact.by === "watcher").map((fact) => fact.data.pr).sort((a, b) => a - b);

// ---------- the tiny route (#300, docs/features/reviews-and-building.md, replacing the light path of #76; Touches facts.js:53)


module.exports = { test, assert, fs, path, spawn, spawnSync, ROOT, project, lib, CLI, story, NOW, at, listOf, byId, ok, DAY, FAKE_GH, fakeGh, mergedPr, backlogPrs, ghCalls, watcherPrs };

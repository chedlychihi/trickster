// Docs hygiene findings, no baseline (spec switch-part-e, value 2): dead-path, agent-prompt, no-header.
// `hygiene(root, sources)` -> [{ file, text }]. Tests: test/unit/audit-smells.test.js.
const fs = require("node:fs");
const path = require("node:path");

const rel = (root, full) => path.relative(root, full).replace(/\\/g, "/");

function markdownIn(root, skipSpecs) {
  const found = [];
  for (const name of ["README.md", "CLAUDE.md", "AGENTS.md"]) if (fs.existsSync(path.join(root, name))) found.push(name);
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".md")) found.push(rel(root, full));
    }
  };
  if (fs.existsSync(path.join(root, "docs"))) walk(path.join(root, "docs"));
  return found.filter((file) => !(skipSpecs && file.startsWith("docs/specs/")));
}

function topFolders(root) {
  return new Set(fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules").map((e) => e.name));
}

const notPath = /[<*{$]|:\/\//;

function deadPaths(root) {
  const tops = topFolders(root);
  const findings = [];
  for (const file of markdownIn(root, true)) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    const seen = new Set();
    const report = (what) => { if (!seen.has(what)) { seen.add(what); findings.push({ file, text: `${file}: dead-path \`${what}\` names no file: fix or remove the reference` }); } };
    for (const m of text.matchAll(/`([^`\s]+)`/g)) {
      if (notPath.test(m[1])) continue;
      const target = m[1].replace(/:\d+(?:-\d+)?$/, "");
      if (!target.includes("/") || !/\.\w+$/.test(target) || !tops.has(target.split("/")[0])) continue;
      if (!fs.existsSync(path.join(root, target))) report(m[1]);
    }
    for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1].split("#")[0];
      if (!target || notPath.test(target) || /^(?:mailto:|\/)/.test(target)) continue;
      if (!fs.existsSync(path.join(root, path.dirname(file), target))) report(m[1]);
    }
  }
  return findings;
}

function agentPrompts(root) {
  const findings = [];
  const body = (line) => line.replace(/^\s*(?:>\s*)*(?:(?:[-*+]|\d+\.)\s+)?(?:\*\*)?/, "");
  const docs = markdownIn(root, false).filter((file) => file.startsWith("docs/"));
  for (const file of docs) {
    const lines = fs.readFileSync(path.join(root, file), "utf8").split(/\r?\n/);
    let run = 0;
    lines.forEach((line, i) => {
      const start = body(line);
      if (/^(?:You are |Your job|Your task)/.test(start)) findings.push({ file, text: `${file}:${i + 1}: agent-prompt: a line written to an agent ("${start.slice(0, 30)}"): docs describe, agents/ and skills/ instruct` });
      run = /^Do not\b/.test(start) ? run + 1 : 0;
      if (run === 2) findings.push({ file, text: `${file}:${i}: agent-prompt: consecutive "Do not" lines read as a prompt: docs describe, agents/ and skills/ instruct` });
    });
  }
  return findings;
}

function noHeaders(sources) {
  return sources.filter(({ text }) => !/^(?:#![^\n]*\n)?(?:\/\/|\/\*)/.test(text.replace(/^﻿/, "")))
    .map(({ file }) => ({ file, text: `${file}: no-header: start the script with a // comment saying what it does (the toolbox header)` }));
}

function hygiene(root, sources) {
  return [...deadPaths(root), ...agentPrompts(root), ...noHeaders(sources)];
}

module.exports = { hygiene, deadPaths, agentPrompts, noHeaders };

// Format 8, Fix 1: a part story keeps the live id; merged and planned parts become ordinary child stories.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

/** A branch name safe as one git argument: no leading "-", and one git check-ref-format accepts */
function validBranch(name) {
  if (typeof name !== "string" || !name || name.startsWith("-")) return false;
  return spawnSync("git", ["check-ref-format", "--branch", name], { encoding: "utf8", windowsHide: true, timeout: 5000 }).status === 0;
}

function migrateParts(raw, ctx) {
  const created = [];
  let next = Math.max(raw.next || 1, ...raw.items.map((item) => item.id + 1));
  const viewFile = path.join(ctx.dir, "view.json");
  let view;
  try { view = JSON.parse(fs.readFileSync(viewFile, "utf8")); } catch { view = {}; /* unreadable view: a non-merged linked PR stays live */ }
  const root = require("../lib/main-checkout").mainCheckout(ctx.dir) || path.dirname(ctx.dir);
  let base;
  try { base = JSON.parse(fs.readFileSync(path.join(root, "trickster.config.json"), "utf8"))?.branches?.base || "main"; } catch { base = "main"; /* default base */ }
  if (!view.prs) {
    try {
      const prs = require("../lib/gh").ghJson(["pr", "list", "--state", "all", "--limit", "1000", "--json", "number,state,headRefName,mergedAt"], { cwd: root }) || [];
      view.prs = Object.fromEntries(prs.map((pr) => [pr.number, { state: pr.state, branch: pr.headRefName, mergedAt: pr.mergedAt }]));
    } catch { view.prs = null; /* offline: keep an unknown linked PR with its owner */ }
  }
  const reparent = new Map();
  const make = (source, fields) => {
    const item = { id: next++, title: source.title, kind: source.kind, level: "story", stage: "todo", needs: null, agent: null,
      steps: [], nextStep: 1, doneWhen: [], details: "", log: [], link: null, by: "migration", addedAt: ctx.at, updatedAt: ctx.at, touchedAt: ctx.at, ...fields };
    created.push(item);
    ctx.added(item);
    return item;
  };
  const items = raw.items.map((original) => {
    if (!("parts" in original) && !("mergedPrs" in original) && !original.link?.part) return original;
    const { parts, mergedPrs = [], link, ...item } = original;
    const merged = [...new Set(mergedPrs.map(Number))];
    const pr = link?.pr;
    const state = view.prs?.[pr]?.state;
    if (state === "MERGED" && !merged.includes(pr)) merged.push(pr);
    const ahead = validBranch(link?.branch) && validBranch(base) && spawnSync("git", ["rev-list", "--count", `${base}..${link.branch}`], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 5000 }).stdout;
    const live = Boolean(pr && !merged.includes(pr) && !["MERGED", "CLOSED"].includes(state)) || Boolean(!pr && (view.branches?.[link?.branch]?.ahead > 0 || Number(ahead) > 0));
    let mainId = item.parent;
    if (!mainId && live) {
      const fields = Object.fromEntries(["title", "details", "doneWhen", "tag", "size", "milestone"].filter((key) => original[key] !== undefined).map((key) => [key, original[key]]));
      mainId = make(original, { ...fields, level: "main", mainState: "active", order: item.order }).id;
    } else if (!mainId) {
      item.level = "main";
      item.mainState = "active";
      mainId = item.id;
    }
    if (item.id !== mainId) { item.level = "story"; item.parent = mainId; item.doneWhen = []; }
    if (original.parent) reparent.set(original.id, original.parent);
    item.link = live ? Object.fromEntries(Object.entries(link || {}).filter(([key]) => key !== "part")) : null;
    if (!live) { item.stage = item.level === "main" ? "todo" : merged.includes(pr) ? "done" : "todo"; }
    if (item.level === "main") { delete item.resolution; item.doneAt = null; }
    let order = item.order || item.id;
    merged.forEach((number, at) => make(original, { title: `${item.title} (part ${at + 1})`, parent: mainId, link: { pr: number },
      stage: "done", doneAt: ctx.at, resolution: { kind: "done", pr: number, by: "migration", at: ctx.at }, order: order += 0.001 }));
    const future = Math.max(0, (Number(parts) || 0) - merged.length - Number(live));
    for (let at = 0; at < future; at++) make(original, { title: `${item.title} (part ${merged.length + Number(live) + at + 1})`, parent: mainId, order: order += 0.001 });
    ctx.fact(item.id, { main: mainId, live });
    ctx.printed.push(`#${item.id}: parts became children of main #${mainId}${live ? "; live link kept" : ""}`);
    return item;
  });
  const all = [...items, ...created].map((item) => reparent.has(item.parent) ? { ...item, parent: reparent.get(item.parent) } : item);
  const mains = all.filter((item) => item.level === "main" && item.stage !== "done").length;
  if (mains > 7) ctx.printed.push(`${mains} mains: over the cap 7, no new main until one is merged or retired`);
  return { ...raw, next, items: all };
}

module.exports = { migrateParts, validBranch };

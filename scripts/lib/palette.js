// Palette check (#1278, colour-system spec values 3-5): read one table, measure its pairs, write nothing.
const fs = require("node:fs");
const { colour, styleValues } = require("./palette-css");

// All roles, pairs, thresholds and consequences live here. The distance is our own threshold, no standard.
const PAIRS = [
  { roles: ["text", "muted text"], on: ["page", "surface", "raised"], metric: "contrast", minimum: 4.5, action: "break" },
  { roles: ["good", "warning", "bad"], on: ["page", "surface"], metric: "contrast", minimum: 4.5, action: "break" },
  { roles: ["text on accent"], on: ["accent", "accent hover"], metric: "contrast", minimum: 4.5, action: "break" },
  { roles: ["focus"], on: ["page", "surface"], metric: "contrast", minimum: 3, action: "break" },
  { roles: ["accent", "control line"], on: ["page", "surface"], metric: "contrast", minimum: 3, action: "note" },
  { roles: ["good", "warning", "bad"], metric: "distance", minimum: 0.03, action: "note" },
  { roles: ["line"], on: [], metric: "contrast" }, // decorative lines have no required pair
];
const ROLES = new Set(PAIRS.flatMap((row) => [...row.roles, ...(row.on || [])]));

// Machado 2009, severity 1.0, applied to linear sRGB and clipped before OKLab.
const VISION = [
  ["normal", null],
  ["red-blind", [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]]],
  ["green-blind", [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]]],
  ["blue-blind", [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]],
];
const LMS = [[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]];
const LAB = [[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]];
const multiply = (matrix, vector) => matrix.map((row) => row.reduce((sum, value, i) => sum + value * vector[i], 0));
const oklab = (rgb) => multiply(LAB, multiply(LMS, rgb).map(Math.cbrt));
const luminance = (rgb) => multiply([[0.2126, 0.7152, 0.0722]], rgb)[0];
function contrast(one, other) {
  const a = luminance(one), b = luminance(other);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
function distance(one, other) {
  return VISION.map(([sight, matrix]) => {
    const simulate = (rgb) => oklab(matrix ? multiply(matrix, rgb).map((value) => Math.max(0, Math.min(1, value))) : rgb);
    const a = simulate(one), b = simulate(other);
    return { sight, value: Math.hypot(...a.map((value, i) => value - b[i])) };
  }).reduce((smallest, measured) => measured.value < smallest.value ? measured : smallest);
}
// The comparison always uses the full value; the printed ratio never rounds up either.
const floor = (value, digits = 2) => String(Math.floor(value * 10 ** digits) / 10 ** digits);
const unquote = (text) => text.trim().replace(/^`([^`]+)`$/, "$1");
const cells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(unquote);

function table(markdown, file) {
  const lines = markdown.replace(/^\uFEFF/, "").split(/\r?\n/);
  let fence = null;
  for (let i = 0; i < lines.length - 1; i += 1) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(lines[i])?.[1];
    if (mark) {
      if (!fence) fence = mark;
      else if (mark[0] === fence[0] && mark.length >= fence.length) fence = null;
      continue;
    }
    if (fence || !lines[i].includes("|")) continue;
    const header = cells(lines[i]).map((cell) => cell.toLowerCase());
    if (header[0] !== "role" || header.length < 2 || header.length > 3) continue;
    const columns = header.slice(1);
    if (columns.some((name) => !["light", "dark"].includes(name)) || new Set(columns).size !== columns.length) continue;
    const separator = cells(lines[i + 1]);
    if (separator.length !== header.length || !separator.every((cell) => /^:?-{3,}:?$/.test(cell))) continue;
    const rows = new Map();
    for (let j = i + 2; j < lines.length && lines[j].includes("|") && lines[j].trim(); j += 1) {
      const row = cells(lines[j]), role = row[0].toLowerCase().replace(/\s+/g, " ");
      if (row.length !== header.length) throw new Error(`cannot read palette row ${role} in ${file}`);
      if (!ROLES.has(role)) throw new Error(`unknown palette role ${role} in ${file}`);
      if (rows.has(role)) throw new Error(`duplicate palette role ${role} in ${file}`);
      rows.set(role, row.slice(1).map((cell) => {
        const kept = /\s+kept$/i.test(cell);
        return { value: unquote(cell.replace(/\s+kept$/i, "")), kept };
      }));
    }
    if (!rows.size) throw new Error(`no palette roles in ${file}`);
    return { columns, rows };
  }
  throw new Error(`no palette table in ${file}`);
}

function measure(palette, resolve) {
  const output = [], counts = { breaks: 0, notes: 0, missing: 0 };
  for (const [index, column] of palette.columns.entries()) {
    const values = new Map([...palette.rows].map(([role, cells]) => {
      const cell = cells[index], expanded = cell.value ? resolve(cell.value, column) : "";
      return [role, { ...cell, expanded, rgb: colour(expanded) }];
    }));
    for (const row of PAIRS) {
      const pairs = row.on ? row.roles.flatMap((one) => row.on.map((other) => [one, other]))
        : row.roles.flatMap((one, at) => row.roles.slice(at + 1).map((other) => [one, other]));
      for (const [one, other] of pairs) {
        const label = `${column}: ${one} ${row.metric === "distance" ? "against" : "on"} ${other}`;
        const a = values.get(one), b = values.get(other);
        if (!a?.rgb || !b?.rgb) {
          const why = [one, other].filter((role) => !values.get(role)?.rgb).map((role) => {
            const cell = values.get(role);
            return cell?.value ? `${role} ${cell.value} (${cell.expanded})` : `missing ${role}`;
          });
          output.push(`not measured: ${label}: ${why.join("; ")}`);
          counts.missing += 1;
          continue;
        }
        const measured = row.metric === "distance" ? distance(a.rgb, b.rgb) : { value: contrast(a.rgb, b.rgb) };
        if (measured.value >= row.minimum) continue;
        if (row.metric === "contrast" && (a.kept || b.kept)) {
          const kept = a.kept ? a : b, role = a.kept ? one : other;
          output.push(`note: ${column}: kept: ${role} ${kept.value} ${a.kept ? "on" : "under"} ${a.kept ? other : one} is ${floor(measured.value, 1)}: use it for areas, not for words or thin lines`);
          counts.notes += 1;
        } else if (row.metric === "distance") {
          output.push(`note: ${label} is ${floor(measured.value, 3)} apart (${measured.sight}), needs ${row.minimum}: our own threshold, no standard; use a word or an icon too`);
          counts.notes += 1;
        } else {
          output.push(`${row.action}: ${label} is ${floor(measured.value)}, needs ${row.minimum}${row.action === "note" ? ": needs a word or an icon in it" : ""}`);
          counts[row.action === "break" ? "breaks" : "notes"] += 1;
        }
      }
    }
  }
  output.push(`breaks: ${counts.breaks}, notes ${counts.notes}, not measured ${counts.missing}`);
  return { output, code: counts.breaks ? 1 : 0 };
}

const USE = "usage: trickster palette check <file.md> [--css <file>]";
function main([command, ...args]) {
  try {
    if (command !== "check") throw new Error(USE);
    let file, css;
    for (let i = 0; i < args.length; i += 1) {
      if (args[i] === "--css" && css === undefined && args[i + 1] && !args[i + 1].startsWith("-")) css = args[++i];
      else if (!args[i].startsWith("-") && file === undefined) file = args[i];
      else throw new Error(USE);
    }
    if (!file) throw new Error(USE);
    const palette = table(fs.readFileSync(file, "utf8"), file);
    const resolve = styleValues(css === undefined ? "" : fs.readFileSync(css, "utf8"), palette.columns);
    const result = measure(palette, resolve);
    process.stdout.write(`${result.output.join("\n")}\n`);
    return result.code;
  } catch (error) {
    process.stderr.write(`trickster palette check: ${String(error.message).replace(/\s+/g, " ")}\n`);
    return 2;
  }
}

module.exports = { main };

// The small CSS reader for palette check (#1278). Colours are returned as linear sRGB;
// unsupported or partly transparent values return null, missing names and cycles throw.
const clamp = (value) => Math.max(0, Math.min(1, value));
const linear = (value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const fromSrgb = (rgb) => rgb.map((value) => linear(clamp(value)));

function number(text, scale = 1) {
  const found = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(%)?$/i.exec(text);
  if (!found) return NaN;
  return Number(found[1]) * (found[2] ? scale / 100 : 1);
}

function hue(text) {
  const found = /^(.*?)(deg|grad|rad|turn)?$/i.exec(text);
  const value = number(found[1]);
  if (found[1].endsWith("%")) return NaN;
  return value * ({ deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 }[found[2]?.toLowerCase()] || 1);
}

function components(body) {
  const parts = body.split("/");
  if (parts.length > 2) return null;
  const values = parts[0].trim().split(parts[0].includes(",") ? /\s*,\s*/ : /\s+/);
  let alpha = parts.length === 2 ? parts[1].trim() : "1";
  if (values.length === 4 && parts.length === 1) alpha = values.pop();
  return values.length === 3 && clamp(number(alpha)) === 1 ? values : null;
}

function colour(value) {
  const text = value.trim().toLowerCase();
  if (/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/.test(text)) {
    let hex = text.slice(1);
    if (hex.length <= 4) hex = [...hex].map((digit) => digit + digit).join("");
    if (hex.length === 8 && hex.slice(6) !== "ff") return null;
    return fromSrgb([0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255));
  }
  const call = /^(rgb|rgba|hsl|hsla|oklch)\((.*)\)$/s.exec(text);
  if (!call) return null;
  const values = components(call[2]);
  if (!values) return null;
  let rgb;
  if (call[1].startsWith("rgb")) rgb = fromSrgb(values.map((part) => number(part, 255) / 255));
  else if (call[1].startsWith("hsl")) {
    if (!values[1].endsWith("%") || !values[2].endsWith("%")) return null;
    const h = ((hue(values[0]) % 360) + 360) % 360 / 30;
    const s = clamp(number(values[1])), l = clamp(number(values[2]));
    const a = s * Math.min(l, 1 - l);
    rgb = fromSrgb([0, 8, 4].map((offset) => {
      const k = (offset + h) % 12;
      return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    }));
  } else {
    const l = clamp(number(values[0])), c = Math.max(0, number(values[1], 0.4)), h = hue(values[2]) * Math.PI / 180;
    const a = c * Math.cos(h), b = c * Math.sin(h);
    const light = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const short = (l - 0.0894841775 * a - 1.2914855480 * b) ** 3;
    rgb = [
      4.0767416621 * light - 3.3077115913 * medium + 0.2309699292 * short,
      -1.2684380046 * light + 2.6097574011 * medium - 0.3413193965 * short,
      -0.0041960863 * light - 0.7034186147 * medium + 1.7076147010 * short,
    ].map(clamp);
  }
  return rgb.every(Number.isFinite) ? rgb : null;
}

// a theme class (.dark, .theme-dark) or attribute (data-theme="dark"), never a word inside another name
const THEME = /\.(?:(?:theme|mode)-{1,2})?(light|dark)(?:-(?:theme|mode))?(?![\w-])|\[[\w-]*(?:theme|mode|scheme)[\w-]*\s*[~|^]?=\s*["']?(light|dark)\b|prefers-color-scheme\s*:\s*(light|dark)/gi;

/** the scopes a rule header's declarations go to */
function scopesOf(header, parent) {
  if (header.startsWith("@") && !/^@media\b/i.test(header)) return parent;
  const selector = header.replace(/:not\((?:[^()]|\([^()]*\))*\)/gi, "");
  const themes = [...selector.matchAll(THEME)].map((match) => (match[1] || match[2] || match[3]).toLowerCase());
  if (!themes.length) return parent;
  const plain = selector.split(",").some((one) => one.trim() === ":root");
  return [...new Set(plain ? [...themes, ...parent] : themes)];
}

/** Custom properties in plain rules and in light/dark selectors or media queries, including nested rules. */
function declarations(css) {
  const maps = { plain: new Map(), light: new Map(), dark: new Map() };
  const scopes = [["plain"]];
  let part = "", quote = "", depth = 0;
  const store = () => {
    const found = /^(--[\w-]+)\s*:\s*([\s\S]*)$/.exec(part.trim());
    if (found) for (const scope of scopes.at(-1)) maps[scope].set(found[1], found[2].replace(/\s*!important\s*$/i, "").trim());
    part = "";
  };
  for (let i = 0; i < css.length; i += 1) {
    const char = css[i];
    if (quote) {
      part += char;
      if (char === "\\") part += css[++i] || "";
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      if (end < 0) throw new Error("unclosed CSS comment");
      i = end + 1;
      part += " ";
      continue;
    }
    if (char === '"' || char === "'") { quote = char; part += char; continue; }
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (depth < 0) throw new Error("unbalanced CSS parentheses");
    if (depth === 0 && char === "{") {
      scopes.push(scopesOf(part.trim(), scopes.at(-1)));
      part = "";
    } else if (depth === 0 && char === "}") {
      store();
      if (scopes.length === 1) throw new Error("unbalanced CSS braces");
      scopes.pop();
    } else if (depth === 0 && char === ";") store();
    else part += char;
  }
  if (quote || depth || scopes.length !== 1) throw new Error("unclosed CSS rule or value");
  return maps;
}

/** One column uses only plain rules; two inherit plain values, then the matching theme. */
function styleValues(css, columns) {
  const maps = declarations(css);
  const lookup = (name, column) => columns.length > 1 && maps[column].has(name) ? maps[column].get(name) : maps.plain.get(name);
  function read(name, column, seen, fallback) {
    if (!/^--[\w-]+$/.test(name)) throw new Error(`invalid CSS name ${name}`);
    if (seen.has(name)) throw new Error(`CSS name cycle at ${name}`);
    const value = lookup(name, column);
    if (value === undefined) {
      if (fallback !== undefined) return expand(fallback, column, seen);
      throw new Error(`cannot read CSS name ${name} (${column})`);
    }
    return expand(value, column, new Set([...seen, name]));
  }
  function expand(value, column, seen) {
    let out = "", at = 0;
    const calls = /\bvar\(/gi;
    let found;
    while ((found = calls.exec(value))) {
      out += value.slice(at, found.index);
      let end = calls.lastIndex, depth = 1;
      for (; end < value.length && depth; end += 1) {
        if (value[end] === "(") depth += 1;
        if (value[end] === ")") depth -= 1;
      }
      if (depth) throw new Error(`unclosed ${value.slice(found.index)}`);
      const body = value.slice(calls.lastIndex, end - 1), comma = body.indexOf(",");
      const name = (comma < 0 ? body : body.slice(0, comma)).trim();
      out += read(name, column, seen, comma < 0 ? undefined : body.slice(comma + 1).trim());
      at = end;
      calls.lastIndex = end;
    }
    return out + value.slice(at);
  }
  return (value, column) => /^--[\w-]+$/.test(value) ? read(value, column, new Set()) : expand(value, column, new Set());
}

module.exports = { colour, styleValues };

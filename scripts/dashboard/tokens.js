// The dark palette, the one source: rootCss() is the page's :root (shell.js inlines it). The config check and theme output share the same allowlist.
const { STAGE_MARKS } = require("./stages");

const TOKENS = Object.freeze({
  bg: "#0f1011", panel: "#151617", card: "#1b1c1e", "card-h": "#222326", line: "#26272a", line2: "#2e3034",
  text: "#e6e6e8", muted: "#8a8f98", faint: "#5c616b",
  accent: "#7b8cff", you: "#f2994a", green: "#4cb782", red: "#eb5757", amber: "#f2c94c", blue: "#5e9bf5", violet: "#a78bfa",
  "green-soft": "#13261c", "green-line": "#1f4a30", "green-ink": "#a7e3c4",
  "yellow-soft": "#2a2412", "yellow-line": "#5b4b19", "yellow-ink": "#f5dc8f",
  "red-soft": "#33191a", "red-line": "#5e2629", "red-ink": "#f6b4b4",
  "accent-soft": "#1e2236", "accent-line": "#3a4270", "accent-ink": "#d6dbff", "shadow-pop": "0 12px 32px rgba(0,0,0,.5)", "shadow-modal": "0 18px 48px rgba(0,0,0,.55)", "r-modal": "16px",
  "you-soft": "#1e1712", "you-line": "#4a3522", "you-pill": "#3a2a1a",
  "kind-feature": "var(--accent)", "kind-fix": "var(--muted)", "kind-docs": "#2fb5a5", "kind-other": "var(--muted)", colhead: "#b4bac4",
  mono: '"JetBrains Mono", ui-monospace, "Cascadia Mono", Consolas, monospace',
  main: "#111213", "r-frame": "12px", "side-w": "212px", "head-h": "56px", "strip-h": "46px", "rail-w": "46px", "t-fast": ".12s", "t-open": ".16s", // the new dashboard's frame (docs/specs/pictures/new-dashboard.html)
  s1: "4px", s2: "8px", s3: "12px", s4: "16px", s5: "24px", s6: "32px", radius: "10px",
  // font sizes and radii of the accepted #342 look (docs/specs/dashboard-components.md, Spec values); a new one adds a token
  ...Object.fromEntries([8, 10, 10.5, 11, 11.5, 12, 12.5, 13, 14, 14.5, 15, 16, 18].map((px, i) => [`fs-${i + 1}`, `${px}px`])),
  ...Object.fromEntries([2, 3, 4, 5, 6, 7, 8].map((px, i) => [`r-${i + 1}`, `${px}px`])), "r-pill": "999px",
  ...Object.fromEntries(Object.entries(STAGE_MARKS).flatMap(([id, { colour, soft, ink }]) =>
    [[`stage-${id}`, colour], [`stage-${id}-soft`, soft], [`stage-${id}-ink`, ink]])),
  // text of 4.5 contrast or more (#405, test/unit/dashboard-new-look.test.js): the marks' #7d828b gives 4.22 on their surface
  "stage-hold-ink": "#8a8f98", "stage-done-ink": "#8a8f98",
});

const isThemeToken = (name) => typeof name === "string" && Object.hasOwn(TOKENS, name);
const isThemeValue = (value) => typeof value === "string" && value.trim().length > 0 && value.length <= 200
  && !/[^A-Za-z0-9#%.,()"' -]/.test(value);

/** Safe declarations only; an empty or absent theme adds no style element to the page. */
function themeCss(theme) {
  if (!theme || typeof theme !== "object" || Array.isArray(theme)) return "";
  const entries = Object.entries(theme).filter(([name, value]) => isThemeToken(name) && isThemeValue(value));
  return entries.length ? `:root{${entries.map(([name, value]) => `--${name}:${value}`).join(";")}}` : "";
}

/** The page's one palette: every token in :root (dark only), then the project theme's overrides */
const rootCss = (theme) => `:root{color-scheme:dark;${Object.entries(TOKENS).map(([name, value]) => `--${name}:${value}`).join(";")}}${themeCss(theme)}`;

module.exports = { TOKENS, isThemeToken, isThemeValue, themeCss, rootCss };

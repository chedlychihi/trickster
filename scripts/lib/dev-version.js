// The dev channel's versions ("Dev channel"): `<next>-dev.<N>`, `<next>` the patch after the
// latest release, N one past the highest v<next>-dev.* tag; semver order (0.1.3-dev.2 < 0.1.3-dev.10 < 0.1.3).
// Tests: test/ship/setup-install-part3.test.js.
const TAG = /^v?(\d+)\.(\d+)\.(\d+)(?:-dev\.(\d+))?$/;

/** [major, minor, patch, dev N or Infinity for a release], or null for a name that is no release or dev version */
function parse(name) {
  const found = TAG.exec(String(name).trim());
  return found ? [found[1], found[2], found[3], found[4] ?? Infinity].map(Number) : null;
}

/** <0, 0 or >0 as `a` sorts before, with or after `b` (both versions, a leading v allowed) */
function compareVersions(a, b) {
  const [left, right] = [parse(a), parse(b)];
  if (!left || !right) throw new Error(`not a release or dev version: ${left ? b : a}`);
  const at = left.findIndex((part, index) => part !== right[index]);
  return at < 0 ? 0 : left[at] < right[at] ? -1 : 1;
}

const versions = (tags) => tags.map((tag) => String(tag).replace(/^v/, "")).filter((one) => parse(one));
const isRelease = (version) => parse(version)?.[3] === Infinity;

/** The next dev version of the tags (`v0.1.2`, `v0.1.3-dev.1`, …): the patch after the latest release, N one past its highest */
function nextDevVersion(tags) {
  const all = versions(tags);
  const [major, minor, patch] = parse(all.filter(isRelease).sort(compareVersions).at(-1) || "0.0.0");
  const next = `${major}.${minor}.${patch + 1}`;
  const taken = all.filter((one) => one.startsWith(`${next}-dev.`)).map((one) => parse(one)[3]);
  return `${next}-dev.${Math.max(0, ...taken) + 1}`;
}

/** The version a project on `pin` moves to: the newest tag past it (a `release` channel sees releases only), or null */
function newestFor(channel, pin, tags) {
  const newest = versions(tags).filter((one) => channel === "dev" || isRelease(one)).sort(compareVersions).at(-1);
  return newest && compareVersions(newest, pin) > 0 ? newest : null;
}

const majorOf = (version) => parse(version)?.[0];

/** The newest version of a higher major than `version`'s (stable looks at releases only), or null */
function higherMajor(channel, version, tags) {
  return versions(tags).filter((one) => (channel === "dev" || isRelease(one)) && majorOf(one) > majorOf(version)).sort(compareVersions).at(-1) ?? null;
}

/** The update policy (docs/specs/update-no-chore-pr.md, value 1; never-stuck.md, value 7): { auto, ask } for a clone on
 * `current`. ask is the newest version of a higher major; auto the newest of the same major above current (stable:
 * releases; dev: dev tags). A dev tag is never offered to stable. */
function pickUpdate(channel, current, tags) {
  const newer = versions(tags).filter((one) => compareVersions(one, current) > 0 && majorOf(one) === majorOf(current)).sort(compareVersions);
  const higher = higherMajor(channel, current, tags);
  return { auto: newer.filter((one) => isRelease(one) === (channel !== "dev")).at(-1) ?? null, ask: higher ? { version: higher, why: "major" } : null };
}

module.exports = { majorOf, higherMajor, compareVersions, nextDevVersion, newestFor, isRelease, pickUpdate };

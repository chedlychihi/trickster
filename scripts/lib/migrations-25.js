// Format 25 (#1255, docs/specs/old-settings-out.md): work-profile settings that nothing reads any more leave the
// project's file and this computer's own settings. A second run changes nothing.
const GONE = ["triage", "planOrder", "prepareMinutes", "planSize", "weeklyCap"];
const CLONE_KEY = new RegExp(`^work\\.profiles\\.[^.]+\\.(${GONE.join("|")})$`);

const held = (raw) => Object.entries(raw?.work?.profiles || {})
  .flatMap(([profile, one]) => GONE.filter((name) => Object.hasOwn(one || {}, name)).map((name) => ({ profile, name })));

const STEP = {
  to: 25,
  report: true, // the state line is what `state` returns
  notice: (raw) => {
    const keys = held(raw).map(({ profile, name }) => `work.profiles.${profile}.${name}`);
    return keys.length ? `removed settings that nothing reads: ${keys.join(", ")}` : null;
  },
  config: (raw) => {
    if (!held(raw).length) return raw;
    const next = structuredClone(raw);
    for (const { profile, name } of held(raw)) delete next.work.profiles[profile][name];
    return next;
  },
  state: (dir) => {
    const Store = require("./main-checkout").cloneSettings;
    const old = (entries) => Object.keys(entries).filter((key) => CLONE_KEY.test(key));
    const state = Store.readState(dir);
    if (state.why) return `${state.why}: left as it is`;
    const keys = old(state.entries);
    if (!keys.length) return null;
    try { Store.update(dir, (entries) => { for (const key of old(entries)) delete entries[key]; }); }
    catch (error) { return `settings.json left as it is (${error.message}): old settings stay in it`; }
    return `removed from this computer's settings.json: ${keys.join(", ")}`;
  },
};

module.exports = { STEP };

// The Claude Code settings deny list (spec "Who can do what"): agents may not push to a guarded branch, skip the git
// hooks (--no-verify, -n) or change core.hooksPath, in Bash and PowerShell alike. The git hooks cannot see these (a
// skipped hook never runs), so these rules are what refuses them. Rules use Claude Code's matcher: `prefix:*` for a
// prefix, `*` anywhere else for any run of characters. Not covered (known gaps, spec Status): combined short flags
// (`git commit -anm x`), config through the environment (GIT_CONFIG_PARAMETERS, GIT_CONFIG_COUNT), git aliases, and
// git run by a script or another program. Tests: test/phase2-config.test.js.
const { branches } = require("./branches");

/** The deny rules for this config's guarded branches */
function denyRules(config) {
  const rules = [];
  for (const shell of ["Bash", "PowerShell"]) {
    for (const branch of branches(config).protected) {
      rules.push(`${shell}(git push origin ${branch})`, `${shell}(git push origin ${branch}:*)`, `${shell}(git push -u origin ${branch}:*)`,
        `${shell}(git push origin HEAD:${branch}:*)`, `${shell}(git push --force origin ${branch}:*)`, `${shell}(git push -f origin ${branch}:*)`);
    }
    rules.push(
      `${shell}(git commit --no-verify:*)`, `${shell}(git commit -n:*)`, `${shell}(git push --no-verify:*)`,
      `${shell}(git * --no-verify*)`, `${shell}(git commit * -n)`, `${shell}(git commit * -n *)`, // the flag anywhere after git
      `${shell}(git config core.hooksPath:*)`, `${shell}(git config * core.hooksPath*)`, `${shell}(git config * core.hookspath*)`, // --local, --global, --unset
      `${shell}(git -c core.hooksPath*)`, `${shell}(git -c core.hookspath*)`, `${shell}(git * -c core.hooksPath*)`, `${shell}(git * -c core.hookspath*)`,
    );
  }
  return rules;
}

/** settings.json with the rules added after its own deny rules, none twice; every other key kept */
function mergeDeny(settings, rules) {
  const deny = [...(settings.permissions?.deny || [])];
  for (const item of rules) if (!deny.includes(item)) deny.push(item);
  return { ...settings, permissions: { ...settings.permissions, deny } };
}

module.exports = { denyRules, mergeDeny };

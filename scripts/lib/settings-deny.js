// The Claude Code settings deny list (spec "Who can do what"): agents may not push to a guarded branch, skip the git
// hooks (--no-verify, -n) or change core.hooksPath, in Bash and PowerShell alike. Prefix rules guard even without a
// loaded pin; hook git-flags checks arguments, combined flags, environment config and approvals-file writes.
// Rules use Claude Code's matcher: `prefix:*` for a prefix, `*` elsewhere for any run of characters. Git aliases and
// git run by a script or another program remain outside the hook's checks. Tests: test/lib/phase2-config.test.js.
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
      `${shell}(git push *story/*)`, `${shell}(git push *Story/*)`,
      `${shell}(git commit --no-verify:*)`, `${shell}(git commit -n:*)`, `${shell}(git push --no-verify:*)`,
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

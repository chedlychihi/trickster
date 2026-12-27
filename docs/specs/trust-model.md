<!-- template: spec v3 -->
# Trust model: who may do what, and what proves it (story #694)

Feature: one trust model for the product. A spec says which part of it a design uses.
Goal: stop each feature from deciding again who may do what, and from being attacked from zero.
Who: whoever writes a spec, builds or reviews it; the owner, who decides the limits.
How to use it: a spec names the mechanisms it relies on. The security reviewer attacks against this model, not
open-ended. A new mechanism needs a change here first. No lint or agent text enforces these three rules yet.

Words: "today" means checked in the code, cited as `file:function`. "Planned" means not built.
Paths are under `scripts/`, except the plugin's `hooks/pinned.js`. The state folder is `.trickster/` in the main checkout. The trust folder is
`<git common dir>/trickster` (`lib/main-checkout.js:stateDir`, `trustDir`).

## Spec values

### Threat model

An agent is sloppy, not hostile (owner decision 18, `story-truth-part0.md`). It guesses, takes shortcuts and
types the wrong command. It does not set out to forge evidence.

- Plain forms are PREVENTED: the literal command, or a file tool writing a file by its normal path.
- The rest is DETECTED where a mechanism below covers it.
- What is neither is an ACCEPTED limit, and is written down here.
- Not defended: a hostile program running as the user, a stolen GitHub login, a person with the owner's keyboard.

No owner switch reaches protected branches, `--no-verify`, the secret scan, the pinned-copy check or tests first
(`lib/switches.js:NOT_SWITCHABLE`). Config still sets tests first: the base's `prGate.testsFirst` names the story
kinds, an empty list turns it off (`story/cards.js:needsTests`), and merge asks only for a linked story
(`ship/merge.js:ready`).

### Actors

| Actor | May | May not (today) |
|---|---|---|
| Owner | everything; answers prompts and questions | n/a |
| Main conversation | branch, ship, merge, repair records with `--force`, answer for the owner | what hooks refuse every caller |
| Subagent | its job on its branch; report | the list under "Subagent" |
| Codex | edit its own clone, sandboxed | commit, network, a protected branch |
| Hooks | refuse calls; write facts from what they saw | grant owner proof |
| CI | run checks on GitHub and report them | write the repository |
| Second clone | its own stories, approvals and gates | gate another clone's story |

**Owner.** The person. In their own terminal no hook and no prompt applies. Git hooks still do.

**Main conversation.** The session the owner talks to. It carries no `agent_id`, so most refusals skip it
(`hooks/fact-guard.js:main`). It meets the ask rules below. Nothing in the code stops it from recording `look-ok`
as the owner, forcing a fact or answering the owner's question: that is accepted. The owner's own typed "Look OK" is read by the `look-ok-chat` hook (a prompt hook, never agent text; #962) and is stale after a screen change or a new `story look-shown`. The owner's switch `autoLook` stands in for it only at the head the picture check approved against the agreed drawing (#1328): a `look-standing` fact, never a `look-ok`.

**Subagent.** A call with `agent_id`. Refused today:
- forced facts, `look-ok`, `story answer|undo|restore`, `story retro close`, setting a switch or a profile other than `strict`, writing
  the git config, the call log, `runs.jsonl` or `checks.json` from a shell (`hooks/fact-guard.js:refusal`);
- a write, move or removal in the state or trust folder outside `handoffs/`, `reports/`, `pictures/`, `tmp/` and the
  profile's `handoffDir`, by shell or file tool (`hooks/own-folders.js`);
- a shell call naming the trust folder or its proof files unless it only reads (`hooks/trust-guard.js:refusal`);
- `trickster setup` and GitHub ref writes through `gh` (`hooks/git-flags.js:check`); for every caller, setting a git
  include or alias, a detour past the hooks;
- for a researcher, any file but one reference note (`hooks/references-write.js:main`).
Not refused today: `trickster merge` (its gates and agent texts are the only stop), `trickster approve` (the ask
rule is the only stop), and a Write or Edit of another worktree.

**Codex.** Runs with a workspace-only sandbox, no approvals and no network (`codex/settings.js:codexArgs`), in its
own clone, never on a protected branch (`codex/jobs.js:run`). Claude Code's hooks and prompts do not apply to it.
`codex collect` runs the approved lanes and records `tests-written` and `built` (`codex/collect.js`). Those lanes
run the job's code outside the sandbox: accepted.

**Hooks.** Run from the pinned copy, whose hash is checked first (`hooks/pinned.js:verifyCopy`). A bad copy
refuses commit and push. So does a hook that times out (`hooks/pinned.js:main`) or a shell gate that crashes
(`hooks/shell-gates.js:runGates`). Other calls then pass: accepted. Git hooks fail closed
(`git-guard.js:main`): no commit, merge or push on a protected branch, whoever the caller is. Hooks write the
review verdicts (`hooks/agent-gates.js:verdictOf`); the one non-forced `approved` fact comes from
`hooks/review-settle.js:settle`.

**CI.** The generated workflow has `contents: read`. On the GitHub route a required check counts only as a
`pull_request` run of `trickster-ci` in the named repository (`ship/pr-checks.js:isRun`, `refusal`). Except on the
local-gate fallback: there any workflow's run counts, and the local gate runs (`ship/ci-merge.js:decideChecks`).

**Second clone.** State and trust folders are per clone, so approvals, switches and profiles do not travel. A gate
refuses another clone's story (`ship/story.js:linkedStory`). Shared truth is only what is on GitHub.

### Mechanism 1: owner proof is the Allow tap

An owner decision is proven by Claude Code's Allow prompt, set by an `ask` rule in the project's settings
(`install/plugin-settings.js:ASK`, `prepareSettings`).
- Today: `trickster approve`, `setup`, `profile`, `switch`. A file tool cannot write the three proof files
  (`approvals.json`, `profile.json`, `switches.json`): deny rules (`install/plugin-settings.js:DENY`) and
  `hooks/fact-guard.js:trustFile`, for every caller.
- No prompt for story ends (#1113, in place of #689 part 0b): `hooks/fact-guard.js` refuses a subagent's command that
  ends a story or writes a story file (`story-agent-guard.md`).
- Beside the prompt, `profile` and `switch` also refuse a caller the call log names as an agent (`story/call-log.js:
  callerAgent`, `lib/switches.js:change`). An agent may still choose `profile strict`, which only tightens
  (`lib/profile.js:change`). The log is a second net, not the proof; it can refuse the owner too.
- Limits: the code cannot see whether a tap happened. The rules match the typed command, not a script. They live
  in a settings file an agent can edit. `look-ok` and `story answer` have no prompt.

### Mechanism 2: evidence is GitHub's own record

What opens a merge should be read from GitHub, on a repository and base the branch cannot choose.
- Today: `trickster merge` reads the PR from `origin`'s repository (`ship/context.js:originRepo`, `requireRepo`),
  takes its config from the fetched `origin/<the PR's base>` (`ship/context.js:baseGate`) and merges only the
  head it judged (`ship/merge.js:mergePr`, `--match-head-commit`).
- GitHub route (`prGate.ci: "github"`): the required runs decide (`ship/ci-merge.js`). A PR editing the config or
  `.github/**` also runs the local gate, unless the owner switched it off (`ship/ci-merge.js:route`).
- Local route: the green is a commit status that trickster posts itself (`ship/status.js:post`). Any use of the
  user's `gh` login can post it: accepted.
- Still clone-local at merge: the `tests-written`, `look-ok`, security verdict and `approved` facts
  (`ship/merge.js:ready`, `securityAt`).
- Limit: only `merge --train` reads `approved` (`ship/train.js`). `merge <pr>` asks for no approval, and for the
  security verdict only when the profile's review is `risky`.
- Planned (#689 part 1): pin host, repository and base in the trust folder and pass them to every `gh` call.
  Today `origin` and the PR's base are trusted as found, and the watcher, the view and the review hook call `gh`
  with no `--repo` (`story/watcher.js`, `story/view.js:observe`, `hooks/agent-gates.js:liveHead`).

### Mechanism 3: detection is the write log and the outside-change line

- Today: each tool write of the story list logs its hash and the fact count (`story/copies-log.js:baseline`).
  `story check` and `story orchestrate` print one Needs-you line when the list differs, or the facts file got
  shorter (`story/copies-log.js:outsideLine`). It blocks and repairs nothing.
- Related traces: copies of the list (`story/copies.js:takeCopy`), `switch-set` and `profile-set` facts, and
  doctor's warning for a switch left off over 24 hours (`lib/switches.js:notes`).
- Not detected: a line ADDED to the facts file, and any change to `checks.json`, `runs.jsonl`, `approvals.json`,
  the profile or switch files, or the call log. The log itself is a writable file.

### The saved greens (#586)

The trust folder's `checks.json` holds the green lanes. Any script can write it.
- Prevented: a subagent's plain shell write, Write and Edit.
- Not prevented: a script, the main conversation.
- Detected: no.
- Effect: the local merge gate reuses a matching green instead of running the lane (`ship/merge-gate.js:runGate`,
  `ship/status.js:findGreens`), and a local-route approval reads it (`hooks/review-reads.js:greensOf`). A forged
  entry can pass untested code on that route. The normal GitHub-route merge reads no local green.
- Verdict: ACCEPTED. A deny rule like the one on `approvals.json` would close the file-tool form (open, #586).
- Also accepted there: ignored files and `.env` in the ship worktree are not part of the fingerprint.

### Other accepted limits

- A script file, `node -e`, a variable path, an alias, a copied CLI or an MCP tool gets past the word-matching
  guards (`hooks/trust-guard.js` header).
- A forged local fact (`tests-written`, `look-ok`, a verdict) is believed at merge.
- Lanes and tests are code from the branch. Approval covers the command, not what it runs.

## Touches

Docs only: this file and its changelog fragment. No code, test, lane or build item.

## Alternatives and non-goals

- Caller detection as the proof: lost (decision 17). It guesses from a log and refuses the owner at times.
- Sandboxing or signing against a hostile agent: lost (decision 18). The cost is far above the sloppy-agent risk.
- A model per feature, as before: lost. Each one was attacked from zero.
- Non-goals: no code change here; no new gate, setting or command.

## Design probe

Uncovered: MCP tools that write files or call GitHub, and teams with several owners: Not included.
General form: three mechanisms every spec reuses, instead of a trust design per feature.
Wins: reviewers stop open-ended attacks now; later gates only say which mechanism they use.
Cost: one file to read per risky spec; saves review rounds spent arguing the threat model again.
Changeability: change this file first; actors and limits are rows and bullets, so a new one is one line.

## Rollout

Nothing to migrate: no config, state or code changes. Reverting the commit undoes it.

## Contract

No command, key or output line changes. The one promise: a trust design that departs from this file changes it first.

## Test plan

None to run: no behaviour changes. `trickster doctor --audit` checks the shape, a review checks each "today" claim.

## Status

Written 08-12 (story #694), against the code of that day. Planned and not built: pinned repository and base,
ask rules for the story commands, the subagent write guard. Next: when one lands, move it to "today" here.

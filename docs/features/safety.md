# Safety switches and guards
Covers: scripts/hooks/git-flags*.js, scripts/hooks/shell-*.js, scripts/hooks/fact-guard.js, scripts/hooks/agent-verbs.js, scripts/hooks/own-folders.js, scripts/hooks/secret-*.js, scripts/git-guard.js, hooks/pinned.js

What trickster refuses, what counts as the user's yes, and where the limits are. Merge gates: [ship and merge](ship-and-merge.md). Lanes: [checks](../checks.md). Switches and heavy-job slots: [switches](switches.md).
File names without a folder are in `scripts/hooks/`.

## Main rules

1. No direct commit or push on a protected branch, and git's checks are never skipped.
2. Only you loosen a check, by typing it or tapping Allow.
3. Helper agents never close a story, force a record or touch trickster's own files.
4. Secrets are never printed or pushed.
5. Guards catch careless mistakes, not an attacker, and a crashed guard still refuses commit and push.

## Agreed to go or change (28-12)

Not done yet; the removal story does it and deletes this list.

- Guards judge only commands written plainly. Today they also read commands inside runners, scripts and substitutions. This loosens a check.
- Only guards that stop damage or a hang stay: the block on multi-line scripts and the three prompt hints go.
- A `git reset --hard` that loses work is refused. Today it only gets a hint.
- Switches become ordinary settings with one command; set values carry over, those that protect something stay yours alone.
- The switches `approvalCarry` and `dashboardStart` go.

## The three layers

| Layer | Stops | Fails how |
|---|---|---|
| Git hooks (`scripts/git-guard.js`) | commit, merge commit and push on a protected branch; a branch delete whose commits the base and live branch on the remote lack; a secret in a commit; whoever the caller is | closed: a bad config, copy or crash refuses |
| Claude Code permission rules (`scripts/lib/settings-deny.js`, `scripts/install/plugin-settings.js`) | plain forms of hook skips and guarded pushes (deny); approve, setup, switch, set, profile, work ask first | Claude Code applies them |
| Call hooks (`hooks/hooks.json`, run from the verified copy) | the rows below | a crash or timeout refuses commit, push, merge, and a helper agent's shell and writes; other calls pass |

## Call guards

| Guard | Refuses | Who | File |
|---|---|---|---|
| Git flags | `--no-verify`, `-n`, `core.hooksPath`, git include and alias settings, `git stash`, `git --output`, `gh pr merge` | everyone | `git-flags*.js` |
| Hidden commands | the same behind a shell, `eval`, `xargs`, an interpreter, `$( )` or a redirect; behind `rtk` | everyone | `git-flags-nest.js`, `shell-runs.js`, `behind-rtk.js` |
| Secrets | a command or Read that can print an env file or every environment value | everyone | `secret-read.js`, `secret-words.js` |
| Shell traps | a foreground sleep, a multi-line `node -e` or heredoc script, a Python left running; hints for three commands that prompt | everyone | `shell-traps.js`, `no-python.js` |
| Whole test run | a full run on this PC where the base checks on GitHub | everyone | `wide-run.js` |
| Lost worktree | git in a worktree that lost its `.git` file | everyone | `lost-worktree.js` |
| PR text | a `gh pr create` body that does not fit the template | everyone | `pr-format.js` |
| One change alone | a trickster change joined with other commands; while away, a change that is not a way out | everyone | `ask-gate.js` |
| Trust files | a shell call naming approvals, profile, switches or the trust folder that is not a plain read | helper agents | `trust-guard.js` |
| Trickster's folders | writes into the state or trust folder, except `handoffs/`, `reports/`, `pictures/`, `tmp/` | helper agents | `own-folders.js` |
| Story ends and records | closing, dropping or merging stories, forced facts, `look-ok`, answers, decisions, restore | helper agents | `fact-guard.js`, `agent-verbs.js` |
| Researcher | any file but one reference note | researcher | `references-write.js` |
| Your words | a shell call naming a hook that reads your message (`look-ok-chat`, `lane-ok-chat`, `switch-chat`); running their test files passes | everyone | `fact-guard.js`, `WORDS` in `run.js` |

- A new refusal goes into the gate, never into a setting a project can widen. Safety gates change only through their own config keys, never through an extension.
- No switch reaches protected branches, `--no-verify`, the secret scan, the copy check or tests first (`scripts/lib/switches.js`).

## What counts as your word

| Way | For |
|---|---|
| Allow tap on Claude Code's prompt | `approve`, `setup`, `switch`, `set`, `profile`, `work`, `first-push` |
| A whole chat message you typed | a switch or setting, `approve lanes`, `Look OK` |
| Your own terminal (no hooks there) | everything |

- Only a message whose source is `user` or `sdk`, or has none, is yours; agent frames and scheduled prompts are not (`scripts/lib/not-the-user.js`).
- A call log tells an agent's command from the main conversation's (`scripts/story/call-log.js`).
- While away, a typed line that switches a safety check off stays refused until "back"; "auto merge on" is the one that passes.
- A lane command runs only once you approved it. Changed paths under `test/` need no new approval; a changed runner or flag does.
- The permission rules and the files that decide who counts as you are risky files: a change needs a security review.

## Locks

- A lock held by a reused process number is taken over (Windows, waits of 10 s or more); a lock refusal names the way out.
- A guard that cannot read git or the base branch refuses; it never passes on a failed read.

## Known limits

- A script file, a name built at run time, an alias, a copied command or another tool gets past word matching.
- A forged local record is believed at merge; the main conversation is not stopped from writing one.
- A headless or SDK session counts as you (open story).
- A verdict or a merge can be credited to the wrong caller within the call log's window (open story).
- Not defended: a hostile program on your PC, a stolen GitHub login, someone at your keyboard.

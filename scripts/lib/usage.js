// The CLI's help text (bin/trickster.js prints it)
const VERSION = require("../../package.json").version;

const USAGE = `trickster ${VERSION}
  setup --detect | --answers <file>   what /trickster:setup runs: --detect prints what it proposes (writes nothing);
                                      --answers writes trickster.config.json, .gitignore, the plugin pin and the clone letter;
                                      --ship ask|free makes \`ship\` and \`merge\` ask you first, or no longer;
                                      --shim puts trickster on your own terminal's PATH (on your yes), --remove-shim undoes it;
                                      --statusline [--replace] shows the running agents in Claude Code's status line;
                                      --rtk installs rtk and its hook in your home folder (on your yes), --remove-rtk undoes it
  first-push                          your one upload of the base to an origin with no branch yet (in your own terminal)
  audit [--json | --plan <file> | --stories | --check]  how this project works today, for a take over: reads only (--stories
                                      writes its stories); trickster doctor --audit measures docs and code instead
                                      audit --topics | --record <file>: what each topic of the skill audit costs; --record stores a run and the declined rows
  tools                               the suggested tools: ✅ found, ❌ missing with its install command (you run it)
  approve <lane> | --all            record the owner's approval of one lane's command or every lane in this clone
  lanes --unapproved                  show the unapproved lane commands (main conversation); the owner's chat reply "approve lanes" approves them
  check [--light | --all | --lane <name>] [--no-post] [--story <id>]  gates, touched lanes and a UI story's screenshots;
                                      --all is the release run (every lane, no cache with releaseRunsAll)
  ship --title <title> --body <file> [--story <id>] [--base <branch>] [--part <x>]  sync, check, push and PR; prints its checks
  merge <pr> [--no-wait]              enforce the local status, required PR checks (waited for on GitHub CI), template, tests-first, Look OK and the local merge gate
  merge --train [--max <n>]           merge every ready, approved PR in order after one gate run; a red train splits in halves
  map parts [<folder>] | uses <file or name> | touches [<files>] | unused [--json]  who uses a part, what a change touches,
                                      what exists, code files nothing names
                                      already; reads the files at the question, writes nothing
  tests why <file> | old <story>      one test file's time and cause; old: the old tests a spec's "Gone or changed" hits, without a row
  runs [--last N]                     recent check and ship runs
  runs --story <id> [<id> …] [--since 7d] | runs --since 7d  measured costs by story, plus shared work
  changes [--since <date|24h|7d|handoff>]  merged work by main story since a point (default: the last session hand-off)
  shot <url> <out.png> [--width N] [--height N] [--steps <file.json>] [--still]  a full-page picture with the installed Chrome or Edge, headless, temp profile removed
                                      (agents never start a browser themselves; ui.browser names another)
  shot --diff <built.png> <target.png>  the differing boxes of two PNGs, or "no difference"
  palette check <file.md> [--css <file>]  measure colour pairs for readability and colour-blind readers; reads only
  codex run|collect <story>           sandboxed job in a full clone; collect tests-first patches or uncommitted work
  verdict <APPROVED|CHANGES> --sha <40-char head> [--classes <a>;<b>]  a reviewer agent records its own verdict (never the main conversation)
  worktree add <story> [--at <folder>] | remove <story>  a story's own folder with the shared folders linked (devEnv.linkDirs);
                                      remove: its links first, then the folder; refused for changed files, a running agent, an unmerged PR
  cleanup [--dry-run]                 the sweep: merged stories' folders and branches, saved versions, old agents, runs, temp folders;
                                      --dry-run prints what would go and what stays, removes nothing; also run when the line is reached
  next [<story>] [--json]             where a story is and what comes next, who does it, the command, what is yours (the workflow map)
  story [<command>]                   stories and facts: list, add, set, show, done, fact, watch, … (scripts/story/cli.js)
  story status [--json] [--no-file] [--since <ISO>]  the plan as one view (local data only), also written to <state>/status.md; --night: the night run as one short table
  story track add|set|retire|list    tracks of the plan view; story line, story move: the order and its line; story status need add|done: notes
  changelog join [--version <heading>]  move the story fragments (docs/changes) into CHANGELOG.md; commit it yourself
  references [<command>]            picked references: add, reject, list [--area <name> | --story <id>], researched, drop
  show [--story <id> | --detect]  read the switches, the work profile and the check profile; never asks
  switch [<name> [<value> | --clear]]  list, print or set the clone's owner switches (the local merge gate: localGate on|off)
  set <key> <value> | set --unset <key> | set --reset | unset <key> | settings [--json] | settings|set --ready [<set>] [<id>=<option>]  clone workflow settings
  profile [<name> | --clear] [--story <id>]  print or choose quick, standard, strict for this clone or story
  work [<profile>] [--away <hours|HH:MM|open|off>] [--checks github|pc|default]  work profile, away and builder's check
  agents [--session <id>] [--watch]   the running agents and background commands; --watch waits for a quiet one (exit 0 lines, 2 none, 3 off)
  traps add "<line>" | flush [--batch]  queue an agent-trap line; flush the queue to the docs/traps branch (one docs PR a day, or now with --batch)
  hook <name>                         run one hook of this package (the plugin's hooks call it)
  dashboard [--port N] [--restart]    the local dashboard on 127.0.0.1: prints its address;
                                      --restart replaces the one running; --ensure starts one detached (session start);
                                      --link [--print] opens it with the key; --new-key locks every browser out; --address prints the address only
  extend check|place <name> [--files <a,b>] [--result report|stop] [--tried <hand-off>]  a project's own agent or skill (skill extend)
  rule [<kind>:<name>]                an agent, skill or rule as a session uses it (the project's override first)
  doctor [--git-hooks [--chain] | --restore | --audit]   this clone's trickster state, config and overrides; --git-hooks
                                      installs the git safety hooks (--chain: the project's own hooks run after them); --restore [--clone <letter>]
                                      rebuilds the stories from the facts log and the merged PRs; --audit
                                      [--update-baseline] [--all] doc sizes, doc templates and near copies against their ratchets; on a
                                      branch red only for what it added (--all: every finding)
                                      (trickster audit reads the project's workflow instead)
  doctor --secrets [--staged] [paths…]  secret scan (always includes trickster.config.json)
  doctor --packages | --specs | --docs-impact [--base branch]  installed dependencies; spec/story status; docs map notes for a branch
  story check-tests <id>              tests-first commits and the tests-written fact's commit in git
  update [--source <repository>]      what /trickster:update runs: check this plugin against its tag, save it as the pinned
                                      copy, back up and migrate the config and state; --workflow rewrites the CI workflow
                                      to the fixed text; --to <version> names a move back on purpose; --auto asks the owner
                                      before a format migration; --rollback puts the previous saved copy back
  update --latest [--source <repo>]   the newest tag of the project's channel through --from-chat (session start, skill sync);
                                      one update at a time per clone
  update --from-chat <version>        what /trickster:update runs: moves the plugin to <version> through the claude CLI (in the
                                      main checkout), then runs that plugin's update
  doctor --setup                      the setup check: node, git, gh, the config, the pinned copy, the git hooks, .gitignore
  import --from <adapter> [--dry-run] bring another workflow's stories into .trickster/; adapters are importer extensions`;

module.exports = { USAGE };

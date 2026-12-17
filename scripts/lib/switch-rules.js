// #749: the owner's proof for `trickster switch`, one list for the settings (plugin-settings ASK/DENY) and its repair (migrations REPAIRS):
// ask on the verb (printing too, never an argument), deny a file tool's write of the state. A module of its own: a release's migrations
// file is replaced in some tests and must not carry the list.
const SWITCH_ASK = ["Bash", "PowerShell"].flatMap((shell) => [`${shell}(trickster switch:*)`, `${shell}(trickster.cmd switch:*)`, `${shell}(node *trickster* switch*)`, `${shell}(*trickster* hook switch-chat*)`]); // #998: a shell call of the chat hook asks too (fact-guard refuses it first); existing installs get it through the #749 repair step
const SWITCH_DENY = ["Edit(**/trickster/switches.json)"];

module.exports = { SWITCH_ASK, SWITCH_DENY };

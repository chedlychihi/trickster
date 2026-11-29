---
name: checkup
description: "Use when the user types /checkup, \"checkup\", \"check up\" or asks what is current, what is left or where the stories stand."
---

# Checkup

A quick overview in the chat, laid out like the Board. Read the facts, fix wrong stages, answer. Nothing else
changes: no agent starts, nothing ships (skill `orchestrate` does that).

1. Facts, one call each: `trickster story list`, `trickster story orchestrate`, `gh pr list --state all --limit 10`,
   the agents running in this session.
2. Wrong stages, fixed by a forced fact (`trickster story fact <id> <kind> --force "<reason>"`, or `set --force "<reason>"`; the tool or hook writes the real ones), one line each:
   - Done without a merged PR of its own (a story that needs one);
   - an agent on a story with no agent running;
   - a merged PR whose story is not Done;
   - a refused move (`Move refused: …` on the story): its rule and its fix.
3. The answer, every story as `#id (short name)`, empty sections left out:
   - **Running now**: the agents and what they do.
   - **In progress**: Spec, Tests, Building, Checks, Your look, each with its next step.
   - **Next**: with a batch, its path left in order (`trickster story batch show`); without one, the top 5 of
     `trickster story plan --path`.
   - **Needs you**: each with what it needs.
   - **Merged today**: with their PR numbers.
   - **Batch**: done and left (`trickster story batch show`).
4. End with "Say replan or sweep to plan again" (skill `orchestrate`, `list.md` "The sweep").

---
name: ux-research
description: Use when a screen's kind has no section in rule ux-references, before the ux-reviewer's review goes on.
---

# UX research

For one screen kind with no section in `trickster rule rule:ux-references`:

1. Find 2-3 comparable products that show this kind of screen well; name each with its link and one line on what it does
   well. Read `referencesRejected` in the config first (skill `references`) and never suggest a rejected name; never
   invent a product or a link. Fewer real candidates: say so.
2. One question-tool round: the owner picks which products to take and rejects the rest with a reason (skill `references`
   records the picks and rejections).
3. For each picked product write the patterns it shows, one line each, as `- pattern · tool · link · YYYY-MM-DD · where
   it is used` under a heading for the kind, in the project's override of `ux-references` (`trickster doctor` lists it).
   Never edit the pinned copy.
4. Tell the `trickster:ux-reviewer` the kind now has a section; its review goes on.

---
name: ux-research
description: Use when the ux-reviewer reports BLOCKED for a screen kind with no section in rule ux-references.
user-invocable: false
---

# UX research

Runs in the main conversation (it needs the question tool), for one screen kind with no section in
`trickster rule rule:ux-references`, or whose newest line is older than `referenceMaxAgeDays`:

1. Find 3 to 5 comparable products that show this kind of screen well; name each with its link and one line on what it does
   well. Read `referencesRejected` in the config first (skill `references`) and never suggest a rejected name; never
   invent a product or a link. Fewer real candidates: say so.
2. One question-tool round: the owner picks which products to take and rejects the rest with a reason (skill `references`
   records the picks and rejections).
3. Start one `trickster:researcher` per pick in the background (skill `references`, Research). When its
   `docs/references/<name>.md` lands, write the patterns from it, Worth taking first, never from memory; one line
   each, as `- pattern · tool · link · YYYY-MM-DD · where it is used` under a heading for the kind,
   in the project's override of `ux-references` (`trickster doctor` lists it).
   Never edit the pinned copy.
4. Start the `trickster:ux-reviewer` again on the same job; the kind now has a section.

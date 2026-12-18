Dashboard ensure in Away (#701): `trickster dashboard --ensure` starts a dashboard and its watcher from the verified
pinned copy when none runs. A running dashboard stays at its current SHA; Away never stops or replaces it. The CLI
prints one address line, or one line saying why it could not start. Probe and lock errors also give a reason.
After Away's time runs out, ensure remains refused with the reason until the owner types. Session instructions
and specs now describe this behavior. The CLI test row covers the run; no live-dashboard run or screen change.

# A merge finishes in one run while the last check still runs (#1157)

`trickster merge` waits for the running check, opens the shipped draft and merges. It used to stop after the wait with "draft until its check is green; run merge again".

A draft that cannot be opened now stops the merge before the push: nothing is pushed, and the output says why.

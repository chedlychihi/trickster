# The watch wakes you only for something to do (#1385)

The watch (`trickster agents --watch`) now stays quiet about:

- a green run while the story's builder or ci-fixer is at work; if that agent ends without a report, the green run is told;
- "runs not read";
- "save its job card" for a story on the tiny route, or after tests were written for a kind that needs no tests first.

Red runs and refused merges are told as before. `trickster next` keeps every line.

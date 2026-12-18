# pulse (read from the skill's notice, #983)

With agents running, start the watch in the background: `trickster agents --watch --session <your session id>`. It exits 0 with the quiet agents' lines (`quietMinutes` of the profile; 0 is off, exit 3): ask each what it waits on (a message; an agent in a foreground call reads it when the call returns), then start the watch again while agents run (exit 2: none left). A second quiet spell with no answer: tell the owner. Stop nothing. `trickster agents` lists what runs.

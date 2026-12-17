`ship` and `merge <pr>` print what became of a not-required `trickster-ci` run (green, red, cut, missing with the last
finished result). The job limit is per system: a check profile's `ci.minutes.linux` / `.windows`, else
`prGate.ciJobMinutes`, else 30 and 60 (#699). `trickster update --workflow` writes it.

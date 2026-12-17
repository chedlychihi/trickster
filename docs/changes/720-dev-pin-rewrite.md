A dev-channel `update` leaves a CI workflow that is generated text for another saved pin alone (one line names the held pin and
`update --workflow`), so the main checkout stays clean and the next merge's update is not skipped; `update --workflow` moves it to the
current pin; setup rewrites generated text for another pin. A plain `update` by a plugin older than the clone's pin is refused
(exit 1, nothing changed); `update --to <version>` and `update --from-chat <version>` go back on purpose.

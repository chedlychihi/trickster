Reload reminders compare the saved loaded and pinned copies (#337, `docs/specs/reload-when-needed.md`).
Scripts-only updates and plugin version bumps say `no reload needed for this update`. Changes to skills,
agents, hooks or plugin configuration say `type /reload-plugins (<area> changed)`, naming the first changed
area in that order. Missing or unreadable copies ask for a reload with area `unknown`.

Session start and the first prompt compare the loaded version to the current pin, so a later scripts-only
update cannot hide an earlier skill change. The prompt reminder appears once per session and loaded/pin
pair. Updates after a merge, `update --latest` and rollback use the same read-only comparison. Sync and
update skills pass on the printed result. No config or state migration is needed.

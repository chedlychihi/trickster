# One usage limit, day and night (#1417, part B)

`modes.usageCap` is the only usage limit for every profile, day and night.
Spec: [typed-setting-at-night.md, Part B](../specs/typed-setting-at-night.md#part-b-one-usage-limit).

| Change | Behaviour |
|---|---|
| Night phrase | `night run until HH:MM, cap <50-100\|off>` sets the clone's `modes.usageCap` through the setting's chat writer; a comma and `%` are optional. |
| Reply | The first line shows the old and new weekly stop and says it stays after the night run; then comes the night run line. |
| Lifetime | The limit stays after the run ends; a phrase without a cap leaves it alone. |
| Invalid value | The setting's check and error apply; neither the limit nor the night run changes. |
| Busy write | The limit is written first; if the night run cannot be written, the reply keeps the limit's confirmation and says the switch was not set. |
| Stored state | No cap is written on `nightRun` or its `switch-set` fact; the setting keeps its existing `at` and `by` fields and writes no fact. |
| Update | An older stored night cap is ignored, never copied into the setting; no migration. A night running across the update stops only at `modes.usageCap`. |
| Usage text | The hand-off says `paused: weekly stop N% reached`; the day estimate stays and never stops work. |

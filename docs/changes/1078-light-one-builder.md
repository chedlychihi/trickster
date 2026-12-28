# Light and Turbo become numbers of Normal (#1078)

- One way of working, Normal: `work.builders` (0 to 8) says how many builders run. The `light` and `turbo` profiles and `work.default` are gone.
- The checks are the same at every number; Light's softer spec warnings end.
- Config format 26: the update moves the numbers of the profile in use into `work.profiles.normal`, in the project's file (commit it in a PR) and in this clone's settings.

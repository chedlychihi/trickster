# Mechanical checks accept both test layouts (#1149)

- Transitional: each mechanical check's source test is a list of paths, the lane-folder path first and the old path second.
- Needed because the pinned check runs against a branch before and after the test move (#1135).
- Drop the old path entries from `TABLE` in `scripts/checks/mechanical.js` after #1135 is merged and the pin is updated.

# Tests only for what matters (#1183)

- Rule `test-quality` (every project; read by the test-writer, the builder and the card-reviewer), risk-based testing: test what would hurt a user if it broke; a test that would pass anyway is left out, unless the change could really break what it guards.

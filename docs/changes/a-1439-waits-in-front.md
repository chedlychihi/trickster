# Agents wait for a slow command in the foreground (#1439)

The refusal of a foreground `sleep` and the `agent-traps` rule now say who waits how: an agent in the foreground, the main
conversation in the background. Before, an agent that followed the refusal stopped with no news and woke the main
conversation. What is refused did not change.

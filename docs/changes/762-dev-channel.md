Setup on a dev version of the plugin writes `"channel": "dev"` when the config holds no channel (#762), so a first
`trickster update` works without a hand edit. A channel already there is kept; a release version writes none.

declare module 'claude-code' {
  interface PluginState {
    trickster: { bandOpen: string; bandPage: number; bandTick: number }
  }
}
export type BandOpen = string

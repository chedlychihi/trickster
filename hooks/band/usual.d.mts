export function runsOf(usual: unknown, name: string): number[]
export function usualMin(runsMs: unknown): number | null
export function remember(usual: unknown, name: string, ms: number, now: number): Record<string, { runs: number[]; at: number }>
export function hashOf(text: string): string
export function readUsual($: any): Promise<unknown>
export function rememberRun($: any, name: string, ms: number, now: number): Promise<void>

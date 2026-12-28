export function render(entries: unknown, now: number, view: unknown): any
export function cutAgentRows(text: string): string
export function iconSvg(path: string, tone: string, box: number, filled?: boolean): string
export function scrollCorrection(previous: { maxRows?: number; over: number } | undefined, maxRows?: number, report?: { contentRows?: number; bodyRows?: number }): { maxRows?: number; over: number }

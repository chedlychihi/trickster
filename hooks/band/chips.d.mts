export function chipSvg(name: string, tone?: string): string
export function drawsPictures(version: unknown): boolean
export function chipWidth(words: string): number
export function chip(what: { icon?: string | { path: string; box: number; filled?: boolean }; words?: string; spans?: any; tone?: string; height?: number; lit?: boolean; accent?: string; progress?: number; mark?: { path: string; kind: string }; corners?: string }): { svg: string; width: number; height: number }

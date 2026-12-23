export function chipSvg(name: string, tone?: string): string
export function drawsPictures(version: unknown): boolean
export function chipWidth(words: string): number
export function chip(what: { icon?: string | { path: string; box: number; filled?: boolean }; words?: string; tone?: string; height?: number; lit?: boolean }): { svg: string; width: number; height: number }

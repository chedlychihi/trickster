export const DONE: Set<string>
export function refsOf(startText: unknown, description: unknown): string[]
export function storyOf(refs: unknown, titles?: Record<string, string>, prs?: Record<string, string>): string | null
export function norm(text: unknown): string
export function sameWork(a: any, b: any, titles?: Record<string, string>, prs?: Record<string, string>): boolean
export function othersAtWork(list: any[], failed: any, titles?: Record<string, string>, prs?: Record<string, string>): boolean
export function closedBy(list: any[], fresh: any, titles?: Record<string, string>, prs?: Record<string, string>): any[]
export function seenByUser(list: any[], now: number): any[]
export function dismissedIds($: any): Promise<string[]>
export function dismissIds($: any, ids: string[]): Promise<void>
export function restoreId($: any, id: string): Promise<void>
export function keptRefs($: any): Promise<Record<string, string[]>>
export function keepRefs($: any, id: string, refs: string[]): Promise<void>
